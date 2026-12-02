const request = require('supertest');
const { useTestDatabase } = require('../helpers/database');
const { app, signUp, startCampaign, joinCampaign } = require('../helpers/accounts');

useTestDatabase();

async function tableWithPlayer() {
  const mira = await signUp('mira');
  const sam = await signUp('sam');
  const keep = await startCampaign(mira);
  await joinCampaign(sam, keep);
  return { mira, sam, keep };
}

function npcsPath(campaign) {
  return `/api/campaigns/${campaign.id}/npcs`;
}

function addNpc(member, campaign, body) {
  return request(app).post(npcsPath(campaign)).set('Authorization', member.auth).send(body);
}

const maro = { name: 'Elder Maro', description: 'Keeps the village records.', location: 'Fenwick', gmNotes: 'Secretly a cultist.' };

test('the GM adds an NPC and players do not see gmNotes', async () => {
  const { mira, sam, keep } = await tableWithPlayer();
  const created = await addNpc(mira, keep, maro);
  expect(created.status).toBe(201);
  expect(created.body).toEqual({ id: expect.any(Number), campaignId: keep.id, ...maro, updatedAt: expect.any(String) });

  const list = await request(app).get(npcsPath(keep)).set('Authorization', sam.auth);
  expect(list.body).toEqual([{ id: created.body.id, campaignId: keep.id, name: 'Elder Maro', description: 'Keeps the village records.', location: 'Fenwick', updatedAt: expect.any(String) }]);
  const one = await request(app).get(`${npcsPath(keep)}/${created.body.id}`).set('Authorization', sam.auth);
  expect(one.body).not.toHaveProperty('gmNotes');
  const gm = await request(app).get(`${npcsPath(keep)}/${created.body.id}`).set('Authorization', mira.auth);
  expect(gm.body.gmNotes).toBe('Secretly a cultist.');
});

test('the GM edits and deletes an NPC', async () => {
  const { mira, keep } = await tableWithPlayer();
  const made = await addNpc(mira, keep, maro);
  const path = `${npcsPath(keep)}/${made.body.id}`;
  const edited = await request(app).patch(path).set('Authorization', mira.auth).send({ location: 'The old mill' });
  expect(edited.body).toMatchObject({ name: 'Elder Maro', location: 'The old mill' });
  expect((await request(app).delete(path).set('Authorization', mira.auth)).status).toBe(204);
  expect((await request(app).get(path).set('Authorization', mira.auth)).status).toBe(404);
});

test("players can't add or change NPCs", async () => {
  const { mira, sam, keep } = await tableWithPlayer();
  const made = await addNpc(mira, keep, maro);
  expect((await addNpc(sam, keep, { name: 'Mine' })).status).toBe(403);
  expect((await request(app).patch(`${npcsPath(keep)}/${made.body.id}`).set('Authorization', sam.auth).send({ name: 'Renamed' })).status).toBe(403);
});

test("an NPC can't be reached through another campaign", async () => {
  const { mira, keep } = await tableWithPlayer();
  const other = await startCampaign(mira, 'Other table');
  const made = await addNpc(mira, keep, maro);
  const res = await request(app).get(`${npcsPath(other)}/${made.body.id}`).set('Authorization', mira.auth);
  expect(res.status).toBe(404);
});

test('an NPC needs a name and only known fields', async () => {
  const { mira, keep } = await tableWithPlayer();
  expect((await addNpc(mira, keep, { location: 'Fenwick' })).body).toEqual({ error: 'Name is required' });
  const res = await addNpc(mira, keep, { name: 'Maro', mood: 'grumpy' });
  expect(res.status).toBe(400);
  expect(res.body.error).toMatch(/^mood isn't an NPC field/);
});
