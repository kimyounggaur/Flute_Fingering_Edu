/* =====================================================================
   사람 손 — 플루트를 쥔 두 손을 그리는 모듈
   · 형태: Meta의 공개 손 모델 MHR(Apache-2.0). 자세: 플루트 키와 받침점에 맞춰 계산한 손 모양 27가지(flute-hands.json)
   · 뼈대가 없다. 손 모양 두 개를 정점 셰이더에서 섞어 움직이고, 손가락마다 진행도를 따로 준다.
   · 피부는 임시다. 색 · 주름 · 손톱을 사진이 아니라 식으로 그린다. 실제 피부를 넣을 때는 material()만 바꾸면 된다.
   · 좌표는 3d.html과 같다: cm, 플루트 축 = X, 위 = +Y, 연주자 쪽 = +Z
   데이터 형식과 다시 만드는 법: 같은 폴더의 README.md
   ===================================================================== */

export const LEFT_KEYS = ["thumbBb","thumbB","L1","L2","L3","gis"];
const PALM = 5; // 진행도 번호: 0 엄지 · 1 검지 · 2 중지 · 3 약지 · 4 새끼 · 5 손바닥과 팔

/* ---------------------------------------------------------------------
   1. 데이터 풀기 (three.js 없이도 돌아간다 — qa/check-3d-hands.mjs가 같은 코드를 쓴다)
   --------------------------------------------------------------------- */
const DIGIT = new Int16Array(128);
for (let code = 35, i = 0; code < 127; code++) if (code !== 92) DIGIT[code] = i++; // '\'를 뺀 91글자

/** 글자 → 정수. 0~78은 한 글자, 그보다 크면 두 글자, 더 크면 네 글자 */
function readInts(text, count){
  const out = new Int32Array(count);
  for (let i = 0, at = 0; i < count; i++){
    let v = DIGIT[text.charCodeAt(at++)];
    if (v === 90) v = DIGIT[text.charCodeAt(at++)] * 8281 + DIGIT[text.charCodeAt(at++)] * 91 + DIGIT[text.charCodeAt(at++)];
    else if (v > 78) v = 79 + (v - 79) * 91 + DIGIT[text.charCodeAt(at++)];
    out[i] = v & 1 ? -((v + 1) >> 1) : v >> 1;
  }
  return out;
}
const roundDiv = (sum, count) => Math.floor((2 * sum + count) / (2 * count));

/** 값은 "앞 번호 이웃들의 평균과의 차이"로 적혀 있다. 성분별로 이어진 배열을 정점별로 되돌린다 */
function unpredict(residual, back, n, channels){
  const out = new Int32Array(n * channels);
  for (let c = 0; c < channels; c++){
    for (let v = 0; v < n; v++){
      const list = back[v];
      let sum = 0;
      for (const u of list) sum += out[u * channels + c];
      out[v * channels + c] = residual[c * (residual.length / channels) + v] + (list.length ? roundDiv(sum, list.length) : 0);
    }
  }
  return out;
}

