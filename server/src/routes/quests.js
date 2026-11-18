const express = require('express');
const { createQuest, deleteQuest, findQuestById, listQuests, updateQuest } = require('../data/quests');
const { countNpcsInCampaign } = require('../data/npcs');
const { HttpError } = require('../http/errors');
const { readBoolean, readChoice, readFields, readId, readIdList, readOptionalText, readText } = require('../http/input');
const { requireMember, isGm, requireGm } = require('./membership');

const STATUSES = ['OPEN', 'ACTIVE', 'COMPLETED', 'FAILED'];
const MAX_LINKED_NPCS = 50;

const QUEST_FIELDS = new Map([
  ['title', (value) => readText(value, 'Title', 120)],
  ['description', (value) => readOptionalText(value, 'Description', 5000)],
  ['status', (value) => readChoice(value, 'Status', STATUSES)],
  ['reward', (value) => readOptionalText(value, 'Reward', 200)],
  ['isGmOnly', (value) => readBoolean(value, 'isGmOnly')],
  ['npcIds', (value) => readIdList(value, 'npcIds', MAX_LINKED_NPCS)],
]);

const router = express.Router({ mergeParams: true });

async function checkNpcsBelong(req, npcIds) {
  if (npcIds !== undefined && (await countNpcsInCampaign(req.membership.campaign.id, npcIds)) !== npcIds.length) {
    throw new HttpError(400, 'Every linked NPC has to be in this campaign');
  }
}

async function findQuestInCampaign(req) {
  const id = readId(req.params.questId);
  const quest = id === undefined ? undefined : await findQuestById(id);
  if (!quest || quest.campaignId !== req.membership.campaign.id || (quest.isGmOnly && !isGm(req))) {
    throw new HttpError(404, 'Quest not found');
  }
  return quest;
}

router.get('/', requireMember, async (req, res) => {
  res.json(await listQuests(req.membership.campaign.id, { includeGmOnly: isGm(req) }));
});

router.post('/', requireMember, async (req, res) => {
  requireGm(req, 'add quests');
  const fields = readFields(req.body ?? {}, QUEST_FIELDS, 'quest');
  if (fields.title === undefined) {
    throw new HttpError(400, 'Title is required');
  }
  await checkNpcsBelong(req, fields.npcIds);
  res.status(201).json(await createQuest({ campaignId: req.membership.campaign.id, ...fields }));
});

router.get('/:questId', requireMember, async (req, res) => {
  res.json(await findQuestInCampaign(req));
});

router.patch('/:questId', requireMember, async (req, res) => {
  requireGm(req, 'edit quests');
  const quest = await findQuestInCampaign(req);
  const changes = readFields(req.body ?? {}, QUEST_FIELDS, 'quest');
  if (Object.keys(changes).length === 0) {
    throw new HttpError(400, 'Send at least one field to change');
  }
  await checkNpcsBelong(req, changes.npcIds);
  res.json(await updateQuest(quest.id, changes));
});

router.delete('/:questId', requireMember, async (req, res) => {
  requireGm(req, 'delete quests');
  const quest = await findQuestInCampaign(req);
  await deleteQuest(quest.id);
  res.status(204).end();
});

module.exports = router;
