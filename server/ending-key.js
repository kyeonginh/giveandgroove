// The media gets its own random key. Only this isolated wrapping key depends
// on the deployment seed. Neither the seed nor the wrapping key leaves Pages.
export async function wrappingKey(seed, salt) {
  if (typeof seed !== 'string' || seed.length < 40) throw new Error('Missing deployment seed');
  const enc = new TextEncoder();
  const base = await crypto.subtle.importKey('raw', enc.encode(seed), 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey({
    name:'HKDF', hash:'SHA-256', salt, info:enc.encode('giveandgroove.pages.dev/ending/media-wrap/v1')
  }, base, {name:'AES-GCM', length:256}, false, ['encrypt','decrypt']);
}
