const crypto = require('node:crypto');
const { hashPassword, verifyPassword } = require('../src/auth/passwords');

function storedHash(password, cost) {
  const salt = crypto.randomBytes(16);
  const key = crypto.scryptSync(password, salt, 64, cost);
  const parts = cost ? ['scrypt', `N=${cost.N},r=${cost.r},p=${cost.p}`] : ['scrypt'];
  return [...parts, salt.toString('base64'), key.toString('base64')].join('$');
}

test('a new hash records the cost it was made with and verifies', async () => {
  const hash = await hashPassword('dragon-keep');
  expect(hash).toMatch(/^scrypt\$N=\d+,r=\d+,p=\d+\$/);
  expect(await verifyPassword('dragon-keep', hash)).toBe(true);
  expect(await verifyPassword('dragon-kept', hash)).toBe(false);
});

test('outside tests a new hash uses the full scrypt cost', async () => {
  const testEnvironment = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  try {
    expect(await hashPassword('dragon-keep')).toMatch(/^scrypt\$N=16384,r=8,p=1\$/);
  } finally {
    process.env.NODE_ENV = testEnvironment;
  }
});

test('a hash made with the production cost still verifies in tests', async () => {
  const hash = storedHash('dragon-keep', { N: 16384, r: 8, p: 1 });
  expect(await verifyPassword('dragon-keep', hash)).toBe(true);
});

test('an older hash without a cost verifies with the production cost', async () => {
  const hash = storedHash('dragon-keep', undefined);
  expect(await verifyPassword('dragon-keep', hash)).toBe(true);
  expect(await verifyPassword('dragon-kept', hash)).toBe(false);
});

test.each(['!', 'scrypt$a$b$c$d', 'scrypt$N=x,r=8,p=1$a$b', 'bcrypt$a$b'])('a malformed hash %p never verifies', async (hash) => {
  expect(await verifyPassword('dragon-keep', hash)).toBe(false);
});
