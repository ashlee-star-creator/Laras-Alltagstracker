"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { webcrypto } = require("node:crypto");

test("generated VAPID keys are a matching P-256 key pair", async () => {
  const html = fs.readFileSync(path.join(__dirname, "../push-key-generator.html"), "utf8");
  const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
  const elements = {
    "#status": {},
    "#public-key": {},
    "#private-key": {},
  };
  let generate;
  elements["#generate"] = { addEventListener: (_, handler) => { generate = handler; } };
  const document = { querySelector: (selector) => elements[selector] };
  vm.runInNewContext(script, { document, crypto: webcrypto, Uint8Array, btoa, String });
  await generate();
  const publicKey = elements["#public-key"].value;
  const privateKey = elements["#private-key"].value;
  assert.match(publicKey, /^B[A-Za-z0-9_-]{86}$/);
  assert.match(privateKey, /^[A-Za-z0-9_-]{43}$/);
  const raw = Buffer.from(publicKey, "base64url");
  const verifyKey = await webcrypto.subtle.importKey("raw", raw, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
  const signKey = await webcrypto.subtle.importKey("jwk", {
    kty: "EC", crv: "P-256", x: raw.subarray(1, 33).toString("base64url"),
    y: raw.subarray(33, 65).toString("base64url"), d: privateKey,
  }, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const message = new TextEncoder().encode("test");
  const signature = await webcrypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, signKey, message);
  assert.equal(await webcrypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, verifyKey, signature, message), true);
});
