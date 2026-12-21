// Encrypts and signs an app update the way @capgo/capacitor-updater 7 checks it (CryptoCipher.java):
// - the zip is encrypted with a fresh AES-128-CBC key;
// - that key, and the SHA-256 of the plain zip, are encrypted with the RSA private key
//   (PKCS#1 v1.5), which only the CI has; the app holds the public key and rejects anything else.
// Usage: UPDATE_PRIVATE_KEY="<PEM>" node scripts/sign-update.mjs <in.zip> <out.zip>
// Prints {"checksum": "<hex>", "sessionKey": "<iv b64>:<key b64>"}.
import { createCipheriv, createHash, privateEncrypt, randomBytes, constants } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

export function signBundle(zip, privateKeyPem) {
  const key = randomBytes(16), iv = randomBytes(16);
  const c = createCipheriv("aes-128-cbc", key, iv);
  const encrypted = Buffer.concat([c.update(zip), c.final()]);
  const rsa = buf => privateEncrypt({ key: privateKeyPem, padding: constants.RSA_PKCS1_PADDING }, buf);
  const checksum = rsa(createHash("sha256").update(zip).digest()).toString("hex");
  const sessionKey = iv.toString("base64") + ":" + rsa(key).toString("base64");
  return { encrypted, checksum, sessionKey };
}

if (process.argv[1] && process.argv[1].endsWith("sign-update.mjs")) {
  const [, , input, output] = process.argv;
  const pem = process.env.UPDATE_PRIVATE_KEY;
  if (!pem || !input || !output) { console.error("usage: UPDATE_PRIVATE_KEY=... node scripts/sign-update.mjs in.zip out.zip"); process.exit(1) }
  const r = signBundle(readFileSync(input), pem);
  writeFileSync(output, r.encrypted);
  console.log(JSON.stringify({ checksum: r.checksum, sessionKey: r.sessionKey }));
}
