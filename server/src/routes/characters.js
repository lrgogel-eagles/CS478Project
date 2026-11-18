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
const { readChoice, readFields, readOptionalText, readText, readWholeNumber } = require('../http/input');
const { requireMember } = require('./membership');
const { findCharacterInCampaign, requireOwnerOrGm } = require('./character-access');
const { logActivity } = require('./activity');
const inventory = require('./inventory');

const NAME_MAX_LENGTH = 60;
const LABEL_MAX_LENGTH = 40;
const MAX_GOLD = 2147483647;
const ABILITIES = ['str', 'dex', 'con', 'int', 'wis', 'cha'];

function readAbilityScores(value) {
  const isObject = typeof value === 'object' && value !== null && !Array.isArray(value);
  const keys = isObject ? Object.keys(value) : [];
  if (!isObject || keys.length !== ABILITIES.length || !ABILITIES.every((ability) => keys.includes(ability))) {
    throw new HttpError(400, `Ability scores need exactly ${ABILITIES.join(', ')}`);
  }
  return Object.fromEntries(ABILITIES.map((ability) => [ability, readWholeNumber(value[ability], ability.toUpperCase(), 1, 30)]));
}

const CHARACTER_FIELDS = new Map([
  ['name', (value) => readText(value, 'Name', NAME_MAX_LENGTH)],
  ['race', (value) => readOptionalText(value, 'Race', LABEL_MAX_LENGTH)],
  ['charClass', (value) => readOptionalText(value, 'Class', LABEL_MAX_LENGTH)],
  ['level', (value) => readWholeNumber(value, 'Level', 1, 20)],
  ['hitPoints', (value) => readWholeNumber(value, 'Hit points', -999, 9999)],
  ['abilityScores', readAbilityScores],
  ['gold', (value) => readWholeNumber(value, 'Gold', 0, MAX_GOLD)],
  ['background', (value) => readOptionalText(value, 'Background', 60)],
  ['alignment', (value) => readOptionalText(value, 'Alignment', 30)],
  ['armorClass', (value) => readWholeNumber(value, 'Armor class', 0, 50)],
  ['speed', (value) => readWholeNumber(value, 'Speed', 0, 200)],
  ['maxHitPoints', (value) => readWholeNumber(value, 'Max hit points', 0, MAX_HIT_POINTS)],
  ['tempHitPoints', (value) => readWholeNumber(value, 'Temporary hit points', 0, MAX_HIT_POINTS)],
  ['features', (value) => readOptionalText(value, 'Features', 5000)],
  ['description', (value) => readOptionalText(value, 'Description', 5000)],
]);

const readPortraitBody = express.raw({ type: PORTRAIT_TYPES, limit: MAX_PORTRAIT_BYTES });

const router = express.Router({ mergeParams: true });


router.get('/', requireMember, async (req, res) => {
  res.json(await listCharactersInCampaign(req.membership.campaign.id));
});

router.post('/', requireMember, async (req, res) => {
  const fields = readFields(req.body ?? {}, CHARACTER_FIELDS, 'character');
  if (fields.name === undefined) {
    throw new HttpError(400, 'Name is required');
  }
  const character = await createCharacter({ campaignId: req.membership.campaign.id, ownerId: req.user.id, ...fields });
  await logActivity(req, 'character', `${req.user.displayName} made a character: ${character.name}`);
  res.status(201).json(character);
});

router.get('/:characterId', requireMember, async (req, res) => {
  res.json(await findCharacterInCampaign(req));
});


router.patch('/:characterId', requireMember, async (req, res) => {
  const character = await findCharacterInCampaign(req);
  requireOwnerOrGm(req, character, 'edit it');
  const changes = readFields(req.body ?? {}, CHARACTER_FIELDS, 'character');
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
