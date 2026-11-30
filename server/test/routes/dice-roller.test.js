const request = require('supertest');
const { useTestDatabase } = require('../helpers/database');
const { app, signUp } = require('../helpers/accounts');

useTestDatabase();

function roll(member, expression) {
  return request(app).post('/api/dice/roll').set('Authorization', member.auth).send({ expression });
}

test('the dice page roll returns each die and the total without a campaign', async () => {
  const mira = await signUp('mira');
  const res = await roll(mira, '3d8-2');
  expect(res.status).toBe(200);
  expect(res.body).toEqual({ expression: '3d8-2', results: [expect.any(Number), expect.any(Number), expect.any(Number)], modifier: -2, total: expect.any(Number) });
  expect(res.body.results.every((die) => die >= 1 && die <= 8)).toBe(true);
  expect(res.body.total).toBe(res.body.results.reduce((sum, die) => sum + die, -2));
});

test('a roll on the dice page is not saved to any campaign history', async () => {
  const mira = await signUp('mira');
  const keep = (await request(app).post('/api/campaigns').set('Authorization', mira.auth).send({ name: 'Sunken Keep' })).body.campaign;
  await roll(mira, 'd20');
  const history = await request(app).get(`/api/campaigns/${keep.id}/rolls`).set('Authorization', mira.auth);
  expect(history.body).toEqual([]);
});

test.each(['', 'abc', '2d7', '101d6'])('bad notation %p returns 400', async (expression) => {
  const mira = await signUp('mira');
  const res = await roll(mira, expression);
  expect(res.status).toBe(400);
  expect(res.body).toEqual({ error: expect.any(String) });
});

test('rolling without logging in returns 401', async () => {
  const res = await request(app).post('/api/dice/roll').send({ expression: 'd20' });
  expect(res.status).toBe(401);
});
