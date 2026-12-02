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

function questsPath(campaign) {
  return `/api/campaigns/${campaign.id}/quests`;
}

function addQuest(member, campaign, body) {
  return request(app).post(questsPath(campaign)).set('Authorization', member.auth).send(body);
}

function addNpc(member, campaign, body) {
  return request(app).post(`/api/campaigns/${campaign.id}/npcs`).set('Authorization', member.auth).send(body);
}

test('the GM adds a quest and it starts open', async () => {
  const { mira, keep } = await tableWithPlayer();
  const res = await addQuest(mira, keep, { title: ' The Drowned Bell ', description: 'Find the bell under the lake.', reward: '200 gold' });
  expect(res.status).toBe(201);
  expect(res.body).toEqual({
    id: expect.any(Number),
    campaignId: keep.id,
    title: 'The Drowned Bell',
    description: 'Find the bell under the lake.',
    status: 'OPEN',
    reward: '200 gold',
    isGmOnly: false,
    npcIds: [],
    updatedAt: expect.any(String),
  });
});

test('players see shared quests active-first and cannot list or open GM-only quests', async () => {
  const { mira, sam, keep } = await tableWithPlayer();
  await addQuest(mira, keep, { title: 'Bandit camp' });
  const secret = await addQuest(mira, keep, { title: 'Ambush at dawn', isGmOnly: true });
  await addQuest(mira, keep, { title: 'Lost heir', status: 'ACTIVE' });

  const player = await request(app).get(questsPath(keep)).set('Authorization', sam.auth);
  expect(player.body.map((quest) => quest.title)).toEqual(['Lost heir', 'Bandit camp']);
  expect((await request(app).get(`${questsPath(keep)}/${secret.body.id}`).set('Authorization', sam.auth)).status).toBe(404);

  const gm = await request(app).get(questsPath(keep)).set('Authorization', mira.auth);
  expect(gm.body.map((quest) => quest.title)).toEqual(['Lost heir', 'Ambush at dawn', 'Bandit camp']);
});

test('the GM links NPCs to a quest and can change the links later', async () => {
  const { mira, keep } = await tableWithPlayer();
  const elder = await addNpc(mira, keep, { name: 'Elder Maro' });
  const smith = await addNpc(mira, keep, { name: 'Hilde the smith' });
  const quest = await addQuest(mira, keep, { title: 'Lost heir', npcIds: [smith.body.id, elder.body.id, elder.body.id] });
  expect(quest.body.npcIds).toEqual([elder.body.id, smith.body.id].sort((a, b) => a - b));
  const res = await request(app)
    .patch(`${questsPath(keep)}/${quest.body.id}`)
    .set('Authorization', mira.auth)
    .send({ npcIds: [smith.body.id], status: 'COMPLETED' });
  expect(res.status).toBe(200);
  expect(res.body).toMatchObject({ npcIds: [smith.body.id], status: 'COMPLETED' });
});

test("a quest can't link an NPC from another campaign", async () => {
  const { mira, keep } = await tableWithPlayer();
  const other = await startCampaign(mira, 'Other table');
  const stranger = await addNpc(mira, other, { name: 'Stranger' });
  const res = await addQuest(mira, keep, { title: 'Lost heir', npcIds: [stranger.body.id] });
  expect(res.status).toBe(400);
  expect(res.body).toEqual({ error: 'Every linked NPC has to be in this campaign' });
});

test('deleting an NPC drops it from the quests it was linked to', async () => {
  const { mira, keep } = await tableWithPlayer();
  const elder = await addNpc(mira, keep, { name: 'Elder Maro' });
  const quest = await addQuest(mira, keep, { title: 'Lost heir', npcIds: [elder.body.id] });
  await request(app).delete(`/api/campaigns/${keep.id}/npcs/${elder.body.id}`).set('Authorization', mira.auth);
  const res = await request(app).get(`${questsPath(keep)}/${quest.body.id}`).set('Authorization', mira.auth);
  expect(res.body.npcIds).toEqual([]);
});

test("players can't add, edit or delete quests, while the GM can delete them", async () => {
  const { mira, sam, keep } = await tableWithPlayer();
  const quest = await addQuest(mira, keep, { title: 'Bandit camp' });
  const path = `${questsPath(keep)}/${quest.body.id}`;
  expect((await addQuest(sam, keep, { title: 'Mine' })).status).toBe(403);
  expect((await request(app).patch(path).set('Authorization', sam.auth).send({ status: 'COMPLETED' })).status).toBe(403);
  expect((await request(app).delete(path).set('Authorization', sam.auth)).status).toBe(403);

  expect((await request(app).delete(path).set('Authorization', mira.auth)).status).toBe(204);
  expect((await request(app).get(questsPath(keep)).set('Authorization', mira.auth)).body).toEqual([]);
});

test('a quest needs a title and a known status', async () => {
  const { mira, keep } = await tableWithPlayer();
  expect((await addQuest(mira, keep, { description: 'No title' })).body).toEqual({ error: 'Title is required' });
  const res = await addQuest(mira, keep, { title: 'Bandit camp', status: 'DONE' });
  expect(res.status).toBe(400);
  expect(res.body).toEqual({ error: 'Status must be one of OPEN, ACTIVE, COMPLETED, FAILED' });
});
