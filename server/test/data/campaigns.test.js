const { useTestDatabase } = require('../helpers/database');
const { query } = require('../../src/db/pool');
const { createUser } = require('../../src/data/users');
const campaigns = require('../../src/data/campaigns');
const { createCharacter } = require('../../src/data/characters');
const { createSessionNote } = require('../../src/data/session-notes');
const { saveDiceRoll } = require('../../src/data/dice-rolls');
const { InviteCodeTakenError } = require('../../src/data/errors');

useTestDatabase();

async function makeUser(name) {
  return createUser({ email: `${name}@example.com`, passwordHash: 'hash', displayName: name });
}

test('two campaigns cannot share an invite code', async () => {
  const gm = await makeUser('mira');
  await campaigns.createCampaign({ name: 'One', inviteCode: 'SAME01', gmUserId: gm.id });
  await expect(campaigns.createCampaign({ name: 'Two', inviteCode: 'SAME01', gmUserId: gm.id })).rejects.toBeInstanceOf(InviteCodeTakenError);
  expect(await campaigns.listCampaignsForUser(gm.id)).toHaveLength(1);
});

test('a campaign has only one GM', async () => {
  const gm = await makeUser('mira');
  const other = await makeUser('sam');
  const campaign = await campaigns.createCampaign({ name: 'Sunken Keep', inviteCode: 'KEEP42', gmUserId: gm.id });
  await expect(query("INSERT INTO memberships (user_id, campaign_id, role) VALUES ($1, $2, 'GM')", [other.id, campaign.id])).rejects.toMatchObject({
    code: '23505',
  });
});

test('deleting a campaign deletes its characters, notes, rolls and memberships', async () => {
  const gm = await makeUser('mira');
  const campaign = await campaigns.createCampaign({ name: 'Sunken Keep', inviteCode: 'KEEP42', gmUserId: gm.id });
  await createCharacter({ campaignId: campaign.id, ownerId: gm.id, name: 'Thorne' });
  await createSessionNote({ campaignId: campaign.id, authorId: gm.id, title: 'Session 1', sessionDate: '2026-10-17' });
  await saveDiceRoll({ campaignId: campaign.id, userId: gm.id, expression: '1d20', results: [7], modifier: 0, total: 7 });
  expect(await campaigns.deleteCampaign(campaign.id)).toBe(true);
  const { rows } = await query(
    'SELECT (SELECT count(*) FROM characters) + (SELECT count(*) FROM session_notes) + (SELECT count(*) FROM dice_rolls) + (SELECT count(*) FROM memberships) AS left_over'
  );
  expect(Number(rows[0].left_over)).toBe(0);
});
