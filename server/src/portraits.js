const MAX_PORTRAIT_BYTES = 1024 * 1024;
const PORTRAIT_TYPES = ['image/png', 'image/jpeg', 'image/webp'];

const PNG_SIGNATURE = Buffer.from('89504e470d0a1a0a', 'hex');

function detectImageType(bytes) {
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(PNG_SIGNATURE)) {
    return 'image/png';
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  if (bytes.length >= 12 && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') {
    return 'image/webp';
  }
  return undefined;
}

module.exports = { MAX_PORTRAIT_BYTES, PORTRAIT_TYPES, detectImageType };
