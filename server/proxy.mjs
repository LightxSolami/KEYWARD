// Minimal RPC proxy: hides your provider key, allowlists read-only methods, rate-limits, caches, limits body size.
import http from "node:http";
import {pathToFileURL} from "node:url";
const ALLOW=new Set(["getBalance","getAccountInfo","getTokenAccountsByOwner","getSignaturesForAddress"]);
export function createProxy({upstream,origin="http://localhost:8080",limit=60,ttl=15000,timeoutMs=8000,logger=console}={}){
  const hits=new Map(),cache=new Map();
  return http.createServer(async(req,res)=>{
    const started=Date.now();
    let method=null;
    const send=(code,obj)=>{
      logger.info(JSON.stringify({event:"proxy_request",method,status:code,durationMs:Date.now()-started}));
      res.writeHead(code,{"Content-Type":"application/json","Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"Content-Type","Access-Control-Allow-Methods":"GET, POST, OPTIONS","X-Content-Type-Options":"nosniff"});
      res.end(JSON.stringify(obj));
    };
    if(req.method==="GET"&&req.url==="/healthz")return send(200,{status:"ok"});
    if(req.method==="OPTIONS")return send(204,{});
    if(req.method!=="POST")return send(405,{error:"POST only"});
    const ip=req.socket.remoteAddress,now=Date.now(),h=(hits.get(ip)||[]).filter(t=>now-t<60000);
    if(h.length>=limit)return send(429,{error:"Rate limit exceeded"});
    h.push(now);hits.set(ip,h);
    const chunks=[];
    let size=0;
    for await(const c of req){size+=c.length;if(size>4096)return send(413,{error:"Body too large"});chunks.push(c)}
    const body=Buffer.concat(chunks).toString("utf8");
    let j;try{j=JSON.parse(body)}catch{return send(400,{error:"Invalid JSON"})}
    if(!j||Array.isArray(j)||!ALLOW.has(j.method)||!Array.isArray(j.params))return send(403,{error:"Method not allowed"});
    method=j.method;
    const key=JSON.stringify([j.method,j.params]),c=cache.get(key);
    if(c&&now-c.t<ttl)return send(200,c.v);
    try{
      const r=await fetch(upstream,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({jsonrpc:"2.0",id:1,method:j.method,params:j.params}),signal:AbortSignal.timeout(timeoutMs)});
      const v=await r.json();
      if(r.ok&&!v.error){if(cache.size>500)cache.clear();cache.set(key,{t:now,v})}
      send(r.ok?200:502,v);
    }catch(e){logger.warn(JSON.stringify({event:"proxy_upstream_error",method,errorType:e.name}));send(502,{error:"Upstream unavailable"})}
  });
}
export function installGracefulShutdown(server,{logger=console,processLike=process}={}){
  const shutdown=signal=>{
    logger.info(JSON.stringify({event:"proxy_shutdown",signal}));
    server.close(error=>{if(error){logger.error(JSON.stringify({event:"proxy_shutdown_error",errorType:error.name}));processLike.exitCode=1}});
    server.closeIdleConnections();
  };
  processLike.once("SIGTERM",()=>shutdown("SIGTERM"));
  processLike.once("SIGINT",()=>shutdown("SIGINT"));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  if(!process.env.UPSTREAM_RPC){console.error("Set UPSTREAM_RPC to your RPC provider URL (keep it secret).");process.exit(1)}
  const server=createProxy({upstream:process.env.UPSTREAM_RPC,origin:process.env.ALLOW_ORIGIN||"http://localhost:8080"});
  server.listen(+process.env.PORT||8787,()=>console.info(JSON.stringify({event:"proxy_listening",port:+process.env.PORT||8787})));
  installGracefulShutdown(server);
}
