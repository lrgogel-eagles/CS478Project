const { query } = require('../db/pool');

const MAX_MESSAGE_LENGTH = 300;

function toActivity(row) {
  return {
    id: row.id,
    campaignId: row.campaign_id,
    userId: row.user_id,
    displayName: row.display_name,
    kind: row.kind,
    message: row.message,
    isGmOnly: row.is_gm_only,
    createdAt: row.created_at,
  };
}

async function recordActivity({ campaignId, userId, kind, message, isGmOnly = false }) {
  const text = message.length > MAX_MESSAGE_LENGTH ? `${message.slice(0, MAX_MESSAGE_LENGTH - 1)}…` : message;
  const { rows } = await query(
    `WITH saved AS (
       INSERT INTO activity (campaign_id, user_id, kind, message, is_gm_only) VALUES ($1, $2, $3, $4, $5) RETURNING *
     )
     SELECT saved.*, u.display_name FROM saved LEFT JOIN users u ON u.id = saved.user_id`,
    [campaignId, userId, kind, text, isGmOnly]
  );
  return toActivity(rows[0]);
}

async function listActivity(campaignId, { includeGmOnly, limit }) {
  if (typeof includeGmOnly !== 'boolean') {
    throw new TypeError('listActivity needs includeGmOnly set to true (GM) or false (player).');
  }
  const { rows } = await query(
    `SELECT a.*, u.display_name FROM activity a LEFT JOIN users u ON u.id = a.user_id
     WHERE a.campaign_id = $1 AND ($2 OR NOT a.is_gm_only)
     ORDER BY a.created_at DESC, a.id DESC
     LIMIT $3`,
    [campaignId, includeGmOnly, limit]
  );
  return rows.map(toActivity);
}

module.exports = { recordActivity, listActivity };