/** Loop 세분화: 삼각형을 넷으로 나누면서 표면을 매끈하게. 새 정점 번호는 모서리(작은 번호, 큰 번호) 순서 */
export function subdivider(triangles, n){
  const corners = triangles.length, ids = new Float64Array(corners);
  for (let k = 0; k < corners; k++){
    const first = k - k % 3, a = triangles[k], b = triangles[first + (k + 1) % 3];
    ids[k] = Math.min(a, b) * n + Math.max(a, b);
  }
  const sorted = Float64Array.from(new Set(ids)).sort(), edges = sorted.length;
  const number = new Map(); sorted.forEach((id, i) => number.set(id, i));
  const A = new Uint32Array(edges), B = new Uint32Array(edges), C = new Uint32Array(edges), D = new Int32Array(edges).fill(-2);
  const edgeOf = new Uint32Array(corners);
  for (let k = 0; k < corners; k++){
    const e = edgeOf[k] = number.get(ids[k]), opposite = triangles[k - k % 3 + (k + 2) % 3];
    if (D[e] === -2){ A[e] = Math.floor(ids[k] / n); B[e] = ids[k] % n; C[e] = opposite; D[e] = -1; } else D[e] = opposite;
  }
  const valence = new Uint16Array(n), rim = new Uint8Array(n);
  for (let e = 0; e < edges; e++){ valence[A[e]]++; valence[B[e]]++; if (D[e] < 0) rim[A[e]] = rim[B[e]] = 1; }
  const next = new Uint32Array(corners * 4);
  for (let k = 0; k < corners; k += 3){
    const a = triangles[k], b = triangles[k + 1], c = triangles[k + 2], ab = n + edgeOf[k], bc = n + edgeOf[k + 1], ca = n + edgeOf[k + 2];
    next.set([a, ab, ca, b, bc, ab, c, ca, bc, ab, bc, ca], k * 4);
  }
  return {
    A, B, edges, triangles: next, n: n + edges,
    /** 위치: 매끈하게 다듬는다 */
    smooth(V){
      const out = new Float32Array((n + edges) * 3), sum = new Float32Array(n * 3);
      for (let e = 0; e < edges; e++){
        const a = A[e] * 3, b = B[e] * 3, c = C[e] * 3, d = D[e] * 3, open = D[e] < 0, o = (n + e) * 3;
        for (let k = 0; k < 3; k++){
          out[o + k] = open ? (V[a + k] + V[b + k]) / 2 : .375 * (V[a + k] + V[b + k]) + .125 * (V[c + k] + V[d + k]);
          if (open || !rim[A[e]]) sum[a + k] += V[b + k];
          if (open || !rim[B[e]]) sum[b + k] += V[a + k];
        }
      }
      for (let v = 0; v < n; v++){
        const q = valence[v], w = rim[v] ? .125 : q === 3 ? 3 / 16 : 3 / (8 * q), keep = rim[v] ? .75 : 1 - q * w;
        for (let k = 0; k < 3; k++) out[v * 3 + k] = keep * V[v * 3 + k] + w * sum[v * 3 + k];
      }
      return out;
    },
    /** 그 밖의 값: 두 끝의 가운데 */
    mid(V, channels){
      const out = new Float32Array((n + edges) * channels); out.set(V);
      for (let e = 0; e < edges; e++) for (let k = 0; k < channels; k++) out[(n + e) * channels + k] = (V[A[e] * channels + k] + V[B[e] * channels + k]) / 2;
      return out;
    },
    /** 번호처럼 섞으면 안 되는 값: 한쪽 끝을 따른다 */
    pick(V){
      const out = new Float32Array(n + edges); out.set(V);
      for (let e = 0; e < edges; e++) out[n + e] = V[A[e]];
      return out;
    }
  };
}

/** flute-hands.json → 삼각형 · 피부 속성 · 손 모양 */
export function decodeHands(data){
  if (data.format !== "human-hands/1") throw new Error(`모르는 손 데이터 형식: ${data.format}`);
  const { n, step } = data, count = data.triCount * 3, raw = readInts(data.tri, count), m = data.triCount;
  const triangles = new Uint32Array(count);
  for (let t = 0, a = 0; t < m; t++){ a += raw[t]; triangles[t * 3] = a; triangles[t * 3 + 1] = a + raw[m + t]; triangles[t * 3 + 2] = a + raw[2 * m + t]; }
  const near = Array.from({ length: n }, () => new Set());
  for (let k = 0; k < count; k++){ const u = triangles[k], v = triangles[k - k % 3 + (k + 1) % 3]; near[Math.max(u, v)].add(Math.min(u, v)); }
  const back = near.map(set => [...set]), level1 = subdivider(triangles, n), { A, B, edges } = level1;

  const coarse = (text, channels) => unpredict(readInts(text, n * channels), back, n, channels);
  const fine = (text, channels) => { // 원래 정점 n개 뒤에 모서리 정점이 이어진다
    const all = n + edges, r = readInts(text, all * channels), first = unpredict(r, back, n, channels), out = new Int32Array(all * channels);
    out.set(first);
    for (let c = 0; c < channels; c++) for (let e = 0; e < edges; e++)
      out[(n + e) * channels + c] = r[c * all + n + e] + roundDiv(out[A[e] * channels + c] + out[B[e] * channels + c], 2);
    return out;
  };
  const scaled = (ints, steps) => Float32Array.from(ints, (v, i) => v * (Array.isArray(steps) ? steps[i % steps.length] : steps));
  const fingerRaw = readInts(data.finger, n + edges), finger = new Float32Array(n + edges);
  for (let v = 0; v < n; v++) finger[v] = fingerRaw[v];
  for (let e = 0; e < edges; e++) finger[n + e] = fingerRaw[n + e] ? fingerRaw[n + e] - 1 : finger[A[e]];

  const cache = { L: new Map(), R: new Map() };
  const quantized = (side, name) => {
    if (!cache[side].has(name)){
      const s = data.shapes[side][name], v = coarse(s.v, 3), a = coarse(s.a, 1);
      if (s.base !== null){ const from = quantized(side, s.base); for (let i = 0; i < v.length; i++) v[i] += from.v[i]; for (let i = 0; i < n; i++) a[i] += from.a[i]; }
      cache[side].set(name, { v, a });
    }
    return cache[side].get(name);
  };
  return {
    n, triangles, level1,
    rest: scaled(coarse(data.rest, 3), step.rest),   // mm, 손 기준 좌표: 손목(0)에서 손끝 쪽 · 엄지 쪽 · 손등 쪽. 피부 무늬를 여기에 그린다
    fade: scaled(coarse(data.fade, 1), step.fade),   // 팔 끝이 흐려지는 정도
    joints: scaled(fine(data.S, 3), step.S),         // mm, 손가락 마디 셋까지의 거리(마디를 따라)
    detail: scaled(fine(data.D, 4), step.D),         // 등(+)/바닥(−) · 옆으로 벗어난 거리 mm · 손가락에 속한 정도 · 손끝에 가까운 정도
    nail: scaled(fine(data.nail, 1), step.nail),     // mm, 손톱 가장자리까지의 거리(안쪽 +)
    finger,
    names: side => Object.keys(data.shapes[side]),
    shape(side, name){
      const q = quantized(side, name);
      return { v: Float32Array.from(q.v, x => x * step.pos), ao: Float32Array.from(q.a, x => x * step.ao), flex: data.shapes[side][name].fx.map(x => x / 100) };
    }
  };
}

