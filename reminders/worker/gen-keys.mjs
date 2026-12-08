// Печатает VAPID-ключи для Worker: node reminders/worker/gen-keys.mjs
const { subtle } = globalThis.crypto;
const kp = await subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
const pub = Buffer.from(await subtle.exportKey('raw', kp.publicKey)).toString('base64url');
const jwk = await subtle.exportKey('jwk', kp.privateKey);
console.log('VAPID_PUBLIC=' + pub);
console.log('VAPID_PRIVATE_JWK=' + JSON.stringify(jwk));
