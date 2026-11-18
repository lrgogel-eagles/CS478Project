const { query } = require('../db/pool');
const { buildInsert, buildUpdate } = require('./columns');

const EDITABLE_COLUMNS = new Map([
  ['title', 'title'],
  ['description', 'description'],
  ['startsAt', 'starts_at'],
  ['endsAt', 'ends_at'],
  ['isGmOnly', 'is_gm_only'],
]);

function toEvent(row) {
  return {
    id: row.id,
    campaignId: row.campaign_id,
    title: row.title,
    description: row.description,
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    isGmOnly: row.is_gm_only,
    updatedAt: row.updated_at,
  };
}

async function insertEvent(client, { campaignId, ...fields }) {
  const insert = buildInsert('calendar_events', { campaign_id: campaignId }, fields, EDITABLE_COLUMNS, 'Calendar event');
  const { rows } = await client.query(insert.text, insert.values);
  return toEvent(rows[0]);
}

async function createEvent(fields) {
  return insertEvent({ query }, fields);
}

async function findEventById(id) {
  const { rows } = await query('SELECT * FROM calendar_events WHERE id = $1', [id]);
  return rows.length > 0 ? toEvent(rows[0]) : undefined;
}

async function listEvents(campaignId, { includeGmOnly, from }) {
  if (typeof includeGmOnly !== 'boolean') {
    throw new TypeError('listEvents needs includeGmOnly set to true (GM) or false (player).');
  }
  const { rows } = await query(
    `SELECT * FROM calendar_events
     WHERE campaign_id = $1 AND ($2 OR NOT is_gm_only) AND ($3::timestamptz IS NULL OR ends_at >= $3)
     ORDER BY starts_at, id`,
    [campaignId, includeGmOnly, from ?? null]
  );
  return rows.map(toEvent);
}

async function updateEvent(id, changes) {
  const update = buildUpdate('calendar_events', id, changes, EDITABLE_COLUMNS, 'Calendar event');
  if (update === undefined) {
    return findEventById(id);
  }
  const { rows } = await query(update.text, update.values);
  return rows.length > 0 ? toEvent(rows[0]) : undefined;
}

async function deleteEvent(id) {
  const { rowCount } = await query('DELETE FROM calendar_events WHERE id = $1', [id]);
  return rowCount > 0;
}

module.exports = { insertEvent, createEvent, findEventById, listEvents, updateEvent, deleteEvent };
