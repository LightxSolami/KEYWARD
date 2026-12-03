"use strict";
const hex=b=>[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,"0")).join("");
const sha=async(a,d)=>new Uint8Array(await crypto.subtle.digest(a,d));
const enc=s=>new TextEncoder().encode(s);

// Mosca's inequality
function mosca(){
  const x=+$("#mx").value||0,y=+$("#my").value||0,z=+$("#mz").value||0,sum=x+y,r=$("#mres");
  r.textContent=sum>z
    ?"Act now. Secrecy ("+x+") plus migration ("+y+") is "+sum+" years, which exceeds the "+z+" years you assumed before a quantum attacker exists."
    :"Margin of "+(z-sum)+" years ("+sum+" needed against "+z+" assumed). Start planning anyway, because the timeline is uncertain.";
}
["mx","my","mz"].forEach(i=>$("#"+i).addEventListener("input",mosca));mosca();

// Size table (bytes): NIST FIPS 204/205 parameter sets; Falcon-512 typical signature size.
const TX=1232;
const ALGS=[["Ed25519 (today)","Classical",32,64,"Not post-quantum (theoretical risk)"],
["Falcon-512 (FN-DSA)","1",897,666,"verify at csrc.nist.gov"],
["ML-DSA-44","2",1312,2420,"FIPS 204"],
["SLH-DSA-128s","1",32,7856,"FIPS 205"]];
const tb=$("#algs");
for(const [n,l,pk,sg,st] of ALGS){
  const tr=document.createElement("tr");
  [n,l,pk.toLocaleString(),sg.toLocaleString(),st,sg<=TX?"Yes":"No",(pk+sg)<=TX?"Yes":"No"].forEach(v=>{const td=document.createElement("td");td.textContent=v;tr.append(td)});
  tb.append(tr);
}

const MLDSA=window.KeywardMlDsa.ml_dsa44;
let mldsaKeys=null,mldsaSignature=null;
const mlOut=text=>{$("#mldsa-output").textContent=text};
const showMldsaSizes=signatureLength=>{
  const lengths=MLDSA.lengths;
  $("#mldsa-sizes").textContent="Public key: "+(mldsaKeys?mldsaKeys.publicKey.length:lengths.publicKey).toLocaleString()+" bytes; secret key: "+(mldsaKeys?mldsaKeys.secretKey.length:lengths.secretKey).toLocaleString()+" bytes; signature: "+(signatureLength||lengths.signature).toLocaleString()+" bytes.";
};
$("#mldsa-generate").addEventListener("click",()=>{
  try{
    mldsaKeys=MLDSA.keygen();mldsaSignature=null;
    showMldsaSizes();
    mlOut("Ephemeral ML-DSA-44 key generated. Keys remain in this page's memory and are not saved.");
    $("#mldsa-sign").disabled=false;$("#mldsa-verify").disabled=true;
  }catch(e){mlOut("Could not generate key: "+(e.message||String(e)))}
});
$("#mldsa-sign").addEventListener("click",()=>{
  if(!mldsaKeys){mlOut("Generate a key before signing.");return}
  try{
    mldsaSignature=MLDSA.sign(enc($("#mldsa-message").value),mldsaKeys.secretKey);
    showMldsaSizes(mldsaSignature.length);
    mlOut("Message signed with ML-DSA-44. The key and signature remain only in page memory.");
    $("#mldsa-verify").disabled=false;
  }catch(e){mlOut("Could not sign message: "+(e.message||String(e)))}
});
$("#mldsa-verify").addEventListener("click",()=>{
  if(!mldsaKeys||!mldsaSignature){mlOut("Generate a key and sign a message before verifying.");return}
  try{
    const valid=MLDSA.verify(mldsaSignature,enc($("#mldsa-message").value),mldsaKeys.publicKey);
    mlOut(valid?"Signature is valid for this message.":"Signature is invalid for this message.");
  }catch(e){mlOut("Could not verify signature: "+(e.message||String(e)))}
});

// Hash tool
async function hashes(){
  const d=enc($("#hin").value),l=[];
  for(const a of ["SHA-256","SHA-384","SHA-512"])l.push(a+"\n"+hex(await sha(a,d)));
  $("#hout").textContent=l.join("\n\n");
}
$("#hin").addEventListener("input",hashes);hashes();
