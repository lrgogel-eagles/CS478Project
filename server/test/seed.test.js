const request = require('supertest');
const { useTestDatabase } = require('./helpers/database');
const { app } = require('./helpers/accounts');
const { seed, DEMO_PASSWORD } = require('../src/db/seed');

useTestDatabase();

test('the seeded GM can log in and sees The Sunken Keep', async () => {
  await seed();
  const login = await request(app).post('/api/auth/login').send({ email: 'gm@example.com', password: DEMO_PASSWORD });
  expect(login.status).toBe(200);
  const campaigns = await request(app).get('/api/campaigns').set('Authorization', `Bearer ${login.body.token}`);
  expect(campaigns.body.map((campaign) => campaign.name)).toEqual(['The Sunken Keep']);
});

test.each(['thorne@example.com', 'pip@example.com'])('the seeded player %s can log in', async (email) => {
  await seed();
  const login = await request(app).post('/api/auth/login').send({ email, password: DEMO_PASSWORD });
  expect(login.status).toBe(200);
});
