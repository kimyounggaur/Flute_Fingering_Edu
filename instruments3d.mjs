/* =====================================================================
   악기 — 알토 · 피콜로 · 베이스 플루트의 운지와 3D 모델 (플루트 모델은 index.html)
   · 치수는 야마하 YFL-A421 · YPC-62 · YFL-B441의 공식 제품 사진에서 잰 값과 추정값 (docs/3d-view.md). 로고 · 각인은 넣지 않는다
   · 모델 파일 없이 여기서 만든다. three.js를 쓰지 않아 QA와 손 자세 도구도 같은 코드를 읽는다
   · 좌표는 index.html과 같다: cm, 관 축 = X(머리 → 발), 위 = +Y, 연주자 쪽 = +Z. φ: 0 = 위, + = 관객 쪽
   ===================================================================== */

/* ---------------------------------------------------------------------
   1. 치수
   keys:  키 → 누르는 곳. r = 관 중심에서 누르는 면까지, n = 면이 향하는 각도, pivot = 키가 도는 축 [φ, r] (없으면 main)
   cups:  구멍을 덮는 컵 [x, φ, r, 반지름, 축 [φ, r], 평소에 열려 있으면 1]
   rods:  [φ, r, 반지름, x0, x1]     hinge: 눈에 보이는 축과 팔의 길 [x, φ, r, 거쳐 가는 점들]
   support · thumb · rest: 왼손 받침 · 오른손 엄지 · 왼손 손받침
   --------------------------------------------------------------------- */
const cup = (x, phi, r, size, n = phi, pivot = null) => ({ kind:"cup", x, phi, r, n, size, pivot });
const plate = (x, phi, r, w, h, n = phi, pivot = null) => ({ kind:"plate", x, phi, r, n, w, h, pivot });
const roller = (x, phi, r, length, radius, n = phi, pivot = null) => ({ kind:"roller", x, phi, r, n, w:length, h:2 * radius, pivot });

