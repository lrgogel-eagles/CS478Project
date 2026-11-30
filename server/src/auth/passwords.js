const crypto = require('node:crypto');
const { promisify } = require('node:util');

const scrypt = promisify(crypto.scrypt);

const SCHEME = 'scrypt';
const SALT_BYTES = 16;
const KEY_BYTES = 64;
const DEFAULT_COST = { N: 16384, r: 8, p: 1 };
const TEST_COST = { N: 1024, r: 8, p: 1 };
const COST_SHAPE = /^N=(\d+),r=(\d+),p=(\d+)$/;

function currentCost() {
  return process.env.NODE_ENV === 'test' ? TEST_COST : DEFAULT_COST;
}

function formatCost(cost) {
  return `N=${cost.N},r=${cost.r},p=${cost.p}`;
}

function readCost(text) {
  const match = COST_SHAPE.exec(text);
  if (!match) {
    return undefined;
  }
  const [N, r, p] = match.slice(1).map(Number);
  return { N, r, p };
}

function splitStoredHash(storedHash) {
  const parts = storedHash.split('$');
  if (parts[0] !== SCHEME) {
    return undefined;
  }
  if (parts.length === 3) {
    return { cost: DEFAULT_COST, saltText: parts[1], keyText: parts[2] };
  }
  if (parts.length === 4) {
    const cost = readCost(parts[1]);
    return cost && { cost, saltText: parts[2], keyText: parts[3] };
  }
  return undefined;
}

async function hashPassword(password) {
  const cost = currentCost();
  const salt = crypto.randomBytes(SALT_BYTES);
  const key = await scrypt(password, salt, KEY_BYTES, cost);
  return [SCHEME, formatCost(cost), salt.toString('base64'), key.toString('base64')].join('$');
}

async function verifyPassword(password, storedHash) {
  const stored = splitStoredHash(storedHash);
  if (!stored) {
    return false;
  }
  const expected = Buffer.from(stored.keyText, 'base64');
  if (expected.length !== KEY_BYTES) {
    return false;
  }
  const actual = await scrypt(password, Buffer.from(stored.saltText, 'base64'), KEY_BYTES, stored.cost);
  return crypto.timingSafeEqual(actual, expected);
}

module.exports = { hashPassword, verifyPassword };
