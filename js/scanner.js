"use strict";
const $=s=>document.querySelector(s);
let results=[];
function el(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e}

function label(s){return {high:"High priority",med:"Medium",low:"Low",ok:"Good",info:"Info"}[s]}

function render(){
  const out=$("#out");out.replaceChildren();
  const sorted=[...results].sort((a,b)=>RANK[b.priority]-RANK[a.priority]);
  for(const f of sorted){
    const card=el("section","res");
    const h=el("header");
    h.append(el("span","addr",f.address),el("span","badge "+(f.error?"info":f.priority),f.error?"Not checked":label(f.priority)));
    card.append(h);
    if(f.error){card.append(el("div","err","Could not read this address: "+f.error+". Check the RPC endpoint and try again."));out.append(card);continue}
    const meta=[f.kind];
    if(f.kind.startsWith("Wallet"))meta.push(fmtSol(f.sol));
    if(f.lastActive)meta.push("last active "+f.lastActive);
    card.append(el("div","meta",meta.join(", ")));
    for(const it of f.items){
      const d=el("div","item");
      const t=el("h3");t.append(el("span","badge "+it.sev,label(it.sev)),document.createTextNode(it.title));
      d.append(t,el("p",null,it.detail));
      if(it.fix)d.append(el("p","fix","Next step: "+it.fix));
      card.append(d);
    }
    out.append(card);
  }
  const c={high:0,med:0,low:0,ok:0};
  results.forEach(f=>{if(!f.error&&c[f.priority]!=null)c[f.priority]++});
  const errs=results.filter(f=>f.error).length;
  const s=$("#summary");s.replaceChildren();
  [["High priority",c.high],["Medium",c.med],["Low or good",c.low+c.ok],["Not checked",errs]].forEach(([k,v])=>{const d=el("div");d.append(el("b",null,String(v)),document.createTextNode(k));s.append(d)});
  s.hidden=false;
  $("#csv").disabled=$("#json").disabled=!results.length;
}

function parseInput(){return parseText($("#addrs").value)}

$("#addrs").addEventListener("paste",event=>{
  const text=event.clipboardData&&event.clipboardData.getData("text");
  if(!text)return;
  try{parseText(text)}catch(e){
    if(/seed phrase/i.test(e.message)){
      event.preventDefault();
      $("#status").textContent=e.message;
    }
  }
});

function rpcUrl(){
  const u=$("#rpc").value.trim();
  if(!/^(https:\/\/|http:\/\/localhost)[^\s]*$/.test(u))throw new Error("The RPC endpoint must be an https:// URL (http://localhost is allowed for testing).");
  return u;
}

$("#run").addEventListener("click",async()=>{
  const st=$("#status"),btn=$("#run");
  let list,bad,url;
  try{({list,bad}=parseInput());url=rpcUrl()}catch(e){st.textContent=e.message;return}
  btn.disabled=true;results=[];$("#out").replaceChildren();
  let done=0;
  const queue=[...list];
  const worker=async()=>{
    while(queue.length){
      const a=queue.shift();
      st.textContent="Checking "+(done+1)+" of "+list.length+"…";
      results.push(await analyze(url,a));
      done++;
      await sleep(120);
    }
  };
  await Promise.all([worker(),worker()]);
  render();
  st.textContent="Checked "+done+" address(es) at "+new Date().toLocaleString()+"."+(bad.length?" Skipped "+bad.length+" invalid entr"+(bad.length>1?"ies":"y")+".":"");
  btn.disabled=false;
});

$("#sample").addEventListener("click",()=>{$("#addrs").value="So11111111111111111111111111111111111111112";$("#status").textContent="Example loaded: the wrapped SOL token mint."});

function download(name,type,text){
  const b=new Blob([text],{type});const a=document.createElement("a");
  a.href=URL.createObjectURL(b);a.download=name;document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
$("#json").addEventListener("click",()=>download("solana-quantum-readiness.json","application/json",JSON.stringify({generated:new Date().toISOString(),results},null,2)));
$("#csv").addEventListener("click",()=>{
  const q=v=>{let s=String(v==null?"":v);if(/^[=+\-@]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"'};
  const rows=[["address","kind","priority","sol","token_accounts","last_active","findings","error"]];
  results.forEach(f=>rows.push([f.address,f.kind,f.priority,f.sol,f.tokenAccounts,f.lastActive,f.items.map(i=>i.title).join(" | "),f.error]));
  download("solana-quantum-readiness.csv","text/csv",rows.map(r=>r.map(q).join(",")).join("\n"));
});