const MAIN = [-44, 2.50], BMAIN = [-43, 3.00], PMAIN = [-40, 1.62];
export const SPECS = {
  alto: {
    model:"YFL-A421", R:1.23, x0:3.4, x1:68.0, travel:.26, main:MAIN, footX:51.3, body:[12.6, 51.25], rodR:.17,
    keys:{
      thumbBb:plate(18.60, -128, 1.80, 1.3, 1.2, -128, [-66, 1.80]), thumbB:plate(20.30, -132, 1.80, 1.9, 1.3, -132, [-70, 1.80]),
      L1:cup(17.11, 5, 2.70, .74), L2:cup(20.94, 8, 2.45, .74), L3:cup(23.00, 19, 2.65, .74), gis:plate(23.20, 73, 2.52, 2.0, 1.0, 48, [33, 1.78]),
      bbSide:plate(40.30, -38, 2.88, 1.0, .75, -40, [-66, 1.95]), tr1:plate(43.73, -22, 2.45, .55, 1.05), tr2:plate(47.20, -23, 2.45, .55, 1.05),
      R1:cup(42.90, 5, 2.50, .70), R2:cup(45.62, 13, 2.50, .70), R3:cup(48.47, 9, 2.50, .70),
      eb:plate(50.37, -47, 2.30, 1.55, 1.6, -42, [0, 1.92]), lowCis:plate(51.82, -62, 2.64, 2.0, 1.1, -36, [0, 1.92]), lowC:roller(51.95, -37, 2.15, 1.45, .27, -33, [0, 1.92])
    },
    cups:{ Cis:[19.05, -8, 2.10, .60, MAIN, 1], B:[25.90, 8, 2.23, 1.25, MAIN, 1], Bb:[28.77, 8, 2.23, 1.25, MAIN, 1], A:[31.80, 21, 2.23, 1.25, MAIN, 1], Gis2:[34.98, 21, 2.23, 1.25, MAIN, 1],
      G:[38.03, 8, 2.23, 1.25, MAIN, 1], Fis:[41.48, 8, 2.23, 1.25, MAIN, 1], F:[45.23, 8, 2.23, 1.25, MAIN, 1], E:[49.12, 8, 2.23, 1.25, MAIN, 1],
      Dis:[53.33, 46, 2.10, 1.38, [0, 1.92], 0], D:[57.72, -55, 2.23, 1.40, [0, 1.92], 1], Cis4:[62.33, -55, 2.23, 1.40, [0, 1.92], 1],
      trDis:[14.47, -84, 1.90, .80, [-44, 2.50], 0], trD:[18.42, -84, 1.90, .80, [-44, 2.50], 0], C:[23.20, -136, 2.05, 1.05, [-70, 1.80], 1], Gis:[34.98, -172, 1.95, 1.15, [-120, 1.75], 0] },
    rods:[[-44, 2.50, .17, 14.0, 48.9], [0, 1.92, .17, 50.85, 63.6], [33, 1.78, .13, 21.9, 24.6]],
    head:{ shape:"U", phi:-100, gap:4.5, end:17.5, lip:9.9 },
    hinge:{ thumbBb:[18.60, -178, 1.78], thumbB:[20.30, -180, 1.78], eb:[51.28, 0, 1.92], lowC:[52.30, 0, 1.92], lowCis:[55.15, 0, 1.92, [[55.05, -28, 2.05], [54.75, -52, 2.28], [53.40, -65, 2.38]]] },
    support:{ x:14.5, r:1.23 }, thumb:{ x:44.2, phi:163 }
  },
  piccolo: {
    model:"YPC-62", R:.78, x0:.33, x1:31.33, travel:.18, main:PMAIN, footX:null, body:[11.9, 31.0], rodR:.12,
    keys:{
      thumbBb:plate(16.30, -120, 1.22, 1.0, .85, -120, [-58, 1.22]), thumbB:plate(17.50, -128, 1.25, 1.2, .95, -128, [-66, 1.22]),
      L1:cup(16.39, 8, 1.45, .56), L2:cup(19.13, 8, 1.58, .56), L3:cup(21.32, 24, 1.62, .56), gis:plate(21.58, 78, 1.85, 1.7, .85, 50, [38, 1.22]),
      bbSide:cup(22.47, -46, 1.98, .25, -46, [-100, 1.20]), tr1:plate(25.10, -50, 1.85, .35, .75, -50, [-100, 1.20]), tr2:plate(26.59, -50, 1.85, .35, .75, -50, [-100, 1.20]),
      R1:cup(23.76, 8, 1.58, .56), R2:cup(25.89, 8, 1.45, .56), R3:cup(27.39, 8, 1.45, .56), eb:plate(29.92, -44, 1.28, 1.2, 1.0, -40, [2, 1.14])
    },
    cups:{ Cis:[16.39, 8, 1.27, .50, PMAIN, 1], B:[18.45, 8, 1.27, .58, PMAIN, 1], Bb:[19.68, 8, 1.27, .58, PMAIN, 1], A:[20.81, 22, 1.27, .58, PMAIN, 1], Gis2:[21.81, 22, 1.27, .58, PMAIN, 1],
      G:[23.18, 8, 1.27, .58, PMAIN, 1], Fis:[24.40, 8, 1.27, .58, PMAIN, 1], F:[25.89, 8, 1.27, .58, PMAIN, 1], E:[27.39, 8, 1.27, .58, PMAIN, 1],
      Dis:[28.69, 50, 1.16, .60, [2, 1.14], 0], trDis:[13.3, -84, 1.12, .42, [-100, 1.20], 0], trD:[14.6, -84, 1.12, .42, [-100, 1.20], 0], C:[17.95, -136, 1.06, .46, [-66, 1.22], 1], Gis:[21.81, -172, 1.12, .52, [-120, 1.10], 0] },
    rods:[[-40, 1.62, .12, 13.8, 28.4], [2, 1.14, .11, 28.2, 30.8], [126, 1.26, .10, 20.6, 22.6], [-100, 1.20, .10, 12.7, 27.4]],
    head:{ shape:"I", lip:5.17 },
    hinge:{ thumbBb:[16.30, -172, 1.20], thumbB:[17.50, -176, 1.20], gis:[21.58, 126, 1.26] },
    support:{ x:13.9, r:.78 }, thumb:{ x:24.7, phi:163 }
  },
  bass: {
    model:"YFL-B441", R:1.49, x0:4.3, x1:97.2, travel:.28, main:BMAIN, footX:71.9, body:[13.2, 71.85], rodR:.20,
    keys:{
      thumbBb:plate(34.50, -132, 2.14, 1.3, 1.3, -132, [-70, 2.10]), thumbB:plate(36.90, -136, 2.14, 2.6, 1.7, -136, [-74, 2.10]),
      L1:cup(32.16, 10, 3.34, .82), L2:cup(37.35, 11, 2.98, .82), L3:cup(39.77, 35, 3.60, .82, 26), gis:plate(39.86, 76, 3.34, 2.3, 1.15, 50, [36, 2.15]),
      tr1:plate(61.55, -25, 3.09, .6, 1.2), tr2:plate(65.10, -28, 3.20, .6, 1.2),
      R1:cup(60.42, -6, 2.89, .82), R2:cup(63.49, 3, 2.95, .82), R3:cup(66.36, -8, 2.86, .82),
      eb:plate(68.57, -52, 2.83, 1.45, 2.0, -44, [0, 2.28]), lowCis:plate(70.28, -68, 3.26, 2.3, 1.2, -38, [0, 2.28]), lowC:roller(70.32, -50, 2.66, 1.65, .30, -36, [0, 2.28])
    },
    cups:{ Cis:[23.89, -14, 2.55, .80, BMAIN, 1], B:[34.33, 8, 2.69, 1.27, BMAIN, 1], Bb:[38.45, 8, 2.69, 1.27, BMAIN, 1], A:[43.01, 11, 2.69, 1.27, BMAIN, 1], Gis2:[47.88, 11, 2.69, 1.27, BMAIN, 1],
      G:[52.89, 8, 2.69, 1.45, BMAIN, 1], Fis:[57.35, 8, 2.69, 1.45, BMAIN, 1], F:[63.45, 8, 2.60, 1.45, BMAIN, 1], E:[69.10, 8, 2.60, 1.45, BMAIN, 1],
      Dis:[75.77, 46, 2.56, 1.52, [0, 2.28], 0], D:[81.99, -55, 2.70, 1.52, [0, 2.28], 1], Cis4:[88.93, -55, 2.70, 1.52, [0, 2.28], 1],
      trDis:[16.72, -84, 2.30, .85, BMAIN, 0], trD:[19.27, -84, 2.30, .85, BMAIN, 0], C:[30.50, -136, 2.45, 1.35, [-74, 2.10], 1], Gis:[47.88, -172, 2.35, 1.30, [-120, 2.05], 0] },
    rods:[[-43, 3.00, .20, 15.4, 68.4], [0, 2.28, .20, 70.95, 90.6], [36, 2.15, .15, 38.4, 41.4]],
    head:{ shape:"J", phi:-100, gap:5.5, end:35.1, lip:24.9 },
    rest:{ phi:116, r:2.45, radius:.70, x0:29.6, x1:35.4 },   // 왼손이 쥐는 나무 손받침
    hinge:{ thumbBb:[34.50, -180, 2.05], thumbB:[36.90, -183, 2.05], lowC:[71.45, 0, 2.28], eb:[73.05, 0, 2.28, [[72.7, -20, 2.10], [71.9, -31, 1.88], [70.4, -36, 1.86], [69.3, -45, 2.10]]], lowCis:[74.35, 0, 2.28, [[74.2, -30, 2.45], [73.9, -54, 2.75], [72.6, -68, 2.98]]] },
    support:{ x:31.6, r:3.15, phi:116 }, thumb:{ x:61.8, phi:163 }
  }
};

