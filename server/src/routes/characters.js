const express = require('express');
const {
  changeHitPoints,
  createCharacter,
  deleteCharacter,
  deletePortrait,
  findPortrait,
  listCharactersInCampaign,
  savePortrait,
  updateCharacter,
} = require('../data/characters');
const { HP_ACTIONS, MAX_HIT_POINTS, applyHitPointAction } = require('../hit-points');
const { MAX_PORTRAIT_BYTES, PORTRAIT_TYPES, detectImageType } = require('../portraits');
const { HttpError } = require('../http/errors');
const { readChoice, readWholeNumber } = require('../http/input');
const { CHARACTER, readChanges, readNew } = require('../fields');
const { CHARACTER_FILE, fileName, readCharacterFile, toCharacterFile } = require('../backup');
const { importCharacter } = require('../data/backup');
const { listItems } = require('../data/inventory');
const { requireMember } = require('./membership');
const { findCharacterInCampaign, requireOwnerOrGm } = require('./character-access');
const { logActivity } = require('./activity');
const inventory = require('./inventory');

const readPortraitBody = express.raw({ type: PORTRAIT_TYPES, limit: MAX_PORTRAIT_BYTES });

const router = express.Router({ mergeParams: true });

router.get('/', requireMember, async (req, res) => {
  res.json(await listCharactersInCampaign(req.membership.campaign.id));
});

router.post('/', requireMember, async (req, res) => {
  const fields = readNew(req.body, CHARACTER);
  const character = await createCharacter({ campaignId: req.membership.campaign.id, ownerId: req.user.id, ...fields });
  await logActivity(req, 'character', `${req.user.displayName} made a character: ${character.name}`);
  res.status(201).json(character);
});

router.post('/import', requireMember, async (req, res) => {
  const character = await importCharacter({ campaignId: req.membership.campaign.id, ownerId: req.user.id, character: readCharacterFile(req.body) });
  await logActivity(req, 'character', `${req.user.displayName} imported a character: ${character.name}`);
  res.status(201).json(character);
});

router.get('/:characterId/export', requireMember, async (req, res) => {
  const character = await findCharacterInCampaign(req);
  const [items, portrait] = await Promise.all([listItems(character.id), findPortrait(character.id)]);
  res.attachment(fileName(character.name, CHARACTER_FILE));
  res.json(toCharacterFile(character, items, portrait));
});

router.get('/:characterId', requireMember, async (req, res) => {
  res.json(await findCharacterInCampaign(req));
});

router.patch('/:characterId', requireMember, async (req, res) => {
  const character = await findCharacterInCampaign(req);
  requireOwnerOrGm(req, character, 'edit it');
  const changes = readChanges(req.body, CHARACTER);
  if (Object.keys(changes).length === 0) {
    throw new HttpError(400, 'Send at least one field to change');
  }
  const updated = await updateCharacter(character.id, changes);
  if (!updated) {
    throw new HttpError(404, 'Character not found');
  }
  res.json(updated);
});

router.post('/:characterId/hit-points', requireMember, async (req, res) => {
  const character = await findCharacterInCampaign(req);
  requireOwnerOrGm(req, character, 'change its hit points');
  const action = readChoice(req.body?.action, 'Action', HP_ACTIONS);
  const amount = readWholeNumber(req.body?.amount, 'Amount', 0, MAX_HIT_POINTS);
  const updated = await changeHitPoints(character.id, (hp) => applyHitPointAction(hp, action, amount));
  if (!updated) {
    throw new HttpError(404, 'Character not found');
  }
  const hp = updated.maxHitPoints > 0 ? `${updated.hitPoints}/${updated.maxHitPoints}` : `${updated.hitPoints}`;
  const what = { damage: `took ${amount} damage`, heal: `healed ${amount}`, temp: `has ${amount} temporary HP`, set: `was set to ${amount} HP` }[action];
  await logActivity(req, 'hp', `${updated.name} ${what} (${hp} HP)`);
  res.json(updated);
});

router.get('/:characterId/portrait', requireMember, async (req, res) => {
  const character = await findCharacterInCampaign(req);
  const portrait = await findPortrait(character.id);
  if (!portrait) {
    throw new HttpError(404, 'This character has no portrait');
  }
  res.set('Cache-Control', 'private, max-age=0, must-revalidate');
  res.type(portrait.contentType).send(portrait.image);
});

router.put('/:characterId/portrait', requireMember, readPortraitBody, async (req, res) => {
  const character = await findCharacterInCampaign(req);
  requireOwnerOrGm(req, character, 'change its portrait');
  const bytes = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
  const contentType = detectImageType(bytes);
  if (!contentType) {
    throw new HttpError(400, 'Upload a PNG, JPEG or WebP image under 1 MB');
  }
  await savePortrait(character.id, contentType, bytes);
  res.json(await findCharacterInCampaign(req));
});

router.delete('/:characterId/portrait', requireMember, async (req, res) => {
  const character = await findCharacterInCampaign(req);
  requireOwnerOrGm(req, character, 'change its portrait');
  await deletePortrait(character.id);
  res.status(204).end();
});

router.delete('/:characterId', requireMember, async (req, res) => {
  const character = await findCharacterInCampaign(req);
  requireOwnerOrGm(req, character, 'delete it');
  await deleteCharacter(character.id);
  res.status(204).end();
});

router.use('/:characterId/items', inventory);

module.exports = router;
