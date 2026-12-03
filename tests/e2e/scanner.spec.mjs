import {test,expect} from "@playwright/test";

const ADDRESS="9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrrpZb9PusVFin";
const phrase="abandon ability able about above absent absorb abstract absurd abuse access accident";

async function mockRpc(page,handler){
  await page.route("https://api.mainnet-beta.solana.com",async route=>{
    const request=route.request().postDataJSON();
    const body=handler(request);
    await route.fulfill({status:200,contentType:"application/json",body:JSON.stringify({jsonrpc:"2.0",id:1,...body})});
  });
}

test.beforeEach(async({page})=>{
  page.on("pageerror",error=>{page.__pageErrors=(page.__pageErrors||[]).concat(error.message)});
  page.on("console",message=>{if(message.type()==="error")page.__consoleErrors=(page.__consoleErrors||[]).concat(message.text())});
  await page.goto("/");
  await page.evaluate(()=>{
    window.__cspViolations=[];
    document.addEventListener("securitypolicyviolation",event=>window.__cspViolations.push(event.violatedDirective+" "+event.blockedURI));
  });
});

test.afterEach(async({page})=>{
  expect(page.__pageErrors||[]).toEqual([]);
  expect(page.__consoleErrors||[]).toEqual([]);
  expect(await page.evaluate(()=>window.__cspViolations)).toEqual([]);
});

test("valid address scan displays mocked account results",async({page})=>{
  let calls=0;
  await mockRpc(page,request=>{
    calls++;
    if(request.method==="getBalance")return {result:{value:2_000_000_000}};
    if(request.method==="getAccountInfo")return {result:{value:{owner:"11111111111111111111111111111111",executable:false,data:[]}}};
    if(request.method==="getTokenAccountsByOwner")return {result:{value:[]}};
    if(request.method==="getSignaturesForAddress")return {result:[]};
    throw new Error("Unexpected RPC method: "+request.method);
  });
  await page.getByLabel("Addresses (one per line, up to 50)").fill(ADDRESS);
  await page.getByRole("button",{name:"Check addresses"}).click();
  await expect(page.locator("#status")).toContainText("Checked 1 address");
  await expect(page.locator("#out")).toContainText("Wallet (Ed25519 key)");
  expect(calls).toBeGreaterThan(0);
});

test("invalid addresses are rejected before RPC",async({page})=>{
  let calls=0;
  await mockRpc(page,()=>{calls++;return {result:{value:0}}});
  await page.getByLabel("Addresses (one per line, up to 50)").fill("not-an-address");
  await page.getByRole("button",{name:"Check addresses"}).click();
  await expect(page.locator("#status")).toContainText("Enter at least one valid Solana address");
  expect(calls).toBe(0);
});

test("pasting a seed phrase is blocked",async({page})=>{
  await page.locator("#addrs").evaluate((input,text)=>{
    const clipboard=new DataTransfer();
    clipboard.setData("text/plain",text);
    input.dispatchEvent(new ClipboardEvent("paste",{clipboardData:clipboard,bubbles:true,cancelable:true}));
  },phrase);
  await expect(page.locator("#status")).toContainText("looks like a seed phrase");
  await expect(page.locator("#addrs")).toHaveValue("");
});

test("RPC errors are rendered as an error state",async({page})=>{
  await mockRpc(page,()=>({error:{code:-32000,message:"mock RPC failure"}}));
  await page.getByLabel("Addresses (one per line, up to 50)").fill(ADDRESS);
  await page.getByRole("button",{name:"Check addresses"}).click();
  await expect(page.locator("#out")).toContainText("Could not read this address: mock RPC failure",{timeout:15000});
});

