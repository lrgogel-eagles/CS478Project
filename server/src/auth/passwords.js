const crypto = require('node:crypto');
const { promisify } = require('node:util');

const scrypt = promisify(crypto.scrypt);

const SCHEME = 'scrypt';
const SALT_BYTES = 16;
const KEY_BYTES = 64;
const DEFAULT_COST = { N: 16384, r: 8, p: 1 };
const TEST_COST = { N: 1024, r: 8, p: 1 };
const COST_SHAPE = /^N=(\d+),r=(\d+),p=(\d+)$/;
const MIN_COST_N = 1024;
const MAX_COST_N = 2 ** 17;
const SCRYPT_MEMORY_FACTOR = 256;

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
  const isPowerOfTwo = Number.isInteger(Math.log2(N));
  if (!isPowerOfTwo || N < MIN_COST_N || N > MAX_COST_N || r !== DEFAULT_COST.r || p !== DEFAULT_COST.p) {
    return undefined;
  }
  return { N, r, p };
}

function deriveKey(password, salt, cost) {
  return scrypt(password, salt, KEY_BYTES, { ...cost, maxmem: SCRYPT_MEMORY_FACTOR * cost.N * cost.r });
}

async function deriveStoredKey(password, salt, cost) {
  try {
    return await deriveKey(password, salt, cost);
  } catch (error) {
    if (error instanceof RangeError || error instanceof TypeError) {
      return undefined;
    }
    throw error;
  }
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
  const key = await deriveKey(password, salt, cost);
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
  const actual = await deriveStoredKey(password, Buffer.from(stored.saltText, 'base64'), stored.cost);
  return actual !== undefined && crypto.timingSafeEqual(actual, expected);
}

module.exports = { hashPassword, verifyPassword };
