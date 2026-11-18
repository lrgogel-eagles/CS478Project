const request = require('supertest');
const { useTestDatabase } = require('../helpers/database');
const { app, signUp, startCampaign, joinCampaign } = require('../helpers/accounts');

useTestDatabase();

const PNG = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.alloc(32, 1)]);

function as(member) {
  return {
    get: (path) => request(app).get(path).set('Authorization', member.auth),
    post: (path, body) => request(app).post(path).set('Authorization', member.auth).send(body),
  };
}

async function fullCampaign() {
  const mira = await signUp('mira');
  const sam = await signUp('sam');
  const keep = await startCampaign(mira);
  await joinCampaign(sam, keep);
  const base = `/api/campaigns/${keep.id}`;
  const gm = as(mira);
  const thorne = await as(sam).post(`${base}/characters`, { name: 'Thorne', charClass: 'Fighter', level: 3, hitPoints: 20, maxHitPoints: 30, armorClass: 17 });
  await as(sam).post(`${base}/characters/${thorne.body.id}/items`, { name: 'Rope', quantity: 2, weight: 10 });
  await request(app).put(`${base}/characters/${thorne.body.id}/portrait`).set('Authorization', sam.auth).set('Content-Type', 'image/png').send(PNG);
  const maro = await gm.post(`${base}/npcs`, { name: 'Maro', location: 'Harbor', gmNotes: 'Secretly a smuggler' });
  await gm.post(`${base}/quests`, { title: 'Find the bell', status: 'ACTIVE', npcIds: [maro.body.id] });
  await gm.post(`${base}/quests`, { title: 'Hidden plot', isGmOnly: true });
  await gm.post(`${base}/notes`, { title: 'Session 1', body: 'We met Maro.', sessionDate: '2026-11-06' });
  await gm.post(`${base}/events`, { title: 'Market day', startsAt: '2026-11-20T18:00:00Z', endsAt: '2026-11-20T21:00:00Z' });
  return { mira, sam, keep, base, thorneId: thorne.body.id };
}

test('the GM exports the whole campaign as a downloadable file', async () => {
  const { mira, base } = await fullCampaign();
  const res = await as(mira).get(`${base}/export`);
  expect(res.status).toBe(200);
  expect(res.headers['content-disposition']).toBe('attachment; filename="Sunken-Keep.campaign.json"');
  expect(res.body).toMatchObject({ format: 'campaign-keeper-campaign', version: 1, campaign: { name: 'Sunken Keep', sessionNumber: 0 } });
  const { campaign } = res.body;
  expect(campaign.characters).toEqual([
    expect.objectContaining({ name: 'Thorne', armorClass: 17, items: [{ name: 'Rope', quantity: 2, weight: 10 }], portrait: { contentType: 'image/png', data: PNG.toString('base64') } }),
  ]);
  expect(campaign.npcs).toEqual([expect.objectContaining({ name: 'Maro', gmNotes: 'Secretly a smuggler' })]);
  expect(campaign.quests.map((quest) => quest.title).sort()).toEqual(['Find the bell', 'Hidden plot']);
  expect(campaign.quests.find((quest) => quest.title === 'Find the bell').npcIds).toEqual([campaign.npcs[0].id]);
  expect(campaign.notes).toEqual([{ title: 'Session 1', body: 'We met Maro.', sessionDate: '2026-11-06', isGmOnly: false }]);
  expect(campaign.events).toEqual([expect.objectContaining({ title: 'Market day', startsAt: '2026-11-20T18:00:00.000Z' })]);
});

test('players can not export the campaign', async () => {
  const { sam, base } = await fullCampaign();
  const res = await as(sam).get(`${base}/export`);
  expect(res.status).toBe(403);
  expect(res.body.error).toBe('Only the GM can export the campaign');
});

test('importing an export makes a new campaign with everything in it, run by the importer', async () => {
  const { mira, base } = await fullCampaign();
  const exported = await as(mira).get(`${base}/export`);
  const nadia = await signUp('nadia');
  const res = await as(nadia).post('/api/campaigns/import', exported.body);
  expect(res.status).toBe(201);
  expect(res.body.role).toBe('GM');
  expect(res.body.campaign).toMatchObject({ name: 'Sunken Keep', sessionStatus: 'LOBBY' });
  const copy = `/api/campaigns/${res.body.campaign.id}`;
  const [characters, quests, npcs, notes, events] = await Promise.all(
    ['characters', 'quests', 'npcs', 'notes', 'events'].map((area) => as(nadia).get(`${copy}/${area}`))
  );
  expect(characters.body).toEqual([expect.objectContaining({ name: 'Thorne', ownerId: nadia.user.id, portraitUpdatedAt: expect.any(String) })]);
  expect(npcs.body).toEqual([expect.objectContaining({ name: 'Maro', gmNotes: 'Secretly a smuggler' })]);
  expect(quests.body.find((quest) => quest.title === 'Find the bell').npcIds).toEqual([npcs.body[0].id]);
  expect(notes.body).toHaveLength(1);
  expect(events.body).toHaveLength(1);
  const items = await as(nadia).get(`${copy}/characters/${characters.body[0].id}/items`);
  expect(items.body).toEqual([expect.objectContaining({ name: 'Rope', quantity: 2 })]);
  const portrait = await as(nadia).get(`${copy}/characters/${characters.body[0].id}/portrait`);
  expect(Buffer.compare(portrait.body, PNG)).toBe(0);
  const again = await as(nadia).get(`${copy}/export`);
  expect({ ...again.body.campaign, npcs: [], quests: [] }).toEqual({ ...exported.body.campaign, npcs: [], quests: [] });
});

