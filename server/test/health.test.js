const request = require('supertest');
const app = require('../src/app');

test('GET /api/health returns ok', async () => {
  const res = await request(app).get('/api/health');
  expect(res.status).toBe(200);
  expect(res.body).toEqual({ status: 'ok' });
});

test('an unknown API route returns a JSON 404 instead of the web page', async () => {
  const res = await request(app).get('/api/nothing-here');
  expect(res.status).toBe(404);
  expect(res.body).toEqual({ error: 'Not found' });
});

test('the dice models are served for the 3D dice', async () => {
  const res = await request(app).get('/dice-models/PolyhedralDice/D20.gltf');
  expect(res.status).toBe(200);
  expect(JSON.parse(res.text).asset).toBeDefined();
});

test('a missing dice model returns 404', async () => {
  const res = await request(app).get('/dice-models/PolyhedralDice/D3.gltf');
  expect(res.status).toBe(404);
});
