const express = require('express');
const { changeSessionStatus, listMembers, removePlayer, setReady } = require('../data/campaigns');
const { listActivity } = require('../data/activity');
const { HttpError } = require('../http/errors');
const { readBoolean, readChoice, readId } = require('../http/input');
const { requireMember, isGm, requireGm } = require('./membership');
const { logActivity } = require('./activity');
const { dropFromCampaign } = require('../realtime');

const SESSION_STATUSES = ['LOBBY', 'ACTIVE', 'ENDED'];
const DEFAULT_ACTIVITY = 50;
const MAX_ACTIVITY = 200;

const router = express.Router({ mergeParams: true });

function readActivityLimit(value) {
  if (value === undefined) {
    return DEFAULT_ACTIVITY;
  }
  const limit = typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : NaN;
  if (!(limit >= 1 && limit <= MAX_ACTIVITY)) {
    throw new HttpError(400, `Limit must be a whole number from 1 to ${MAX_ACTIVITY}`);
  }
  return limit;
}

router.get('/members', requireMember, async (req, res) => {
  res.json(await listMembers(req.membership.campaign.id));
});

router.delete('/members/:userId', requireMember, async (req, res) => {
  requireGm(req, 'remove players');
  const userId = readId(req.params.userId);
  const members = await listMembers(req.membership.campaign.id);
  const target = members.find((member) => member.userId === userId);
  if (!target) {
    throw new HttpError(404, 'That person is not in this campaign');
  }
  if (target.role === 'GM') {
    throw new HttpError(400, "The GM can't be removed from their own campaign");
  }
  await removePlayer(req.membership.campaign.id, target.userId);
  await dropFromCampaign(req.membership.campaign.id, target.userId);
  await logActivity(req, 'members', `${req.user.displayName} removed ${target.displayName} from the campaign`);
  res.status(204).end();
});

router.put('/ready', requireMember, async (req, res) => {
  if (isGm(req)) {
    throw new HttpError(400, 'Only players mark themselves ready');
  }
  if (req.membership.campaign.sessionStatus === 'ACTIVE') {
    throw new HttpError(409, 'The session has already started');
  }
  const ready = readBoolean(req.body?.ready, 'ready');
  await setReady(req.membership.campaign.id, req.user.id, ready);
  await logActivity(req, 'ready', `${req.user.displayName} is ${ready ? 'ready' : 'not ready yet'}`);
  res.json({ isReady: ready });
});

router.put('/session', requireMember, async (req, res) => {
  requireGm(req, 'start or end sessions');
  const status = readChoice(req.body?.status, 'Status', SESSION_STATUSES);
  const result = await changeSessionStatus(req.membership.campaign.id, status);
  if (result.notReady) {
    throw new HttpError(409, `Waiting on ${result.notReady.join(', ')} to be ready`);
  }
  if (!result.campaign) {
    throw new HttpError(404, 'Campaign not found');
  }
  if (result.started) {
    await logActivity(req, 'session', `${req.user.displayName} started session ${result.campaign.sessionNumber}`);
  }
  if (result.ended) {
    await logActivity(req, 'session', `${req.user.displayName} ended session ${result.campaign.sessionNumber}`);
  }
  res.json({ campaign: result.campaign });
});

router.get('/activity', requireMember, async (req, res) => {
  res.json(await listActivity(req.membership.campaign.id, { includeGmOnly: isGm(req), limit: readActivityLimit(req.query.limit) }));
});

module.exports = router;
