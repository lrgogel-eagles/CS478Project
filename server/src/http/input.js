const { HttpError } = require('./errors');

const NUL = '\u0000';
const MAX_ID = 2147483647;

function checkText(text, label, maxLength) {
  if (text.length > maxLength) {
    throw new HttpError(400, `${label} can't be over ${maxLength} characters`);
  }
  if (text.includes(NUL)) {
    throw new HttpError(400, `${label} has a character that isn't allowed`);
  }
  return text;
}

function readText(value, label, maxLength = Infinity) {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new HttpError(400, `${label} is required`);
  }
  return checkText(value.trim(), label, maxLength);
}

function readOptionalText(value, label, maxLength) {
  if (value === undefined || value === null) {
    return '';
  }
  if (typeof value !== 'string') {
    throw new HttpError(400, `${label} must be text`);
  }
  return checkText(value.trim(), label, maxLength);
}

function readWholeNumber(value, label, min, max) {
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new HttpError(400, `${label} must be a whole number from ${min} to ${max}`);
  }
  return value;
}

function readBoolean(value, label) {
  if (typeof value !== 'boolean') {
    throw new HttpError(400, `${label} must be true or false`);
  }
  return value;
}

function readDate(value, label) {
  const match = typeof value === 'string' ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(value) : null;
  const date = match ? new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))) : undefined;
  if (!date || date.toISOString().slice(0, 10) !== value) {
    throw new HttpError(400, `${label} must be a real date written like 2026-11-06`);
  }
  return value;
}

function readChoice(value, label, choices) {
  if (!choices.includes(value)) {
    throw new HttpError(400, `${label} must be one of ${choices.join(', ')}`);
  }
  return value;
}

function readIdList(value, label, maxLength) {
  if (!Array.isArray(value) || value.length > maxLength || !value.every((id) => Number.isInteger(id) && id >= 1 && id <= MAX_ID)) {
    throw new HttpError(400, `${label} must be a list of up to ${maxLength} ids`);
  }
  return [...new Set(value)];
}

function readDateTime(value, label) {
  const date = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/.test(value) ? new Date(value) : undefined;
  if (!date || Number.isNaN(date.getTime())) {
    throw new HttpError(400, `${label} must be a date and time with a time zone, like 2026-11-20T19:00:00Z`);
  }
  return date.toISOString();
}

function readId(text) {
  if (typeof text !== 'string' || !/^\d+$/.test(text)) {
    return undefined;
  }
  const id = Number(text);
  return id >= 1 && id <= MAX_ID ? id : undefined;
}

function withArticle(noun) {
  return /^(?:[aeiou]|NPC)/i.test(noun) ? `an ${noun}` : `a ${noun}`;
}

function readFields(body, readers, recordName) {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw new HttpError(400, `Send the ${recordName} as a JSON object`);
  }
  const fields = {};
  for (const [key, value] of Object.entries(body)) {
    const read = readers.get(key);
    if (read === undefined) {
      throw new HttpError(400, `${key} isn't ${withArticle(recordName)} field. Use ${[...readers.keys()].join(', ')}`);
    }
    fields[key] = read(value);
  }
  return fields;
}

module.exports = { readText, readOptionalText, readWholeNumber, readBoolean, readDate, readDateTime, readChoice, readIdList, readId, readFields };
