const request = require('supertest');
const { useTestDatabase } = require('./helpers/database');
const { app } = require('./helpers/accounts');
const { seed, DEMO_PASSWORD } = require('../src/db/seed');

useTestDatabase();

test('seeded GM and players can log in and see The Sunken Keep', async () => {
  await seed();
  const gmLogin = await request(app).post('/api/auth/login').send({ email: 'gm@example.com', password: DEMO_PASSWORD });
  expect(gmLogin.status).toBe(200);
  const campaigns = await request(app).get('/api/campaigns').set('Authorization', `Bearer ${gmLogin.body.token}`);
  expect(campaigns.body.map((campaign) => campaign.name)).toEqual(['The Sunken Keep']);

  const playerLogin = await request(app).post('/api/auth/login').send({ email: 'thorne@example.com', password: DEMO_PASSWORD });
  expect(playerLogin.status).toBe(200);
});