/* 담당 손가락 (index.html FINGER_KEYS와 같다) */
export const FINGERS_OF = {
  L:{ thumb:["thumbBb","thumbB"], index:["L1"], middle:["L2"], ring:["L3"], pinky:["gis"] },
  R:{ thumb:[], index:["bbSide","R1"], middle:["tr1","R2"], ring:["tr2","R3"], pinky:["lowC","lowCis","eb"] }
};
/* 키를 누르면 함께 움직이는 컵 */
export const LINK = { thumbB:["C"], thumbBb:["C","B"], L1:["Cis"], L2:["B","Bb"], L3:["A","Gis2"], gis:["Gis"], bbSide:["B"],
  R1:["G","Fis","B"], R2:["F","Fis"], R3:["E","Fis"], tr1:["trD"], tr2:["trDis"], eb:["Dis"], lowCis:["D"], lowC:["D","Cis4"] };

/* ---------------------------------------------------------------------
   2. 악기 목록 · 운지
   short: 선택 메뉴에 쓰는 짧은 이름. transpose: 적힌 음 → 실제로 울리는 음(반음). notes: 플루트와 다른 운지 · 설명
   --------------------------------------------------------------------- */
export const INSTRUMENTS = {
  flute:   { label:"플루트",       short:"플루트", transpose:0 },
  alto:    { label:"알토 플루트",   short:"알토",   transpose:-5, about:"적힌 음보다 완전4도 낮게 울려요" },
  piccolo: { label:"피콜로",       short:"피콜로", transpose:12, about:"적힌 음보다 한 옥타브 높게 울려요 · 낮은 도 · 도♯은 없어요",
             notes:{
               D4:{ tip:"피콜로의 가장 낮은 음이에요. 1·2옥타브에서 E♭키를 떼는 음은 D4·D5 2개예요. (3옥타브의 F♯6·B♭6·B6·C7도 떼요)" },
               D5:{ tip:"왼손 검지(L1)를 들어요! E♭키도 누르지 않아요." },
               Cs6:{ keys:["L2","L3","R2","R3","eb"], tip:"피콜로는 플루트와 다른 운지가 기본이에요. 플루트식은 대체 운지에 있어요." },
               Fs6:{ keys:["thumbB","L1","L3","R2","R3"], tip:"피콜로는 플루트와 다른 운지가 기본이에요. 플루트식은 대체 운지에 있어요." },
               Gs6:{ keys:["L2","L3","gis","R2","R3","eb"], tip:"피콜로는 플루트와 다른 운지가 기본이에요. 플루트식은 대체 운지에 있어요." },
               C7:{ tip:"엄지를 떼고 G♯ 레버 + 오른손 검지." }
             } },
  bass:    { label:"베이스 플루트", short:"베이스", transpose:-12, about:"적힌 음보다 한 옥타브 낮게 울려요" }
};

/** 플루트 운지표(index.html NOTES)에서 이 악기의 운지표를 만든다. 악기에 없는 키를 쓰는 음·대체 운지는 뺀다 */
export function instrumentNotes(id, base){
  const spec = SPECS[id];
  if (!spec) return base;
  const plays = keys => keys.every(key => key in spec.keys), own = INSTRUMENTS[id].notes || {};
  return base.filter(note => plays(note.keys)).map(note => {
    const change = own[note.id] || {}, alt = note.alt.filter(a => plays(a.keys));
    return { ...note, keys:change.keys || note.keys, tip:change.tip ?? note.tip,
      alt:change.keys ? [{ name:"플루트와 같은 운지", keys:note.keys }, ...alt] : alt };
  });
}

const KO = ["도","도♯/레♭","레","레♯/미♭","미","파","파♯/솔♭","솔","솔♯/라♭","라","라♯/시♭","시"];
const EN = [["C"],["C♯","D♭"],["D"],["D♯","E♭"],["E"],["F"],["F♯","G♭"],["G"],["G♯","A♭"],["A"],["A♯","B♭"],["B"]];
/** midi 번호의 이름. 예: 55 → { ko:"솔", name:"G3" } */
export function pitchName(midi){
  const octave = Math.floor(midi / 12) - 1, step = midi % 12;
  return { ko:KO[step], name:EN[step].map(n => n + octave).join("/") };
}

/* ---------------------------------------------------------------------
   3. 기본 도형 — 모두 [V, F](점 목록, 삼각형 목록)를 돌려준다
   --------------------------------------------------------------------- */
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const mix = (...terms) => terms.reduce((sum, [v, k]) => add(sum, mul(v, k)), [0, 0, 0]);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = a => Math.hypot(a[0], a[1], a[2]);
const unit = a => mul(a, 1 / (norm(a) + 1e-12));
const rad = degrees => degrees * Math.PI / 180;
const clip = (v, a, b) => Math.max(a, Math.min(b, v));
const X = [1, 0, 0];
/** 관 둘레의 점: 축 위치 x, 둘레 각도 phi, 중심에서 r */
export const around = (x, phi, r) => [x, r * Math.cos(rad(phi)), -r * Math.sin(rad(phi))];

