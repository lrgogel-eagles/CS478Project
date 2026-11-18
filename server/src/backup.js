const { HttpError } = require('./http/errors');
const { readWholeNumber } = require('./http/input');
const { CAMPAIGN, CHARACTER, ITEM, QUEST, NPC, NOTE, EVENT, readNew, checkEventTimes } = require('./fields');
const { MAX_PORTRAIT_BYTES, detectImageType } = require('./portraits');

const FILE_VERSION = 1;
const CHARACTER_FILE = { format: 'campaign-keeper-character', label: 'character', uploadLimit: '2mb' };
const CAMPAIGN_FILE = { format: 'campaign-keeper-campaign', label: 'campaign', uploadLimit: '25mb' };
const MAX_ENTRIES = { characters: 100, items: 500, npcs: 500, quests: 500, notes: 500, events: 500 };
const BASE64 = /^[A-Za-z0-9+/]*={0,2}$/;

function isObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function pick(record, keys) {
  return Object.fromEntries(keys.map((key) => [key, record[key]]));
}

function keysOf(record, ...left) {
  return [...record.readers.keys()].filter((key) => !left.includes(key));
}

function wrap(file, body) {
  return { format: file.format, version: FILE_VERSION, exportedAt: new Date().toISOString(), [file.label]: body };
}

function toCharacterEntry(character, items, portrait) {
  return {
    ...pick(character, keysOf(CHARACTER)),
    items: items.map((item) => pick(item, keysOf(ITEM))),
    portrait: portrait ? { contentType: portrait.contentType, data: portrait.image.toString('base64') } : null,
  };
}

function toCharacterFile(character, items, portrait) {
  return wrap(CHARACTER_FILE, toCharacterEntry(character, items, portrait));
}

function toCampaignFile({ campaign, characters, itemsByCharacter, portraits, npcs, quests, notes, events }) {
  return wrap(CAMPAIGN_FILE, {
    ...pick(campaign, keysOf(CAMPAIGN)),
    sessionNumber: campaign.sessionNumber,
    characters: characters.map((character) => toCharacterEntry(character, itemsByCharacter.get(character.id) ?? [], portraits.get(character.id))),
    npcs: npcs.map((npc) => ({ id: npc.id, ...pick(npc, keysOf(NPC)) })),
    quests: quests.map((quest) => pick(quest, keysOf(QUEST))),
    notes: notes.map((note) => pick(note, keysOf(NOTE))),
    events: events.map((event) => pick(event, keysOf(EVENT))),
  });
}

function fileName(name, file) {
  const slug = name.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || file.label;
  return `${slug}.${file.label}.json`;
}

function within(label, read) {
  try {
    return read();
  } catch (err) {
    if (err instanceof HttpError) {
      throw new HttpError(err.status, `${label}: ${err.message}`);
    }
    throw err;
  }
}

function readEntries(value, label, max, readEntry) {
  if (value === undefined) {
    return [];
  }
  if (!Array.isArray(value) || value.length > max) {
    throw new HttpError(400, `${label} has to be a list of up to ${max}`);
  }
  return value.map((entry, index) => within(`${label} ${index + 1}`, () => readEntry(entry)));
}

function readObject(value, label) {
  if (!isObject(value)) {
    throw new HttpError(400, `Send the ${label} as a JSON object`);
  }
  return value;
}

function unwrap(body, file) {
  if (!isObject(body) || body.format !== file.format || body.version !== FILE_VERSION) {
    throw new HttpError(400, `That isn't a Campaign Keeper ${file.label} file`);
  }
  return readObject(body[file.label], file.label);
}

function readPortrait(value) {
  if (value === undefined || value === null) {
    return undefined;
  }
  const data = isObject(value) && typeof value.data === 'string' && BASE64.test(value.data) ? value.data : '';
  const image = Buffer.from(data, 'base64');
  const contentType = image.length <= MAX_PORTRAIT_BYTES ? detectImageType(image) : undefined;
  if (!contentType) {
    throw new HttpError(400, 'The portrait has to be a PNG, JPEG or WebP image under 1 MB');
  }
  return { contentType, image };
}

function readCharacterEntry(value) {
  const { items, portrait, ...sheet } = readObject(value, 'character');
  return {
    fields: readNew(sheet, CHARACTER),
    items: readEntries(items, 'Item', MAX_ENTRIES.items, (item) => readNew(item, ITEM)),
    portrait: readPortrait(portrait),
  };
}

function readCharacterFile(body) {
  return readCharacterEntry(unwrap(body, CHARACTER_FILE));
}

function readNpcEntry(value) {
  const { id, ...fields } = readObject(value, 'NPC');
  if (id !== undefined && !Number.isInteger(id)) {
    throw new HttpError(400, 'id has to be a whole number');
  }
  return { ref: id, fields: readNew(fields, NPC) };
}

function readQuestEntry(value, npcRefs) {
  const { npcIds = [], ...fields } = readNew(value, QUEST);
  if (!npcIds.every((ref) => npcRefs.has(ref))) {
    throw new HttpError(400, 'Every linked NPC has to be in the file');
  }
  return { fields, npcRefs: npcIds };
}

function readEventEntry(value) {
  const event = readNew(value, EVENT);
  checkEventTimes(event.startsAt, event.endsAt);
  return event;
}

function readCampaignFile(body) {
  const { characters, npcs, quests, notes, events, sessionNumber = 0, ...details } = unwrap(body, CAMPAIGN_FILE);
  const npcEntries = readEntries(npcs, 'NPC', MAX_ENTRIES.npcs, readNpcEntry);
  const npcRefs = new Set();
  for (const { ref } of npcEntries) {
    if (ref !== undefined && npcRefs.has(ref)) {
      throw new HttpError(400, `Two NPCs share the id ${ref}`);
    }
    npcRefs.add(ref);
  }
  return {
    details: readNew(details, CAMPAIGN),
    sessionNumber: readWholeNumber(sessionNumber, 'Session number', 0, 9999),
    characters: readEntries(characters, 'Character', MAX_ENTRIES.characters, readCharacterEntry),
    npcs: npcEntries,
    quests: readEntries(quests, 'Quest', MAX_ENTRIES.quests, (quest) => readQuestEntry(quest, npcRefs)),
    notes: readEntries(notes, 'Session note', MAX_ENTRIES.notes, (note) => readNew(note, NOTE)),
    events: readEntries(events, 'Event', MAX_ENTRIES.events, readEventEntry),
  };
}

module.exports = {
  CHARACTER_FILE,
  CAMPAIGN_FILE,
  fileName,
  toCharacterFile,
  toCampaignFile,
  readCharacterFile,
  readCampaignFile,
};
