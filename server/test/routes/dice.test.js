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

function roll(member, campaign, expression) {
  return request(app).post(`/api/campaigns/${campaign.id}/rolls`).set('Authorization', member.auth).send({ expression });
}

test('a roll returns 201 with who rolled, each die, modifier, and total', async () => {
  const { sam, keep } = await tableWithPlayer();
  const plus = await roll(sam, keep, '2d6+3');
  expect(plus.status).toBe(201);
  expect(plus.body).toEqual({
    id: expect.any(Number),
    campaignId: keep.id,
    userId: sam.user.id,
    displayName: 'sam',
    expression: '2d6+3',
    results: [expect.any(Number), expect.any(Number)],
    modifier: 3,
    total: plus.body.results[0] + plus.body.results[1] + 3,
    rolledAt: expect.any(String),
  });
  expect(plus.body.results.every((die) => die >= 1 && die <= 6)).toBe(true);

  const minus = await roll(sam, keep, '1d20-1');
  expect(minus.body.modifier).toBe(-1);
  expect(minus.body.total).toBe(minus.body.results[0] - 1);
});

test('bad dice notation returns 400', async () => {
  const { sam, keep } = await tableWithPlayer();
  for (const expression of ['abc', '2d7', '101d6']) {
    const res = await roll(sam, keep, expression);
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: expect.any(String) });
  }
});

test('recent rolls come back newest first and respect limit', async () => {
  const { mira, sam, keep } = await tableWithPlayer();
  await roll(sam, keep, '1d4');
  await roll(mira, keep, '1d6');
  await roll(sam, keep, '1d8');

  const all = await request(app).get(`/api/campaigns/${keep.id}/rolls?limit=20`).set('Authorization', mira.auth);
  expect(all.status).toBe(200);
  expect(all.body.map(({ displayName, expression }) => [displayName, expression])).toEqual([
    ['sam', '1d8'],
    ['mira', '1d6'],
    ['sam', '1d4'],
  ]);

  const capped = await request(app).get(`/api/campaigns/${keep.id}/rolls?limit=1`).set('Authorization', sam.auth);
  expect(capped.body).toHaveLength(1);
  expect(capped.body[0].expression).toBe('1d8');
});

test('invalid roll history limits return 400', async () => {
  const { sam, keep } = await tableWithPlayer();
  expect((await request(app).get(`/api/campaigns/${keep.id}/rolls?limit=0`).set('Authorization', sam.auth)).status).toBe(400);
  expect((await request(app).get(`/api/campaigns/${keep.id}/rolls?limit=101`).set('Authorization', sam.auth)).status).toBe(400);
});

test('non-members cannot roll or read campaign roll history', async () => {
  const { keep } = await tableWithPlayer();
  const ana = await signUp('ana');
  expect((await roll(ana, keep, '1d20')).status).toBe(403);
  expect((await request(app).get(`/api/campaigns/${keep.id}/rolls`).set('Authorization', ana.auth)).status).toBe(403);
});