function linspace(a, b, n){
  const step = (b - a) / (n - 1), out = Array.from({ length:n }, (_, i) => a + i * step);
  out[n - 1] = b;
  return out;
}
/** 꺾인 선(2차원)의 모서리를 원호로 깎는다 */
function rounded(P, radii, steps = 4){
  const out = [P[0]], u2 = (a, b) => { const d = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(d[0], d[1]) + 1e-12; return [d[0] / l, d[1] / l]; };
  for (let i = 1; i < P.length - 1; i++){
    const bend = Array.isArray(radii) ? radii[i] : radii, u = u2(P[i - 1], P[i]), v = u2(P[i], P[i + 1]), t = Math.acos(clip(u[0] * v[0] + u[1] * v[1], -1, 1));
    if (bend <= 0 || t < .02){ out.push(P[i]); continue; }
    const k = Math.min(bend * Math.tan(t / 2), .49 * Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]), .49 * Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]));
    const A = [P[i][0] - u[0] * k, P[i][1] - u[1] * k], B = [P[i][0] + v[0] * k, P[i][1] + v[1] * k];
    const n = steps > 1 ? Math.max(2, Math.ceil(steps * t / (Math.PI / 2))) : 1;
    for (const s of linspace(0, 1, n + 1)) out.push([0, 1].map(c => (1 - s) ** 2 * A[c] + 2 * s * (1 - s) * P[i][c] + s * s * B[c]));
  }
  out.push(P[P.length - 1]);
  return out;
}
function gridFaces(rows, cols, wrap = true){
  const first = [], second = [];
  for (let r = 0; r < rows - 1; r++) for (let c = 0; c < (wrap ? cols : cols - 1); c++){
    const a = r * cols + c, b = r * cols + (c + 1) % cols;
    first.push([a, b, b + cols]); second.push([a, b + cols, a + cols]);
  }
  return first.concat(second);
}
const faceNormal = (V, f) => cross(sub(V[f[1]], V[f[0]]), sub(V[f[2]], V[f[0]]));
const clean = (V, F) => F.filter(f => norm(faceNormal(V, f)) > 1e-9);
const flip = F => F.map(f => [f[2], f[1], f[0]]);
const move = ([V, F], d) => [V.map(v => add(v, d)), F];

/** 넓이로 무게를 준 법선: 평평한 면은 평평하게, 깎은 모서리만 둥글게 보인다 */
export function normalsOf(V, F){
  const group = new Map(), of = V.map(v => {
    const key = `${Math.round(v[0] / 1e-5)},${Math.round(v[1] / 1e-5)},${Math.round(v[2] / 1e-5)}`;
    if (!group.has(key)) group.set(key, group.size);
    return group.get(key);
  });
  const sum = Array.from({ length:group.size }, () => [0, 0, 0]);
  for (const f of F){
    const n = faceNormal(V, f);
    for (const i of f){ const s = sum[of[i]]; s[0] += n[0]; s[1] += n[1]; s[2] += n[2]; }
  }
  return of.map(g => mul(sum[g], 1 / (norm(sum[g]) + 1e-20)));
}
const volume = (V, F) => F.reduce((total, f) => total + dot(V[f[0]], cross(V[f[1]], V[f[2]])), 0) / 6;
/** 바깥을 보게 뒤집는다: probe 점의 법선이 axis 방향(관 바깥)을 향해야 한다 */
const outward = (V, F, probe) => dot(normalsOf(V, F)[probe], [0, V[probe][1], V[probe][2]]) > 0 ? F : flip(F);

/** detail: 둘레를 나누는 수의 배율 (휴대폰에서는 줄인다) */
function shapes(detail){
  const parts = n => Math.max(8, Math.round(n * detail));
  /** 축 둘레로 돌린 꼴. profile = [[축 방향 거리, 반지름]] */
  function lathe(origin, axis, profile, seg = 48){
    const d = unit(axis), a = Math.abs(d[0]) > .9 ? [0, 0, 1] : X, u = unit(sub(a, mul(d, dot(a, d)))), w = cross(d, u), n = parts(seg);
    const V = [];
    for (const [along, radius] of profile) for (let k = 0; k < n; k++){
      const t = k * 2 * Math.PI / n;
      V.push(mix([origin, 1], [d, along], [u, radius * Math.cos(t)], [w, radius * Math.sin(t)]));
    }
    return [V, clean(V, gridFaces(profile.length, n))];
  }
  const power = (v, p) => Math.sign(v) * Math.abs(v) ** (2 / p);
  /** 길을 따라 타원 단면을 민다. up = 단면의 두께(rb) 방향(점마다 다르면 목록), 끝은 둥글게 닫는다 */
  function sweep(P, ra, rb = null, { up = null, seg = 16, cap = true, power:p = 2 } = {}){
    const n = P.length, list = v => Array.isArray(v) ? v : Array(n).fill(v);
    const A = list(ra), B = rb === null ? A : list(rb), seg_ = parts(seg);
    const T = P.map((_, i) => { const d = i === 0 ? sub(P[1], P[0]) : i === n - 1 ? sub(P[n - 1], P[n - 2]) : mul(sub(P[i + 1], P[i - 1]), .5); return mul(d, 1 / norm(d)); });
    const each = up && Array.isArray(up[0]) ? up : null;
    let u = each ? each[0] : up || unit(sub(Math.abs(T[0][0]) > .9 ? [0, 0, 1] : X, mul(T[0], (Math.abs(T[0][0]) > .9 ? T[0][2] : T[0][0]))));
    const U = T.map((t, i) => (u = unit(sub(each ? each[i] : u, mul(t, dot(each ? each[i] : u, t))))));
    const W = T.map((t, i) => cross(t, U[i]));
    const ring = (i, k, off) => Array.from({ length:seg_ }, (_, j) => {
      const t = j * 2 * Math.PI / seg_;
      return mix([P[i], 1], [T[i], off], [W[i], power(Math.cos(t), p) * A[i] * k], [U[i], power(Math.sin(t), p) * B[i] * k]);
    });
    const ends = cap ? linspace(0, Math.PI / 2, 5).slice(0, -1) : [];
    const rows = [
      ...ends.map(e => ring(0, Math.sin(e), -Math.cos(e) * Math.min(A[0], B[0]))),
      ...P.map((_, i) => ring(i, 1, 0)),
      ...ends.slice().reverse().map(e => ring(n - 1, Math.sin(e), Math.cos(e) * Math.min(A[n - 1], B[n - 1])))
    ];
    const V = rows.flat();
    return [V, clean(V, flip(gridFaces(rows.length, seg_)))];
  }
  /** 누르는 판. center = 윗면 가운데, across = 가로 방향, n = 윗면이 향하는 쪽. dish > 0이면 가운데가 오목하다 */
  function slab(center, across, normal, hw, hh, { thick = .16, bevel = .06, dish = 0, power:p = 2.8, seg = 48 } = {}){
    const n = unit(normal), x = unit(sub(across, mul(n, dot(across, n)))), w = cross(n, x), seg_ = parts(seg), k = bevel;
    const rings = [0, .35, .65, .85].map(f => [null, f, -dish * (1 - f * f)]);
    for (const t of linspace(0, Math.PI / 2, 5)) rings.push([k * (1 - Math.sin(t)), 1, -k * (1 - Math.cos(t))]);
    rings.push([0, 1, -thick + k * .6], [k * .6, 1, -thick], [null, .5, -thick], [null, 0, -thick]);
    const V = [];
    for (const [inset, f, z] of rings){
      const [a, b] = inset === null ? [hw - k, hh - k] : [hw - inset, hh - inset];
      for (let j = 0; j < seg_; j++){
        const t = j * 2 * Math.PI / seg_;
        V.push(mix([center, 1], [n, z], [x, power(Math.cos(t), p) * a * f], [w, power(Math.sin(t), p) * b * f]));
      }
    }
    return [V, clean(V, flip(gridFaces(rings.length, seg_)))];
  }
  const ball = (center, r, seg = 20) => lathe(center, [0, 1, 0], linspace(0, Math.PI, 11).map(t => [-r * Math.cos(t), r * Math.sin(t)]), seg);
  /** 관을 두른 띠 */
  const band = (x, R, w, h) => lathe([x - w / 2, 0, 0], X, rounded([[0, R - .05], [0, R + h], [w, R + h], [w, R - .05]], Math.min(h, w / 2) * .7), 72);
  return { parts, lathe, sweep, slab, ball, band };
}

