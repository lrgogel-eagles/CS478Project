const express = require('express');
const { createNpc, deleteNpc, findNpcById, listNpcs, updateNpc, viewFor } = require('../data/npcs');
const { HttpError } = require('../http/errors');
const { readId } = require('../http/input');
const { NPC, readChanges, readNew } = require('../fields');
const { requireMember, requireGm } = require('./membership');
const { logActivity } = require('./activity');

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
  const fields = readNew(req.body, NPC);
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
  const changes = readChanges(req.body, NPC);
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
