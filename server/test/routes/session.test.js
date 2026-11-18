const request = require('supertest');
const { useTestDatabase } = require('../helpers/database');
const { app, signUp, startCampaign, joinCampaign } = require('../helpers/accounts');

useTestDatabase();

async function tableWithTwoPlayers() {
  const mira = await signUp('mira');
  const sam = await signUp('sam');
  const alex = await signUp('alex');
  const keep = await startCampaign(mira);
  await joinCampaign(sam, keep);
  await joinCampaign(alex, keep);
  return { mira, sam, alex, keep, base: `/api/campaigns/${keep.id}` };
}

function markReady(member, base, ready = true) {
  return request(app).put(`${base}/ready`).set('Authorization', member.auth).send({ ready });
}

function setSession(member, base, status) {
  return request(app).put(`${base}/session`).set('Authorization', member.auth).send({ status });
}

test('the GM can only start once every player is ready', async () => {
  const { mira, sam, alex, base } = await tableWithTwoPlayers();
  await markReady(sam, base);
  const early = await setSession(mira, base, 'ACTIVE');
  expect(early.status).toBe(409);
  expect(early.body).toEqual({ error: 'Waiting on alex to be ready' });
  await markReady(alex, base);
  const res = await setSession(mira, base, 'ACTIVE');
  expect(res.status).toBe(200);
  expect(res.body.campaign).toMatchObject({ sessionStatus: 'ACTIVE', sessionNumber: 1 });
});

test('ending a session clears everyone back to not ready, and the next start is session 2', async () => {
  const { mira, sam, alex, base } = await tableWithTwoPlayers();
  await markReady(sam, base);
  await markReady(alex, base);
  await setSession(mira, base, 'ACTIVE');
  await setSession(mira, base, 'ENDED');
  const members = await request(app).get(`${base}/members`).set('Authorization', mira.auth);
  expect(members.body.map((member) => member.isReady)).toEqual([false, false, false]);
  await markReady(sam, base);
  await markReady(alex, base);
  expect((await setSession(mira, base, 'ACTIVE')).body.campaign.sessionNumber).toBe(2);
});

test("players can't change readiness mid-session or start sessions", async () => {
  const { mira, sam, alex, base } = await tableWithTwoPlayers();
  expect((await setSession(sam, base, 'ACTIVE')).body).toEqual({ error: 'Only the GM can start or end sessions' });
  await markReady(sam, base);
  await markReady(alex, base);
  await setSession(mira, base, 'ACTIVE');
  const res = await markReady(sam, base, false);
  expect(res.status).toBe(409);
  expect(res.body).toEqual({ error: 'The session has already started' });
});

test('the GM does not mark themselves ready', async () => {
  const { mira, base } = await tableWithTwoPlayers();
  expect((await markReady(mira, base)).status).toBe(400);
});

test('session status has to be one the app knows', async () => {
  const { mira, base } = await tableWithTwoPlayers();
  expect((await setSession(mira, base, 'PAUSED')).body).toEqual({ error: 'Status must be one of LOBBY, ACTIVE, ENDED' });
});

test('the GM removes a player, who then loses access', async () => {
  const { mira, sam, base } = await tableWithTwoPlayers();
  const res = await request(app).delete(`${base}/members/${sam.user.id}`).set('Authorization', mira.auth);
  expect(res.status).toBe(204);
  expect((await request(app).get(base).set('Authorization', sam.auth)).status).toBe(403);
});

test("the GM can't be removed, and players can't remove anyone", async () => {
  const { mira, sam, alex, base } = await tableWithTwoPlayers();
  const self = await request(app).delete(`${base}/members/${mira.user.id}`).set('Authorization', mira.auth);
  expect(self.body).toEqual({ error: "The GM can't be removed from their own campaign" });
  const player = await request(app).delete(`${base}/members/${alex.user.id}`).set('Authorization', sam.auth);
  expect(player.status).toBe(403);
  const missing = await request(app).delete(`${base}/members/999999`).set('Authorization', mira.auth);
  expect(missing.status).toBe(404);
});

test('the activity log shows what happened newest first and hides GM-only entries from players', async () => {
  const { mira, sam, base } = await tableWithTwoPlayers();
  await request(app).post(`${base}/quests`).set('Authorization', mira.auth).send({ title: 'Bandit camp' });
  await request(app).post(`${base}/quests`).set('Authorization', mira.auth).send({ title: 'Ambush', isGmOnly: true });
  const player = await request(app).get(`${base}/activity`).set('Authorization', sam.auth);
  expect(player.body.map((entry) => entry.message)).toEqual(['New quest: Bandit camp', 'alex joined the campaign', 'sam joined the campaign']);
  expect(player.body[0]).toEqual({
    id: expect.any(Number),
    campaignId: expect.any(Number),
    userId: mira.user.id,
    displayName: 'mira',
    kind: 'quest',
    message: 'New quest: Bandit camp',
    isGmOnly: false,
    createdAt: expect.any(String),
  });
  const gm = await request(app).get(`${base}/activity?limit=1`).set('Authorization', mira.auth);
  expect(gm.body.map((entry) => entry.message)).toEqual(['New quest: Ambush']);
});

test('hit point changes show up in the activity log', async () => {
  const { sam, base } = await tableWithTwoPlayers();
  const made = await request(app).post(`${base}/characters`).set('Authorization', sam.auth).send({ name: 'Thorne', hitPoints: 20, maxHitPoints: 30 });
  await request(app).post(`${base}/characters/${made.body.id}/hit-points`).set('Authorization', sam.auth).send({ action: 'damage', amount: 5 });
  const log = await request(app).get(`${base}/activity?limit=2`).set('Authorization', sam.auth);
  expect(log.body.map((entry) => entry.message)).toEqual(['Thorne took 5 damage (15/30 HP)', 'sam made a character: Thorne']);
});
