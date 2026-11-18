const express = require('express');
const { addItem, deleteItem, findItemById, listItems, updateItem } = require('../data/inventory');
const { HttpError } = require('../http/errors');
const { readId } = require('../http/input');
const { ITEM, readChanges, readNew } = require('../fields');
const { findCharacterInCampaign, requireOwnerOrGm } = require('./character-access');
const { requireMember } = require('./membership');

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
  const fields = readNew(req.body, ITEM);
  res.status(201).json(await addItem({ characterId: character.id, ...fields }));
});

router.patch('/:itemId', async (req, res) => {
  const character = await findCharacterInCampaign(req);
  requireOwnerOrGm(req, character, 'change its inventory');
  const item = await findItemOnCharacter(req, character);
  const changes = readChanges(req.body, ITEM);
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
