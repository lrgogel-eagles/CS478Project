const fs = require('node:fs');
const path = require('node:path');
const request = require('supertest');
const { useTestDatabase } = require('../helpers/database');
const { app, signUp } = require('../helpers/accounts');

useTestDatabase();

const ROOT = path.join(__dirname, '..', '..', '..');

function demoFile(folder, name) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, folder, name), 'utf8'));
}

test('the demo campaign and character import cleanly', async () => {
  const mira = await signUp('mira');
  const campaign = await request(app)
    .post('/api/campaigns/import')
    .set('Authorization', mira.auth)
    .send(demoFile('demo-campaigns', 'The-Shattered-Crown.campaign.json'));
  expect(campaign.status).toBe(201);
  expect(campaign.body.campaign.gameSystem).toBe('Dungeons & Dragons 5e');
  const base = `/api/campaigns/${campaign.body.campaign.id}`;
  const [npcs, quests] = await Promise.all(['npcs', 'quests'].map((area) => request(app).get(`${base}/${area}`).set('Authorization', mira.auth)));
  const thorne = npcs.body.find((npc) => npc.name === 'Archivist Thorne');
  expect(quests.body.find((quest) => quest.title === 'The Missing Archivist').npcIds).toEqual([thorne.id]);
  const character = await request(app)
    .post(`${base}/characters/import`)
    .set('Authorization', mira.auth)
    .send(demoFile('demo-characters', 'Seraphina-Vale.character.json'));
  expect(character.status).toBe(201);
  expect(character.body.name).toBe('Seraphina Vale');
});
