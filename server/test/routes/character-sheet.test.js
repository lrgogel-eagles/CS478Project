const request = require('supertest');
const { useTestDatabase } = require('../helpers/database');
const { app, signUp, startCampaign, joinCampaign } = require('../helpers/accounts');

useTestDatabase();

const PNG = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.alloc(32, 1)]);

async function tableWithCharacter(sheet = {}) {
  const mira = await signUp('mira');
  const sam = await signUp('sam');
  const alex = await signUp('alex');
  const keep = await startCampaign(mira);
  await joinCampaign(sam, keep);
  await joinCampaign(alex, keep);
  const made = await request(app)
    .post(`/api/campaigns/${keep.id}/characters`)
    .set('Authorization', sam.auth)
    .send({ name: 'Thorne', hitPoints: 20, maxHitPoints: 30, ...sheet });
  return { mira, sam, alex, keep, path: `/api/campaigns/${keep.id}/characters/${made.body.id}` };
}

test('a new character gets the sheet defaults', async () => {
  const { sam, path } = await tableWithCharacter();
  const res = await request(app).get(path).set('Authorization', sam.auth);
  expect(res.body).toMatchObject({
    background: '',
    alignment: '',
    armorClass: 10,
    speed: 30,
    maxHitPoints: 30,
    tempHitPoints: 0,
    features: '',
    description: '',
    portraitUpdatedAt: null,
  });
});

test('the full sheet saves and comes back', async () => {
  const sheet = { background: 'Soldier', alignment: 'Lawful good', armorClass: 18, speed: 25, tempHitPoints: 4, features: 'Second Wind', description: 'Scarred and stubborn.' };
  const { sam, path } = await tableWithCharacter(sheet);
  const res = await request(app).get(path).set('Authorization', sam.auth);
  expect(res.body).toMatchObject(sheet);
});

test('damage, heal, temp and set change hit points the way the table expects', async () => {
  const { sam, path } = await tableWithCharacter({ tempHitPoints: 5 });
  const hit = (action, amount) => request(app).post(`${path}/hit-points`).set('Authorization', sam.auth).send({ action, amount });
  expect((await hit('damage', 8)).body).toMatchObject({ hitPoints: 17, tempHitPoints: 0 });
  expect((await hit('heal', 40)).body).toMatchObject({ hitPoints: 30 });
  expect((await hit('temp', 6)).body).toMatchObject({ tempHitPoints: 6 });
  expect((await hit('set', 12)).body).toMatchObject({ hitPoints: 12, tempHitPoints: 6 });
});

test('the GM can change hit points but another player cannot', async () => {
  const { mira, alex, path } = await tableWithCharacter();
  const blocked = await request(app).post(`${path}/hit-points`).set('Authorization', alex.auth).send({ action: 'damage', amount: 3 });
  expect(blocked.status).toBe(403);
  expect(blocked.body).toEqual({ error: "Only the character's owner or the GM can change its hit points" });
  const res = await request(app).post(`${path}/hit-points`).set('Authorization', mira.auth).send({ action: 'damage', amount: 3 });
  expect(res.body.hitPoints).toBe(17);
});

test('a hit point change needs a known action and a whole amount', async () => {
  const { sam, path } = await tableWithCharacter();
  const bad = await request(app).post(`${path}/hit-points`).set('Authorization', sam.auth).send({ action: 'smite', amount: 3 });
  expect(bad.body).toEqual({ error: 'Action must be one of damage, heal, temp, set' });
  const fraction = await request(app).post(`${path}/hit-points`).set('Authorization', sam.auth).send({ action: 'heal', amount: 1.5 });
  expect(fraction.body).toEqual({ error: 'Amount must be a whole number from 0 to 9999' });
});

test('the owner uploads a portrait, everyone at the table can load it, and the owner removes it', async () => {
  const { sam, alex, path } = await tableWithCharacter();
  const saved = await request(app).put(`${path}/portrait`).set('Authorization', sam.auth).set('Content-Type', 'image/png').send(PNG);
  expect(saved.status).toBe(200);
  expect(saved.body.portraitUpdatedAt).toEqual(expect.any(String));
  const loaded = await request(app).get(`${path}/portrait`).set('Authorization', alex.auth).buffer(true).parse((res, done) => {
    const chunks = [];
    res.on('data', (chunk) => chunks.push(chunk));
    res.on('end', () => done(null, Buffer.concat(chunks)));
  });
  expect(loaded.status).toBe(200);
  expect(loaded.headers['content-type']).toBe('image/png');
  expect(Buffer.compare(loaded.body, PNG)).toBe(0);
  expect((await request(app).delete(`${path}/portrait`).set('Authorization', sam.auth)).status).toBe(204);
  expect((await request(app).get(`${path}/portrait`).set('Authorization', alex.auth)).status).toBe(404);
});

test('a file that only claims to be an image is turned away', async () => {
  const { sam, path } = await tableWithCharacter();
  const res = await request(app).put(`${path}/portrait`).set('Authorization', sam.auth).set('Content-Type', 'image/png').send(Buffer.from('not really a png'));
  expect(res.status).toBe(400);
  expect(res.body).toEqual({ error: 'Upload a PNG, JPEG or WebP image under 1 MB' });
});

test('a portrait over 1 MB is turned away', async () => {
  const { sam, path } = await tableWithCharacter();
  const big = Buffer.concat([PNG, Buffer.alloc(1024 * 1024)]);
  const res = await request(app).put(`${path}/portrait`).set('Authorization', sam.auth).set('Content-Type', 'image/png').send(big);
  expect(res.status).toBe(413);
});

test("another player can't change someone else's portrait", async () => {
  const { alex, path } = await tableWithCharacter();
  const res = await request(app).put(`${path}/portrait`).set('Authorization', alex.auth).set('Content-Type', 'image/png').send(PNG);
  expect(res.status).toBe(403);
});
