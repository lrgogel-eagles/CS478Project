const request = require('supertest');
const { useTestDatabase } = require('../helpers/database');
const { app, signUp, startCampaign, joinCampaign } = require('../helpers/accounts');

useTestDatabase();

const thorne = {
  name: 'Thorne',
  race: 'Dwarf',
  charClass: 'Fighter',
  level: 3,
  hitPoints: 31,
  abilityScores: { str: 16, dex: 12, con: 15, int: 8, wis: 11, cha: 10 },
  gold: 45,
  background: 'Soldier',
  alignment: 'Lawful good',
  armorClass: 18,
  speed: 25,
  maxHitPoints: 35,
  tempHitPoints: 4,
  features: 'Second Wind',
  description: 'Scarred and stubborn.',
};

async function tableWithTwoPlayers() {
  const mira = await signUp('mira');
  const sam = await signUp('sam');
  const alex = await signUp('alex');
  const keep = await startCampaign(mira);
  await joinCampaign(sam, keep);
  await joinCampaign(alex, keep);
  return { mira, sam, alex, keep };
}

function charactersPath(campaign) {
  return `/api/campaigns/${campaign.id}/characters`;
}

function createCharacter(member, campaign, body) {
  return request(app).post(charactersPath(campaign)).set('Authorization', member.auth).send(body);
}

function editCharacter(member, campaign, character, body) {
  return request(app).patch(`${charactersPath(campaign)}/${character.id}`).set('Authorization', member.auth).send(body);
}

test('a player creates a character with defaults or a full sheet and owns it', async () => {
  const { sam, keep } = await tableWithTwoPlayers();
  const full = await createCharacter(sam, keep, thorne);
  expect(full.status).toBe(201);
  expect(full.body).toEqual({
    id: expect.any(Number),
    campaignId: keep.id,
    ownerId: sam.user.id,
    ...thorne,
    portraitUpdatedAt: null,
    updatedAt: expect.any(String),
  });

  const minimal = await createCharacter(sam, keep, { name: '  Pip  ' });
  expect(minimal.status).toBe(201);
  expect(minimal.body).toMatchObject({ name: 'Pip', race: '', charClass: '', level: 1, hitPoints: 0, gold: 0 });
  expect(minimal.body.abilityScores).toEqual({ str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 });
});

test('everyone in the campaign sees its characters sorted by name and can open one', async () => {
  const { mira, sam, alex, keep } = await tableWithTwoPlayers();
  const { body: created } = await createCharacter(sam, keep, thorne);
  await createCharacter(alex, keep, { name: 'Pip' });
  const list = await request(app).get(charactersPath(keep)).set('Authorization', mira.auth);
  expect(list.status).toBe(200);
  expect(list.body.map((character) => character.name)).toEqual(['Pip', 'Thorne']);

  const detail = await request(app).get(`${charactersPath(keep)}/${created.id}`).set('Authorization', alex.auth);
  expect(detail.status).toBe(200);
  expect(detail.body).toEqual(created);
});

test('the owner and GM can edit a character, while other players get 403', async () => {
  const { mira, sam, alex, keep } = await tableWithTwoPlayers();
  const { body: created } = await createCharacter(sam, keep, thorne);

  const byOwner = await editCharacter(sam, keep, created, { level: 4, hitPoints: 38 });
  expect(byOwner.status).toBe(200);
  expect(byOwner.body).toMatchObject({ level: 4, hitPoints: 38 });

  const byGm = await editCharacter(mira, keep, created, { gold: 0 });
  expect(byGm.status).toBe(200);
  expect(byGm.body.gold).toBe(0);
  expect(byGm.body.ownerId).toBe(sam.user.id);

  const byOther = await editCharacter(alex, keep, created, { gold: 999999 });
  expect(byOther.status).toBe(403);
  expect(byOther.body).toEqual({ error: "Only the character's owner or the GM can edit it" });
});

test('the owner and GM can delete a character, while other players get 403', async () => {
  const { mira, sam, alex, keep } = await tableWithTwoPlayers();
  const first = await createCharacter(sam, keep, thorne);
  const second = await createCharacter(sam, keep, { name: 'Pip' });

  const blocked = await request(app).delete(`${charactersPath(keep)}/${first.body.id}`).set('Authorization', alex.auth);
  expect(blocked.status).toBe(403);
  expect(blocked.body).toEqual({ error: "Only the character's owner or the GM can delete it" });

  expect((await request(app).delete(`${charactersPath(keep)}/${first.body.id}`).set('Authorization', sam.auth)).status).toBe(204);
  expect((await request(app).delete(`${charactersPath(keep)}/${second.body.id}`).set('Authorization', mira.auth)).status).toBe(204);
  const list = await request(app).get(charactersPath(keep)).set('Authorization', sam.auth);
  expect(list.body).toEqual([]);
});

test('non-members cannot access characters and cross-campaign requests return 404', async () => {
  const { sam, keep } = await tableWithTwoPlayers();
  const { body: created } = await createCharacter(sam, keep, thorne);
  const outsider = await signUp('outsider');
  expect((await request(app).get(charactersPath(keep)).set('Authorization', outsider.auth)).status).toBe(403);
  expect((await createCharacter(outsider, keep, { name: 'Spy' })).status).toBe(403);

  const other = await startCampaign(sam, 'Other Table');
  expect((await request(app).get(`${charactersPath(other)}/${created.id}`).set('Authorization', sam.auth)).status).toBe(404);
  expect((await editCharacter(sam, other, created, { level: 20 })).status).toBe(404);
});

test('invalid character fields or unknown fields return 400', async () => {
  const { sam, keep } = await tableWithTwoPlayers();
  const { body: created } = await createCharacter(sam, keep, thorne);

  expect((await createCharacter(sam, keep, { name: '   ' })).status).toBe(400);
  expect((await createCharacter(sam, keep, { name: 'Thorne', level: 21 })).status).toBe(400);
  expect((await createCharacter(sam, keep, { name: 'Thorne', abilityScores: { str: 10 } })).status).toBe(400);
  expect((await editCharacter(sam, keep, created, { ownerId: 999 })).status).toBe(400);
  expect((await editCharacter(sam, keep, created, {})).status).toBe(400);
});
