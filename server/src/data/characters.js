const { query, withTransaction } = require('../db/pool');
const { buildInsert, buildUpdate } = require('./columns');

const EDITABLE_COLUMNS = new Map([
  ['name', 'name'],
  ['race', 'race'],
  ['charClass', 'char_class'],
  ['level', 'level'],
  ['hitPoints', 'hit_points'],
  ['abilityScores', 'ability_scores'],
  ['gold', 'gold'],
  ['background', 'background'],
  ['alignment', 'alignment'],
  ['armorClass', 'armor_class'],
  ['speed', 'speed'],
  ['maxHitPoints', 'max_hit_points'],
  ['tempHitPoints', 'temp_hit_points'],
  ['features', 'features'],
  ['description', 'description'],
]);

const SELECT_CHARACTER = `
  SELECT c.*, p.updated_at AS portrait_updated_at
  FROM characters c LEFT JOIN character_portraits p ON p.character_id = c.id`;

function toCharacter(row) {
  return {
    id: row.id,
    campaignId: row.campaign_id,
    ownerId: row.owner_id,
    name: row.name,
    race: row.race,
    charClass: row.char_class,
    level: row.level,
    hitPoints: row.hit_points,
    abilityScores: row.ability_scores,
    gold: row.gold,
    background: row.background,
    alignment: row.alignment,
    armorClass: row.armor_class,
    speed: row.speed,
    maxHitPoints: row.max_hit_points,
    tempHitPoints: row.temp_hit_points,
    features: row.features,
    description: row.description,
    portraitUpdatedAt: row.portrait_updated_at ?? null,
    updatedAt: row.updated_at,
  };
}

async function insertCharacter(client, { campaignId, ownerId, ...fields }) {
  const insert = buildInsert('characters', { campaign_id: campaignId, owner_id: ownerId }, fields, EDITABLE_COLUMNS, 'Character');
  const { rows } = await client.query(insert.text, insert.values);
  return rows[0].id;
}

async function createCharacter(fields) {
  return findCharacterById(await insertCharacter({ query }, fields));
}

async function findCharacterById(id) {
  const { rows } = await query(`${SELECT_CHARACTER} WHERE c.id = $1`, [id]);
  return rows.length > 0 ? toCharacter(rows[0]) : undefined;
}

async function listCharactersInCampaign(campaignId) {
  const { rows } = await query(`${SELECT_CHARACTER} WHERE c.campaign_id = $1 ORDER BY c.name, c.id`, [campaignId]);
  return rows.map(toCharacter);
}

async function updateCharacter(id, changes) {
  const update = buildUpdate('characters', id, changes, EDITABLE_COLUMNS, 'Character');
  if (update !== undefined) {
    await query(update.text, update.values);
  }
  return findCharacterById(id);
}

async function changeHitPoints(id, applyChange) {
  const found = await withTransaction(async (client) => {
    const { rows } = await client.query('SELECT hit_points, max_hit_points, temp_hit_points FROM characters WHERE id = $1 FOR UPDATE', [id]);
    if (rows.length === 0) {
      return false;
    }
    const next = applyChange({ current: rows[0].hit_points, max: rows[0].max_hit_points, temp: rows[0].temp_hit_points });
    await client.query('UPDATE characters SET hit_points = $2, temp_hit_points = $3, updated_at = now() WHERE id = $1', [id, next.current, next.temp]);
    return true;
  });
  return found ? findCharacterById(id) : undefined;
}

async function findPortrait(characterId) {
  const { rows } = await query('SELECT content_type, image, updated_at FROM character_portraits WHERE character_id = $1', [characterId]);
  return rows.length > 0 ? { contentType: rows[0].content_type, image: rows[0].image, updatedAt: rows[0].updated_at } : undefined;
}

async function savePortrait(characterId, contentType, image, client = { query }) {
  await client.query(
    `INSERT INTO character_portraits (character_id, content_type, image) VALUES ($1, $2, $3)
     ON CONFLICT (character_id) DO UPDATE SET content_type = EXCLUDED.content_type, image = EXCLUDED.image, updated_at = now()`,
    [characterId, contentType, image]
  );
}

async function listPortraitsInCampaign(campaignId) {
  const { rows } = await query(
    `SELECT p.character_id, p.content_type, p.image FROM character_portraits p
     JOIN characters c ON c.id = p.character_id WHERE c.campaign_id = $1`,
    [campaignId]
  );
  return new Map(rows.map((row) => [row.character_id, { contentType: row.content_type, image: row.image }]));
}

async function deletePortrait(characterId) {
  const { rowCount } = await query('DELETE FROM character_portraits WHERE character_id = $1', [characterId]);
  return rowCount > 0;
}

async function deleteCharacter(id) {
  const { rowCount } = await query('DELETE FROM characters WHERE id = $1', [id]);
  return rowCount > 0;
}

module.exports = {
  insertCharacter,
  createCharacter,
  findCharacterById,
  listCharactersInCampaign,
  updateCharacter,
  changeHitPoints,
  deleteCharacter,
  findPortrait,
  savePortrait,
  listPortraitsInCampaign,
  deletePortrait,
};
