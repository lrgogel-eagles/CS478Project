const { query } = require('../db/pool');
const { buildInsert, buildUpdate } = require('./columns');

const EDITABLE_COLUMNS = new Map([
  ['name', 'name'],
  ['quantity', 'quantity'],
  ['weight', 'weight'],
]);

function toItem(row) {
  return {
    id: row.id,
    characterId: row.character_id,
    name: row.name,
    quantity: row.quantity,
    weight: Number(row.weight),
    updatedAt: row.updated_at,
  };
}

async function addItem({ characterId, ...fields }) {
  const insert = buildInsert('inventory_items', { character_id: characterId }, fields, EDITABLE_COLUMNS, 'Inventory item');
  const { rows } = await query(insert.text, insert.values);
  return toItem(rows[0]);
}

async function findItemById(id) {
  const { rows } = await query('SELECT * FROM inventory_items WHERE id = $1', [id]);
  return rows.length > 0 ? toItem(rows[0]) : undefined;
}

async function listItems(characterId) {
  const { rows } = await query('SELECT * FROM inventory_items WHERE character_id = $1 ORDER BY name, id', [characterId]);
  return rows.map(toItem);
}

async function updateItem(id, changes) {
  const update = buildUpdate('inventory_items', id, changes, EDITABLE_COLUMNS, 'Inventory item');
  if (update === undefined) {
    return findItemById(id);
  }
  const { rows } = await query(update.text, update.values);
  return rows.length > 0 ? toItem(rows[0]) : undefined;
}

async function deleteItem(id) {
  const { rowCount } = await query('DELETE FROM inventory_items WHERE id = $1', [id]);
  return rowCount > 0;
}

module.exports = { addItem, findItemById, listItems, updateItem, deleteItem };
