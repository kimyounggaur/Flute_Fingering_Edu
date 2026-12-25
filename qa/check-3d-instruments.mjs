#!/usr/bin/env node
/**
 * 알토 · 피콜로 · 베이스: 운지표 · 3D 모델 · 손 데이터가 서로 맞는지 검사합니다.
 * 의존성 없음 · Node 18+ · 실행: node qa/check-3d-instruments.mjs
 *
 *  1. 운지표가 그 악기에 있는 키만 쓰는가, 실제로 울리는 음이 맞는가
 *  2. 모든 키에 누를 수 있는 3D 부품이 있는가
 *  3. 모든 운지의 손 모양이 있고, 손 자세를 계산한 키 위치가 지금 instruments3d.mjs와 같은가
 *  4. 누르는 손끝이 눌린 키의 윗면에 실제로 닿는가
 */
import { readFileSync } from "node:fs";
import vm from "node:vm";
import assert from "node:assert/strict";
import { INSTRUMENTS, SPECS, FINGERS_OF, instrumentNotes, pitchName, buildModel } from "../instruments3d.mjs";

const root = new URL("../", import.meta.url), read = file => readFileSync(new URL(file, root), "utf8");
const page = read("index.html");
const data = page.match(/\/\* @FINGERING-DATA-START \*\/([\s\S]*?)\/\* @FINGERING-DATA-END \*\//)[1];
const { NOTES, KEY_IDS } = JSON.parse(JSON.stringify(vm.runInNewContext(`${data}\n({NOTES,KEY_IDS})`))); // 다른 realm 객체 → 일반 객체
const fingerKeys = JSON.parse(JSON.stringify(vm.runInNewContext(`(${page.match(/const FINGER_KEYS = (\{[\s\S]*?\n  \});/)[1]})`)));
const folder = /HAND_DIR = "\.\/(vendor\/human-hands-[^"]+)"/.exec(page)[1];
const { decodeHands, subdivider, shapeName, LEFT_KEYS } = await import(new URL(`${folder}/human-hands.js`, root));
const CONTACT_MM = 2.5;

assert.deepEqual(FINGERS_OF, fingerKeys, "담당 손가락이 index.html FINGER_KEYS와 같아야 합니다");
assert.deepEqual(Object.keys(INSTRUMENTS), ["flute", "alto", "piccolo", "bass"]);
assert.equal(instrumentNotes("flute", NOTES), NOTES, "플루트 운지표는 원본 그대로");
/* 적힌 C4가 울리는 음: 알토 G3 · 베이스 C3 · 피콜로 C5 */
for (const [id, name] of [["flute", "C4"], ["alto", "G3"], ["bass", "C3"], ["piccolo", "C5"]])
  assert.equal(pitchName(60 + INSTRUMENTS[id].transpose).name, name, `${id}의 실제 소리`);

const piccolo = instrumentNotes("piccolo", NOTES);
assert.deepEqual(NOTES.filter(n => !piccolo.some(p => p.id === n.id)).map(n => n.id), ["C4", "Cs4"], "피콜로에 없는 음");
for (const id of ["Cs6", "Fs6", "Gs6"]){
  const note = piccolo.find(n => n.id === id), flute = NOTES.find(n => n.id === id);
  assert.notDeepEqual(note.keys, flute.keys, `피콜로 ${id} 기본 운지`);
  assert.deepEqual(note.alt[0].keys, flute.keys, `피콜로 ${id}: 플루트식은 대체 운지`);
}

