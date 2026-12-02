const request = require('supertest');
const { useTestDatabase } = require('../helpers/database');
const { app, signUp, startCampaign, joinCampaign } = require('../helpers/accounts');

useTestDatabase();

test('a member sees everyone at the table without email addresses, GM first', async () => {
  const mira = await signUp('mira');
  const sam = await signUp('sam');
  const alex = await signUp('alex');
  const keep = await startCampaign(mira);
  await joinCampaign(sam, keep);
  await joinCampaign(alex, keep);
  const res = await request(app).get(`/api/campaigns/${keep.id}/members`).set('Authorization', alex.auth);
  expect(res.status).toBe(200);
  expect(res.body).toEqual([
    { userId: mira.user.id, displayName: 'mira', role: 'GM', isReady: false, joinedAt: expect.any(String) },
    { userId: sam.user.id, displayName: 'sam', role: 'PLAYER', isReady: false, joinedAt: expect.any(String) },
    { userId: alex.user.id, displayName: 'alex', role: 'PLAYER', isReady: false, joinedAt: expect.any(String) },
  ]);
  expect(JSON.stringify(res.body)).not.toContain('@example.com');
});

test('someone outside the campaign gets 403 for its member list', async () => {
  const mira = await signUp('mira');
  const sam = await signUp('sam');
  const keep = await startCampaign(mira);
  const res = await request(app).get(`/api/campaigns/${keep.id}/members`).set('Authorization', sam.auth);
  expect(res.status).toBe(403);
  expect(res.body).toEqual({ error: 'You are not in this campaign' });
});
