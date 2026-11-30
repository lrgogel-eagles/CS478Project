const http = require('node:http');
const request = require('supertest');
const { io: connect } = require('socket.io-client');
const { useTestDatabase } = require('./helpers/database');
const { app, signUp, startCampaign, joinCampaign } = require('./helpers/accounts');
const { attachRealtime, closeRealtime } = require('../src/realtime');
const { findRole } = require('../src/data/campaigns');

jest.mock('../src/data/campaigns', () => {
  const campaigns = jest.requireActual('../src/data/campaigns');
  return { ...campaigns, findRole: jest.fn(campaigns.findRole) };
});

useTestDatabase();

let server;
let url;
const sockets = [];

beforeAll(async () => {
  server = http.createServer(app);
  attachRealtime(server);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  url = `http://127.0.0.1:${server.address().port}`;
});

afterEach(() => {
  sockets.splice(0).forEach((socket) => socket.disconnect());
});

afterAll(async () => {
  await closeRealtime();
  await new Promise((resolve) => server.close(resolve));
});

function open(member) {
  const socket = connect(url, { auth: { token: member ? member.auth.replace('Bearer ', '') : 'nope' }, transports: ['websocket'], reconnection: false });
  sockets.push(socket);
  return socket;
}

function once(socket, event) {
  return new Promise((resolve) => socket.once(event, resolve));
}

async function watching(member, campaign) {
  const socket = open(member);
  await once(socket, 'connect');
  const reply = await socket.emitWithAck('campaign:watch', campaign.id);
  expect(reply).toEqual({ ok: true });
  return socket;
}

test('a socket without a valid login is turned away', async () => {
  const socket = open(undefined);
  const err = await once(socket, 'connect_error');
  expect(err.message).toBe('You need to log in');
});

test("someone outside the campaign can't watch it", async () => {
  const mira = await signUp('mira');
  const stranger = await signUp('stranger');
  const keep = await startCampaign(mira);
  const socket = open(stranger);
  await once(socket, 'connect');
  expect(await socket.emitWithAck('campaign:watch', keep.id)).toEqual({ ok: false, error: 'You are not in this campaign' });
});

test('a database error while watching is answered instead of crashing the server', async () => {
  const mira = await signUp('mira');
  const keep = await startCampaign(mira);
  const logged = jest.spyOn(console, 'error').mockImplementation(() => {});
  findRole.mockRejectedValueOnce(new Error('connection lost'));
  const socket = open(mira);
  await once(socket, 'connect');
  const reply = await socket.timeout(4000).emitWithAck('campaign:watch', keep.id);
  const errors = logged.mock.calls.slice();
  logged.mockRestore();
  expect(reply).toEqual({ ok: false, error: 'Live updates are unavailable right now' });
  expect(errors).toEqual([[`Watching campaign ${keep.id} failed:`, 'connection lost']]);
  await watching(mira, keep);
});

test('a roll reaches everyone watching the campaign as roll:new', async () => {
  const mira = await signUp('mira');
  const sam = await signUp('sam');
  const keep = await startCampaign(mira);
  await joinCampaign(sam, keep);
  const socket = await watching(mira, keep);
  const heard = once(socket, 'roll:new');
  const rolled = await request(app).post(`/api/campaigns/${keep.id}/rolls`).set('Authorization', sam.auth).send({ expression: '2d6+1' });
  expect(await heard).toEqual(JSON.parse(JSON.stringify(rolled.body)));
});

test('watchers of another campaign hear nothing', async () => {
  const mira = await signUp('mira');
  const keep = await startCampaign(mira, 'Sunken Keep');
  const road = await startCampaign(mira, 'Ashen Road');
  const socket = await watching(mira, road);
  const keepWatcher = await watching(mira, keep);
  const heard = [];
  socket.on('roll:new', (roll) => heard.push(roll));
  socket.on('campaign:changed', (change) => heard.push(change));
  const keepHeard = new Promise((resolve) => keepWatcher.on('campaign:changed', (change) => change.area === 'npcs' && resolve(change)));
  await request(app).post(`/api/campaigns/${keep.id}/rolls`).set('Authorization', mira.auth).send({ expression: 'd20' });
  await request(app).post(`/api/campaigns/${keep.id}/npcs`).set('Authorization', mira.auth).send({ name: 'Maro' });
  expect(await keepHeard).toEqual({ campaignId: keep.id, area: 'npcs' });
  await new Promise((resolve) => setTimeout(resolve, 50));
  expect(heard).toEqual([]);
});

test('a change says which part of the campaign changed, without the data itself', async () => {
  const mira = await signUp('mira');
  const sam = await signUp('sam');
  const keep = await startCampaign(mira);
  await joinCampaign(sam, keep);
  const socket = await watching(sam, keep);
  const heard = once(socket, 'campaign:changed');
  await request(app).post(`/api/campaigns/${keep.id}/quests`).set('Authorization', mira.auth).send({ title: 'Secret', isGmOnly: true });
  expect(await heard).toEqual({ campaignId: keep.id, area: 'quests' });
});

test('a failed request does not announce a change', async () => {
  const mira = await signUp('mira');
  const sam = await signUp('sam');
  const keep = await startCampaign(mira);
  await joinCampaign(sam, keep);
  const socket = await watching(mira, keep);
  const events = [];
  socket.on('campaign:changed', (event) => events.push(event));
  await request(app).post(`/api/campaigns/${keep.id}/quests`).set('Authorization', sam.auth).send({ title: 'Mine' });
  await request(app).post(`/api/campaigns/${keep.id}/npcs`).set('Authorization', mira.auth).send({ name: 'Maro' });
  await new Promise((resolve) => setTimeout(resolve, 100));
  expect(events).toEqual([{ campaignId: keep.id, area: 'npcs' }]);
});

test('a removed player is told and stops hearing about the campaign', async () => {
  const mira = await signUp('mira');
  const sam = await signUp('sam');
  const keep = await startCampaign(mira);
  await joinCampaign(sam, keep);
  const socket = await watching(sam, keep);
  const removed = once(socket, 'campaign:removed');
  await request(app).delete(`/api/campaigns/${keep.id}/members/${sam.user.id}`).set('Authorization', mira.auth);
  expect(await removed).toEqual({ campaignId: keep.id });
  const rolls = [];
  socket.on('roll:new', (roll) => rolls.push(roll));
  await request(app).post(`/api/campaigns/${keep.id}/rolls`).set('Authorization', mira.auth).send({ expression: 'd20' });
  await new Promise((resolve) => setTimeout(resolve, 100));
  expect(rolls).toEqual([]);
});