test("CSV and JSON downloads are available after a scan",async({page})=>{
  await mockRpc(page,request=>{
    if(request.method==="getBalance")return {result:{value:0}};
    if(request.method==="getAccountInfo")return {result:{value:null}};
    if(request.method==="getTokenAccountsByOwner")return {result:{value:[]}};
    if(request.method==="getSignaturesForAddress")return {result:[]};
    throw new Error("Unexpected RPC method: "+request.method);
  });
  await page.getByLabel("Addresses (one per line, up to 50)").fill(ADDRESS);
  await page.getByRole("button",{name:"Check addresses"}).click();
  await expect(page.locator("#status")).toContainText("Checked 1 address");
  const csv=page.waitForEvent("download");
  await page.getByRole("button",{name:"Download CSV"}).click();
  expect((await csv).suggestedFilename()).toBe("solana-quantum-readiness.csv");
  const json=page.waitForEvent("download");
  await page.getByRole("button",{name:"Download JSON"}).click();
  expect((await json).suggestedFilename()).toBe("solana-quantum-readiness.json");
});

test("scanner can be reached and operated by keyboard only",async({page})=>{
  await mockRpc(page,request=>{
    if(request.method==="getBalance")return {result:{value:0}};
    if(request.method==="getAccountInfo")return {result:{value:null}};
    return {result:[]};
  });
  await page.keyboard.press("Tab");
  await expect(page.locator(".skip")).toBeFocused();
  await page.keyboard.press("Enter");
  for(let i=0;i<12&&await page.evaluate(()=>document.activeElement.id!=="addrs");i++)await page.keyboard.press("Tab");
  await expect(page.locator("#addrs")).toBeFocused();
  await page.keyboard.type(ADDRESS);
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(page.locator("#status")).toContainText("Checked 1 address");
});

test("mobile viewport has no page-level horizontal overflow",async({page})=>{
  await page.setViewportSize({width:375,height:812});
  await expect(page.locator("h1")).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});

test("light and dark themes remain monochrome",async({page})=>{
  await page.emulateMedia({colorScheme:"light"});
  expect(await page.locator("body").evaluate(el=>getComputedStyle(el).backgroundColor)).toBe("rgb(255, 255, 255)");
  await page.emulateMedia({colorScheme:"dark"});
  expect(await page.locator("body").evaluate(el=>getComputedStyle(el).backgroundColor)).toBe("rgb(0, 0, 0)");
  expect(await page.locator("body").evaluate(el=>getComputedStyle(el).color)).toBe("rgb(255, 255, 255)");
});

test("ML-DSA-44 tool signs and verifies locally with live sizes",async({page})=>{
  await page.getByRole("button",{name:"1. Generate key"}).click();
  await expect(page.locator("#mldsa-sizes")).toContainText("Public key: 1,312 bytes; secret key: 2,560 bytes; signature: 2,420 bytes.");
  await page.getByRole("button",{name:"2. Sign"}).click();
  await expect(page.locator("#mldsa-output")).toContainText("Message signed");
  await page.getByRole("button",{name:"3. Verify"}).click();
  await expect(page.locator("#mldsa-output")).toContainText("Signature is valid");
  await page.getByLabel("Message").fill("changed");
  await page.getByRole("button",{name:"3. Verify"}).click();
  await expect(page.locator("#mldsa-output")).toContainText("Signature is invalid");
});

test("axe reports no accessibility violations",async({page})=>{
  await mockRpc(page,request=>{
    if(request.method==="getBalance")return {result:{value:0}};
    if(request.method==="getAccountInfo")return {result:{value:null}};
    return {result:[]};
  });
  await page.getByLabel("Addresses (one per line, up to 50)").fill(ADDRESS);
  await page.getByRole("button",{name:"Check addresses"}).click();
  await expect(page.locator("#status")).toContainText("Checked 1 address");
  await page.setViewportSize({width:375,height:812});
  await page.emulateMedia({colorScheme:"dark"});
  await page.getByRole("button",{name:"1. Generate key"}).click();
  await page.addScriptTag({url:"/node_modules/axe-core/axe.min.js"});
  const result=await page.evaluate(()=>window.axe.run(document));
  expect(result.violations.map(v=>({id:v.id,help:v.help,nodes:v.nodes.map(n=>n.target)}))).toEqual([]);
});
