import test from "node:test";import assert from "node:assert/strict";import http from "node:http";
import {EventEmitter} from "node:events";
import {createProxy,installGracefulShutdown} from "../server/proxy.mjs";
let upHits=0;
const up=http.createServer((q,r)=>{upHits++;r.writeHead(200,{"Content-Type":"application/json"});r.end(JSON.stringify({jsonrpc:"2.0",id:1,result:{value:1}}))});
const listen=s=>new Promise(r=>s.listen(0,"127.0.0.1",()=>r(s.address().port)));
const post=(p,b)=>fetch("http://127.0.0.1:"+p,{method:"POST",body:typeof b==="string"?b:JSON.stringify(b)});
test("proxy allowlist, cache, size and rate limits",async()=>{
  const up_p=await listen(up),px=createProxy({upstream:"http://127.0.0.1:"+up_p,limit:6}),p=await listen(px);
  const ok={method:"getBalance",params:["A"]};
  assert.equal((await post(p,ok)).status,200);assert.equal((await post(p,ok)).status,200);assert.equal(upHits,1);
  assert.equal((await post(p,{method:"sendTransaction",params:[]})).status,403);
  assert.equal((await post(p,"x".repeat(5000))).status,413);
  assert.equal((await post(p,"é".repeat(2050))).status,413);
  assert.equal((await post(p,"{bad")).status,400);
  assert.equal((await post(p,ok)).status,429);
  px.close();up.close();
});
test("proxy health check and structured logs omit addresses",async()=>{
  const entries=[],logs={info:x=>entries.push(x),warn:x=>entries.push(x)};
  const px=createProxy({upstream:"http://127.0.0.1:1",logger:logs}),p=await listen(px);
  const health=await fetch("http://127.0.0.1:"+p+"/healthz");
  assert.equal(health.status,200);assert.deepEqual(await health.json(),{status:"ok"});
  const address="9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrrpZb9PusVFin";
  await post(p,{method:"getBalance",params:[address]});
  assert.ok(entries.some(line=>line.includes('"method":"getBalance"')));
  assert.ok(entries.every(line=>!line.includes(address)));
  px.close();
});
test("proxy times out a stalled upstream",async()=>{
  const stalled=http.createServer((q,r)=>{setTimeout(()=>{if(!r.destroyed){r.writeHead(200).end("{}")}},100)});
  const up_p=await listen(stalled),px=createProxy({upstream:"http://127.0.0.1:"+up_p,timeoutMs:20}),p=await listen(px);
  const response=await post(p,{method:"getBalance",params:["A"]});
  assert.equal(response.status,502);assert.deepEqual(await response.json(),{error:"Upstream unavailable"});
  px.close();stalled.close();
});
test("proxy graceful shutdown closes the server on SIGTERM",async()=>{
  const entries=[],logger={info:x=>entries.push(x),warn:x=>entries.push(x),error:x=>entries.push(x)};
  const processLike=new EventEmitter(),px=createProxy({upstream:"http://127.0.0.1:1",logger});
  await listen(px);
  const closed=new Promise(resolve=>px.once("close",resolve));
  installGracefulShutdown(px,{logger,processLike});
  processLike.emit("SIGTERM");
  await closed;
  assert.ok(entries.some(line=>line.includes('"event":"proxy_shutdown","signal":"SIGTERM"')));
});
