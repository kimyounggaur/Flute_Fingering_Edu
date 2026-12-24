#!/usr/bin/env node
/** Verify print coverage, 3D images, exact-key fallback and restoration without a DOM/WebGL browser. */
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { buildPrintMarkup,createPrint3d } from '../print3d.mjs';
const index=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const data=index.match(/\/\* @FINGERING-DATA-START \*\/([\s\S]*?)\/\* @FINGERING-DATA-END \*\//)?.[1];
assert.ok(data,'shared note data block must exist');
const {NOTES:notes,KEY_IDS:keyIds,ARIA_FINGER:ariaFinger,KEY_GROUP:keyGroup}=vm.runInNewContext(`${data}\n({NOTES,KEY_IDS,ARIA_FINGER,KEY_GROUP})`);
const args={notes,keyIds,ariaFinger,keyGroup};
const chart=buildPrintMarkup(args);
assert.equal([...chart.matchAll(/data-octave="\d+"/g)].length,3);
assert.equal([...chart.matchAll(/data-note="([^"]+)"/g)].length,37);
assert.deepEqual([...chart.matchAll(/data-note="([^"]+)"/g)].map(m=>m[1]),Array.from(notes,n=>n.id));
assert.equal([...chart.matchAll(/class="p3-picture p3-fallback"/g)].length,37);
assert.equal([...chart.matchAll(/aria-label="누르는 키:/g)].length,37);
assert.ok(chart.includes('● 누름 · ○ 뗌'));
for(const name of Object.values(ariaFinger))assert.ok(chart.includes(name),name);
for(const note of notes){
 const printed=chart.split(`data-note="${note.id}"`)[1].split('</article>')[0];
 for(const key of note.keys)assert.ok(printed.includes(ariaFinger[key]), `${note.id} missing ${key}`);
}
const pic='data:image/jpeg;base64,AA==';
const partial=buildPrintMarkup({...args,snapshots:new Map([['C4:-1',pic]])});
assert.equal([...partial.matchAll(/class="p3-picture p3-rendered"/g)].length,1);
assert.equal([...partial.matchAll(/class="p3-picture p3-fallback"/g)].length,36);
assert.ok(!buildPrintMarkup({...args,snapshots:new Map([['C4:-1','https://example.invalid/img.jpg']])}).includes('https://example.invalid'));
const current=buildPrintMarkup({...args,kind:'current',selection:{id:'As4',altIndex:0},snapshots:new Map([['As4:0',pic]])});
assert.equal([...current.matchAll(/data-note="([^"]+)"/g)].length,1);
assert.ok(current.includes('data-note="As4" data-alt-index="0"'));
assert.ok(current.includes('엄지 B♭(브리치알디)'));
assert.ok(current.includes(ariaFinger.thumbBb));
assert.ok(current.includes('p3-rendered'));
assert.ok(buildPrintMarkup({...args,kind:'current',selection:{id:'C4',altIndex:0}}).includes('data-note="C4" data-alt-index="-1"'));
// Exercise controller using a minimal mock document and the real data.
let sheet,style,printed='',listeners={},events=[];
function makeElement(tag){
 return {tag,innerHTML:'',setAttribute(){},remove(){this.removed=true;},querySelectorAll(){return [...this.innerHTML.matchAll(/<img /g)].map(()=>({decode:()=>Promise.resolve()}));}};
}
globalThis.document={createElement:makeElement,head:{appendChild(e){style=e}},body:{appendChild(e){sheet=e}}};
globalThis.window={addEventListener(type,fn){listeners[type]=fn},removeEventListener(type){delete listeners[type]},print(){printed=sheet.innerHTML;listeners.afterprint?.()}};
const controller=createPrint3d({...args,getSelection:()=>({noteId:'As4',altIndex:0}),beforePrepare(){events.push('before');return 'token';},capture(id,alt){events.push([id,alt]); if(id==='D4') throw new Error('WebGL lost'); return pic;},afterPrepare(token){assert.equal(token,'token');events.push('after');}});
assert.equal(style.id,'print3d-style');assert.ok(style.textContent.includes('@page {size:A4 portrait'));
assert.equal([...sheet.innerHTML.matchAll(/class="p3-picture p3-fallback"/g)].length,37);
await controller.printAll();
assert.equal(events[0],'before');assert.equal(events.at(-1),'after');assert.equal(events.length,39);
assert.equal([...printed.matchAll(/class="p3-picture p3-rendered"/g)].length,36);
assert.equal([...printed.matchAll(/class="p3-picture p3-fallback"/g)].length,1);
assert.equal([...sheet.innerHTML.matchAll(/class="p3-picture p3-fallback"/g)].length,37,'native Ctrl+P must still have all 37 fallback cards');
events=[];await controller.printCurrent();
assert.equal(JSON.stringify(events),JSON.stringify(['before',['As4',0],'after']));
assert.ok(printed.includes('data-note="As4" data-alt-index="0"'));
assert.equal([...printed.matchAll(/data-note="([^"]+)"/g)].length,1);
controller.destroy();assert.ok(style.removed&&sheet.removed&&!listeners.afterprint);
console.log('PASS print: 37 standard notes / 3 octave pages / selected alternate / snapshot failure / before-after restoration / native fallback');
