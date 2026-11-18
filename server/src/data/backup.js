const { withTransaction } = require('../db/pool');
const { findCampaignById, insertCampaign } = require('./campaigns');
const { findCharacterById, insertCharacter, listCharactersInCampaign, listPortraitsInCampaign, savePortrait } = require('./characters');
const { insertItem, listItemsInCampaign } = require('./inventory');
const { insertNpc, listNpcs } = require('./npcs');
const { insertQuest, listQuests } = require('./quests');
const { insertSessionNote, listSessionNotes } = require('./session-notes');
const { insertEvent, listEvents } = require('./calendar-events');

async function insertFullCharacter(client, { campaignId, ownerId, character }) {
  const characterId = await insertCharacter(client, { campaignId, ownerId, ...character.fields });
  for (const item of character.items) {
    await insertItem(client, { characterId, ...item });
  }
  if (character.portrait) {
    await savePortrait(characterId, character.portrait.contentType, character.portrait.image, client);
  }
  return characterId;
}

async function importCharacter({ campaignId, ownerId, character }) {
  const id = await withTransaction((client) => insertFullCharacter(client, { campaignId, ownerId, character }));
  return findCharacterById(id);
}

async function importCampaign({ gmUserId, inviteCode, campaign }) {
  return withTransaction(async (client) => {
    const created = await insertCampaign(client, { ...campaign.details, sessionNumber: campaign.sessionNumber, inviteCode, gmUserId });
    const campaignId = created.id;
    const npcIds = new Map();
    for (const npc of campaign.npcs) {
      const saved = await insertNpc(client, { campaignId, ...npc.fields });
      if (npc.ref !== undefined) {
        npcIds.set(npc.ref, saved.id);
      }
    }
    for (const quest of campaign.quests) {
      await insertQuest(client, { campaignId, ...quest.fields, npcIds: quest.npcRefs.map((ref) => npcIds.get(ref)) });
    }
    for (const note of campaign.notes) {
      await insertSessionNote(client, { campaignId, authorId: gmUserId, ...note });
    }
    for (const event of campaign.events) {
      await insertEvent(client, { campaignId, ...event });
    }
    for (const character of campaign.characters) {
      await insertFullCharacter(client, { campaignId, ownerId: gmUserId, character });
    }
    return created;
  });
}

function groupBy(records, key) {
  const groups = new Map();
  for (const record of records) {
    groups.set(record[key], [...(groups.get(record[key]) ?? []), record]);
  }
  return groups;
}

async function loadCampaignContents(campaignId) {
  const [campaign, characters, items, portraits, npcs, quests, notes, events] = await Promise.all([
    findCampaignById(campaignId),
    listCharactersInCampaign(campaignId),
    listItemsInCampaign(campaignId),
    listPortraitsInCampaign(campaignId),
    listNpcs(campaignId),
    listQuests(campaignId, { includeGmOnly: true }),
    listSessionNotes(campaignId, { includeGmOnly: true }),
    listEvents(campaignId, { includeGmOnly: true }),
  ]);
  return { campaign, characters, itemsByCharacter: groupBy(items, 'characterId'), portraits, npcs, quests, notes, events };
}

module.exports = { importCharacter, importCampaign, loadCampaignContents };
