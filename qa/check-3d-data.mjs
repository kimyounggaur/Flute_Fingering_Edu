#!/usr/bin/env node
/** 3D 운지표의 단일 원본 데이터 및 진입 경로 검사. 실행: node qa/check-3d-data.mjs */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import vm from "node:vm";
import assert from "node:assert/strict";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const NAMES = ["KEY_IDS", "NOTES", "ARIA_FINGER", "KEY_GROUP"];

/** `const NAME = <식>;` 의 <식>을 괄호 짝·문자열·주석을 고려해 잘라 평가한다. */
function readDecl(file, name){
  const text = readFileSync(join(ROOT, file), "utf8");
  const match = new RegExp(`^(?:const|let|var)\\s+${name}\\s*=`, "m").exec(text);
  if (!match) throw new Error(`${file}: ${name} 선언을 찾지 못했어요`);
  let i = match.index + match[0].length, depth = 0;
  const begin = i;
  for (; i < text.length; i++){
    const ch = text[i];
    if (ch === '"' || ch === "'" || ch === "`"){
      for (i++; text[i] !== ch; i++) if (text[i] === "\\") i++;
    } else if (text.startsWith("//", i)){
      i = text.indexOf("\n", i);
    } else if (text.startsWith("/*", i)){
      i = text.indexOf("*/", i) + 1;
    } else if ("([{".includes(ch)) depth++;
    else if (")]}".includes(ch)) depth--;
    else if (ch === ";" && depth === 0) break;
  }
  const value = vm.runInNewContext(`(${text.slice(begin, i)})`, {}, { timeout:1000 });
  return JSON.parse(JSON.stringify(value)); // 다른 realm 객체 → 일반 객체
}

const problems = [];
const primary = Object.fromEntries(NAMES.map(name => [name, readDecl("index.html", name)]));
const html = readFileSync(join(ROOT, "index.html"), "utf8");
const alias = readFileSync(join(ROOT, "3d.html"), "utf8");
assert.match(html, /id="stage3d"/, "기본 화면은 3D여야 합니다");
assert.doesNotMatch(html, /back-2d|fallback-2d|open-3d|2D 운지표/, "2D 전환 UI는 없어야 합니다");
assert.ok(alias.includes('location.replace("./" + location.search + location.hash)'), "이전 3D 주소는 쿼리를 보존합니다");
assert.doesNotMatch(alias, /id="(?:stage3d|stage)"/, "이전 주소는 별도 앱을 실행하지 않습니다");
/* 기본 무결성 */
const { KEY_IDS, NOTES, ARIA_FINGER, KEY_GROUP } = primary;
if (KEY_IDS.length !== 15 || new Set(KEY_IDS).size !== 15) problems.push("키 15개가 고유해야 합니다");
if (new Set(NOTES.map(n => n.id)).size !== 37) problems.push("37음 ID가 고유해야 합니다");
if (NOTES.length !== 37) problems.push(`NOTES 개수 ${NOTES.length} (37이어야 함)`);
NOTES.forEach((note, index) => {
  if (note.midi !== 60 + index) problems.push(`${note.id}: midi ${note.midi} (기대값 ${60 + index})`);
  [note.keys, ...note.alt.map(alt => alt.keys)].flat().forEach(key => {
    if (!KEY_IDS.includes(key)) problems.push(`${note.id}: 알 수 없는 키 "${key}"`);
  });
});
KEY_IDS.forEach(key => {
  if (!ARIA_FINGER[key]) problems.push(`ARIA_FINGER에 ${key}가 없어요`);
  if (!KEY_GROUP[key]) problems.push(`KEY_GROUP에 ${key}가 없어요`);
});

/* 키보드 단축키 표의 무결성 */
const shortcuts = readDecl("index.html", "NOTE_SHORTCUTS");
let shortcutCount = 0;
const shortcutOwner = new Map();
for (const [modifier, map] of Object.entries(shortcuts)){
  for (const [code, id] of Object.entries(map)){
    shortcutCount++;
    if (!/^Digit[0-9]$/.test(code)) problems.push(`NOTE_SHORTCUTS.${modifier}.${code}: 키보드 위쪽 줄 숫자(Digit0~Digit9)만 써요`);
    if (!NOTES.some(note => note.id === id)) problems.push(`NOTE_SHORTCUTS.${modifier}.${code}: 없는 음 "${id}"`);
    if (shortcutOwner.has(id)) problems.push(`NOTE_SHORTCUTS.${modifier}.${code}: "${id}"에 단축키가 둘이에요 (${shortcutOwner.get(id)}와 겹침)`);
    shortcutOwner.set(id, `${modifier}.${code}`);
  }
}

if (shortcutCount !== 24) problems.push(`단축키 개수 ${shortcutCount} (24이어야 함)`);
if (problems.length){
  console.error("❌ 3D 운지 데이터가 올바르지 않아요\n" + problems.map(p => "  - " + p).join("\n"));
  process.exit(1);
}
console.log(`✅ 3D 운지 데이터 및 기본 진입 경로 정상 (KEY_IDS ${KEY_IDS.length} · NOTES ${NOTES.length} · ARIA_FINGER ${Object.keys(ARIA_FINGER).length} · KEY_GROUP ${Object.keys(KEY_GROUP).length} · 단축키 ${shortcutCount})`);
