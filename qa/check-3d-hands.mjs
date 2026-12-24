#!/usr/bin/env node
/**
 * 3D 사람 손(vendor/human-hands-*)이 운지 데이터와 플루트 치수에 맞는지 검사합니다.
 * 의존성 없음 · Node 18+ · 실행: node qa/check-3d-hands.mjs
 *
 *  1. 모든 운지(대체 운지 포함)에 왼손·오른손 모양이 빠짐없이 있는가
 *  2. 손 자세를 계산할 때 쓴 키 위치(KEY3D)와 담당 손가락(FINGER_KEYS)이 지금 index.html과 같은가
 *  3. 누르는 손끝이 눌린 키 위에 실제로 닿는가
 * 키 위치를 고쳐서 2·3에 걸리면 손 자세를 다시 계산해야 합니다 (tools/human-hands/README.md).
 */
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import vm from "node:vm";
import { isDeepStrictEqual } from "node:util";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const page = readFileSync(join(ROOT, "index.html"), "utf8"), worker = readFileSync(join(ROOT, "sw.js"), "utf8");
const folder = /HAND_DIR = "\.\/(vendor\/human-hands-[^"]+)"/.exec(page)?.[1];
const problems = [];
const CONTACT_MM = 2.5; // 손끝 표면의 점 간격(약 1mm)까지 넣은 여유

/** 들여쓴 `const NAME = <식>;` 의 <식>을 평가한다 */
function readConst(name, scope = {}){
  const match = new RegExp(`^\\s*const\\s+${name}\\s*=`, "m").exec(page);
  if (!match) throw new Error(`index.html: ${name} 선언을 찾지 못했어요`);
  let i = match.index + match[0].length, depth = 0;
  const begin = i;
  for (; i < page.length; i++){
    const ch = page[i];
    if (ch === '"' || ch === "'"){ for (i++; page[i] !== ch; i++) if (page[i] === "\\") i++; }
    else if (page.startsWith("//", i)) i = page.indexOf("\n", i);
    else if ("([{".includes(ch)) depth++;
    else if (")]}".includes(ch)) depth--;
    else if (ch === ";" && depth === 0) break;
  }
  return JSON.parse(JSON.stringify(vm.runInNewContext(`(${page.slice(begin, i)})`, scope, { timeout:1000 })));
}
const number = name => Number(new RegExp(`\\b${name} = (-?[\\d.]+)`).exec(page)[1]);
const CUP_PHI = number("CUP_PHI"), ROD_PHI = number("ROD_PHI"), R = number("R");
const KEY3D = readConst("KEY3D", { CUP_PHI, ROD_PHI }), FINGER_KEYS = readConst("FINGER_KEYS"), NOTES = readConst("NOTES");

if (!folder) throw new Error("index.html: HAND_DIR을 찾지 못했어요");
const { decodeHands, subdivider, shapeName, LEFT_KEYS } = await import(join(ROOT, folder, "human-hands.js"));
const data = JSON.parse(readFileSync(join(ROOT, folder, "flute-hands.json"), "utf8")), hands = decodeHands(data);

/* 0. 파일과 오프라인 목록 */
for (const file of ["human-hands.js", "flute-hands.json", "LICENSE-MHR.txt", "README.md"])
  if (!readdirSync(join(ROOT, folder)).includes(file)) problems.push(`${folder}/${file} 파일이 없어요`);
if (!worker.includes(`"./${folder}"`)) problems.push(`sw.js의 HAND_DIR이 ./${folder}가 아니에요 (오프라인에서 사람 손이 안 나와요)`);

/* 1. 운지마다 딱 맞는 손 모양 */
const fingerings = NOTES.flatMap(note => [[note.id, note.keys], ...note.alt.map(alt => [`${note.id}(${alt.name})`, alt.keys])]);
for (const [label, keys] of fingerings){
  for (const side of ["L", "R"]){
    const want = keys.filter(key => LEFT_KEYS.includes(key) === (side === "L")).sort().join("+");
    if (shapeName(hands.names(side), side, keys) !== want) problems.push(`${label}: ${side === "L" ? "왼손" : "오른손"} 모양 "${want}"이 없어요`);
  }
}

/* 2. 자세를 계산한 조건 = 지금 화면의 조건 */
for (const key of Object.keys(KEY3D))
  if (!isDeepStrictEqual(KEY3D[key], data.keys[key])) problems.push(`KEY3D.${key}: index.html=${JSON.stringify(KEY3D[key])} / 손 자세 계산=${JSON.stringify(data.keys[key])}`);
const owner = Object.fromEntries(Object.entries(FINGER_KEYS).flatMap(([side, fingers]) => Object.entries(fingers).flatMap(([finger, keys]) => keys.map(key => [key, `${side} ${finger}`]))));
for (const key of Object.keys(KEY3D))
  if (owner[key] !== data.fingers[key]) problems.push(`${key}: index.html은 ${owner[key]}, 손 자세는 ${data.fingers[key]} 손가락으로 눌러요`);

/* 3. 눌린 키 윗면의 가운데와 손 표면 사이 거리 (index.html buildKey · applyKeyVisual과 같은 계산) */
const rad = degrees => degrees * Math.PI / 180;
const ring = (x, phi, r) => [x, r * Math.cos(rad(phi)), -r * Math.sin(rad(phi))], normal = phi => ring(0, phi, 1);
const turn = ([x, y, z], a) => [x, y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)];
const add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k);
function pressedTouch({ x, phi, rodPhi, kind }){
  const n = normal(phi);
  if (kind === "roller") return add(ring(x, phi, R + 0.52), n, 0.34 - 0.22);
  const pivot = ring(x, rodPhi, R + 0.42), face = ring(x, phi, R + 0.62), arm = add(face, pivot, -1);
  const radius = a => { const p = add(pivot, turn(arm, a)); return Math.hypot(p[1], p[2]); };
  const angle = 0.22 * (radius(0.2) < radius(-0.2) ? 1 : -1);
  return add(pivot, turn(add(arm, n, kind === "cup" ? 0.13 : 0.08), angle));
}
const level2 = subdivider(hands.level1.triangles, hands.level1.n);
let contacts = 0, worst = 0;
for (const side of ["L", "R"]){
  for (const name of hands.names(side)){
    const V = level2.smooth(hands.level1.smooth(hands.shape(side, name).v));
    for (const key of name ? name.split("+") : []){
      const [x, y, z] = pressedTouch(KEY3D[key]); let nearest = Infinity;
      for (let i = 0; i < V.length; i += 3) nearest = Math.min(nearest, (V[i] - x) ** 2 + (V[i + 1] - y) ** 2 + (V[i + 2] - z) ** 2);
      const mm = Math.sqrt(nearest) * 10; contacts++; worst = Math.max(worst, mm);
      if (mm > CONTACT_MM) problems.push(`${side} "${name}": ${key} 키와 손끝이 ${mm.toFixed(1)}mm 떨어져 있어요`);
    }
  }
}

if (problems.length){
  console.error("❌ 3D 사람 손이 운지·치수와 어긋났어요\n" + problems.map(p => "  - " + p).join("\n"));
  process.exit(1);
}
console.log(`✅ 3D 사람 손 정상 (운지 ${fingerings.length} · 손 모양 ${hands.names("L").length + hands.names("R").length} · 누르는 접촉 ${contacts}곳, 가장 먼 곳 ${worst.toFixed(1)}mm)`);