/** 누르는 키 목록 → 손 모양 이름. 딱 맞는 모양이 없으면 가장 비슷한 모양 */
export function shapeName(names, side, keys){
  const mine = keys.filter(k => LEFT_KEYS.includes(k) === (side === "L")).sort(), exact = mine.join("+");
  if (names.includes(exact)) return exact;
  const distance = name => { const has = name ? name.split("+") : []; return mine.filter(k => !has.includes(k)).length * 2 + has.filter(k => !mine.includes(k)).length; };
  return names.slice().sort((a, b) => distance(a) - distance(b))[0];
}

function normalsOf(V, triangles, flip){
  const N = new Float32Array(V.length);
  for (let i = 0; i < triangles.length; i += 3){
    const a = triangles[i] * 3, b = triangles[i + 1] * 3, c = triangles[i + 2] * 3;
    const ux = V[b] - V[a], uy = V[b + 1] - V[a + 1], uz = V[b + 2] - V[a + 2], vx = V[c] - V[a], vy = V[c + 1] - V[a + 1], vz = V[c + 2] - V[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    for (const j of [a, b, c]){ N[j] += x; N[j + 1] += y; N[j + 2] += z; }
  }
  for (let i = 0; i < N.length; i += 3){ const l = (Math.hypot(N[i], N[i + 1], N[i + 2]) || 1) * (flip ? -1 : 1); N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; }
  return N;
}

/* ---------------------------------------------------------------------
   2. 피부(임시) — MeshPhysicalMaterial에 식을 끼워 넣는다. 길이 단위는 mm
   --------------------------------------------------------------------- */
const VERTEX_PARS = `
attribute vec3 posB; attribute float aFinger; attribute vec4 aDetail;
uniform float uMove[6];                                             // 손가락 0~4, 손바닥 5의 진행도
float moved(){ return mix(uMove[5], uMove[int(aFinger + .5)], aDetail.z); }`;
const VERTEX_POSITION = "vec3 transformed = mix(position, posB, moved());";

const FRAGMENT_PARS = lite => `
uniform highp sampler3D uNoise; uniform float uOpacity, uSeed;
varying vec3 vRest, vJoint, vFlex; varying vec4 vDetail, vPress; varying float vNail, vShade, vFade;
float vn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3. - 2.*f); return textureLod(uNoise, (i + f + .5) / 64., 0.).r; }
float fbm(vec3 p){ return vn(p)*.55 + vn(p*2.13 + 7.1)*.28 + vn(p*4.31 + 3.7)*.17; }
float bell(float x, float w){ return exp(-x*x / (w*w)); }
float seg(vec2 p, vec2 a, vec2 b){ vec2 d = b - a; return length(p - a - d*clamp(dot(p - a, d) / dot(d, d), 0., 1.)); }
${lite ? "" : `vec3 h33(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
// 피부결: 보로노이 칸 사이의 골
float cells(vec3 p){
  vec3 b = floor(p), f = fract(p); float d1 = 9., d2 = 9.;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++){
    vec3 g = vec3(x, y, z), r = g + h33(b + g) - f; float d = dot(r, r);
    if (d < d1){ d2 = d1; d1 = d; } else if (d < d2) d2 = d;
  }
  return sqrt(d2) - sqrt(d1);
}`}
// 마디 주름. 굽히면 등쪽은 펴지고 손바닥 쪽은 깊어진다 (J = 마디까지 거리, D = detail)
float creases(vec3 P, vec3 J, vec4 D){
  float back = smoothstep(.05, .62, D.x), palm = smoothstep(.0, .55, -D.x), c = 0.;
  float wave = (vn(P*.36) - .5)*2.4, ripple = (vn(P + 9.) - .5)*1.1;
  float openP = mix(1., .30, vFlex.y), openD = mix(1., .38, vFlex.z), openM = mix(1., .25, vFlex.x);
  float foldP = mix(.65, 1.15, vFlex.y), foldD = mix(.65, 1.1, vFlex.z);
  float s = J.y + wave*.8 + ripple*.6 + .03*D.y*D.y*sign(J.y), near = exp(-J.y*J.y / 26.);      // 가운데 마디
  float line = abs(sin(s*1.95 + .8*sin(s*.7)));
  c += openP*back*near*pow(1. - line, 3.)*(.30 + vn(P*.7 + 4.))*D.z;
  line = abs(sin(s*3.7 + 2.*vn(P*.5 + 11.)));
  c += openP*back*near*pow(1. - line, 3.)*.30*D.z;
  s = J.z + wave*.5 + ripple*.5; line = abs(sin(s*2.7));                                        // 끝마디
  c += openD*back*exp(-J.z*J.z / 10.)*pow(1. - line, 3.)*(.25 + .6*vn(P*.8 + 2.))*D.z;
  s = J.x - 1. + wave*1.2;                                                                     // 손마디(주먹뼈)
  c += openM*back*exp(-s*s / 80.)*pow(1. - abs(sin(s*1.25 + ripple)), 3.)*.30*(1. - .5*D.z);
  c += palm*D.z*(foldP*(bell(J.y - 1.3 + wave*.45, .40)*1.1 + bell(J.y + 1.5 + wave*.5, .34)*.8) + foldD*bell(J.z + .2 + wave*.4, .38)*1.05);
  return c + palm*.55*(bell(J.x - 19. + wave*.7, .45) + bell(J.x - 16.6 + wave*.6, .34)*.6);
}
// 손등의 힘줄: 손마디에서 손목 가운데로 모이는 네 줄과 그 사이의 얕은 골. 손가락을 굽히면 잦아든다 (H = 손 기준 좌표)
float tendons(vec3 H, float back){
  float where = back*smoothstep(2., 34., H.x)*(1. - smoothstep(70., 90., H.x)); if (where < .01) return 0.;
  float a = seg(H.xy, vec2(82., 21.), vec2(4., 6.)), b = seg(H.xy, vec2(81., 0.), vec2(4., 3.)), c = seg(H.xy, vec2(74., -19.), vec2(4., -1.)), d = seg(H.xy, vec2(63., -36.), vec2(4., -5.));
  float nearest = max(-2.2*log(exp(-a/2.2) + exp(-b/2.2) + exp(-c/2.2) + exp(-d/2.2)), 0.);   // 부드러운 최솟값(경계선이 생기지 않게)
  return where*(bell(nearest, 2.4) - .55*bell(nearest - 9.5, 5.))*(1. - .55*vFlex.x);
}
// 핏줄: 손등과 아래팔 안쪽에 길게 이어지는 그물
float veins(vec3 H, float back, float finger){
  float where = (back*smoothstep(-30., 8., H.x)*(1. - smoothstep(58., 92., H.x)) + (1. - back)*smoothstep(-4., -26., H.x)*.8)*(1. - finger); if (where < .01) return 0.;
  vec3 q = vec3(H.x*.026, H.y*.058, uSeed + back*4.); q.xy += (vec2(vn(q*2.3 + 3.), vn(q*2.3 + 17.)) - .5)*.8;
  return where*(1. - smoothstep(.015, .085, abs(vn(q) - .5)));
}
// 손금 셋과 손목 주름 둘
float palmLines(vec3 H, float back, float wobble){
  float palm = 1. - smoothstep(.0, .35, back); if (palm < .01 || H.x > 104. || H.x < -16.) return 0.;
  vec2 p = H.xy + wobble*1.6;
  float heart = min(min(seg(p, vec2(60., -47.), vec2(71., -26.)), seg(p, vec2(71., -26.), vec2(80., -6.))), seg(p, vec2(80., -6.), vec2(94., 8.)));
  float head = min(min(seg(p, vec2(78., 33.), vec2(70., 12.)), seg(p, vec2(70., 12.), vec2(59., -9.))), seg(p, vec2(59., -9.), vec2(43., -31.)));
  float life = min(min(seg(p, vec2(77., 32.), vec2(66., 15.)), seg(p, vec2(66., 15.), vec2(46., 4.))), seg(p, vec2(46., 4.), vec2(12., 3.)));
  float wrist = max(bell(p.x + 1. + .0022*p.y*p.y, .55), .8*bell(p.x + 9. + .0016*p.y*p.y, .5));
  float lines = max(bell(heart, .7)*smoothstep(1., 14., length(p - vec2(94., 8.))), max(bell(head, .65)*smoothstep(1., 24., length(p - vec2(43., -31.))), bell(life, .75)*smoothstep(1., 30., length(p - vec2(12., 3.)))));  // 끝으로 갈수록 옅게
  return palm*(lines + .9*wrist*(1. - smoothstep(17., 27., abs(p.y))));
}
// 아주 잔 결. 멀어서 한 화소가 결보다 커지면 사라진다 (px = 한 화소의 크기 mm)
float grain(vec3 P, vec4 D, float px){
  float a = 1. - smoothstep(.16, .46, px); if (a <= 0.) return 0.;
  float c = ${lite ? "vn(P*2.6)" : "1. - smoothstep(.0, .26, cells(P*1.55 + fbm(P*.6)*1.3))"};
  return a*mix(c*.17 + (vn(P*3.6) - .5)*.13, (vn(P*3.0) - .5)*.14, smoothstep(-.1, .5, -D.x));
}
/* 피부의 높낮이(mm). H = 손 기준 좌표. 가벼운 모드에서는 넓은 굴곡만 다루고 가는 주름은 색으로만 그린다 */
float relief(vec3 H, vec4 D, float crease, float px){
  vec3 P = H + uSeed; float back = smoothstep(-.15, .35, D.x);
  float wide = tendons(H, back)*.42 + veins(H, back, D.z)*.08 + (fbm(P*.30) - .5)*.09;
  ${lite ? "return wide;" : "return wide - palmLines(H, back, vn(P*.09) - .5)*.34 - crease*.15 - grain(P, D, px)*.085;"}
}
float nailRelief(float n){ return .10*smoothstep(.35, .95, n) - .16*exp(-(n - .32)*(n - .32) / .035); }`;

const SKIN_COLOR = `
vec3 P = vRest + uSeed; float skinPx = length(fwidth(vRest)), crease = creases(P, vJoint, vDetail);
{
  float back = smoothstep(-.35, .45, vDetail.x), arm = smoothstep(2., -34., vRest.x), finger = vDetail.z;
  vec3 skin = mix(mix(vec3(.640, .318, .212), vec3(.640, .352, .226), arm), vec3(.580, .310, .184), back);   // 손바닥 · 팔 안쪽 · 손등
  float mottle = fbm(P*.16) - .5, blotch = fbm(P*.055 + 31.) - .5, fine = vn(P*.75 + 5.) - .5, speck = vn(P*2.4 + 1.) - .5;
  float knuckle = exp(-vJoint.y*vJoint.y / 42.)*.95*finger + exp(-vJoint.z*vJoint.z / 20.)*.7*finger + exp(-(vJoint.x - 1.)*(vJoint.x - 1.) / 75.)*.7*(1. - arm);
  float heel = (1. - back)*(1. - arm)*(1. - finger)*smoothstep(10., 34., length(vRest.xy - vec2(52., -4.)));  // 손바닥 가장자리와 두덩
  float red = clamp(knuckle*back*.9 + vDetail.w*1.05 + (1. - back)*(1. - arm)*.06 + heel*.30 + blotch*.5, 0., 1.4);
  skin *= mix(vec3(1.), vec3(1.03, .79, .75), red*.6);                                          // 마디 · 손끝 · 손바닥 두덩의 붉은 기
  skin *= mix(vec3(1.), vec3(1.06, 1.10, 1.10), exp(-(vJoint.y*vJoint.y + vDetail.y*vDetail.y*.5) / 22.)*back*finger*vFlex.y); // 굽힌 마디는 팽팽해 밝다
  skin *= 1. + vec3(.10, .17, .19)*mottle*1.7 + vec3(.05, .09, .10)*fine + vec3(.05, .08, .09)*speck*(1. - smoothstep(.3, .9, skinPx));
  skin *= mix(vec3(1.), vec3(.80, .93, .97), veins(vRest, back, finger)*.42);                    // 핏줄은 푸르스름하게 비친다
  skin *= mix(vec3(1.), vec3(.84, .66, .60), clamp(crease*.65 + palmLines(vRest, back, vn(P*.09) - .5)*.62, 0., 1.));
  float nail = smoothstep(.35, .7, vNail), fold = exp(-(vNail - .32)*(vNail - .32) / .03)*step(.02, vNail);
  vec3 plate = mix(vec3(.640, .330, .265), vec3(.72, .55, .46), smoothstep(.62, .92, vDetail.w)*.55);
  skin = mix(skin*(1. - .22*fold*vec3(.7, 1., 1.05)), plate, nail);
  skin = mix(skin, vPress.rgb, vPress.a*nail*.92);                                              // 누르는 손가락 표시
  diffuseColor = vec4(skin, vFade*uOpacity);
}`;
const SKIN_ROUGHNESS = `
float roughnessFactor = mix(clamp(roughness + (vn(P*.55) - .5)*.16 + (vn(P*2.2) - .5)*.10 - vDetail.w*.05, .3, .8), .32, smoothstep(.4, .8, vNail));`;
/* 요철: 높이 차이만큼 법선을 기울인다. 가벼운 모드는 이웃 화소와의 차이로 어림한다 */
const SKIN_NORMAL = lite => `{
  vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition);
  float skinOnly = .1*(1. - .93*smoothstep(.15, .6, vNail)), h0 = relief(vRest, vDetail, crease, skinPx);
  ${lite ? "vec2 dH = vec2(dFdx(h0), dFdy(h0))*skinOnly;" : `
  vec3 px1 = dFdx(vRest), py1 = dFdy(vRest), jx = dFdx(vJoint), jy = dFdy(vJoint); vec4 ex = dFdx(vDetail), ey = dFdy(vDetail);
  vec2 dH = vec2(relief(vRest + px1, vDetail + ex, creases(P + px1, vJoint + jx, vDetail + ex), skinPx) - h0,
                 relief(vRest + py1, vDetail + ey, creases(P + py1, vJoint + jy, vDetail + ey), skinPx) - h0)*skinOnly;
  dH += vec2(nailRelief(vNail + dFdx(vNail)) - nailRelief(vNail), nailRelief(vNail + dFdy(vNail)) - nailRelief(vNail))*.1;`}
  vec3 r1 = cross(dy, normal), r2 = cross(normal, dx); float det = dot(dx, r1)*faceDirection;
  normal = normalize(abs(det)*normal - sign(det)*(dH.x*r1 + dH.y*r2));
}`;
/* 미리 구운 그늘. 살은 빛을 조금 통과시키므로 붉은 빛을 덜 줄인다 */
const SKIN_SHADE = `
vec3 shade3 = pow(vec3(vShade), vec3(.62, 1.02, 1.15));
reflectedLight.indirectDiffuse *= shade3*.86; reflectedLight.indirectSpecular *= vShade*vShade;
reflectedLight.directDiffuse *= mix(vec3(1.), shade3, .45); reflectedLight.directSpecular *= mix(1., vShade, .6);`;

/** 0~255 난수를 담은 64³ 텍스처. 무늬(vn)를 화소마다 계산하지 않고 읽어 쓴다 */
function noiseTexture(THREE){
  const size = 64, bytes = new Uint8Array(size ** 3); let x = 2463534242;
  for (let i = 0; i < bytes.length; i++){ x ^= x << 13; x ^= x >>> 17; x ^= x << 5; bytes[i] = x >>> 24; }
  const t = new THREE.Data3DTexture(bytes, size, size, size);
  t.format = THREE.RedFormat; t.type = THREE.UnsignedByteType; t.minFilter = t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true;
  return t;
}

function skinMaterial(THREE, noise, lite, seed){
  const m = new THREE.MeshPhysicalMaterial({ roughness: .5, metalness: 0, ior: 1.4, specularIntensity: .8, transparent: true });
  const five = make => ({ value: Array.from({ length: 5 }, make) });
  const uniforms = {
    uMove: { value: new Float32Array(6).fill(1) }, uFlex: five(() => new THREE.Vector3()), uPress: five(() => new THREE.Vector4()),
    uOpacity: { value: 1 }, uSeed: { value: seed }, uNoise: { value: noise }
  };
  m.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>
${VERTEX_PARS}
attribute vec3 norB, aRest, aJoint; attribute vec2 aShade; attribute float aNail, aFade;
uniform vec3 uFlex[5]; uniform vec4 uPress[5];
varying vec3 vRest, vJoint, vFlex; varying vec4 vDetail, vPress; varying float vNail, vShade, vFade;`)
      .replace("#include <beginnormal_vertex>", "vec3 objectNormal = normalize(mix(normal, norB, moved()));")
      .replace("#include <begin_vertex>", `${VERTEX_POSITION}
int finger = int(aFinger + .5);
vRest = aRest; vJoint = aJoint; vDetail = aDetail; vNail = clamp(.5 + aNail / 1.3, 0., 1.);
vShade = mix(aShade.x, aShade.y, moved()); vFade = aFade; vFlex = uFlex[finger]; vPress = uPress[finger];`);
    /* 살의 부드러운 명암 경계: 빛이 닿는 경계를 조금 넘어 붉게 번진다 */
    const lights = THREE.ShaderChunk.lights_physical_pars_fragment
      .replace("float dotNL = saturate( dot( geometryNormal, directLight.direction ) );", `float dotNL = saturate( dot( geometryNormal, directLight.direction ) );
	vec3 bleed = vec3(.34, .13, .075), softNL = clamp((vec3(dot(geometryNormal, directLight.direction)) + bleed) / ((1. + bleed)*(1. + bleed)), 0., 1.);`)
      .replace("reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );", "reflectedLight.directDiffuse += softNL * directLight.color * BRDF_Lambert( material.diffuseColor );");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\n" + FRAGMENT_PARS(lite))
      .replace("#include <color_fragment>", SKIN_COLOR)
      .replace("#include <roughnessmap_fragment>", SKIN_ROUGHNESS)
      .replace("#include <normal_fragment_maps>", SKIN_NORMAL(lite))
      .replace("#include <aomap_fragment>", SKIN_SHADE)
      .replace("#include <lights_physical_pars_fragment>", lights);
  };
  m.customProgramCacheKey = () => "human-hand" + (lite ? "-lite" : "");
  /* 그림자와 밑칠도 같은 움직임을 따라가야 한다 */
  const follow = shader => {
    shader.uniforms.uMove = uniforms.uMove;
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\n" + VERTEX_PARS).replace("#include <begin_vertex>", VERTEX_POSITION);
  };
  const shadow = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  shadow.onBeforeCompile = follow;
  /* 밑칠: 색 없이 깊이만 먼저 그린다. 반투명일 때 뒤쪽 면이 비치지 않고, 가려진 곳의 피부를 계산하지 않는다 */
  const under = new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  under.onBeforeCompile = follow;
  return { material: m, shadow, under, uniforms };
}

/* ---------------------------------------------------------------------
   3. 두 손
   --------------------------------------------------------------------- */
/**
 * @param THREE  three.js 모듈
 * @param data   flute-hands.json을 읽은 객체
 * @param lite   휴대폰용: 세분화를 한 단계만 하고 피부 계산을 줄인다
 */
export function createHumanHands(THREE, data, { lite = false } = {}){
  const model = decodeHands(data), s1 = model.level1, s2 = lite ? null : subdivider(s1.triangles, s1.n);
  const triangles = (s2 || s1).triangles, n = (s2 || s1).n, up = (V, channels) => s2 ? s2.mid(V, channels) : V;
  const group = new THREE.Group(); group.name = "human-hands";
  const noise = noiseTexture(THREE), attribute = (array, channels, usage) => { const a = new THREE.BufferAttribute(array, channels); if (usage) a.setUsage(usage); return a; };

  /* 두 손은 거울 대칭이라 피부 속성을 함께 쓴다. 오른손은 삼각형 방향만 뒤집는다 */
  const rest = s2 ? s2.smooth(s1.smooth(model.rest)) : s1.smooth(model.rest);
  const shared = {
    aRest: attribute(rest, 3), aJoint: attribute(up(model.joints, 3), 3), aDetail: attribute(up(model.detail, 4), 4), aNail: attribute(up(model.nail, 1), 1),
    aFinger: attribute(s2 ? s2.pick(model.finger) : model.finger, 1), aFade: attribute(up(s1.mid(model.fade, 1), 1), 1)
  };
  const mirrored = triangles.slice();
  for (let i = 0; i < mirrored.length; i += 3){ const t = mirrored[i + 1]; mirrored[i + 1] = mirrored[i + 2]; mirrored[i + 2] = t; }

  const hands = {};
  for (const side of ["L", "R"]){
    const geometry = new THREE.BufferGeometry(), own = {};
    geometry.setIndex(attribute(side === "L" ? triangles : mirrored, 1));
    for (const [name, a] of Object.entries(shared)) geometry.setAttribute(name, a);
    for (const [name, channels] of [["position", 3], ["normal", 3], ["posB", 3], ["norB", 3], ["aShade", 2]])
      geometry.setAttribute(name, own[name] = attribute(new Float32Array(n * channels), channels, THREE.DynamicDrawUsage));
    const skin = skinMaterial(THREE, noise, lite, side === "L" ? 0 : 23.7);
    const under = new THREE.Mesh(geometry, skin.under), mesh = new THREE.Mesh(geometry, skin.material);
    under.renderOrder = 1; mesh.renderOrder = 2; under.frustumCulled = mesh.frustumCulled = false;
    mesh.name = `human_hand_${side}`; mesh.customDepthMaterial = skin.shadow; mesh.castShadow = mesh.receiveShadow = true;
    group.add(under, mesh);
    hands[side] = { side, mesh, own, skin, names: model.names(side), shapes: new Map(), name: null, flexA: null, flexB: null };
  }

  function shapeOf(hand, name){
    if (!hand.shapes.has(name)){
      const raw = model.shape(hand.side, name);
      let P = s1.smooth(raw.v), ao = s1.mid(raw.ao, 1);
      if (s2){ P = s2.smooth(P); ao = s2.mid(ao, 1); }
      hand.shapes.set(name, { P, N: normalsOf(P, triangles, hand.side === "R"), ao, flex: raw.flex });
    }
    return hand.shapes.get(name);
  }
  function syncFlex(hand){
    const { uFlex, uMove } = hand.skin.uniforms;
    for (let f = 0; f < 5; f++) uFlex.value[f].fromArray([0, 1, 2].map(k => hand.flexA[f * 3 + k] + (hand.flexB[f * 3 + k] - hand.flexA[f * 3 + k]) * uMove.value[f]));
  }
  /** 다음 손 모양을 정한다. 움직이던 중이면 지금 모습에서 이어 간다. 바뀌었으면 true */
  function aim(side, keys){
    const hand = hands[side], name = shapeName(hand.names, side, keys);
    if (name === hand.name) return false;
    const { own } = hand, move = hand.skin.uniforms.uMove.value, next = shapeOf(hand, name);
    if (hand.name === null){
      own.position.array.set(next.P); own.normal.array.set(next.N);
      for (let i = 0; i < n; i++) own.aShade.array[i * 2] = next.ao[i];
      hand.flexA = next.flex.slice();
    } else {
      const finger = shared.aFinger.array, detail = shared.aDetail.array;
      for (let i = 0; i < n; i++){
        const t = move[PALM] + (move[finger[i]] - move[PALM]) * detail[i * 4 + 2], j = i * 3;
        for (let k = 0; k < 3; k++){
          own.position.array[j + k] += (own.posB.array[j + k] - own.position.array[j + k]) * t;
          own.normal.array[j + k] += (own.norB.array[j + k] - own.normal.array[j + k]) * t;
        }
        own.aShade.array[i * 2] += (own.aShade.array[i * 2 + 1] - own.aShade.array[i * 2]) * t;
      }
      hand.flexA = hand.flexA.map((v, i) => v + (hand.flexB[i] - v) * move[Math.floor(i / 3)]);
    }
    own.posB.array.set(next.P); own.norB.array.set(next.N);
    for (let i = 0; i < n; i++) own.aShade.array[i * 2 + 1] = next.ao[i];
    for (const a of Object.values(own)) a.needsUpdate = true;
    hand.flexB = next.flex; hand.name = name; move.fill(0); syncFlex(hand);
    return true;
  }

  return {
    group, aim, lite,
    /** 진행도. part: 0 엄지 ~ 4 새끼, 5 손바닥 */
    progress(side, part, value){ const hand = hands[side]; hand.skin.uniforms.uMove.value[part] = value; if (part < 5) syncFlex(hand); },
    /** 손톱에 키 색을 칠해 누르는 손가락을 표시한다. list: [[손, 손가락 번호, THREE.Color], …] */
    mark(list){
      for (const side of ["L", "R"]) hands[side].skin.uniforms.uPress.value.forEach(v => v.set(0, 0, 0, 0));
      for (const [side, finger, color] of list) hands[side].skin.uniforms.uPress.value[finger].set(color.r, color.g, color.b, 1);
    },
    setOpacity(value){ for (const side of ["L", "R"]) hands[side].skin.uniforms.uOpacity.value = value; },
    /** 아직 펴지 않은 손 모양 하나를 미리 계산한다. 남은 것이 없으면 false */
    warmUp(){
      for (const side of ["L", "R"]){ const hand = hands[side], left = hand.names.find(name => !hand.shapes.has(name)); if (left !== undefined){ shapeOf(hand, left); return true; } }
      return false;
    },
    debug: { hands, model, n, triangles }
  };
}