const bezier = (a, b, c, n = 14) => linspace(0, 1, n).map(s => mix([a, (1 - s) ** 2], [b, 2 * s * (1 - s)], [c, s * s]));
/** 꺾인 길을 부드럽게(양 끝은 그대로) */
function smoothPath(points, times = 4){
  let P = points;
  for (let t = 0; t < times; t++){
    const Q = [P[0]];
    for (let i = 0; i < P.length - 1; i++) Q.push(mix([P[i], .75], [P[i + 1], .25]), mix([P[i], .25], [P[i + 1], .75]));
    Q.push(P[P.length - 1]);
    P = Q;
  }
  return P;
}

/* ---------------------------------------------------------------------
   4. 악기 모델
   --------------------------------------------------------------------- */
/** 휜 머리관: 마개 끝 → 휜 관 → 몸통 시작 */
function headPath(spec){
  const { head:h, R } = spec, g = h.gap, e = around(0, h.phi, 1), xb = R + g / 2;
  const line = linspace(h.end - .15, xb + .001, 12).map(x => add([x, 0, 0], mul(e, g)));
  const arc = linspace(0, Math.PI, 33).map(a => add([xb - Math.sin(a) * g / 2, 0, 0], mul(e, g / 2 + Math.cos(a) * g / 2)));
  const body = linspace(xb + .001, spec.body[0] + .1, 8).map(x => [x, 0, 0]);
  return [...line, ...arc.slice(1, -1), ...body];
}
/** 입술판: 관을 감싼 안장 모양과 취구 구멍 */
function lipPlate(spec, seg){
  const { R, head:h } = spec, [hw, ang, ea, eb] = h.shape === "U" ? [3.1, 1.35, .62, .54] : [3.6, 1.45, .72, .60];
  const origin = add(around(0, h.phi, h.gap), [h.lip, 0, 0]), lift = .50 * R / 1.23;
  const turn = Array.from({ length:seg }, (_, i) => [Math.cos(i * 2 * Math.PI / seg), Math.sin(i * 2 * Math.PI / seg)]);
  const out = turn.map(([c, s]) => [Math.sign(c) * Math.abs(c) ** .8 * hw, Math.sign(s) * Math.abs(s) ** .8 * ang]);
  const hole = turn.map(([c, s]) => [c * ea, s * eb / (R + lift)]);
  const point = (u, v, extra = 0) => {
    const r = R + .10 + lift * Math.cos(clip(v / ang, -1, 1) * Math.PI / 2) ** 1.4 * (1 - .10 * (u / hw) ** 2) + extra;
    return [u, r * Math.cos(v), -r * Math.sin(v)];
  };
  const rows = [];
  for (const k of linspace(0, 1, 5)) rows.push(hole.map(([u, v]) => point(u * (1 + .16 * k), v * (1 + .16 * k), -.09 * (1 - k) ** 2)));   // 구멍 가장자리를 둥글게
  for (const f of linspace(.12, 1, 14)) rows.push(hole.map(([u, v], i) => point(u * 1.16 * (1 - f) + out[i][0] * f, v * 1.16 * (1 - f) + out[i][1] * f)));
  for (const k of [.33, .66, 1]) rows.push(out.map(([u, v]) => point(u * (1 + .012 * k), v * (1 + .02 * k), -.08 * k)));
  rows.push(out.map(([u, v]) => point(u * .98, v * .97, -.10)));
  const V = rows.flat();
  let F = clean(V, flip(gridFaces(rows.length, seg)));
  if (volume(V, F) && dot(normalsOf(V, F)[seg * 8], [0, V[seg * 8][1], V[seg * 8][2]]) < 0) F = flip(F);
  const wall = [hole.map(([u, v]) => point(u, v, -.09)), hole.map(([u, v]) => point(u * 1.02, v * 1.02, -lift * .8)), hole.map(([u, v]) => point(u * 1.02, v * 1.02, -lift - .12))];
  const chimney = wall.flat();
  const dark = [point(0, 0, -lift - .1), ...wall[2]];
  let floor = Array.from({ length:seg }, (_, i) => [0, 1 + (i + 1) % seg, 1 + i]);
  if (dot(normalsOf(dark, floor)[0], [0, dark[0][1], dark[0][2]]) < 0) floor = flip(floor);
  return [[V, F], [chimney, clean(chimney, gridFaces(3, seg))], [dark, floor]].map(part => move(part, origin));
}

