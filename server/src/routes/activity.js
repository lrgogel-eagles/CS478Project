const { recordActivity } = require('../data/activity');

function logActivity(req, kind, message, { gmOnly = false } = {}) {
  return recordActivity({ campaignId: req.membership.campaign.id, userId: req.user.id, kind, message, isGmOnly: gmOnly });
}

module.exports = { logActivity };
