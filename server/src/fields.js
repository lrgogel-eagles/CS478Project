const { HttpError } = require('./http/errors');
const { readBoolean, readChoice, readDate, readDateTime, readFields, readIdList, readOptionalText, readText, readWholeNumber } = require('./http/input');
const { MAX_HIT_POINTS } = require('./hit-points');

const ABILITIES = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
const MAX_GOLD = 2147483647;
const MAX_WEIGHT = 99999.99;
const QUEST_STATUSES = ['OPEN', 'ACTIVE', 'COMPLETED', 'FAILED'];
const MAX_LINKED_NPCS = 50;

function readAbilityScores(value) {
  const isObject = typeof value === 'object' && value !== null && !Array.isArray(value);
  const keys = isObject ? Object.keys(value) : [];
  if (!isObject || keys.length !== ABILITIES.length || !ABILITIES.every((ability) => keys.includes(ability))) {
    throw new HttpError(400, `Ability scores need exactly ${ABILITIES.join(', ')}`);
  }
  return Object.fromEntries(ABILITIES.map((ability) => [ability, readWholeNumber(value[ability], ability.toUpperCase(), 1, 30)]));
}

function readWeight(value) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > MAX_WEIGHT) {
    throw new HttpError(400, `Weight must be a number from 0 to ${MAX_WEIGHT}`);
  }
  return Math.round(value * 100) / 100;
}

function defineRecord(name, readers, required) {
  return { name, readers: new Map(readers), required };
}

const CAMPAIGN = defineRecord(
  'campaign',
  [
    ['name', (value) => readText(value, 'Campaign name', 80)],
    ['description', (value) => readOptionalText(value, 'Description', 2000)],
    ['gameSystem', (value) => readOptionalText(value, 'Game system', 60)],
  ],
  [['name', 'Campaign name']]
);

const CHARACTER = defineRecord(
  'character',
  [
    ['name', (value) => readText(value, 'Name', 60)],
    ['race', (value) => readOptionalText(value, 'Race', 40)],
    ['charClass', (value) => readOptionalText(value, 'Class', 40)],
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
  ],
  [['name', 'Name']]
);

const ITEM = defineRecord(
  'inventory item',
  [
    ['name', (value) => readText(value, 'Name', 80)],
    ['quantity', (value) => readWholeNumber(value, 'Quantity', 0, 999999)],
    ['weight', readWeight],
  ],
  [['name', 'Name']]
);

const QUEST = defineRecord(
  'quest',
  [
    ['title', (value) => readText(value, 'Title', 120)],
    ['description', (value) => readOptionalText(value, 'Description', 5000)],
    ['status', (value) => readChoice(value, 'Status', QUEST_STATUSES)],
    ['reward', (value) => readOptionalText(value, 'Reward', 200)],
    ['isGmOnly', (value) => readBoolean(value, 'isGmOnly')],
    ['npcIds', (value) => readIdList(value, 'npcIds', MAX_LINKED_NPCS)],
  ],
  [['title', 'Title']]
);

const NPC = defineRecord(
  'NPC',
  [
    ['name', (value) => readText(value, 'Name', 80)],
    ['description', (value) => readOptionalText(value, 'Description', 5000)],
    ['location', (value) => readOptionalText(value, 'Location', 120)],
    ['gmNotes', (value) => readOptionalText(value, 'GM notes', 5000)],
  ],
  [['name', 'Name']]
);

const NOTE = defineRecord(
  'session note',
  [
    ['title', (value) => readText(value, 'Title', 120)],
    ['body', (value) => readOptionalText(value, 'Body', 20000)],
    ['sessionDate', (value) => readDate(value, 'Session date')],
    ['isGmOnly', (value) => readBoolean(value, 'isGmOnly')],
  ],
  [
    ['title', 'Title'],
    ['sessionDate', 'Session date'],
  ]
);

const EVENT = defineRecord(
  'event',
  [
    ['title', (value) => readText(value, 'Title', 120)],
    ['description', (value) => readOptionalText(value, 'Description', 2000)],
    ['startsAt', (value) => readDateTime(value, 'Start')],
    ['endsAt', (value) => readDateTime(value, 'End')],
    ['isGmOnly', (value) => readBoolean(value, 'isGmOnly')],
  ],
  [
    ['title', 'Title'],
    ['startsAt', 'Start'],
    ['endsAt', 'End'],
  ]
);

function readChanges(body, record) {
  return readFields(body ?? {}, record.readers, record.name);
}

function readNew(body, record) {
  const fields = readChanges(body, record);
  for (const [key, label] of record.required) {
    if (fields[key] === undefined) {
      throw new HttpError(400, `${label} is required`);
    }
  }
  return fields;
}

function checkEventTimes(startsAt, endsAt) {
  if (new Date(endsAt) <= new Date(startsAt)) {
    throw new HttpError(400, 'The event has to end after it starts');
  }
}

module.exports = { CAMPAIGN, CHARACTER, ITEM, QUEST, NPC, NOTE, EVENT, readNew, readChanges, checkEventTimes };
