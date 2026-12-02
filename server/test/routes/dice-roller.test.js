const request = require('supertest');
const { useTestDatabase } = require('../helpers/database');
const { app, signUp } = require('../helpers/accounts');

useTestDatabase();

function roll(member, expression) {
  return request(app).post('/api/dice/roll').set('Authorization', member.auth).send({ expression });
}

test('the dice page roll returns each die and the total without saving to campaign history', async () => {
  const mira = await signUp('mira');
  const keep = (await request(app).post('/api/campaigns').set('Authorization', mira.auth).send({ name: 'Sunken Keep' })).body.campaign;
  const res = await roll(mira, '3d8-2');
  expect(res.status).toBe(200);
  expect(res.body).toEqual({
    expression: '3d8-2',
    results: [expect.any(Number), expect.any(Number), expect.any(Number)],
    modifier: -2,
    total: expect.any(Number),
  });
  expect(res.body.results.every((die) => die >= 1 && die <= 8)).toBe(true);
  expect(res.body.total).toBe(res.body.results.reduce((sum, die) => sum + die, -2));

  const history = await request(app).get(`/api/campaigns/${keep.id}/rolls`).set('Authorization', mira.auth);
  expect(history.body).toEqual([]);
});

test('bad notation returns 400 and unauthenticated rolls return 401', async () => {
  const mira = await signUp('mira');
  const bad = await roll(mira, '2d7');
  expect(bad.status).toBe(400);
  expect(bad.body).toEqual({ error: expect.any(String) });

  const unauth = await request(app).post('/api/dice/roll').send({ expression: 'd20' });
  expect(unauth.status).toBe(401);
});
