import assert from "node:assert/strict";
import {createAudio3d} from "../audio3d.mjs";

const storage = new Map([["fluteEdu.v2", JSON.stringify({soundOn:false})]]);
Object.defineProperty(globalThis, "localStorage", {configurable:true, value:{
  getItem:key => storage.get(key) ?? null,
  setItem:(key,value) => storage.set(key, value)
}});
class Param {
  constructor(){ this.value = 0; this.events=[]; }
  setValueAtTime(...args){ this.events.push(["set", ...args]); }
  setTargetAtTime(...args){ this.events.push(["target", ...args]); }
  cancelScheduledValues(...args){ this.events.push(["cancel", ...args]); }
}
class Node {
  constructor(type){
    this.typeName=type;
    this.gain=new Param(); this.frequency=new Param(); this.Q=new Param();
    this.disconnected=false; this.startTimes=[]; this.stopTimes=[];
  }
  connect(target){ this.target=target; }
  disconnect(){ this.disconnected=true; }
  start(...args){ this.startTimes.push(args); }
  stop(...args){ this.stopTimes.push(args); }
}
let contexts=[];
class FakeAudioContext {
  constructor(){
    this.state="suspended"; this.currentTime=0; this.sampleRate=8000;
    this.destination=new Node("dest"); this.nodes=[]; this.resumeCalls=0;
    contexts.push(this);
  }
  node(type){ const n=new Node(type); this.nodes.push(n); return n; }
  createGain(){ return this.node("gain"); }
  createBiquadFilter(){ return this.node("filter"); }
  createOscillator(){ return this.node("oscillator"); }
  createBufferSource(){ return this.node("noise"); }
  createBuffer(_channels,length){ return {getChannelData:() => new Float32Array(length)}; }
  resume(){ this.resumeCalls++; this.state="running"; return Promise.resolve(); }
  close(){ this.state="closed"; return Promise.resolve(); }
}
globalThis.AudioContext = FakeAudioContext;
const doc = new EventTarget(); doc.hidden=false;
Object.defineProperty(globalThis, "document", {configurable:true,value:doc});
const changes = [], errors = [];
const audio = createAudio3d({onChange:v => changes.push(v), onError:e => errors.push(e)});

assert.equal(audio.enabled,false,"migrate old muted preference");
assert.equal(contexts.length,0,"lazy audio");
assert.equal(audio.play(69),false,"muted note is ignored");
assert.equal(contexts.length,0);
assert.equal(audio.setEnabled(true),true);
assert.deepEqual(changes,[true]);
assert.equal(storage.get("fluteEdu.3dSound"),"on");
assert.equal(contexts.length,1);
const ctx = contexts[0];
assert.equal(ctx.resumeCalls,1);
assert.equal(audio.play(69),true);
assert.deepEqual(ctx.nodes.filter(n=>n.typeName==="oscillator").map(n=>n.frequency.value),[440,880,1320],"existing harmonics at A4");
assert.equal(ctx.nodes.filter(n=>n.typeName==="noise").length,1);
assert.equal(audio.play(NaN),false,"invalid pitch rejected");
for (let i=0;i<8;i++) assert.equal(audio.play(60+i,.5,"quiz"),true);
const activeSources=ctx.nodes.filter(n=>["oscillator","noise"].includes(n.typeName)&&!n.disconnected);
assert.equal(activeSources.length,12,"3 voice cap includes noise sources");
audio.stopKind("quiz");
assert.ok(activeSources.every(n=>n.stopTimes.length>=2),"category playback stopped");
audio.setEnabled(false);
assert.equal(storage.get("fluteEdu.3dSound"),"off");
assert.deepEqual(changes,[true,false]);
assert.ok(activeSources.every(n=>n.disconnected),"mute immediately removes every voice");
assert.equal(audio.play(60),false);
assert.equal(audio.setEnabled(true),true);
audio.play(60,1,"autoplay");
doc.hidden=true; doc.dispatchEvent(new Event("visibilitychange"));
assert.ok(ctx.nodes.filter(n=>["oscillator","noise"].includes(n.typeName)).every(n=>n.disconnected),"background cancels sources");
audio.dispose();
assert.equal(ctx.state,"closed");
assert.equal(audio.play(60),false);
assert.equal(errors.length,0);
const migrated=createAudio3d();
assert.equal(migrated.enabled,true,"new 3D preference takes precedence over old mute");
migrated.dispose();

delete globalThis.AudioContext;
const unsupportedErrors=[];
const noAudio=createAudio3d({onError:m=>unsupportedErrors.push(m)});
assert.equal(noAudio.play(60),false,"unsupported context returns false without throwing");
assert.equal(unsupportedErrors.length,1);
noAudio.dispose();
console.log("PASS audio migration, lazy unlock, original harmonics, mute, voice limit, visibility, unsupported API");
