import http from "node:http";
import {readFile} from "node:fs/promises";
import path from "node:path";
import {fileURLToPath} from "node:url";

const root=path.resolve(process.env.KEYWARD_SERVE_DIR||fileURLToPath(new URL("../../",import.meta.url)));
const types={".css":"text/css; charset=utf-8",".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",".json":"application/json"};
http.createServer(async(req,res)=>{
  let pathname=decodeURIComponent(new URL(req.url,"http://localhost").pathname);
  if(pathname==="/")pathname="/index.html";
  const file=path.resolve(root,"."+pathname);
  if(file!==root&&!file.startsWith(root+path.sep)){res.writeHead(403).end();return}
  try{
    const body=await readFile(file);
    res.writeHead(200,{"Content-Type":types[path.extname(file)]||"application/octet-stream","X-Content-Type-Options":"nosniff"}).end(body);
  }catch{
    res.writeHead(404,{"Content-Type":"text/plain; charset=utf-8"}).end("Not found");
  }
}).listen(4173,"127.0.0.1");
