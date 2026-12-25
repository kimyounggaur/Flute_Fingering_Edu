"""손 메시 · 피부 속성 · 손 모양을 flute-hands.json으로 묶는다. 형식은 vendor/human-hands-*/README.md"""
import json
from collections import deque
import numpy as np
from scipy.spatial import cKDTree
from mhr_hand import FINGERS

STEP = dict(pos=.005, rest=.05, S=.1, D=(1/63, .2, 1/63, 1/63), nail=.05, ao=1/63, fade=1/63)
LETTERS = "".join(chr(c) for c in range(35, 127) if chr(c) != "\\")  # 따옴표와 '\'를 뺀 91글자
smoothstep = lambda x, a, b: (lambda t: t*t*(3 - 2*t))(np.clip((x - a)/(b - a), 0, 1))
unit = lambda v: v/np.linalg.norm(v)


# ── 숫자를 글자로 ────────────────────────────────────────────────
def text(values):
    out = []
    for v in np.where(values >= 0, 2*values, -2*values - 1).astype(np.int64).tolist():
        if v < 79:
            out.append(LETTERS[v])
        elif v < 79 + 11*91:
            out.append(LETTERS[79 + (v - 79)//91] + LETTERS[(v - 79) % 91])
        else:
            assert v < 91**3
            out.append(LETTERS[90] + LETTERS[v//8281] + LETTERS[v//91 % 91] + LETTERS[v % 91])
    return "".join(out)


def rounded_mean(total, count):
    return (2*total + count)//(2*count)  # human-hands.js의 roundDiv와 같은 반올림


# ── 메시 ────────────────────────────────────────────────────────
def neighbours(n, faces):
    near = [set() for _ in range(n)]
    for a, b, c in faces.tolist():
        near[a] |= {b, c}
        near[b] |= {a, c}
        near[c] |= {a, b}
    return near


def walk_order(near, start):
    """이웃끼리 번호가 가까워지도록 너비 우선으로 다시 매긴다"""
    seen, order = np.zeros(len(near), bool), []
    for first in [start] + list(range(len(near))):
        if seen[first]:
            continue
        seen[first] = True
        queue = deque([first])
        while queue:
            v = queue.popleft()
            order.append(v)
            for w in sorted(near[v], key=lambda w: (len(near[w]), w)):
                if not seen[w]:
                    seen[w] = True
                    queue.append(w)
    return np.array(order)


def normals(V, F):
    n = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    N = np.zeros_like(V)
    for k in range(3):
        np.add.at(N, F[:, k], n)
    return N/(np.linalg.norm(N, axis=1, keepdims=True) + 1e-12)


def loop_subdivide(n, F):
    """Loop 세분화 한 단계: 새 위치 = M @ 옛 위치. 모서리 번호는 (작은 번호, 큰 번호) 순서"""
    import scipy.sparse as sp
    sides = np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1)
    across = np.concatenate([F[:, 2], F[:, 0], F[:, 1]])
    edges, inverse, uses = np.unique(sides, axis=0, return_inverse=True, return_counts=True)
    inverse, m, rim = inverse.ravel(), len(edges), uses == 1
    rows, cols, vals = [], [], []

    def put(r, c, v):
        rows.append(r), cols.append(c), vals.append(v)
    for k in (0, 1):
        put(np.arange(m) + n, edges[:, k], np.where(rim, .5, .375))
    inner = ~rim[inverse]
    put(inverse[inner] + n, across[inner], np.full(inner.sum(), .125))
    on_rim = np.zeros(n, bool)
    on_rim[edges[rim].ravel()] = True
    valence = np.bincount(edges.ravel(), minlength=n)
    beta = np.where(valence == 3, 3/16, 3/(8*np.maximum(valence, 1)))
    for a, b in ((0, 1), (1, 0)):
        s = ~on_rim[edges[:, a]]
        put(edges[s, a], edges[s, b], beta[edges[s, a]])
        put(edges[rim, a], edges[rim, b], np.full(rim.sum(), .125))
    s = np.where(~on_rim)[0]
    put(s, s, 1 - valence[s]*beta[s])
    s = np.where(on_rim)[0]
    put(s, s, np.full(len(s), .75))
    M = sp.csr_matrix((np.concatenate(vals), (np.concatenate(rows), np.concatenate(cols))), shape=(n + m, n))
    E = inverse.reshape(3, -1).T + n
    finer = np.concatenate([np.stack([F[:, 0], E[:, 0], E[:, 2]], 1), np.stack([F[:, 1], E[:, 1], E[:, 0]], 1),
                            np.stack([F[:, 2], E[:, 2], E[:, 1]], 1), E])
    return M, finer, edges


# ── 피부 속성 ────────────────────────────────────────────────────
def skin_attributes(hand, M, faces, order):
    """한 단계 세분화한 정점마다: 속한 손가락, 마디 셋까지의 거리, 등/바닥, 손톱 가장자리까지의 거리 (편 자세 기준, mm)"""
    at, names = hand.at, ["thumb"] + FINGERS
    V = M @ hand.rest[order]
    N = normals(V, faces)
    SI, SW = hand.full_joints[order], hand.full_weights[order]
    links = {f: [f + k for k in (("2", "3") if f == "thumb" else ("1", "2", "3"))] for f in names}
    share = M @ np.stack([sum((SW*(SI == hand.joint(j))).sum(1) for j in links[f]) for f in names], 1)
    roots = [at("thumb2")] + [at(f + "1") for f in FINGERS]
    distance = np.stack([np.linalg.norm(V - c, axis=1) for c in roots], 1)
    finger = np.where(share.max(1) > .05, share.argmax(1), 1 + distance[:, 1:].argmin(1))
    along = unit(at("middle1") - at("wrist"))
    palm = unit(hand.palmar["middle"] - hand.palmar["middle"] @ along*along)
    S, D, nail = np.full((len(V), 3), 90.), np.zeros((len(V), 4)), np.full(len(V), -9.)
    for i, f in enumerate(names):
        mine, bend = finger == i, hand.palmar[f]
        nearest, back, side_mm = np.full(len(V), 1e9), np.zeros(len(V)), np.zeros(len(V))
        for k, (a, b) in enumerate(zip(links[f], links[f][1:] + [f + "_null"])):
            u = unit(at(b) - at(a))
            dorsal = -unit(bend - bend @ u*u)
            side, v = np.cross(u, dorsal), V - at(a)
            offset = v @ u*10
            S[mine, k] = np.clip(offset[mine], -60, 60)
            closer = np.abs(offset) < nearest
            nearest = np.where(closer, np.abs(offset), nearest)
            back = np.where(closer, v @ dorsal/(np.hypot(v @ dorsal, v @ side) + 1e-6), back)
            side_mm = np.where(closer, v @ side*10, side_mm)
        w = np.clip(share[:, i], 0, 1)
        back = back*w - (N @ palm)*(1 - w)
        A, T = at(links[f][-1]), at(f + "_null")
        tip = np.clip(1 - np.linalg.norm(V - T, axis=1)*10/17, 0, 1)*w
        D[mine] = np.stack([back, side_mm, w, tip], 1)[mine]
        # 손톱: 끝마디 등쪽에 얹은 둥근 사각형
        u = unit(T - A)
        dorsal = -unit(bend - bend @ u*u)
        side, v, length = np.cross(u, dorsal), V - A, np.linalg.norm(T - A)
        top = (share[:, i] > .5) & (v @ dorsal > 0) & (v @ u > 0)
        half_length, half_width = (.60, .60) if f == "thumb" else (.40, .42) if f == "pinky" else (.52, .50)
        half_width = min(half_width, np.abs(v @ side)[top & (v @ u > .55*length)].max()*.80)
        center = (v @ u)[top].max() - half_length - .12
        radius = np.median(np.hypot(v @ side, v @ dorsal)[top & (np.abs(v @ u - center) < .3)])
        a, b = (v @ u - center)/half_length, np.arctan2(v @ side, v @ dorsal)*radius/half_width
        edge = (1 - (np.abs(a)**np.where(a < 0, 2.3, 3.2) + np.abs(b)**3.)**(1/2.8))*min(half_length, half_width)*10
        nail = np.where((v @ dorsal > -.1) & (share[:, i] > .4), np.maximum(nail, edge), nail)
    D[:, 1] = np.clip(np.abs(D[:, 1]), 0, 12.6)
    return S, D, np.clip(nail, -6, 6), finger


# ── 그늘 ────────────────────────────────────────────────────────
class Shade:
    """손 모양마다 미리 구워 두는 그늘(AO). 손 자신과 악기가 빛을 얼마나 가리는지"""
    RAYS, REACH = 128, 4.5

    def __init__(self, flute):
        import trimesh
        self.trimesh, self.flute = trimesh, flute
        i = np.arange(self.RAYS)
        turn, r = (i*2.399963) % (2*np.pi), np.sqrt((i + .5)/self.RAYS)
        self.directions = np.stack([r*np.cos(turn), r*np.sin(turn), np.sqrt(1 - r**2)], 1)

    def instrument(self, pressed):
        tm, fl = self.trimesh, self.flute

        def disc(center, normal, r, thick):
            T = tm.geometry.align_vectors([0, 0, 1], normal)
            T[:3, 3] = np.asarray(center) - np.asarray(normal)*thick/2
            return tm.creation.cylinder(radius=r, height=thick, sections=40, transform=T)
        parts = [tm.creation.cylinder(radius=fl.R, segment=[[.6, 0, 0], [66.8, 0, 0]], sections=48)]
        for name in fl.keys:
            k = fl.key(name, name in pressed)
            if k["kind"] == "plate":
                T = np.eye(4)
                T[:3, :3] = np.stack([[1, 0, 0], k["normal"], np.cross([1., 0, 0], k["normal"])], 1)
                T[:3, 3] = k["touch"] - k["normal"]*.08
                parts.append(tm.creation.box(extents=(k["half"][0]*2, .16, k["half"][1]*2), transform=T))
            else:
                parts.append(disc(k["touch"], k["normal"], k["r"], k["thick"]))
        parts += [disc(fl.around(x, phi, fl.R + .42), fl.around(0, phi, 1), r, .26) for x, phi, r in fl.cups]
        parts += [tm.creation.cylinder(radius=.11, segment=[fl.around(a, phi, fl.R + .42), fl.around(b, phi, fl.R + .42)], sections=10) for phi, a, b in fl.rods]
        return parts

    def bake(self, V, F, pressed):
        from trimesh.ray.ray_pyembree import RayMeshIntersector
        N = normals(V, F)
        scene = self.trimesh.util.concatenate([self.trimesh.Trimesh(V, F, process=False)] + self.instrument(pressed))
        t = np.cross(N, np.where(np.abs(N[:, :1]) < .9, [[1., 0, 0]], [[0, 1., 0]]))
        t /= np.linalg.norm(t, axis=1, keepdims=True)
        b, d = np.cross(N, t), self.directions
        D = (d[None, :, :1]*t[:, None] + d[None, :, 1:2]*b[:, None] + d[None, :, 2:]*N[:, None]).reshape(-1, 3)
        O = np.repeat(V + N*.05, self.RAYS, 0) + D*.01
        hit, ray, _ = RayMeshIntersector(scene).intersects_location(O, D, multiple_hits=False)
        far = np.full(len(O), 9.)
        far[ray] = np.linalg.norm(hit - O[ray], axis=1)
        return 1 - np.clip(1 - far/self.REACH, 0, 1).reshape(-1, self.RAYS).mean(1)


# ── 묶기 ────────────────────────────────────────────────────────
def bend_amounts(hand, joints):
    """마디가 굽은 정도 0~100 (손가락마다 뿌리 · 가운데 · 끝). 굽을수록 등쪽 주름이 펴진다"""
    p = lambda name: joints[hand.joint(name)]

    def angle(a, b, c):
        u, v = unit(p(b) - p(a)), unit(p(c) - p(b))
        return np.degrees(np.arccos(np.clip(u @ v, -1, 1)))
    rows = [0, smoothstep(angle("thumb1", "thumb2", "thumb3"), 8, 60), 0]
    for f in FINGERS:
        rows += [smoothstep(angle("wrist", f + "1", f + "2"), 10, 75), smoothstep(angle(f + "1", f + "2", f + "3"), 8, 65),
                 smoothstep(angle(f + "2", f + "3", f + "_null"), 6, 45)]
    return [int(round(float(v)*100)) for v in rows]


def pack(hands, flute, poses, shade=None):
    """hands = {'l': Hand, 'r': Hand}, poses = {'l': {이름: 자세}, 'r': {…}}. shade를 주면 그늘을 그 악기 모양으로 굽는다"""
    left, right = hands["l"], hands["r"]
    n, faces = len(left.rest), left.faces
    order = walk_order(neighbours(n, faces), int(np.linalg.norm(left.rest - left.at("lowarm"), axis=1).argmin()))
    number = np.empty(n, int)
    number[order] = np.arange(n)
    # 두 손은 거울 대칭: 오른손 정점을 왼손 번호에 맞춘다
    gap, partner = cKDTree(right.base*np.array([-1, 1, 1])).query(left.base)
    assert gap.max() < 1e-6, "왼손과 오른손 메시가 거울 대칭이 아님"
    pick = {"l": order, "r": partner[order]}
    F = number[faces]
    first = F.argmin(1)
    F = np.stack([F[np.arange(len(F)), (first + k) % 3] for k in range(3)], 1)
    F = F[np.lexsort((F[:, 2], F[:, 1], F[:, 0]))]
    back = [np.array(sorted(w for w in near if w < v), int) for v, near in enumerate(neighbours(n, F))]
    M, finer, edges = loop_subdivide(n, F)
    S, D, nail, finger = skin_attributes(left, M, finer, order)

    def residual(Q):
        """앞 번호 이웃들의 평균과의 차이만 남긴다"""
        R = Q.copy()
        for v, b in enumerate(back):
            if len(b):
                R[v] = Q[v] - rounded_mean(Q[b].sum(0), len(b))
        return R
    whole = lambda v, step: np.round(np.asarray(v).reshape(len(v), -1)/np.array(step)).astype(np.int64)
    coarse = lambda v, step: text(residual(whole(v, step)).T.ravel())

    def fine(v, step):
        Q = whole(v, step)
        return text(np.concatenate([residual(Q[:n]), Q[n:] - rounded_mean(Q[edges[:, 0]] + Q[edges[:, 1]], 2)]).T.ravel())

    rest, wrist = left.rest[order], left.at("wrist")
    arm = unit(left.at("lowarm") - wrist)
    u = unit(left.at("middle1") - wrist)                                              # 손끝 쪽
    w = -unit(left.palmar["middle"] - left.palmar["middle"] @ u*u)                    # 손등 쪽
    v = np.cross(w, u)
    v *= np.sign((left.at("index1") - left.at("pinky1")) @ v)                         # 엄지 쪽
    local = lambda p: (np.asarray(p) - wrist) @ np.stack([u, v, w], 1)*10
    edge_finger = np.where(finger[n:] == finger[edges[:, 0]], 0, finger[n:] + 1)
    out = dict(
        format="human-hands/1", unit="cm", step=STEP, n=n, triCount=len(F),
        tri=text(np.stack([np.diff(F[:, 0], prepend=0), F[:, 1] - F[:, 0], F[:, 2] - F[:, 0]], 1).T.ravel()),
        rest=coarse(local(rest), STEP["rest"]), fade=coarse(1 - smoothstep((rest - wrist) @ arm, 12., 21.4), STEP["fade"]),
        S=fine(S, STEP["S"]), D=fine(D, STEP["D"]), nail=fine(nail, STEP["nail"]), finger=text(np.concatenate([finger[:n], edge_finger])),
        shapes={}, keys=flute.keys, fingers={k: f"{side.upper()} {f}" for k, (side, f) in flute.owner.items()})

    shade = shade or Shade(flute)
    for side, hand in hands.items():
        names, Q, A, flex = list(poses[side]), {}, {}, {}
        W = F if side == "l" else F[:, [0, 2, 1]]
        for name in names:
            P, J, _ = hand.pose(poses[side][name], full=True)
            V = P[0][pick[side]]
            Q[name] = whole(V, STEP["pos"])
            A[name] = whole(shade.bake(V, W, set(name.split("+"))), STEP["ao"])
            flex[name] = bend_amounts(hand, J[0])
        # 가장 비슷한 손 모양과의 차이로 적는다 (최소 신장 트리)
        far = np.array([[np.abs(Q[a] - Q[b]).mean() for b in names] for a in names])
        done, shapes = [int(far.sum(1).argmin())], {}

        def put(i, j):
            base = names[j] if j is not None else None
            q, a = (Q[names[i]] - Q[base], A[names[i]] - A[base]) if base is not None else (Q[names[i]], A[names[i]])
            shapes[names[i]] = dict(base=base, v=text(residual(q).T.ravel()), a=text(residual(a).T.ravel()), fx=flex[names[i]])
        put(done[0], None)
        while len(done) < len(names):
            i, j = min(((i, j) for i in range(len(names)) if i not in done for j in done), key=lambda t: far[t])
            done.append(i)
            put(i, j)
        out["shapes"][side.upper()] = shapes
    return json.dumps(out, ensure_ascii=False, separators=(",", ":"))
