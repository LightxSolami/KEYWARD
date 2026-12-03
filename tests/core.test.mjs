import test from "node:test";import assert from "node:assert/strict";
import {createRequire} from "node:module";
const {analyze,parseText,SYS,UPG}=createRequire(import.meta.url)("../js/core.js");
const A="9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrrpZb9PusVFin";
const mk=(bal,acc,extra={})=>async(u,m,p)=>{
  if(m==="getBalance")return {value:bal*1e9};
  if(m==="getAccountInfo"){
    if(extra.pd&&p[0]===extra.pd.key)return {value:extra.pd.val};
    if(p[0]===A)return {value:acc};
    return {value:extra.authorities&&extra.authorities[p[0]]||{owner:SYS,executable:false}};
  }
  if(m==="getTokenAccountsByOwner")return {value:[]};
  if(m==="getSignaturesForAddress")return [{blockTime:1700000000}];
};
const sevs=f=>f.items.map(i=>i.sev);
test("large wallet is high priority",async()=>{const f=await analyze("x",A,mk(5000,{owner:SYS,executable:false,data:[]}));assert.equal(f.kind,"Wallet (Ed25519 key)");assert.equal(f.priority,"high")});
test("mid and small wallets rank lower",async()=>{
  assert.equal((await analyze("x",A,mk(50,{owner:SYS,executable:false}))).priority,"med");
  assert.equal((await analyze("x",A,mk(1,{owner:SYS,executable:false}))).priority,"low")});
test("unused address is info",async()=>{const f=await analyze("x",A,mk(0,null));assert.equal(f.priority,"info");assert.equal(f.kind,"Unused address")});
test("upgradeable program with authority is high",async()=>{
  const f=await analyze("x",A,mk(1,{owner:UPG,executable:true,data:{parsed:{type:"program",info:{programData:"PD"}}}},{pd:{key:"PD",val:{data:{parsed:{info:{authority:"AUTH"}}}}}}));
  assert.equal(f.priority,"high");assert.ok(f.items[0].detail.includes("AUTH"))});
test("program upgrade authority is labeled program-controlled",async()=>{
  const f=await analyze("x",A,mk(1,{owner:UPG,executable:true,data:{parsed:{type:"program",info:{programData:"PD"}}}},{pd:{key:"PD",val:{data:{parsed:{info:{authority:"AUTH"}}}}},authorities:{AUTH:{owner:"AuthorityProgram"}}}));
  assert.ok(f.items.some(i=>i.title==="Authority is program-controlled"));
});
test("immutable program is ok",async()=>{
  const f=await analyze("x",A,mk(1,{owner:UPG,executable:true,data:{parsed:{type:"program",info:{programData:"PD"}}}},{pd:{key:"PD",val:{data:{parsed:{info:{authority:null}}}}}}));
  assert.deepEqual(sevs(f),["ok"])});
test("mint with authorities is flagged",async()=>{
  const f=await analyze("x",A,mk(0,{owner:"Tok",executable:false,data:{parsed:{type:"mint",info:{mintAuthority:"M",freezeAuthority:"F"}}}}));
  assert.deepEqual(sevs(f),["high","info","med","info"])});
test("mint authority ownership distinguishes program and system accounts",async()=>{
  const program=await analyze("x",A,mk(0,{owner:"Tok",executable:false,data:{parsed:{type:"mint",info:{mintAuthority:"M",freezeAuthority:null}}}},{authorities:{M:{owner:"AuthorityProgram"}}}));
  assert.ok(program.items.some(i=>i.title==="Authority is program-controlled"));
  const system=await analyze("x",A,mk(0,{owner:"Tok",executable:false,data:{parsed:{type:"mint",info:{mintAuthority:"M",freezeAuthority:null}}}}));
  assert.ok(system.items.some(i=>i.title==="Authority is a system account"&&i.detail.includes("does not identify multisig")));
});
test("revoked mint is ok",async()=>{
  const f=await analyze("x",A,mk(0,{owner:"Tok",executable:false,data:{parsed:{type:"mint",info:{mintAuthority:null,freezeAuthority:null}}}}));
  assert.deepEqual(sevs(f),["ok","ok"])});
test("program-owned account is info",async()=>{const f=await analyze("x",A,mk(1,{owner:"Prog",executable:false,data:{}}));assert.equal(f.kind,"Program-owned account")});
test("RPC failure is reported, not thrown",async()=>{const f=await analyze("x",A,async()=>{throw new Error("boom")});assert.equal(f.error,"boom")});
test("parseText dedupes, skips invalid, limits",()=>{
  const r=parseText(A+"\n"+A+"\nnot-an-address");assert.deepEqual(r.list,[A]);assert.deepEqual(r.bad,["not-an-address"]);
  assert.throws(()=>parseText("hello"),/valid Solana address/);
  const C="123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
  assert.throws(()=>parseText(Array.from({length:51},(_,i)=>"1".repeat(31)+C[i]).join("\n")),/50/)});
test("parseText rejects seed phrases",()=>{assert.throws(()=>parseText("abandon ability able about above absent absorb abstract absurd abuse access accident"),/seed phrase/)});
