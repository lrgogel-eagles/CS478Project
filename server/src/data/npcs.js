const { query } = require('../db/pool');
const { buildInsert, buildUpdate } = require('./columns');

const EDITABLE_COLUMNS = new Map([
  ['name', 'name'],
  ['description', 'description'],
  ['location', 'location'],
  ['gmNotes', 'gm_notes'],
]);

function toNpc(row) {
  return {
    id: row.id,
    campaignId: row.campaign_id,
    name: row.name,
    description: row.description,
    location: row.location,
    gmNotes: row.gm_notes,
    updatedAt: row.updated_at,
  };
}

function viewFor(npc, role) {
  if (role === 'GM') {
    return npc;
  }
  const { gmNotes, ...shared } = npc;
  return shared;
}

async function insertNpc(client, { campaignId, ...fields }) {
  const insert = buildInsert('npcs', { campaign_id: campaignId }, fields, EDITABLE_COLUMNS, 'NPC');
  const { rows } = await client.query(insert.text, insert.values);
  return toNpc(rows[0]);
}

async function createNpc(fields) {
  return insertNpc({ query }, fields);
}

async function findNpcById(id) {
  const { rows } = await query('SELECT * FROM npcs WHERE id = $1', [id]);
  return rows.length > 0 ? toNpc(rows[0]) : undefined;
}

async function listNpcs(campaignId) {
  const { rows } = await query('SELECT * FROM npcs WHERE campaign_id = $1 ORDER BY name, id', [campaignId]);
  return rows.map(toNpc);
}

async function countNpcsInCampaign(campaignId, ids) {
  const { rows } = await query('SELECT count(*)::int AS found FROM npcs WHERE campaign_id = $1 AND id = ANY($2::int[])', [campaignId, ids]);
  return rows[0].found;
}

async function updateNpc(id, changes) {
  const update = buildUpdate('npcs', id, changes, EDITABLE_COLUMNS, 'NPC');
  if (update === undefined) {
    return findNpcById(id);
  }
  const { rows } = await query(update.text, update.values);
  return rows.length > 0 ? toNpc(rows[0]) : undefined;
}

async function deleteNpc(id) {
  const { rowCount } = await query('DELETE FROM npcs WHERE id = $1', [id]);
  return rowCount > 0;
}

module.exports = { viewFor, insertNpc, createNpc, findNpcById, listNpcs, countNpcsInCampaign, updateNpc, deleteNpc };
