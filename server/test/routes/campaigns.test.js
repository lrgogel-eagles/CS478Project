const request = require('supertest');
const { useTestDatabase } = require('../helpers/database');
const { app, signUp, startCampaign, joinCampaign } = require('../helpers/accounts');

useTestDatabase();

test('creating a campaign returns 201 with its metadata and makes you its GM', async () => {
  const mira = await signUp('mira');
  const res = await request(app)
    .post('/api/campaigns')
    .set('Authorization', mira.auth)
    .send({ name: 'Sunken Keep', description: 'A drowned fortress.', gameSystem: ' D&D 5e ' });
  expect(res.status).toBe(201);
  expect(res.body).toEqual({
    campaign: {
      id: expect.any(Number),
      name: 'Sunken Keep',
      description: 'A drowned fortress.',
      gameSystem: 'D&D 5e',
      inviteCode: expect.stringMatching(/^[A-HJ-NP-Z2-9]{6}$/),
      sessionStatus: 'LOBBY',
      sessionNumber: 0,
      createdAt: expect.any(String),
    },
    role: 'GM',
  });
});

test('creating a campaign with missing or overly long fields returns 400', async () => {
  const mira = await signUp('mira');
  const empty = await request(app).post('/api/campaigns').set('Authorization', mira.auth).send({ name: '' });
  expect(empty.status).toBe(400);
  expect(empty.body).toEqual({ error: expect.any(String) });

  const tooLong = await request(app).post('/api/campaigns').set('Authorization', mira.auth).send({ name: 'k'.repeat(81) });
  expect(tooLong.status).toBe(400);
});

test('the campaign list shows only your campaigns, each with your role', async () => {
  const mira = await signUp('mira');
  const sam = await signUp('sam');
  const keep = await startCampaign(mira, 'Sunken Keep');
  await startCampaign(sam, 'Ashen Road');
  const tower = await startCampaign(sam, 'Glass Tower');
  await joinCampaign(mira, tower);
  const res = await request(app).get('/api/campaigns').set('Authorization', mira.auth);
  expect(res.status).toBe(200);
  expect(res.body.map(({ name, role }) => [name, role]).sort()).toEqual([
    ['Glass Tower', 'PLAYER'],
    ['Sunken Keep', 'GM'],
  ]);
  expect(res.body.find((item) => item.id === keep.id)).toEqual({ ...keep, role: 'GM' });
});

test('joining with a good invite code returns 201 and makes you a player', async () => {
  const mira = await signUp('mira');
  const sam = await signUp('sam');
  const keep = await startCampaign(mira);
  const res = await request(app).post('/api/campaigns/join').set('Authorization', sam.auth).send({ inviteCode: keep.inviteCode });
  expect(res.status).toBe(201);
  expect(res.body).toEqual({ campaign: keep, role: 'PLAYER' });
});

test('joining with an unknown code returns 404 and joining again returns 409', async () => {
  const mira = await signUp('mira');
  const sam = await signUp('sam');
  const keep = await startCampaign(mira);
  await joinCampaign(sam, keep);

  const unknown = await request(app).post('/api/campaigns/join').set('Authorization', sam.auth).send({ inviteCode: 'NOPE00' });
  expect(unknown.status).toBe(404);

  const duplicate = await request(app).post('/api/campaigns/join').set('Authorization', sam.auth).send({ inviteCode: keep.inviteCode });
  expect(duplicate.status).toBe(409);
});

test('a member can open the campaign with their role, while non-members get 403', async () => {
  const mira = await signUp('mira');
  const sam = await signUp('sam');
  const outsider = await signUp('outsider');
  const keep = await startCampaign(mira);
  await joinCampaign(sam, keep);

  const gm = await request(app).get(`/api/campaigns/${keep.id}`).set('Authorization', mira.auth);
  expect(gm.status).toBe(200);
  expect(gm.body).toEqual({ campaign: keep, role: 'GM' });

  const player = await request(app).get(`/api/campaigns/${keep.id}`).set('Authorization', sam.auth);
  expect(player.body).toEqual({ campaign: keep, role: 'PLAYER' });

  const blocked = await request(app).get(`/api/campaigns/${keep.id}`).set('Authorization', outsider.auth);
  expect(blocked.status).toBe(403);
});

test('the GM can replace the invite code, and the old one stops working', async () => {
  const mira = await signUp('mira');
  const sam = await signUp('sam');
  const keep = await startCampaign(mira);
  const res = await request(app).post(`/api/campaigns/${keep.id}/invite-code`).set('Authorization', mira.auth);
  expect(res.status).toBe(200);
  expect(res.body.campaign.inviteCode).not.toBe(keep.inviteCode);
  const old = await request(app).post('/api/campaigns/join').set('Authorization', sam.auth).send({ inviteCode: keep.inviteCode });
  expect(old.status).toBe(404);
  const fresh = await request(app).post('/api/campaigns/join').set('Authorization', sam.auth).send({ inviteCode: res.body.campaign.inviteCode });
  expect(fresh.status).toBe(201);
});

test('a player cannot rotate the invite code', async () => {
  const mira = await signUp('mira');
  const sam = await signUp('sam');
  const keep = await startCampaign(mira);
  await joinCampaign(sam, keep);
  const res = await request(app).post(`/api/campaigns/${keep.id}/invite-code`).set('Authorization', sam.auth);
  expect(res.status).toBe(403);
  const after = await request(app).get(`/api/campaigns/${keep.id}`).set('Authorization', mira.auth);
  expect(after.body.campaign.inviteCode).toBe(keep.inviteCode);
});
