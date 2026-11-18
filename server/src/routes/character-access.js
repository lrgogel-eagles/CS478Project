const { findCharacterById } = require('../data/characters');
const { HttpError } = require('../http/errors');
const { readId } = require('../http/input');

async function findCharacterInCampaign(req) {
  const id = readId(req.params.characterId);
  const character = id === undefined ? undefined : await findCharacterById(id);
  if (!character || character.campaignId !== req.membership.campaign.id) {
    throw new HttpError(404, 'Character not found');
  }
  return character;
}

function requireOwnerOrGm(req, character, action) {
  if (character.ownerId !== req.user.id && req.membership.role !== 'GM') {
    throw new HttpError(403, `Only the character's owner or the GM can ${action}`);
  }
}

module.exports = { findCharacterInCampaign, requireOwnerOrGm };
