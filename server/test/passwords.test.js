const crypto = require('node:crypto');
const { hashPassword, verifyPassword } = require('../src/auth/passwords');

function storedHash(password, cost) {
  const salt = crypto.randomBytes(16);
  const key = crypto.scryptSync(password, salt, 64, cost);
  const parts = cost ? ['scrypt', `N=${cost.N},r=${cost.r},p=${cost.p}`] : ['scrypt'];
  return [...parts, salt.toString('base64'), key.toString('base64')].join('$');
}

test('a new hash records its cost and verifies matching passwords only', async () => {
  const hash = await hashPassword('dragon-keep');
  expect(hash).toMatch(/^scrypt\$N=\d+,r=\d+,p=\d+\$/);
  expect(await verifyPassword('dragon-keep', hash)).toBe(true);
  expect(await verifyPassword('dragon-kept', hash)).toBe(false);
});

test('outside tests a new hash uses the full scrypt cost', async () => {
  const previous = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  try {
    expect(await hashPassword('dragon-keep')).toMatch(/^scrypt\$N=16384,r=8,p=1\$/);
  } finally {
    process.env.NODE_ENV = previous;
  }
});

test('hashes made with production or legacy format still verify', async () => {
  const prodHash = storedHash('dragon-keep', { N: 16384, r: 8, p: 1 });
  const legacyHash = storedHash('dragon-keep', undefined);
  expect(await verifyPassword('dragon-keep', prodHash)).toBe(true);
  expect(await verifyPassword('dragon-keep', legacyHash)).toBe(true);
  expect(await verifyPassword('dragon-kept', legacyHash)).toBe(false);
});

test('malformed or out-of-range hashes never verify', async () => {
  const salt = Buffer.alloc(16).toString('base64');
  const key = Buffer.alloc(64).toString('base64');
  const badHashes = [
    '!',
    'bcrypt$a$b',
    `scrypt$N=1000,r=8,p=1$${salt}$${key}`,
    `scrypt$N=262144,r=8,p=1$${salt}$${key}`,
    `scrypt$N=1024,r=0,p=1$${salt}$${key}`,
  ];
  for (const hash of badHashes) {
    expect(await verifyPassword('dragon-keep', hash)).toBe(false);
  }
});
