const { readId } = require('../http/input');
const { publish } = require('../realtime');

const READ_ONLY = new Set(['GET', 'HEAD', 'OPTIONS']);

function areaOf(path) {
  return path.split('/')[1] || 'campaign';
}

function announceChanges(req, res, next) {
  const campaignId = readId(req.params.id);
  if (campaignId !== undefined && !READ_ONLY.has(req.method)) {
    const area = areaOf(req.path);
    res.on('finish', () => {
      if (res.statusCode < 400) {
        publish(campaignId, 'campaign:changed', { campaignId, area });
      }
    });
  }
  next();
}

module.exports = { announceChanges };