test('GM-only entries stay hidden from players after an import', async () => {
  const { mira, base } = await fullCampaign();
  await as(mira).post(`${base}/notes`, { title: 'GM prep', sessionDate: '2026-11-07', isGmOnly: true });
  await as(mira).post(`${base}/events`, { title: 'Ambush', startsAt: '2026-11-21T18:00:00Z', endsAt: '2026-11-21T19:00:00Z', isGmOnly: true });
  const exported = await as(mira).get(`${base}/export`);
  const nadia = await signUp('nadia');
  const imported = await as(nadia).post('/api/campaigns/import', exported.body);
  const ola = await signUp('ola');
  await joinCampaign(ola, imported.body.campaign);
  const copy = `/api/campaigns/${imported.body.campaign.id}`;
  expect((await as(ola).get(`${copy}/quests`)).body.map((quest) => quest.title)).toEqual(['Find the bell']);
  expect((await as(ola).get(`${copy}/npcs`)).body[0]).not.toHaveProperty('gmNotes');
  expect((await as(ola).get(`${copy}/notes`)).body.map((note) => note.title)).toEqual(['Session 1']);
  expect((await as(ola).get(`${copy}/events`)).body.map((event) => event.title)).toEqual(['Market day']);
});

test('a bad entry stops the whole import and says where it is', async () => {
  const { mira, base } = await fullCampaign();
  const exported = await as(mira).get(`${base}/export`);
  exported.body.campaign.quests[1].status = 'LOST';
  const before = await as(mira).get('/api/campaigns');
  const res = await as(mira).post('/api/campaigns/import', exported.body);
  expect(res.status).toBe(400);
  expect(res.body.error).toBe('Quest 2: Status must be one of OPEN, ACTIVE, COMPLETED, FAILED');
  const after = await as(mira).get('/api/campaigns');
  expect(after.body).toHaveLength(before.body.length);
});

test.each([
  ['a file from something else', { format: 'other', version: 1, campaign: { name: 'X' } }, "That isn't a Campaign Keeper campaign file"],
  ['a newer version', { format: 'campaign-keeper-campaign', version: 2, campaign: { name: 'X' } }, "That isn't a Campaign Keeper campaign file"],
  ['a campaign with no name', { format: 'campaign-keeper-campaign', version: 1, campaign: {} }, 'Campaign name is required'],
  ['a quest linked to an NPC that is not in the file', { format: 'campaign-keeper-campaign', version: 1, campaign: { name: 'X', quests: [{ title: 'Q', npcIds: [9] }] } }, 'Quest 1: Every linked NPC has to be in the file'],
  ['two NPCs with the same id', { format: 'campaign-keeper-campaign', version: 1, campaign: { name: 'X', npcs: [{ id: 1, name: 'A' }, { id: 1, name: 'B' }] } }, 'Two NPCs share the id 1'],
  ['an event that ends before it starts', { format: 'campaign-keeper-campaign', version: 1, campaign: { name: 'X', events: [{ title: 'E', startsAt: '2026-11-20T18:00:00Z', endsAt: '2026-11-20T17:00:00Z' }] } }, 'Event 1: The event has to end after it starts'],
  ['a portrait that is not an image', { format: 'campaign-keeper-campaign', version: 1, campaign: { name: 'X', characters: [{ name: 'C', portrait: { data: 'aGVsbG8=' } }] } }, 'Character 1: The portrait has to be a PNG, JPEG or WebP image under 1 MB'],
  ['an unknown field', { format: 'campaign-keeper-campaign', version: 1, campaign: { name: 'X', notes: [{ title: 'N', sessionDate: '2026-11-06', mood: 'grim' }] } }, "Session note 1: mood isn't a session note field. Use title, body, sessionDate, isGmOnly"],
])('importing %s is refused', async (_, file, message) => {
  const mira = await signUp('mira');
  const res = await as(mira).post('/api/campaigns/import', file);
  expect(res.status).toBe(400);
  expect(res.body.error).toBe(message);
});

test('a character exports with its items and portrait and imports into another campaign', async () => {
  const { sam, base, thorneId } = await fullCampaign();
  const exported = await as(sam).get(`${base}/characters/${thorneId}/export`);
  expect(exported.headers['content-disposition']).toBe('attachment; filename="Thorne.character.json"');
  expect(exported.body).toMatchObject({ format: 'campaign-keeper-character', version: 1, character: { name: 'Thorne', level: 3, items: [{ name: 'Rope' }] } });
  const nadia = await signUp('nadia');
  const other = await startCampaign(nadia, 'Ash Road');
  await joinCampaign(sam, other);
  const res = await as(sam).post(`/api/campaigns/${other.id}/characters/import`, exported.body);
  expect(res.status).toBe(201);
  expect(res.body).toMatchObject({ name: 'Thorne', ownerId: sam.user.id, campaignId: other.id, portraitUpdatedAt: expect.any(String) });
  const activity = await as(nadia).get(`/api/campaigns/${other.id}/activity`);
  expect(activity.body[0].message).toBe('sam imported a character: Thorne');
});

test('importing a character needs a character file', async () => {
  const { sam, base } = await fullCampaign();
  const res = await as(sam).post(`${base}/characters/import`, { format: 'campaign-keeper-campaign', version: 1, campaign: { name: 'X' } });
  expect(res.status).toBe(400);
  expect(res.body.error).toBe("That isn't a Campaign Keeper character file");
});

test('someone outside the campaign can not import a character into it', async () => {
  const { sam, keep, base, thorneId } = await fullCampaign();
  const exported = await as(sam).get(`${base}/characters/${thorneId}/export`);
  const stranger = await signUp('stranger');
  const res = await as(stranger).post(`/api/campaigns/${keep.id}/characters/import`, exported.body);
  expect(res.status).toBe(403);
});
