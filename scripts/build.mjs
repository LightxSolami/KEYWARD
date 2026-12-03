import {build} from "esbuild";
import {copyFile,mkdir,readFile,rm,writeFile,cp} from "node:fs/promises";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {createHash} from "node:crypto";

const root=path.resolve(fileURLToPath(new URL("../",import.meta.url)));
const vendor=path.join(root,"vendor");
await mkdir(vendor,{recursive:true});
await build({
  entryPoints:[path.join(root,"js/ml-dsa-entry.js")],
  bundle:true,
  format:"iife",
  globalName:"KeywardMlDsa",
  minify:true,
  legalComments:"none",
  outfile:path.join(vendor,"ml-dsa-44.js")
});
for(const [name,file] of [
  ["noble-post-quantum","@noble/post-quantum/LICENSE"],
  ["noble-ciphers","@noble/ciphers/LICENSE"],
  ["noble-curves","@noble/curves/LICENSE"],
  ["noble-hashes","@noble/hashes/LICENSE"]
]){
  await copyFile(path.join(root,"node_modules",file),path.join(vendor,"LICENSE."+name));
}
const bundle=await readFile(path.join(vendor,"ml-dsa-44.js"));
console.log("Vendored @noble/post-quantum ML-DSA-44 SHA-256: "+createHash("sha256").update(bundle).digest("hex"));

const dist=path.join(root,"dist");
await rm(dist,{recursive:true,force:true});
await mkdir(dist,{recursive:true});
for(const name of ["assets","css","js","vendor",".well-known"])await cp(path.join(root,name),path.join(dist,name),{recursive:true});
for(const name of ["404.html","_headers"])await copyFile(path.join(root,name),path.join(dist,name));
const source=await readFile(path.join(root,"index.html"),"utf8");
const devConnect="connect-src https: http://localhost:8787;";
if(!source.includes(devConnect))throw new Error("Expected development CSP connect-src entry was not found");
await writeFile(path.join(dist,"index.html"),source.replace(devConnect,"connect-src https:;"));
const productionIndex=await readFile(path.join(dist,"index.html"),"utf8");
const productionHeaders=await readFile(path.join(dist,"_headers"),"utf8");
if(productionIndex.includes("http://localhost:8787")||productionHeaders.includes("http://localhost:8787"))
  throw new Error("Development proxy origin leaked into production CSP");
console.log("Built production static site in dist/");
