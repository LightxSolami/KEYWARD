"use strict";
const SYS="11111111111111111111111111111111";
const UPG="BPFLoaderUpgradeab1e11111111111111111111111";
const TOK="TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
const TOK22="TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";
const B58=/^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const short=a=>a.slice(0,4)+"…"+a.slice(-4);
const RANK={high:3,med:2,low:1,ok:0,info:0};
async function addAuthorityContext(url,authority,call,add){
  try{
    const result=await call(url,"getAccountInfo",[authority,{encoding:"jsonParsed",commitment:"confirmed"}]);
    if(!result||!result.value){
      add("info","Authority account ownership unavailable","No account data was returned for this authority address.");
    }else if(result.value.owner!==SYS){
      add("info","Authority is program-controlled","The authority address is owned by program "+result.value.owner+".");
    }else{
      add("info","Authority is a system account","This check does not identify multisig wallets that are ordinary system accounts.");
    }
  }catch(e){
    add("info","Authority ownership could not be checked","RPC error: "+(e.message||String(e)));
  }
}
async function rpc(url,method,params){
  for(let i=0;i<4;i++){
    try{
      const r=await fetch(url,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({jsonrpc:"2.0",id:1,method,params})});
      if(r.status===429){await sleep(900*(i+1));continue}
      if(!r.ok)throw new Error("RPC returned HTTP "+r.status);
      const j=await r.json();
      if(j.error)throw new Error(j.error.message);
      return j.result;
    }catch(e){if(i===3)throw e;await sleep(400*(i+1))}
  }
}

function fmtSol(n){return n.toLocaleString(undefined,{maximumFractionDigits:4})+" SOL"}

async function analyze(url,addr,call=rpc){
  const f={address:addr,kind:"",sol:0,tokenAccounts:null,lastActive:null,priority:"info",items:[],error:null};
  const add=(sev,title,detail,fix)=>f.items.push({sev,title,detail,fix:fix||""});
  try{
    const [bal,acc]=await Promise.all([
      call(url,"getBalance",[addr,{commitment:"confirmed"}]),
      call(url,"getAccountInfo",[addr,{encoding:"jsonParsed",commitment:"confirmed"}])
    ]);
    f.sol=bal.value/1e9;
    const a=acc.value;
    if(!a){
      f.kind="Unused address";
      add("info","No account found","This address has no data or balance on-chain right now.","Nothing to migrate.");
    }else if(a.owner===SYS&&!a.executable){
      f.kind="Wallet (Ed25519 key)";
      const [t1,t2,sig]=await Promise.all([
        call(url,"getTokenAccountsByOwner",[addr,{programId:TOK},{encoding:"jsonParsed"}]).catch(()=>null),
        call(url,"getTokenAccountsByOwner",[addr,{programId:TOK22},{encoding:"jsonParsed"}]).catch(()=>null),
        call(url,"getSignaturesForAddress",[addr,{limit:1}]).catch(()=>null)
      ]);
      const live=t=>t?t.value.filter(x=>{const m=x.account.data.parsed;return m&&m.info&&m.info.tokenAmount&&Number(m.info.tokenAmount.uiAmount)>0}).length:0;
      f.tokenAccounts=(t1||t2)?live(t1)+live(t2):null;
      if(sig&&sig[0]&&sig[0].blockTime)f.lastActive=new Date(sig[0].blockTime*1000).toISOString().slice(0,10);
      const big=f.sol>=1000,mid=f.sol>=10;
      add(big?"high":mid?"med":"low",
        big?"Large balance behind one Ed25519 key":mid?"Meaningful balance behind one Ed25519 key":"Small balance behind one Ed25519 key",
        "Holds "+fmtSol(f.sol)+(f.tokenAccounts?" and "+f.tokenAccounts+" token balance(s)":"")+". On Solana the address is the public key, so it is visible to everyone by design.",
        big?"Plan to move to a post-quantum account type when one is finalized. Until then, keep keys on hardware, avoid unknown signing requests, and consider a Winternitz Vault for long-term holdings."
           :"No action needed now. Follow wallet updates for post-quantum support.");
      if(f.lastActive&&f.sol>=10){add("info","Last on-chain activity: "+f.lastActive,"Long-idle funds are good candidates for early migration once a new scheme is available.","")}
    }else if(a.executable){
      f.kind="Program";
      const p=a.data&&a.data.parsed;
      if(a.owner===UPG&&p&&p.type==="program"){
        const pd=await call(url,"getAccountInfo",[p.info.programData,{encoding:"jsonParsed",commitment:"confirmed"}]);
        const info=pd.value&&pd.value.data&&pd.value.data.parsed&&pd.value.data.parsed.info;
        const auth=info&&info.authority;
        if(auth){
          add("high","Upgradeable program with an upgrade authority","Upgrade authority: "+auth+". Whoever controls this key can replace the program’s code.","Put the authority behind a multisig, document a key-rotation plan, and decide whether the program should be made immutable.");
          await addAuthorityContext(url,auth,call,add);
        }else{
          add("ok","Program is immutable","No upgrade authority is set, so the code cannot be changed by a key.","");
        }
      }else{
        add("low","Program on a non-upgradeable loader","The program code is not changed through an upgrade authority.","No key rotation needed for the code itself. Check any admin keys the program’s own accounts hold.");
      }
    }else{
      const p=a.data&&a.data.parsed;
      if(p&&p.type==="mint"){
        f.kind="Token mint";
        const i=p.info;
        if(i.mintAuthority){
          add("high","Mint authority is set","Mint authority: "+i.mintAuthority+". This key can create new supply.","Move it to a multisig, or revoke it if supply should be fixed.");
          await addAuthorityContext(url,i.mintAuthority,call,add);
        }
        else add("ok","Mint authority revoked","No key can mint more supply.","");
        if(i.freezeAuthority){
          add("med","Freeze authority is set","Freeze authority: "+i.freezeAuthority+". This key can freeze holder accounts.","Use a multisig or revoke it if you do not need freezing.");
          if(i.freezeAuthority!==i.mintAuthority)await addAuthorityContext(url,i.freezeAuthority,call,add);
        }
        else add("ok","Freeze authority revoked","No key can freeze holder accounts.","");
      }else{
        f.kind="Program-owned account";
        add("info","Account is controlled by a program","Owner: "+a.owner+". It likely has no private key of its own; control sits in the owning program’s logic and any admin keys that program trusts.","Review the owning program’s admin and upgrade keys instead.");
      }
    }
  }catch(e){f.error=e.message||String(e)}
  f.priority=f.items.reduce((m,x)=>RANK[x.sev]>RANK[m]?x.sev:m,"info");
  if(!f.items.length&&!f.error)f.priority="info";
  return f;
}


function parseText(raw){
  const flat=raw.replace(/\n/g," ").trim(),words=raw.trim().split(/\s+/);
  if(/\b([a-z]{3,8}\s+){11,}[a-z]{3,8}\b/i.test(flat)&&words.length>=12&&!words.some(w=>B58.test(w)))
    throw new Error("That looks like a seed phrase. Do not paste it here. Only public addresses are needed.");
  const seen=new Set(),list=[],bad=[];
  for(const w of raw.split(/[\s,;]+/).filter(Boolean)){if(B58.test(w)){if(!seen.has(w)){seen.add(w);list.push(w)}}else bad.push(w)}
  if(!list.length)throw new Error("Enter at least one valid Solana address.");
  if(list.length>50)throw new Error("Please check 50 addresses or fewer at a time.");
  return {list,bad};
}
if(typeof module!=="undefined")module.exports={analyze,parseText,rpc,SYS,UPG,TOK,TOK22};
