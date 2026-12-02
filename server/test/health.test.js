const request = require('supertest');
const app = require('../src/app');

test('GET /api/health returns ok', async () => {
  const res = await request(app).get('/api/health');
  expect(res.status).toBe(200);
  expect(res.body).toEqual({ status: 'ok' });
});

test('an unknown API route returns a JSON 404', async () => {
  const res = await request(app).get('/api/nothing-here');
  expect(res.status).toBe(404);
  expect(res.body).toEqual({ error: 'Not found' });
});

test('3D dice models are served and missing models return 404', async () => {
  const ok = await request(app).get('/dice-models/PolyhedralDice/D20.gltf');
  expect(ok.status).toBe(200);
  expect(JSON.parse(ok.text).asset).toBeDefined();
  const missing = await request(app).get('/dice-models/PolyhedralDice/D3.gltf');
  expect(missing.status).toBe(404);
});
