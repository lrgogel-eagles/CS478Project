const express = require('express');
const { addItem, deleteItem, findItemById, listItems, updateItem } = require('../data/inventory');
const { HttpError } = require('../http/errors');
const { readFields, readId, readText, readWholeNumber } = require('../http/input');
const { findCharacterInCampaign, requireOwnerOrGm } = require('./character-access');
const { requireMember } = require('./membership');

const MAX_WEIGHT = 99999.99;

function readWeight(value) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > MAX_WEIGHT) {
    throw new HttpError(400, `Weight must be a number from 0 to ${MAX_WEIGHT}`);
  }
  return Math.round(value * 100) / 100;
}

const ITEM_FIELDS = new Map([
  ['name', (value) => readText(value, 'Name', 80)],
  ['quantity', (value) => readWholeNumber(value, 'Quantity', 0, 999999)],
  ['weight', readWeight],
]);

const router = express.Router({ mergeParams: true });

async function findItemOnCharacter(req, character) {
  const id = readId(req.params.itemId);
  const item = id === undefined ? undefined : await findItemById(id);
  if (!item || item.characterId !== character.id) {
    throw new HttpError(404, 'Item not found');
  }
  return item;
}

router.use(requireMember);

router.get('/', async (req, res) => {
  const character = await findCharacterInCampaign(req);
  res.json(await listItems(character.id));
});

router.post('/', async (req, res) => {
  const character = await findCharacterInCampaign(req);
  requireOwnerOrGm(req, character, 'change its inventory');
  const fields = readFields(req.body ?? {}, ITEM_FIELDS, 'inventory item');
  if (fields.name === undefined) {
    throw new HttpError(400, 'Name is required');
  }
  res.status(201).json(await addItem({ characterId: character.id, ...fields }));
});

router.patch('/:itemId', async (req, res) => {
  const character = await findCharacterInCampaign(req);
  requireOwnerOrGm(req, character, 'change its inventory');
  const item = await findItemOnCharacter(req, character);
  const changes = readFields(req.body ?? {}, ITEM_FIELDS, 'inventory item');
  if (Object.keys(changes).length === 0) {
    throw new HttpError(400, 'Send at least one field to change');
  }
  res.json(await updateItem(item.id, changes));
});

router.delete('/:itemId', async (req, res) => {
  const character = await findCharacterInCampaign(req);
  requireOwnerOrGm(req, character, 'change its inventory');
  const item = await findItemOnCharacter(req, character);
  await deleteItem(item.id);
  res.status(204).end();
});

module.exports = router;
