// The signed update decrypts the way the Android updater does it (public key, PKCS#1, AES-CBC).
import { test } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, publicDecrypt, createDecipheriv, createHash, constants } from "node:crypto";
import { signBundle } from "../scripts/sign-update.mjs";

test("a signed update can be checked and opened with the public key only", () => {
  const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const zip = Buffer.from("PK fake zip " + "x".repeat(5000));
  const r = signBundle(zip, privateKey.export({ type: "pkcs1", format: "pem" }));
  const pem = publicKey.export({ type: "pkcs1", format: "pem" });
  assert.ok(pem.startsWith("-----BEGIN RSA PUBLIC KEY-----"));
  const sum = publicDecrypt({ key: pem, padding: constants.RSA_PKCS1_PADDING }, Buffer.from(r.checksum, "hex"));
  assert.equal(Buffer.from(r.checksum, "hex").length, 256);
  assert.equal(sum.toString("hex"), createHash("sha256").update(zip).digest("hex"));
  const [iv, k] = r.sessionKey.split(":").map(x => Buffer.from(x, "base64"));
  const key = publicDecrypt({ key: pem, padding: constants.RSA_PKCS1_PADDING }, k);
  const d = createDecipheriv("aes-128-cbc", key, iv);
  assert.deepEqual(Buffer.concat([d.update(r.encrypted), d.final()]), zip);
});