const problems = [], report = [];
for (const [id, spec] of Object.entries(SPECS)){
  const notes = instrumentNotes(id, NOTES), keyIds = KEY_IDS.filter(key => key in spec.keys);
  assert.deepEqual(Object.keys(spec.keys).sort(), [...keyIds].sort(), `${id}: 모르는 키가 있어요`);
  notes.forEach(note => [note.keys, ...note.alt.map(a => a.keys)].flat().forEach(key => assert.ok(key in spec.keys, `${id} ${note.id}: 없는 키 ${key}`)));

  /* 2. 3D 모델 */
  const model = buildModel(id, { detail: 0.6 });
  const node = name => model.nodes.find(n => n.name === name);
  for (const n of model.nodes){
    assert.ok(Math.abs(n.angle) <= (n.kind === "cup" ? 0.6 : 0.34) + 1e-9, `${id} ${n.name}: 눌리는 각도`); // 피콜로의 작은 트릴 컵은 많이 돈다
    for (const mesh of n.meshes) assert.ok(mesh.position.every(Number.isFinite) && mesh.normal.every(Number.isFinite), `${id} ${n.name}: 좌표`);
  }
  for (const key of keyIds){
    const part = model.keys[key];
    assert.ok(part.moves.includes(`key_${key}`) && node(`key_${key}`).meshes.length, `${id} ${key}: 누를 부품이 없어요`);
    assert.ok(part.paint.every(name => node(name)), `${id} ${key}: 색칠할 부품`);
  }

  /* 3. 손 데이터 */
  const saved = JSON.parse(read(`${folder}/${id}-hands.json`)), hands = decodeHands(saved);
  const owner = Object.fromEntries(Object.entries(FINGERS_OF).flatMap(([side, fingers]) => Object.entries(fingers).flatMap(([finger, keys]) => keys.filter(key => key in spec.keys).map(key => [key, `${side} ${finger}`]))));
  assert.deepEqual(saved.fingers, owner, `${id}: 손 자세의 담당 손가락`);
  const expected = JSON.parse(JSON.stringify(Object.fromEntries(Object.entries(spec.keys).map(([key, { pivot, ...rest }]) => [key, pivot ? { ...rest, pivot } : rest]))));
  assert.deepEqual(saved.keys, expected, `${id}: 키 위치가 바뀌었어요 — 손 자세를 다시 만들어야 합니다 (tools/instruments/README.md)`);
  const fingerings = notes.flatMap(note => [[note.id, note.keys], ...note.alt.map(a => [`${note.id}(${a.name})`, a.keys])]);
  for (const [label, keys] of fingerings) for (const side of ["L", "R"]){
    const want = keys.filter(key => LEFT_KEYS.includes(key) === (side === "L")).sort().join("+");
    if (shapeName(hands.names(side), side, keys) !== want) problems.push(`${id} ${label}: ${side === "L" ? "왼손" : "오른손"} 모양 "${want}"이 없어요`);
  }

  /* 4. 눌린 키의 윗면(컵은 원, 판은 직사각형)과 손 표면 사이 거리. 화면처럼 축 둘레로 돌린 자리에서 잰다.
        풋관의 넓은 판은 새끼손가락이 가장자리 쪽을 누르므로 가운데 한 점이 아니라 면까지 잰다 */
  const level2 = subdivider(hands.level1.triangles, hands.level1.n);
  let contacts = 0, worst = 0;
  for (const side of ["L", "R"]) for (const name of hands.names(side)){
    const V = level2.smooth(hands.level1.smooth(hands.shape(side, name).v));
    for (const key of name ? name.split("+") : []){
      const { pivot, angle } = node(`key_${key}`), data = spec.keys[key];
      const turn = ([x, y, z]) => [x, y * Math.cos(angle) - z * Math.sin(angle), y * Math.sin(angle) + z * Math.cos(angle)];
      const center = turn(model.keys[key].touch.map((v, i) => v - pivot[i])).map((v, i) => v + pivot[i]);
      const [, ny, nz] = turn(model.keys[key].normal);
      const cup = data.kind === "cup", radius = cup ? 0.6 * data.size : 0, half = cup ? null : [data.w / 2 - 0.1, data.h / 2 - 0.1];
      let nearest = Infinity;
      for (let i = 0; i < V.length; i += 3){
        const dx = V[i] - center[0], dy = V[i + 1] - center[1], dz = V[i + 2] - center[2];
        const height = dy * ny + dz * nz, across = dy * -nz + dz * ny; // 면 위의 높이 · 면을 따라 옆으로
        const out = cup ? Math.max(Math.hypot(dx, across) - radius, 0)
          : Math.hypot(Math.max(Math.abs(dx) - half[0], 0), Math.max(Math.abs(across) - half[1], 0));
        nearest = Math.min(nearest, height ** 2 + out ** 2);
      }
      const mm = Math.sqrt(nearest) * 10; contacts++; worst = Math.max(worst, mm);
      if (mm > CONTACT_MM) problems.push(`${id} ${side} "${name}": ${key} 키와 손끝이 ${mm.toFixed(1)}mm 떨어져 있어요`);
    }
  }
  report.push(`${id}: 음 ${notes.length} · 키 ${keyIds.length} · 손 모양 ${hands.names("L").length + hands.names("R").length} · 접촉 ${contacts}곳(최대 ${worst.toFixed(1)}mm)`);
}

if (problems.length){
  console.error("❌ 악기 데이터가 어긋났어요\n" + problems.map(p => "  - " + p).join("\n"));
  process.exit(1);
}
console.log(`✅ 알토 · 피콜로 · 베이스 정상\n  ${report.join("\n  ")}`);
