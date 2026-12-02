const { useTestDatabase } = require('../helpers/database');
const { createUser } = require('../../src/data/users');
const { createCampaign } = require('../../src/data/campaigns');
const notes = require('../../src/data/session-notes');

useTestDatabase();

test('listing notes without specifying includeGmOnly throws a TypeError', async () => {
  const gm = await createUser({ email: 'mira@example.com', passwordHash: 'hash', displayName: 'Mira' });
  const campaign = await createCampaign({ name: 'Sunken Keep', inviteCode: 'KEEP42', gmUserId: gm.id });
  await expect(notes.listSessionNotes(campaign.id, {})).rejects.toBeInstanceOf(TypeError);
});
