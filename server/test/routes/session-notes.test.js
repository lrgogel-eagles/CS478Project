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

function notesPath(campaign) {
  return `/api/campaigns/${campaign.id}/notes`;
}

function writeNote(member, campaign, body) {
  return request(app).post(notesPath(campaign)).set('Authorization', member.auth).send(body);
}

function editNote(member, campaign, note, body) {
  return request(app).patch(`${notesPath(campaign)}/${note.id}`).set('Authorization', member.auth).send(body);
}

function listNotes(member, campaign) {
  return request(app).get(notesPath(campaign)).set('Authorization', member.auth);
}

test('the GM writes, edits, and deletes a session note', async () => {
  const { mira, sam, keep } = await tableWithPlayer();
  const created = await writeNote(mira, keep, { title: ' Session 1 ', body: 'The party reached the gate.', sessionDate: '2026-10-17' });
  expect(created.status).toBe(201);
  expect(created.body).toEqual({
    id: expect.any(Number),
    campaignId: keep.id,
    authorId: mira.user.id,
    title: 'Session 1',
    body: 'The party reached the gate.',
    sessionDate: '2026-10-17',
    isGmOnly: false,
    updatedAt: expect.any(String),
  });

  const edited = await editNote(mira, keep, created.body, { title: 'Session 1 (Updated)' });
  expect(edited.status).toBe(200);
  expect(edited.body.title).toBe('Session 1 (Updated)');

  expect((await request(app).delete(`${notesPath(keep)}/${created.body.id}`).set('Authorization', mira.auth)).status).toBe(204);
  expect((await listNotes(sam, keep)).body).toEqual([]);
});

test('players only see shared notes, while the GM sees all of them newest first', async () => {
  const { mira, sam, keep } = await tableWithPlayer();
  await writeNote(mira, keep, { title: 'Session 1', sessionDate: '2026-10-17' });
  await writeNote(mira, keep, { title: 'Session 2', sessionDate: '2026-10-24' });
  await writeNote(mira, keep, { title: 'Who the traitor is', sessionDate: '2026-10-24', isGmOnly: true });
  const gm = await listNotes(mira, keep);
  const player = await listNotes(sam, keep);
  expect(gm.status).toBe(200);
  expect(gm.body.map((note) => note.title)).toEqual(['Who the traitor is', 'Session 2', 'Session 1']);
  expect(player.status).toBe(200);
  expect(player.body.map((note) => note.title)).toEqual(['Session 2', 'Session 1']);
});

test("players can't open a GM-only note until the GM shares it", async () => {
  const { mira, sam, keep } = await tableWithPlayer();
  const { body: secret } = await writeNote(mira, keep, { title: 'Who the traitor is', sessionDate: '2026-10-24', isGmOnly: true });

  const blocked = await request(app).get(`${notesPath(keep)}/${secret.id}`).set('Authorization', sam.auth);
  expect(blocked.status).toBe(404);
  expect(JSON.stringify(blocked.body)).not.toContain('traitor');

  const gmOpen = await request(app).get(`${notesPath(keep)}/${secret.id}`).set('Authorization', mira.auth);
  expect(gmOpen.status).toBe(200);

  await editNote(mira, keep, secret, { body: 'The keep flooded.', isGmOnly: false });
  const shared = await request(app).get(`${notesPath(keep)}/${secret.id}`).set('Authorization', sam.auth);
  expect(shared.status).toBe(200);
  expect(shared.body.body).toBe('The keep flooded.');
});

test("players can't write, edit, or delete session notes", async () => {
  const { mira, sam, keep } = await tableWithPlayer();
  const { body: note } = await writeNote(mira, keep, { title: 'Session 1', sessionDate: '2026-10-17' });
  expect((await writeNote(sam, keep, { title: 'My notes', sessionDate: '2026-10-17' })).status).toBe(403);
  expect((await editNote(sam, keep, note, { title: 'Hacked' })).status).toBe(403);
  expect((await request(app).delete(`${notesPath(keep)}/${note.id}`).set('Authorization', sam.auth)).status).toBe(403);
  expect((await listNotes(mira, keep)).body.map((saved) => saved.title)).toEqual(['Session 1']);
});

test('non-members get 403 and cross-campaign note IDs return 404', async () => {
  const { mira, keep } = await tableWithPlayer();
  const { body: note } = await writeNote(mira, keep, { title: 'Session 1', sessionDate: '2026-10-17' });
  const outsider = await signUp('outsider');
  expect((await listNotes(outsider, keep)).status).toBe(403);

  const other = await startCampaign(mira, 'Other Table');
  expect((await request(app).get(`${notesPath(other)}/${note.id}`).set('Authorization', mira.auth)).status).toBe(404);
  expect((await editNote(mira, other, note, { title: 'Moved' })).status).toBe(404);
});

test('invalid note fields or bad session dates return 400', async () => {
  const { mira, keep } = await tableWithPlayer();
  expect((await writeNote(mira, keep, { title: '   ', sessionDate: '2026-10-17' })).status).toBe(400);
  expect((await writeNote(mira, keep, { title: 'Session 1', sessionDate: '2026-02-30' })).status).toBe(400);
  expect((await writeNote(mira, keep, { title: 'Session 1', sessionDate: '2026-10-17', authorId: 1 })).status).toBe(400);
});
