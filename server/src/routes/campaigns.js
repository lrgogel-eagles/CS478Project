const express = require('express');
const { CAMPAIGN_FILE, fileName, readCampaignFile, toCampaignFile } = require('../backup');
const { importCampaign, loadCampaignContents } = require('../data/backup');
const { createCampaign, findCampaignByInviteCode, listCampaignsForUser, addPlayer, replaceInviteCode } = require('../data/campaigns');
const { recordActivity } = require('../data/activity');
const { withNewInviteCode } = require('../invite-codes');
const { HttpError } = require('../http/errors');
const { readText } = require('../http/input');
const { CAMPAIGN, readNew } = require('../fields');
const { requireMember, requireGm } = require('./membership');
const characters = require('./characters');
const rolls = require('./rolls');
const sessionNotes = require('./session-notes');
const quests = require('./quests');
const npcs = require('./npcs');
const calendar = require('./calendar');
const session = require('./session');
const { announceChanges } = require('./announce');
const { publish } = require('../realtime');

const router = express.Router();

router.use('/:id', announceChanges);

router.get('/', async (req, res) => {
  res.json(await listCampaignsForUser(req.user.id));
});

router.post('/', async (req, res) => {
  const { name, description } = readNew(req.body, CAMPAIGN);
  const campaign = await withNewInviteCode((inviteCode) => createCampaign({ name, description, inviteCode, gmUserId: req.user.id }));
  res.status(201).json({ campaign, role: 'GM' });
});

router.post('/import', async (req, res) => {
  const campaign = readCampaignFile(req.body);
  const created = await withNewInviteCode((inviteCode) => importCampaign({ gmUserId: req.user.id, inviteCode, campaign }));
  await recordActivity({ campaignId: created.id, userId: req.user.id, kind: 'campaign', message: `${req.user.displayName} imported this campaign` });
  res.status(201).json({ campaign: created, role: 'GM' });
});

router.post('/join', async (req, res) => {
  const inviteCode = readText(req.body?.inviteCode, 'Invite code').toUpperCase();
  const campaign = await findCampaignByInviteCode(inviteCode);
  if (!campaign) {
    throw new HttpError(404, 'No campaign has that invite code');
  }
  await addPlayer(campaign.id, req.user.id);
  await recordActivity({ campaignId: campaign.id, userId: req.user.id, kind: 'members', message: `${req.user.displayName} joined the campaign` });
  publish(campaign.id, 'campaign:changed', { campaignId: campaign.id, area: 'members' });
  res.status(201).json({ campaign, role: 'PLAYER' });
});

router.get('/:id', requireMember, (req, res) => {
  res.json(req.membership);
});

router.get('/:id/export', requireMember, async (req, res) => {
  requireGm(req, 'export the campaign');
  const contents = await loadCampaignContents(req.membership.campaign.id);
  res.attachment(fileName(contents.campaign.name, CAMPAIGN_FILE));
  res.json(toCampaignFile(contents));
});

router.post('/:id/invite-code', requireMember, async (req, res) => {
  if (req.membership.role !== 'GM') {
    throw new HttpError(403, 'Only the GM can change the invite code');
  }
  const campaign = await withNewInviteCode((inviteCode) => replaceInviteCode(req.membership.campaign.id, inviteCode));
  if (!campaign) {
    throw new HttpError(404, 'Campaign not found');
  }
  res.json({ campaign });
});

router.use('/:id/characters', characters);
router.use('/:id/notes', sessionNotes);
router.use('/:id/rolls', rolls);
router.use('/:id/quests', quests);
router.use('/:id/npcs', npcs);
router.use('/:id/events', calendar);
router.use('/:id', session);

module.exports = router;