/** 관 · 머리관 · 굴뚝 · 로드 · 키 · 컵을 [{이름, 종류, 축 위치, 부품[[재질, V, F]]}]로 만든다. 부품 좌표는 악기 전체 좌표 */
export function buildParts(id, { detail = 1 } = {}){
  const spec = SPECS[id], { R } = spec, wood = id === "piccolo", k = wood ? .62 : R / 1.23, tone = wood ? "wood" : "gold";
  const { parts, lathe, sweep, slab, ball, band } = shapes(detail);
  const body = [], head = [], nodes = [];
  const put = (list, material, ...pieces) => pieces.forEach(([V, F]) => list.push([material, V, F]));
  const [a, b] = spec.body, h = spec.head;

  if (h.shape === "I"){   // 피콜로: 곧은 나무 머리관
    put(body, tone, lathe([.55, 0, 0], X, rounded([[0, 0], [0, R + .03], [a - .75, R + .10], [a - .75, 0]], [0, .10, .05, 0]), 72));
    put(body, "silver", lathe([0, 0, 0], X, rounded([[0, 0], [0, R - .05], [.30, R + .08], [.62, R + .08], [.62, 0]], [0, .22, .05, .04, 0]), 72));
    put(body, "silver", band(a - .05, R + .03, .75, .12), band(b + .10, R - .05, .38, .09));
    put(body, tone, lathe([a, 0, 0], X, rounded([[0, 0], [0, R - .01], [b - a, R - .045], [b - a, R - .13], [b - a - 1.6, R - .16], [b - a - 1.6, 0]], [0, .04, .04, .03, 0, 0]), 72));
    const seg = parts(56), probe = Math.round(seg / 4);   // 취구: 살짝 돋은 테두리와 구멍
    const hole = (q, r) => Array.from({ length:seg }, (_, i) => {
      const s = i * 2 * Math.PI / seg, v = Math.sin(s) * .43 * q / R;
      return [h.lip + Math.cos(s) * .52 * q, r * Math.cos(v), -r * Math.sin(v)];
    });
    const rim = [hole(1.22, R + .055), hole(1.15, R + .088), hole(1.06, R + .092), hole(1.0, R + .075), hole(.97, R - .02), hole(.96, R - .16)].flat();
    put(body, "wood", [rim, outward(rim, gridFaces(6, seg), seg * 2 + probe)]);
    const floor = [.02, .3, .6, .85, 1.0].flatMap(q => hole(q, R + .072));
    put(body, "dark", [floor, outward(floor, gridFaces(5, seg), seg + probe)]);
  } else {                 // 알토 · 베이스: 휘어진 머리관
    const e = around(0, h.phi, h.gap), xb = R + h.gap / 2;
    put(head, tone, sweep(headPath(spec), R - .02, null, { up:[0, 1, 0], seg:64, cap:false }));
    put(head, tone, move(band(xb + .55, R - .02, 1.1, .07), e), band(xb + .55, R - .02, 1.1, .07), move(band(h.end - 1.5, R - .02, .35, .08), e));
    put(head, "silver", move(lathe([h.end - .55, 0, 0], X, rounded([[0, 0], [0, R + .10], [.34, R + .10], [.55, R - .22], [.62, 0]], [0, .07, .10, .25, 0]), 72), e));
    const [lip, chimney, dark] = lipPlate(spec, parts(72));
    put(head, "silver", lip, chimney);
    put(head, "dark", dark);
    put(head, "silver", move(lathe([h.lip, 0, 0], [0, 1, 0], [[R - .1, .80 * k], [R + .42 * k, .74 * k]], 40), e));
    put(body, tone, lathe([a, 0, 0], X, rounded([[0, R - .1], [0, R + .11], [1.9 * k, R + .11], [1.9 * k, R - .01]], [0, .07, .07, 0]), 72), band(a + 2.1 * k, R - .01, .22, .07));   // 이음새
    put(body, tone, lathe([a, 0, 0], X, rounded([[0, 0], [0, R], [b - a, R], [b - a, 0]], [0, .02, .02, 0]), 96));
    const fx = spec.footX;
    put(body, tone, lathe([fx, 0, 0], X, rounded([[-.1, 0], [-.1, R + .02], [0, R + .10], [.55 * k, R + .10], [.62 * k, R], [spec.x1 - fx, R], [spec.x1 - fx, R - .09], [spec.x1 - fx - 3, R - .09], [spec.x1 - fx - 3, 0]], [0, .02, .05, .05, .03, .03, .02, 0, 0]), 96));
    put(body, tone, band(spec.x1 - .22, R, .42, .10));
  }

  /* ── 구멍 굴뚝, 로드와 기둥, 줄띠 ── */
  for (const [name, [x, phi, r, size, , open]] of Object.entries(spec.cups)){
    if (name === "Cis" && wood) continue;
    const n = around(0, phi, 1), base = r - .46 * k - (open ? spec.travel : 0);
    put(body, tone, lathe(around(x, phi, R * .70), n, rounded([[0, size - .10 * k], [base - R * .70, size - .10 * k], [base - R * .70, size - .19 * k], [0, size - .19 * k]], [0, .03, .03, 0]), 48));
    put(body, "dark", lathe(around(x, phi, R * .98), n, [[0, size - .18 * k], [.02, 0]], 40));
  }
  const busy = [...Object.values(spec.keys).map(q => q.x).sort((p, q) => p - q), ...Object.values(spec.cups).map(q => q[0])];
  for (const [phi, r, radius, xa, xb] of spec.rods){
    const c = around(0, phi, r), L = xb - xa;
    put(body, "steel", lathe(add(c, [xa, 0, 0]), X, rounded([[0, 0], [0, radius * .72], [L, radius * .72], [L, 0]], [0, .03, .03, 0]), 20));
    const count = Math.max(2, Math.round(L / (9.5 * k)) + 1);
    linspace(xa + .12, xb - .12, count).forEach((spot, i) => {
      let x = spot;
      if (i > 0 && i < count - 1){   // 키 · 컵을 피해 기둥을 세운다
        const score = q => Math.min(Math.min(...busy.map(t => Math.abs(q - t))), .95 * k) - .02 * Math.abs(q - spot);
        let best = -Infinity;
        for (const q of linspace(spot - 2.2 * k, spot + 2.2 * k, 41)) if (score(q) > best){ best = score(q); x = q; }
      }
      put(body, "silver", ball(add(c, [x, 0, 0]), radius * 1.75, 18), sweep([add(c, [x, 0, 0]), around(x, phi, (r + R) / 2), around(x, phi, R - .05)], [radius * 1.05, radius * .80, radius * 1.5], null, { cap:false }));
    });
    if (L > 6 && !wood && phi !== 0){
      const w = rad(9), steps = 10, turns = linspace(-w, w, steps);
      const strip = [[xa - .3, 0], [xa - .27, .06], [xb + .27, .06], [xb + .3, 0]].flatMap(([x, d]) => turns.map(u => [x, (R + d) * Math.cos(rad(phi) + u), -(R + d) * Math.sin(rad(phi) + u)]));
      put(body, tone, [strip, outward(strip, gridFaces(4, steps, false), steps + 4)]);
    }
  }
  if (spec.rest){   // 베이스의 나무 손받침
    const t = spec.rest, s = linspace(0, 1, 40);
    const path = s.map(v => around(t.x0 - .35 + v * (t.x1 + .9 - t.x0 + .35), t.phi, t.r + .10 * clip((v - .62) / .38, 0, 1) ** 2 * 4));
    const width = s.map(v => .56 + .20 * Math.exp(-(((v - .04) / .09) ** 2)) + .16 * Math.exp(-(((v - .66) / .20) ** 2)) - .06 * Math.exp(-(((v - .27) / .10) ** 2)) - .16 * clip((v - .80) / .20, 0, 1) ** 2);
    put(body, "ebony", sweep(path, width.map(v => v * 1.12), width, { up:around(0, t.phi, 1), seg:40 }));
    for (const x of [30.9, 34.3]) put(body, "silver", sweep([around(x, t.phi, R - .1), around(x, t.phi, t.r)], .20, null, { cap:false }));
  }
  nodes.push({ name:"body", kind:"body", pivot:[0, 0, 0], parts:body });
  if (head.length) nodes.push({ name:"head", kind:"body", pivot:[0, 0, 0], parts:head });

  /* ── 키: 누르는 판 + 팔 + 축 통 ── */
  const hinge = (pivot, w) => lathe(sub(pivot, mul(X, w / 2)), X, rounded([[0, spec.rodR * .6], [0, spec.rodR * 1.22], [w, spec.rodR * 1.22], [w, spec.rodR * .6]], .04 * k), 22);
  function arm(p, q, n, wide, thick, lift, via){
    let path, radial = n;
    if (via){
      const smooth = smoothPath([p, ...via.map(v => around(...v)), q]);
      path = linspace(0, smooth.length - 1, 40).map(i => smooth[Math.round(i)]);
      radial = path.map(c => { const d = [0, c[1], c[2]]; return mul(d, 1 / norm(d)); });
    } else path = bezier(p, add(mix([p, .5], [q, .5]), mul(n, norm(sub(q, p)) * .28 + lift)), q, 16);
    const s = linspace(0, 1, path.length);
    return sweep(path, s.map(v => k * wide * (1 - .42 * v)), s.map(v => k * thick * (1 - .25 * v)), { up:radial, seg:18, power:2.4 });
  }
  const turn = (pivot, touch, n) => {   // 닿는 면이 travel만큼 안쪽으로 가게 축 둘레로 도는 각도
    const v = sub(touch, pivot);
    return clip(spec.travel / dot([0, -v[2], v[1]], mul(n, -1)), -.34, .34);
  };
  const seat = {};   // 컵 위에 바로 얹힌 단추: 키 → 컵
  for (const [key, d] of Object.entries(spec.keys)){
    const c = key !== "bbSide" ? LINK[key]?.[0] : undefined;
    if (c && spec.cups[c] && Math.abs(spec.cups[c][0] - d.x) < .8 * spec.cups[c][3] && d.kind !== "roller" && !["tr1","tr2","gis","eb","lowCis"].includes(key)) seat[key] = c;
  }
  for (const [key, d] of Object.entries(spec.keys)){
    const [hx, hp, hr, via] = spec.hinge[key] || [d.x, ...(d.pivot || spec.main)], on = seat[key];
    let pivot = around(hx, hp, hr);
    const touch = around(d.x, d.phi, d.r), n = around(0, d.n, 1);
    if (on){ const [cx, , , , [pp, pr]] = spec.cups[on]; pivot = around(cx, pp, pr); }
    const list = [];
    if (!on) put(list, "silver", hinge(pivot, (key.startsWith("low") || key === "eb" ? .62 : d.kind === "cup" ? 1.0 : .8) * k));
    let under;
    if (d.kind === "cup"){
      const r = d.size, th = .20 * k;
      if (id === "bass" && key !== "bbSide"){   // 자개 단추
        put(list, "silver", lathe(sub(touch, mul(n, th)), n, rounded([[0, 0], [0, r * .80], [th * .6, r], [th, r], [th, r * .86], [th - .05, r * .84], [th - .05, 0]], [0, .05, .05, .05, .02, 0, 0]), 48));
        put(list, "pearl", lathe(sub(touch, mul(n, .06)), n, [[0, r * .85], [.04, r * .84], [.05, r * .6], [.045, r * .3], [.04, 0]], 48));
      } else if (r < .4) put(list, "silver", ball(sub(touch, mul(n, r * .8)), r * .8, 24));
      else put(list, "silver", lathe(sub(touch, mul(n, th)), n, rounded([[0, 0], [0, r * .78], [th * .62, r], [th, r], [th - .045 * k, r * .55], [th - .06 * k, 0]], [0, .06 * k, .06 * k, .06 * k, .25 * k, 0]), 48));
      under = sub(touch, mul(n, th * .9));
    } else if (d.kind === "roller"){
      const w = d.w, r = d.h / 2;
      put(list, "silver", lathe(sub(sub(touch, mul(n, r)), mul(X, w / 2)), X, rounded([[0, 0], [0, r], [w, r], [w, 0]], [0, .10, .10, 0]), 32));
      put(list, "silver", slab(sub(touch, mul(n, r * 1.35)), X, n, w / 2 + .10, r * .95, { thick:.14, bevel:.04 }));
      under = sub(touch, mul(n, r * 1.6));
    } else {
      put(list, "silver", slab(touch, X, n, d.w / 2, d.h / 2, { thick:.17 * k, bevel:.06 * k, dish:.05 * k, power:key !== "eb" ? 2.7 : 2.3 }));
      under = sub(touch, mul(n, .15 * k));
    }
    const sum = [0, pivot[1] + under[1], pivot[2] + under[2]], up = unit(norm(sum) > .5 ? mul(sum, .5) : n);
    const lift = ["gis","thumbB","thumbBb"].includes(key) ? .05 : 0;
    if (on){   // 컵 위에 세운 짧은 기둥
      const [cx, p, r] = spec.cups[on], top = around(cx, p, r), cn = around(0, p, 1), foot = sub(under, mul(cn, dot(sub(under, top), cn) + .03 * k));
      put(list, "silver", sweep([add(under, mul(n, .02 * k)), mix([under, .5], [foot, .5]), foot], [.34 * k, .26 * k, .30 * k], null, { seg:20, cap:false }));
    } else put(list, "silver", arm(pivot, under, up, d.kind === "cup" ? .34 : !via ? .42 : .34, .17, lift, via));
    nodes.push({ name:`key_${key}`, kind:"key", id:key, pivot, parts:list, angle:turn(pivot, touch, n) });
  }
  for (const [name, [x, phi, r, size, [pp, pr], open]] of Object.entries(spec.cups)){
    const n = around(0, phi, 1), pivot = around(x, pp, pr), top = around(x, phi, r), th = .34 * k, list = [];
    put(list, "silver", lathe(sub(top, mul(n, th)), n, rounded([[0, size * .90], [0, size], [th, size], [th - .035 * k, size * .84], [th - .05 * k, size * .80], [th - .02 * k, size * .30], [th, 0]], [0, .04 * k, .09 * k, .04 * k, .05 * k, .2 * k, 0]), 56));
    put(list, "pad", lathe(sub(top, mul(n, th + .13 * k)), n, rounded([[0, 0], [0, size * .90], [.16 * k, size * .93]], [0, .05 * k, 0]), 48));
    put(list, "silver", hinge(pivot, (size > 1 ? 1.15 : name.startsWith("tr") ? .5 : .7) * k));
    const up = unit([0, pivot[1] + top[1], pivot[2] + top[2]]), q = add(top, mul(n, .02 * k)), across = sub(sub(pivot, top), mul(n, dot(sub(pivot, top), n)));
    const near = mix([top, 1], [unit(across), size * .98], [n, .03 * k]);
    const path = [...bezier(pivot, mix([pivot, .4], [near, .6], [n, .34 * k]), near, 8), ...bezier(near, mix([near, .5], [q, .5], [n, .05 * k]), q, 8).slice(1)];
    const s = linspace(0, 1, path.length);
    put(list, "silver", sweep(path, s.map(v => k * (.36 - .26 * v)), s.map(v => k * (.13 - .06 * v)), { up, seg:16, power:2.6 }));
    const reach = [0, top[1] - pivot[1], top[2] - pivot[2]], speed = dot([0, -reach[2], reach[1]], mul(n, -1));
    nodes.push({ name:`cup_${name}`, kind:"cup", id:name, pivot, parts:list, angle:spec.travel / speed * (open ? 1 : -1) });
  }
  for (const [key, c] of Object.entries(seat)) nodes.find(node => node.name === `cup_${c}`).angle = nodes.find(node => node.name === `key_${key}`).angle;   // 얹힌 단추와 컵은 한 몸으로 돈다
  /* 노드를 움직이는 키. C 롤러는 C♯ 키도 함께 내린다 */
  for (const node of nodes) node.movers = node.kind === "key" ? (node.id === "lowCis" ? ["lowCis", "lowC"] : [node.id])
    : node.kind === "cup" ? Object.keys(spec.keys).filter(key => LINK[key]?.includes(node.id)) : [];
  return { nodes, seat };
}

