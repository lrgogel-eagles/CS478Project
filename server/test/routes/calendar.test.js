const request = require('supertest');
const { useTestDatabase } = require('../helpers/database');
const { app, signUp, startCampaign, joinCampaign } = require('../helpers/accounts');

useTestDatabase();

async function tableWithPlayer() {
  const mira = await signUp('mira');
  const sam = await signUp('sam');
  const keep = await startCampaign(mira);
  await joinCampaign(sam, keep);
  return { mira, sam, keep, eventsPath: `/api/campaigns/${keep.id}/events` };
}

const gameNight = { title: 'Session 4', description: 'Bring snacks.', startsAt: '2026-11-20T19:00:00-06:00', endsAt: '2026-11-20T23:00:00-06:00' };

test('the GM schedules a session and times come back in UTC', async () => {
  const { mira, keep, eventsPath } = await tableWithPlayer();
  const res = await request(app).post(eventsPath).set('Authorization', mira.auth).send(gameNight);
  expect(res.status).toBe(201);
  expect(res.body).toEqual({
    id: expect.any(Number),
    campaignId: keep.id,
    title: 'Session 4',
    description: 'Bring snacks.',
    startsAt: '2026-11-21T01:00:00.000Z',
    endsAt: '2026-11-21T05:00:00.000Z',
    isGmOnly: false,
    updatedAt: expect.any(String),
  });
});

test('players see shared events in time order, and from= skips ones that are over', async () => {
  const { mira, sam, eventsPath } = await tableWithPlayer();
  await request(app).post(eventsPath).set('Authorization', mira.auth).send({ ...gameNight, title: 'Later', startsAt: '2026-12-01T19:00:00Z', endsAt: '2026-12-01T22:00:00Z' });
  await request(app).post(eventsPath).set('Authorization', mira.auth).send({ ...gameNight, title: 'Earlier', startsAt: '2026-11-01T19:00:00Z', endsAt: '2026-11-01T22:00:00Z' });
  await request(app).post(eventsPath).set('Authorization', mira.auth).send({ ...gameNight, title: 'Prep', isGmOnly: true });
  const all = await request(app).get(eventsPath).set('Authorization', sam.auth);
  expect(all.body.map((event) => event.title)).toEqual(['Earlier', 'Later']);
  const upcoming = await request(app).get(`${eventsPath}?from=2026-11-15T00:00:00Z`).set('Authorization', sam.auth);
  expect(upcoming.body.map((event) => event.title)).toEqual(['Later']);
});

test('an event has to end after it starts, on create and on edit', async () => {
  const { mira, eventsPath } = await tableWithPlayer();
  const backwards = await request(app).post(eventsPath).set('Authorization', mira.auth).send({ ...gameNight, endsAt: gameNight.startsAt });
  expect(backwards.body).toEqual({ error: 'The event has to end after it starts' });
  const made = await request(app).post(eventsPath).set('Authorization', mira.auth).send(gameNight);
  const res = await request(app).patch(`${eventsPath}/${made.body.id}`).set('Authorization', mira.auth).send({ startsAt: '2026-11-21T06:00:00Z' });
  expect(res.status).toBe(400);
});

test('times need a time zone and real values', async () => {
  const { mira, eventsPath } = await tableWithPlayer();
  const local = await request(app).post(eventsPath).set('Authorization', mira.auth).send({ ...gameNight, startsAt: '2026-11-20T19:00' });
  expect(local.body).toEqual({ error: 'Start must be a date and time with a time zone, like 2026-11-20T19:00:00Z' });
  const fake = await request(app).post(eventsPath).set('Authorization', mira.auth).send({ ...gameNight, endsAt: '2026-13-40T19:00:00Z' });
  expect(fake.status).toBe(400);
});

test("players can't schedule, edit or open GM-only events", async () => {
  const { mira, sam, eventsPath } = await tableWithPlayer();
  expect((await request(app).post(eventsPath).set('Authorization', sam.auth).send(gameNight)).body).toEqual({ error: 'Only the GM can schedule events' });
  const secret = await request(app).post(eventsPath).set('Authorization', mira.auth).send({ ...gameNight, isGmOnly: true });
  expect((await request(app).get(`${eventsPath}/${secret.body.id}`).set('Authorization', sam.auth)).status).toBe(404);
  expect((await request(app).patch(`${eventsPath}/${secret.body.id}`).set('Authorization', sam.auth).send({ title: 'x' })).status).toBe(403);
});

test('the GM moves and cancels an event', async () => {
  const { mira, eventsPath } = await tableWithPlayer();
  const made = await request(app).post(eventsPath).set('Authorization', mira.auth).send(gameNight);
  const path = `${eventsPath}/${made.body.id}`;
  const moved = await request(app).patch(path).set('Authorization', mira.auth).send({ endsAt: '2026-11-21T06:00:00Z' });
  expect(moved.body.endsAt).toBe('2026-11-21T06:00:00.000Z');
  expect((await request(app).delete(path).set('Authorization', mira.auth)).status).toBe(204);
});
