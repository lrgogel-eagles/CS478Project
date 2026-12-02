const { query, withTransaction } = require('../db/pool');
const { buildInsert, buildUpdate } = require('./columns');

const EDITABLE_COLUMNS = new Map([
  ['title', 'title'],
  ['description', 'description'],
  ['status', 'status'],
  ['reward', 'reward'],
  ['isGmOnly', 'is_gm_only'],
]);

const SELECT_QUEST = `
  SELECT q.*, COALESCE(array_agg(qn.npc_id ORDER BY qn.npc_id) FILTER (WHERE qn.npc_id IS NOT NULL), '{}') AS npc_ids
  FROM quests q LEFT JOIN quest_npcs qn ON qn.quest_id = q.id`;

function toQuest(row) {
  return {
    id: row.id,
    campaignId: row.campaign_id,
    title: row.title,
    description: row.description,
    status: row.status,
    reward: row.reward,
    isGmOnly: row.is_gm_only,
    npcIds: row.npc_ids,
    updatedAt: row.updated_at,
  };
}

async function replaceQuestNpcs(client, questId, npcIds) {
  await client.query('DELETE FROM quest_npcs WHERE quest_id = $1', [questId]);
  if (npcIds.length > 0) {
    await client.query('INSERT INTO quest_npcs (quest_id, npc_id) SELECT $1, unnest($2::int[])', [questId, npcIds]);
  }
}

async function findQuestById(id) {
  const { rows } = await query(`${SELECT_QUEST} WHERE q.id = $1 GROUP BY q.id`, [id]);
  return rows.length > 0 ? toQuest(rows[0]) : undefined;
}

async function insertQuest(client, { campaignId, npcIds = [], ...fields }) {
  const insert = buildInsert('quests', { campaign_id: campaignId }, fields, EDITABLE_COLUMNS, 'Quest');
  const { rows } = await client.query(insert.text, insert.values);
  await replaceQuestNpcs(client, rows[0].id, npcIds);
  return rows[0].id;
}

async function createQuest(fields) {
  return findQuestById(await withTransaction((client) => insertQuest(client, fields)));
}

async function listQuests(campaignId, { includeGmOnly }) {
  if (typeof includeGmOnly !== 'boolean') {
    throw new TypeError('listQuests needs includeGmOnly set to true (GM) or false (player).');
  }
  const { rows } = await query(
    `${SELECT_QUEST}
     WHERE q.campaign_id = $1 AND ($2 OR NOT q.is_gm_only)
     GROUP BY q.id
     ORDER BY array_position(ARRAY['ACTIVE', 'OPEN', 'COMPLETED', 'FAILED']::quest_status[], q.status), q.title, q.id`,
    [campaignId, includeGmOnly]
  );
  return rows.map(toQuest);
}

async function updateQuest(id, { npcIds, ...changes }) {
  await withTransaction(async (client) => {
    const update = buildUpdate('quests', id, changes, EDITABLE_COLUMNS, 'Quest');
    if (update !== undefined) {
      await client.query(update.text, update.values);
    }
    if (npcIds !== undefined) {
      await replaceQuestNpcs(client, id, npcIds);
      await client.query('UPDATE quests SET updated_at = now() WHERE id = $1', [id]);
    }
  });
  return findQuestById(id);
}

async function deleteQuest(id) {
  const { rowCount } = await query('DELETE FROM quests WHERE id = $1', [id]);
  return rowCount > 0;
}

module.exports = { insertQuest, createQuest, findQuestById, listQuests, updateQuest, deleteQuest };
