// 알토 · 피콜로 · 베이스의 치수 · 운지 · 3D 모양을 JSON으로 찍는다. 화면과 손 데이터 만들기가 같은 값을 쓰게 하기 위한 것.
// 사용: node read_instruments.mjs
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { SPECS, FINGERS_OF, buildParts, instrumentNotes } from "../../instruments3d.mjs";

const page = readFileSync(new URL("../../index.html", import.meta.url), "utf8");
const data = page.match(/\/\* @FINGERING-DATA-START \*\/([\s\S]*?)\/\* @FINGERING-DATA-END \*\//)[1];
const { NOTES } = vm.runInNewContext(`${data}\n({NOTES})`);

const out = {};
for (const [id, spec] of Object.entries(SPECS)){
  const keys = Object.fromEntries(Object.entries(spec.keys).map(([key, { pivot, ...rest }]) => [key, pivot ? { ...rest, pivot } : rest]));
  const owner = Object.fromEntries(Object.entries(FINGERS_OF).flatMap(([side, fingers]) =>
    Object.entries(fingers).flatMap(([finger, list]) => list.filter(key => key in spec.keys).map(key => [key, [side.toLowerCase(), finger]]))));
  const fingerings = [...new Set(instrumentNotes(id, NOTES).flatMap(note => [note.keys, ...note.alt.map(a => a.keys)]).map(list => list.join("+")))].map(list => list.split("+"));
  out[id] = { R: spec.R, keys, owner, fingers: FINGERS_OF, fingerings,
    nodes: buildParts(id).nodes.map(node => ({ pivot: node.pivot, angle: node.angle || 0, movers: node.movers, parts: node.parts.map(([, V, F]) => [V, F]) })) };
}
process.stdout.write(JSON.stringify(out));
