const fs = require('node:fs');
const path = require('node:path');
const request = require('supertest');
const { useTestDatabase } = require('../helpers/database');
const { app, signUp } = require('../helpers/accounts');

useTestDatabase();

const SAMPLES = path.join(__dirname, '..', '..', '..', 'docs', 'samples');

function sample(name) {
  return JSON.parse(fs.readFileSync(path.join(SAMPLES, name), 'utf8'));
}

test('the sample campaign and character import cleanly', async () => {
  const mira = await signUp('mira');
  const campaign = await request(app).post('/api/campaigns/import').set('Authorization', mira.auth).send(sample('The-Shattered-Crown.campaign.json'));
  expect(campaign.status).toBe(201);
  const character = await request(app)
    .post(`/api/campaigns/${campaign.body.campaign.id}/characters/import`)
    .set('Authorization', mira.auth)
    .send(sample('Seraphina-Vale.character.json'));
  expect(character.status).toBe(201);
  expect(character.body.name).toBe('Seraphina Vale');
});
