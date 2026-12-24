import assert from "node:assert/strict";
import {readFileSync,existsSync} from "node:fs";
import vm from "node:vm";
const root=new URL("../",import.meta.url), read=f=>readFileSync(new URL(f,root),"utf8");
const html=read("index.html"), sw=read("sw.js");
for(const f of ["quiz3d.mjs","audio3d.mjs","print3d.mjs"]){
  assert.ok(html.includes(`from "./${f}"`),f+" imported by app");
  assert.ok(sw.includes(`"./${f}"`),f+" cached offline");
  assert.ok(existsSync(new URL(f,root)));
}
for(const id of ["sound-toggle","print-btn","print-current-btn","mode-nav","quiz-panel","autoplay-bpm"]) assert.ok(html.includes(`id="${id}"`),id+" present");
for(const mode of ["learn","quiz1","quiz2","speed"])assert.ok(html.includes(`data-mode-target="${mode}"`));
assert.match(html,/viewer\.onKeyClick\(mode==="quiz2"\?id=>quiz3d\?\.toggleKey\(id\)/);
assert.match(html,/raycaster\.intersectObject\(flute, true\)/);
assert.match(html,/quiz3d\?\.handleNote\(shortcutNote\)/);
assert.match(html,/viewer\.capturePrintKeys\(activeKeys\(n,alt\)\)/);
assert.match(html,/viewer\?\.endPrintCapture\(\)/);
assert.match(html,/\!\["deep-link","restore"\]\.includes\(source\)/);
assert.match(html,/quiz3d\?\.pause\(\)/);
assert.doesNotMatch(html,/back-2d|fallback-2d|open-3d|2D 운지표/);
/* Simulate SW with all installed files and an offline request under both deployment scopes. */
for(const scope of ["https://app.example/","https://app.example/flute/"]){
 const handlers={},items=new Map();let skipped=false,claimed=false,deleted=[];
 const cache={async addAll(urls){for(const url of urls){const path=url.slice(scope.length);assert.ok(existsSync(new URL(path,root)),path);items.set(url,path)}},async match(key,opt){const url=typeof key==="string"?key:key.url;return items.get(opt?.ignoreSearch?url.split("?")[0]:url)},async put(k,v){items.set(k,v)}};
 const ctx={URL,self:{location:new URL(scope),registration:{scope},addEventListener:(type,fn)=>handlers[type]=fn,skipWaiting:()=>{skipped=true},clients:{claim:()=>{claimed=true}}},caches:{open:async()=>cache,keys:async()=>["flute-edu-v3.0.0","flute-edu-v3.1.0","flute-edu-v3.1.1"],delete:async k=>deleted.push(k)},fetch:async()=>{throw Error("offline")}};
 vm.runInNewContext(sw,ctx);
 let wait;handlers.install({waitUntil:p=>wait=p});await wait;assert.ok(skipped);
 handlers.activate({waitUntil:p=>wait=p});await wait;assert.ok(claimed);assert.deepEqual(deleted,["flute-edu-v3.0.0","flute-edu-v3.1.0"]);
 async function get(path,mode="cors"){let res;handlers.fetch({request:{url:scope+path,method:"GET",mode},respondWith:p=>res=p});return await res}
 assert.equal(await get("?note=C5","navigate"),"index.html");
 assert.equal(await get("3d.html?note=As4&alt=0","navigate"),"3d.html");
 for(const f of ["quiz3d.mjs","audio3d.mjs","print3d.mjs"])assert.equal(await get(f),f);
}
console.log("PASS 3D UI wiring and service-worker offline assets (root/subpath)");
