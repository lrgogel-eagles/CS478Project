const { query, withTransaction } = require('../db/pool');
const { AlreadyMemberError, InviteCodeTakenError, isUniqueViolation } = require('./errors');

function toCampaign(row) {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    gameSystem: row.game_system,
    inviteCode: row.invite_code,
    sessionStatus: row.session_status,
    sessionNumber: row.session_number,
    createdAt: row.created_at,
  };
}

async function insertCampaign(client, { name, description = '', gameSystem = '', inviteCode, gmUserId, sessionNumber = 0 }) {
  let rows;
  try {
    ({ rows } = await client.query(
      'INSERT INTO campaigns (name, description, game_system, invite_code, session_number) VALUES ($1, $2, $3, $4, $5) RETURNING *',
      [name.trim(), description.trim(), gameSystem.trim(), inviteCode, sessionNumber]
    ));
  } catch (err) {
    if (isUniqueViolation(err, 'campaigns_invite_code_key')) {
      throw new InviteCodeTakenError(inviteCode, { cause: err });
    }
    throw err;
  }
  const campaign = toCampaign(rows[0]);
  await client.query("INSERT INTO memberships (user_id, campaign_id, role) VALUES ($1, $2, 'GM')", [gmUserId, campaign.id]);
  return campaign;
}

async function createCampaign(fields) {
  return withTransaction((client) => insertCampaign(client, fields));
}

async function findCampaignById(id) {
  const { rows } = await query('SELECT * FROM campaigns WHERE id = $1', [id]);
  return rows.length > 0 ? toCampaign(rows[0]) : undefined;
}

async function findCampaignByInviteCode(inviteCode) {
  const { rows } = await query('SELECT * FROM campaigns WHERE invite_code = $1', [inviteCode.trim()]);
  return rows.length > 0 ? toCampaign(rows[0]) : undefined;
}

async function listCampaignsForUser(userId) {
  const { rows } = await query(
    `SELECT c.*, m.role FROM campaigns c
     JOIN memberships m ON m.campaign_id = c.id
     WHERE m.user_id = $1
     ORDER BY c.name, c.id`,
    [userId]
  );
  return rows.map((row) => ({ ...toCampaign(row), role: row.role }));
}

async function addPlayer(campaignId, userId) {
  try {
    const { rows } = await query("INSERT INTO memberships (user_id, campaign_id, role) VALUES ($1, $2, 'PLAYER') RETURNING *", [userId, campaignId]);
    return { userId: rows[0].user_id, campaignId: rows[0].campaign_id, role: rows[0].role, joinedAt: rows[0].joined_at };
  } catch (err) {
    if (isUniqueViolation(err, 'memberships_pkey')) {
      throw new AlreadyMemberError(userId, campaignId, { cause: err });
    }
    throw err;
  }
}

async function findRole(campaignId, userId) {
  const { rows } = await query('SELECT role FROM memberships WHERE campaign_id = $1 AND user_id = $2', [campaignId, userId]);
  return rows.length > 0 ? rows[0].role : undefined;
}

async function listMembers(campaignId) {
  const { rows } = await query(
    `SELECT u.id, u.display_name, m.role, m.is_ready, m.joined_at FROM memberships m
     JOIN users u ON u.id = m.user_id
     WHERE m.campaign_id = $1
     ORDER BY m.role, m.joined_at`,
    [campaignId]
  );
  return rows.map((row) => ({ userId: row.id, displayName: row.display_name, role: row.role, isReady: row.is_ready, joinedAt: row.joined_at }));
}

async function setReady(campaignId, userId, isReady) {
  const { rowCount } = await query("UPDATE memberships SET is_ready = $3 WHERE campaign_id = $1 AND user_id = $2 AND role = 'PLAYER'", [
    campaignId,
    userId,
    isReady,
  ]);
  return rowCount > 0;
}

async function changeSessionStatus(campaignId, status) {
  return withTransaction(async (client) => {
    const { rows } = await client.query('SELECT session_status FROM campaigns WHERE id = $1 FOR UPDATE', [campaignId]);
    if (rows.length === 0) {
      return { campaign: undefined };
    }
    const current = rows[0].session_status;
    if (status === 'ACTIVE' && current !== 'ACTIVE') {
      const waiting = await client.query(
        `SELECT u.display_name FROM memberships m JOIN users u ON u.id = m.user_id
         WHERE m.campaign_id = $1 AND m.role = 'PLAYER' AND NOT m.is_ready
         ORDER BY m.joined_at`,
        [campaignId]
      );
      if (waiting.rows.length > 0) {
        return { notReady: waiting.rows.map((row) => row.display_name) };
      }
      await client.query('UPDATE campaigns SET session_number = session_number + 1 WHERE id = $1', [campaignId]);
    }
    if (status !== 'ACTIVE' && current === 'ACTIVE') {
      await client.query('UPDATE memberships SET is_ready = false WHERE campaign_id = $1', [campaignId]);
    }
    const updated = await client.query('UPDATE campaigns SET session_status = $2 WHERE id = $1 RETURNING *', [campaignId, status]);
    return { campaign: toCampaign(updated.rows[0]), started: status === 'ACTIVE' && current !== 'ACTIVE', ended: status !== 'ACTIVE' && current === 'ACTIVE' };
  });
}

async function removePlayer(campaignId, userId) {
  const { rowCount } = await query("DELETE FROM memberships WHERE campaign_id = $1 AND user_id = $2 AND role = 'PLAYER'", [campaignId, userId]);
  return rowCount > 0;
}

async function replaceInviteCode(campaignId, inviteCode) {
  try {
    const { rows } = await query('UPDATE campaigns SET invite_code = $2 WHERE id = $1 RETURNING *', [campaignId, inviteCode]);
    return rows.length > 0 ? toCampaign(rows[0]) : undefined;
  } catch (err) {
    if (isUniqueViolation(err, 'campaigns_invite_code_key')) {
      throw new InviteCodeTakenError(inviteCode, { cause: err });
    }
    throw err;
  }
}

async function deleteCampaign(campaignId) {
  const { rowCount } = await query('DELETE FROM campaigns WHERE id = $1', [campaignId]);
  return rowCount > 0;
}

module.exports = {
  insertCampaign,
  createCampaign,
  findCampaignById,
  findCampaignByInviteCode,
  listCampaignsForUser,
  addPlayer,
  findRole,
  listMembers,
  setReady,
  changeSessionStatus,
  removePlayer,
  replaceInviteCode,
  deleteCampaign,
};