/** 화면에 올릴 모양: 노드마다 재질별로 합친 버퍼, 노드를 움직이는 키, 키마다 누르는 곳 */
export function buildModel(id, options){
  const spec = SPECS[id], { nodes, seat } = buildParts(id, options);
  const out = nodes.map(node => {
    const groups = new Map();
    for (const [material, V, F] of node.parts){
      if (!groups.has(material)) groups.set(material, { position:[], normal:[], index:[] });
      const g = groups.get(material), base = g.position.length / 3, N = normalsOf(V, F);
      V.forEach((v, i) => { g.position.push(v[0] - node.pivot[0], v[1] - node.pivot[1], v[2] - node.pivot[2]); g.normal.push(...N[i]); });
      for (const f of F) g.index.push(base + f[0], base + f[1], base + f[2]);
    }
    return { name:node.name, kind:node.kind, pivot:node.pivot, angle:node.angle || 0, movers:node.movers,
      meshes:[...groups].map(([material, g]) => ({ material, position:new Float32Array(g.position), normal:new Float32Array(g.normal), index:new Uint32Array(g.index) })) };
  });
  const keys = {};
  for (const [key, d] of Object.entries(spec.keys)){
    keys[key] = { touch:around(d.x, d.phi, d.r), normal:around(0, d.n, 1), ring:d.kind === "cup" ? d.size : Math.max(d.w, d.h) / 2,
      moves:out.filter(node => node.movers.includes(key)).map(node => node.name),
      paint:[`key_${key}`, ...(seat[key] ? [`cup_${seat[key]}`] : [])] };
  }
  return { id, nodes:out, keys };
}
