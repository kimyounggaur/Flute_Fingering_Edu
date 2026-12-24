// index.html에 적힌 플루트 치수와 운지를 읽어 JSON으로 찍는다. 화면과 자세 계산이 같은 값을 쓰게 하기 위한 것.
// 사용: node read_page.mjs ../../index.html
import { readFileSync } from "node:fs";
import vm from "node:vm";

const text = readFileSync(process.argv[2], "utf8");
const number = name => Number(new RegExp(`\\b${name} = (-?[\\d.]+)`).exec(text)[1]);
const scope = { CUP_PHI: number("CUP_PHI"), ROD_PHI: number("ROD_PHI") };
function declaration(name){
  const match = new RegExp(`const\\s+${name}\\s*=`).exec(text);
  let i = match.index + match[0].length, depth = 0;
  const begin = i;
  for (; ; i++){
    const ch = text[i];
    if (ch === '"'){ for (i++; text[i] !== '"'; i++); }
    else if (text.startsWith("//", i)) i = text.indexOf("\n", i);
    else if ("([{".includes(ch)) depth++;
    else if (")]}".includes(ch)) depth--;
    else if (ch === ";" && depth === 0) break;
  }
  return vm.runInNewContext(`(${text.slice(begin, i)})`, scope);
}
const calls = name => [...text.matchAll(new RegExp(`(?<!function )\\b${name}\\(([^)\\[]*)`, "g"))]
  .map(m => m[1].split(",").map(v => v.trim()).filter(Boolean).map(v => scope[v] ?? Number(v)));

const notes = declaration("NOTES");
console.log(JSON.stringify({
  tube: number("R"),
  keys: declaration("KEY3D"),
  fingers: declaration("FINGER_KEYS"),
  cups: calls("staticCup"),                                   // [x, 각도, 반지름]
  rods: calls("addRod").map(([phi, x0, x1]) => [phi, x0, x1]),
  fingerings: [...new Set(notes.flatMap(n => [n.keys, ...n.alt.map(a => a.keys)]).map(keys => keys.join("+")))]
}));
