import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {ml_dsa44} from "@noble/post-quantum/ml-dsa.js";

const sha256=bytes=>createHash("sha256").update(bytes).digest("hex");

test("ML-DSA-44 key generation matches the pinned ACVP known-answer vector",()=>{
  // First ML-DSA-44 keyGen vector from noble-post-quantum's pinned ACVP submodule.
  const seed=Uint8Array.from(Buffer.from("7194B13C95231010AFD2C909992BD2003BA6F437C3886BDBE3F6B867A14BA161","hex"));
  const {publicKey,secretKey}=ml_dsa44.keygen(seed);
  assert.equal(publicKey.length,1312);
  assert.equal(secretKey.length,2560);
  assert.equal(sha256(publicKey),"838b88b6ac41e2c60698173e08ca173d0b0d2839205806e56a8a3d53195f3a03");
  assert.equal(sha256(secretKey),"1c911d163cd0a5563e06f22403f7e16334fee17c2abb66f11ddf39ca6307ec58");
});

test("ML-DSA-44 signs and verifies messages with the library API",()=>{
  const {publicKey,secretKey}=ml_dsa44.keygen();
  const message=new TextEncoder().encode("Keyward educational test");
  const signature=ml_dsa44.sign(message,secretKey);
  assert.equal(signature.length,2420);
  assert.equal(ml_dsa44.verify(signature,message,publicKey),true);
  assert.equal(ml_dsa44.verify(signature,new TextEncoder().encode("different message"),publicKey),false);
});
