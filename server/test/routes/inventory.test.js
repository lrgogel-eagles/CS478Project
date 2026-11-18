const request = require('supertest');
const { useTestDatabase } = require('../helpers/database');
const { query } = require('../../src/db/pool');
const { app, signUp, startCampaign, joinCampaign } = require('../helpers/accounts');

useTestDatabase();

async function tableWithCharacter() {
  const mira = await signUp('mira');
  const sam = await signUp('sam');
  const alex = await signUp('alex');
  const keep = await startCampaign(mira);
  await joinCampaign(sam, keep);
  await joinCampaign(alex, keep);
  const made = await request(app).post(`/api/campaigns/${keep.id}/characters`).set('Authorization', sam.auth).send({ name: 'Thorne' });
  return { mira, sam, alex, keep, thorne: made.body, itemsPath: `/api/campaigns/${keep.id}/characters/${made.body.id}/items` };
}

test('the owner adds an item and anyone at the table can see it', async () => {
  const { sam, alex, itemsPath } = await tableWithCharacter();
  const res = await request(app).post(itemsPath).set('Authorization', sam.auth).send({ name: 'Rope', quantity: 2, weight: 10.5 });
  expect(res.status).toBe(201);
  expect(res.body).toEqual({ id: expect.any(Number), characterId: expect.any(Number), name: 'Rope', quantity: 2, weight: 10.5, updatedAt: expect.any(String) });
  const list = await request(app).get(itemsPath).set('Authorization', alex.auth);
  expect(list.body.map((item) => item.name)).toEqual(['Rope']);
});

test('an item with only a name is one item that weighs nothing', async () => {
  const { sam, itemsPath } = await tableWithCharacter();
  const res = await request(app).post(itemsPath).set('Authorization', sam.auth).send({ name: 'Torch' });
  expect(res.body).toMatchObject({ name: 'Torch', quantity: 1, weight: 0 });
});

test('the GM edits and removes items, but other players cannot', async () => {
  const { mira, alex, sam, itemsPath } = await tableWithCharacter();
  const made = await request(app).post(itemsPath).set('Authorization', sam.auth).send({ name: 'Rope' });
  const path = `${itemsPath}/${made.body.id}`;
  const blocked = await request(app).patch(path).set('Authorization', alex.auth).send({ quantity: 5 });
  expect(blocked.status).toBe(403);
  expect(blocked.body).toEqual({ error: "Only the character's owner or the GM can change its inventory" });
  expect((await request(app).post(itemsPath).set('Authorization', alex.auth).send({ name: 'Torch' })).status).toBe(403);
  expect((await request(app).delete(path).set('Authorization', alex.auth)).status).toBe(403);
  const edited = await request(app).patch(path).set('Authorization', mira.auth).send({ quantity: 5 });
  expect(edited.body.quantity).toBe(5);
  expect((await request(app).delete(path).set('Authorization', mira.auth)).status).toBe(204);
});

test('an item on one character cannot be edited through another', async () => {
  const { sam, keep, itemsPath } = await tableWithCharacter();
  const made = await request(app).post(itemsPath).set('Authorization', sam.auth).send({ name: 'Rope' });
  const other = await request(app).post(`/api/campaigns/${keep.id}/characters`).set('Authorization', sam.auth).send({ name: 'Pip' });
  const res = await request(app)
    .patch(`/api/campaigns/${keep.id}/characters/${other.body.id}/items/${made.body.id}`)
    .set('Authorization', sam.auth)
    .send({ quantity: 3 });
  expect(res.status).toBe(404);
  expect(res.body).toEqual({ error: 'Item not found' });
});

test('quantity and weight have to be sensible', async () => {
  const { sam, itemsPath } = await tableWithCharacter();
  const negative = await request(app).post(itemsPath).set('Authorization', sam.auth).send({ name: 'Rope', quantity: -1 });
  expect(negative.body).toEqual({ error: 'Quantity must be a whole number from 0 to 999999' });
  const heavy = await request(app).post(itemsPath).set('Authorization', sam.auth).send({ name: 'Anvil', weight: 100000 });
  expect(heavy.body).toEqual({ error: 'Weight must be a number from 0 to 99999.99' });
});

test('deleting a character takes its inventory with it', async () => {
  const { sam, thorne, keep, itemsPath } = await tableWithCharacter();
  await request(app).post(itemsPath).set('Authorization', sam.auth).send({ name: 'Rope' });
  const res = await request(app).delete(`/api/campaigns/${keep.id}/characters/${thorne.id}`).set('Authorization', sam.auth);
  expect(res.status).toBe(204);
  const { rows } = await query('SELECT count(*)::int AS n FROM inventory_items WHERE character_id = $1', [thorne.id]);
  expect(rows[0].n).toBe(0);
});

test("someone outside the campaign can't see a character's inventory", async () => {
  const { itemsPath } = await tableWithCharacter();
  const stranger = await signUp('stranger');
  const res = await request(app).get(itemsPath).set('Authorization', stranger.auth);
  expect(res.status).toBe(403);
});
