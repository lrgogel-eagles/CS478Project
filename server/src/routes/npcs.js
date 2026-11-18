const express = require('express');
const { createNpc, deleteNpc, findNpcById, listNpcs, updateNpc, viewFor } = require('../data/npcs');
const { HttpError } = require('../http/errors');
const { readFields, readId, readOptionalText, readText } = require('../http/input');
const { requireMember, requireGm } = require('./membership');
const { logActivity } = require('./activity');

const NPC_FIELDS = new Map([
  ['name', (value) => readText(value, 'Name', 80)],
  ['description', (value) => readOptionalText(value, 'Description', 5000)],
  ['location', (value) => readOptionalText(value, 'Location', 120)],
  ['gmNotes', (value) => readOptionalText(value, 'GM notes', 5000)],
]);

const router = express.Router({ mergeParams: true });

async function findNpcInCampaign(req) {
  const id = readId(req.params.npcId);
  const npc = id === undefined ? undefined : await findNpcById(id);
  if (!npc || npc.campaignId !== req.membership.campaign.id) {
    throw new HttpError(404, 'NPC not found');
  }
  return npc;
}

router.get('/', requireMember, async (req, res) => {
  const npcs = await listNpcs(req.membership.campaign.id);
  res.json(npcs.map((npc) => viewFor(npc, req.membership.role)));
});

router.post('/', requireMember, async (req, res) => {
  requireGm(req, 'add NPCs');
  const fields = readFields(req.body ?? {}, NPC_FIELDS, 'NPC');
  if (fields.name === undefined) {
    throw new HttpError(400, 'Name is required');
  }
  const npc = await createNpc({ campaignId: req.membership.campaign.id, ...fields });
  await logActivity(req, 'npc', `New NPC: ${npc.name}`);
  res.status(201).json(npc);
});

router.get('/:npcId', requireMember, async (req, res) => {
  res.json(viewFor(await findNpcInCampaign(req), req.membership.role));
});

router.patch('/:npcId', requireMember, async (req, res) => {
  requireGm(req, 'edit NPCs');
  const npc = await findNpcInCampaign(req);
  const changes = readFields(req.body ?? {}, NPC_FIELDS, 'NPC');
  if (Object.keys(changes).length === 0) {
    throw new HttpError(400, 'Send at least one field to change');
  }
  res.json(await updateNpc(npc.id, changes));
});

router.delete('/:npcId', requireMember, async (req, res) => {
  requireGm(req, 'delete NPCs');
  const npc = await findNpcInCampaign(req);
  await deleteNpc(npc.id);
  res.status(204).end();
});

module.exports = router;
