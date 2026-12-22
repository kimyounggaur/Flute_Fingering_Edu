"""플루트를 쥔 손 자세를 계산한다.

좌표는 3d.html과 같다: cm, 관 = X(머리 0 → 발 67), +Y = 위, +Z = 연주자 쪽.
누르는 손끝은 눌린 키 윗면에, 왼손 검지 뿌리와 오른손 엄지는 관에 닿게 하고,
악기나 이웃 손가락을 파고들지 않으면서 관절이 자연스러운 자세를 최소제곱(레벤버그-마쿼트)으로 찾는다.
"""
import numpy as np
from scipy.spatial import cKDTree
from mhr_hand import FINGERS

TOUCH, ROD, PRESS = .62, .42, .22      # 관 표면에서 터치피스 · 로드까지의 높이, 키가 눌리는 각도(라디안)와 롤러의 깊이
CONTACT = .10                          # 살이 눌려 들어가는 깊이
HOVER = .75                            # 뗀 손가락이 키 위에 머무는 높이
FOREARM = {"l": np.array([-.50, -.80, .33]), "r": np.array([.10, -.80, .59])}  # 손목에서 팔꿈치 쪽
HOME = {"l": ("L1", "L2", "L3", "thumbB"), "r": ("R1", "R2", "R3", "eb")}      # 기준 자세
BETWEEN = np.linspace(0, 1, 7)


def rot_x(angle, v):
    c, s = np.cos(angle), np.sin(angle)
    return np.array([v[0], v[1]*c - v[2]*s, v[1]*s + v[2]*c])


class Flute:
    """3d.html의 치수로 만든 악기"""

    def __init__(self, page):
        self.R, self.keys, self.cups, self.rods = page["tube"], page["keys"], page["cups"], page["rods"]
        self.owner = {k: (side.lower(), f) for side, fs in page["fingers"].items() for f, ks in fs.items() for k in ks}
        self.home = {side.lower(): {f: ks[-1] for f, ks in fs.items() if ks} for side, fs in page["fingers"].items()}

    @staticmethod
    def around(x, phi, r):
        a = np.radians(phi)
        return np.array([x, r*np.cos(a), -r*np.sin(a)])

    def key(self, name, pressed):
        """손가락이 닿는 면의 가운데(touch), 바깥 방향(normal), 크기"""
        k, R = self.keys[name], self.R
        normal, kind = self.around(0, k["phi"], 1), k["kind"]
        if kind == "roller":
            return dict(touch=self.around(k["x"], k["phi"], R + .52) + normal*(.34 - (PRESS if pressed else 0)), normal=normal, kind=kind, r=.65, thick=.34)
        pivot, face = self.around(k["x"], k["rodPhi"], R + ROD), self.around(k["x"], k["phi"], R + TOUCH)
        arm = face - pivot
        radius = lambda a: np.hypot(*(pivot + rot_x(a, arm))[1:])
        angle = PRESS*(1 if radius(.2) < radius(-.2) else -1) if pressed else 0
        top = arm + normal*(.13 if kind == "cup" else .08)
        size = dict(r=k["r"], thick=.26) if kind == "cup" else dict(r=max(k["w"], k["h"])/2, half=(k["w"]/2, k["h"]/2), thick=.16)
        return dict(touch=pivot + rot_x(angle, top), normal=rot_x(angle, normal), kind=kind, **size)

    def depth(self, P, pressed):
        """점들이 악기 속으로 들어간 깊이(cm)"""
        x, y, z = P[..., 0], P[..., 1], P[..., 2]
        d = np.where((x > .2) & (x < 67), np.maximum(self.R - np.hypot(y, z), 0), 0)

        def disc(center, normal, r, thick):
            v = P - center
            a = v @ normal
            rho = np.linalg.norm(v - a[..., None]*normal, axis=-1)
            return np.where((a < 0) & (a > -thick) & (rho < r), np.minimum(-a, r - rho), 0)
        for name in self.keys:
            k = self.key(name, name in pressed)
            if k["kind"] == "cup":
                d = np.maximum(d, disc(k["touch"], k["normal"], k["r"], .55))
            elif k["kind"] == "plate":
                v = P - k["touch"]
                a, u, w = v @ k["normal"], np.abs(v[..., 0]), np.abs(v @ np.cross([1., 0, 0], k["normal"]))
                hw, hh = k["half"]
                d = np.maximum(d, np.where((a < 0) & (a > -.3) & (u < hw) & (w < hh), np.minimum(np.minimum(-a, hw - u), hh - w), 0))
        for cx, phi, r in self.cups:
            d = np.maximum(d, disc(self.around(cx, phi, self.R + .42), self.around(0, phi, 1), r, .45))
        for phi, x0, x1 in self.rods:
            c = self.around(0, phi, self.R + ROD)
            d = np.maximum(d, np.where((x > x0) & (x < x1), np.maximum(.11 - np.hypot(y - c[1], z - c[2]), 0), 0))
        return d


def bone_distance(a, b, c, d):
    """마디 a-b와 c-d 사이의 가장 가까운 거리"""
    p = a[:, None] + (b - a)[:, None]*BETWEEN[None, :, None]
    q = c[:, None] + (d - c)[:, None]*BETWEEN[None, :, None]
    return np.linalg.norm(p[:, :, None] - q[:, None], axis=-1).min((1, 2))


class Grip:
    """한 손으로 정해진 키들을 누르는 자세를 푼다"""

    def __init__(self, hand, flute):
        self.hand, self.flute = hand, flute
        self.column = {n: i for i, n in enumerate(hand.NAMES)}
        self.near = None      # (기준 자세, 회전 · 이동 · 관절을 붙잡는 세기)
        self.forearm = None   # 아래팔을 고정할 방향
        self.pressed = set()

    def press(self, keys):
        self.pressed, self.goal = set(keys), {}
        for f in FINGERS + ["thumb"]:
            mine = [k for k in keys if self.flute.owner[k] == (self.hand.side, f)]
            if mine:
                k = self.flute.key(mine[0], True)
                self.goal[f] = (k["touch"] - k["normal"]*CONTACT, k["normal"], True)
            elif f in self.flute.home[self.hand.side]:
                k = self.flute.key(self.flute.home[self.hand.side][f], False)
                self.goal[f] = (k["touch"] + k["normal"]*HOVER, k["normal"], False)
        return self

    def forearm_of(self, joints):
        e = joints[:, self.hand.joint("lowarm")] - joints[:, self.hand.joint("wrist")]
        return e/np.linalg.norm(e, axis=1, keepdims=True)

    def residuals(self, X):
        h, R = self.hand, self.flute.R
        P, J, facing = h.pose(X)
        q, out = X[:, 6:], []
        angle = lambda *names: q[:, [self.column[n] for n in names]]
        one = lambda v: out.append(v[:, None])

        # 손끝: 누르는 손가락은 정확히, 뗀 손가락은 제 키 위에 느슨하게
        for f, (target, normal, pressing) in self.goal.items():
            out.append((P[:, h.sample_pad[f]] - target)*(11. if pressing else 1.36 if f == "pinky" else 1.6))
            out.append((facing[f] + normal)*(.75 if pressing else .5))

        # 받침점: 왼손은 검지 뿌리, 오른손은 엄지 (턱과 함께 악기를 잡는 세 점 가운데 둘)
        if h.side == "l":
            B = P[:, h.sample_base]
            gap = np.hypot(B[..., 1], B[..., 2]) - R
            w = np.exp(-30*np.clip(gap, -.5, 3))
            center = (B*w[..., None]).sum(1)/w.sum(1, keepdims=True)
            one((-np.log(w.mean(1))/30 + .02)*9)
            one((center[:, 0] - 26.6)*.9)
            one(np.maximum(center[:, 2] + .55, 0)*4)
            one(np.maximum(center[:, 1] - .35, 0)*3)
        else:
            p = P[:, h.sample_pad["thumb"]]
            one((np.hypot(p[:, 1], p[:, 2]) - R + .05)*9)
            one(((np.arctan2(p[:, 2], p[:, 1]) - np.radians(163) + np.pi) % (2*np.pi) - np.pi)*1.6)
            one((p[:, 0] - 44.3)*.8)
            r = p*np.array([0, 1, 1])
            out.append((facing["thumb"] + r/np.linalg.norm(r, axis=1, keepdims=True))*.8)

        # 악기를 파고들지 않게
        over = np.maximum(self.flute.depth(P, self.pressed) - .06, 0)
        one(np.sqrt((over**2).sum(1))*7)
        one(np.sqrt(over.sum(1) + 1e-9))

        # 손가락끼리 겹치지 않게
        bone = lambda f, i: (J[:, h.joint(h.bones[f][0][i])], J[:, h.joint(h.bones[f][0][i + 1])], h.bones[f][1][i])

        def apart(a, b, share, strength):
            one(np.maximum((a[2] + b[2])*share - bone_distance(a[0], a[1], b[0], b[1]), 0)*strength)
        for f, g in zip(FINGERS, FINGERS[1:]):
            for i in range(3):
                for j in range(3):
                    if abs(i - j) <= 1:
                        apart(bone(f, i), bone(g, j), .9 if i + j else .8, 5)
                    if i and j:
                        apart(bone(f, i), bone(g, j), 1., 6)
        for i in (1, 2):
            for f, j in (("index", 1), ("index", 2), ("middle", 1), ("middle", 2)):
                apart(bone("thumb", i), bone(f, j), .9, 5)

        # 자연스러운 굽힘
        for f in FINGERS:
            spread, knuckle, twist, middle, tip = angle(*(f + k for k in ("1_ry", "1_rz", "1_rx", "2_rz", "3_rz"))).T
            out.append(np.stack([spread*.45, (knuckle - .45)*.22, twist*1.2, (middle - .7)*.16, (tip - .62*middle)*.55], 1))
        out.append(np.diff(angle(*(f + "1_rz" for f in FINGERS)), axis=1)*.25)
        thumb = angle("thumb0_ry", "thumb0_rz", "thumb1_rx", "thumb1_ry", "thumb1_rz", "thumb2_rz", "thumb3_rz")
        out.append((thumb - np.array([0, 0, 0, 0, .05, .30, .22]))*np.array([.30, .30, .8, .6, .45, 1.1, .8]))
        out.append(q[:, :3]*np.array([.34, .34, .5]))

        # 아래팔 방향: 음이 바뀌어도 팔이 흔들리지 않게 기준 자세와 같은 쪽
        e = self.forearm_of(J)
        out.append((e - FOREARM[h.side]/np.linalg.norm(FOREARM[h.side]))*.9)
        if self.forearm is not None:
            out.append((e - self.forearm)*14)

        out.append(np.maximum(q - h.hi, 0)*14)
        out.append(np.maximum(h.lo - q, 0)*14)
        if self.near is not None:
            ref, (turn, move, bend) = self.near
            out.append((X - ref)*np.concatenate([np.full(3, turn), np.full(3, move), np.full(len(ref) - 6, bend)]))
        return np.concatenate(out, 1)

    def solve(self, x, steps=70):
        damping, eps = 1e-2, 1e-4
        r = self.residuals(x[None])[0]
        cost = r @ r
        for _ in range(steps):
            slope = (self.residuals(x + np.eye(len(x))*eps) - r).T/eps
            A, g, better = slope.T @ slope, slope.T @ r, False
            for _ in range(7):
                dx = -np.linalg.solve(A + damping*np.diag(np.diag(A) + 1e-3), g)
                dx *= min(1, .35/np.abs(dx).max())
                r2 = self.residuals((x + dx)[None])[0]
                if r2 @ r2 < cost:
                    better = True
                    break
                damping *= 4
            if not better:
                break
            gain, x, r = cost - r2 @ r2, x + dx, r2
            cost, damping = r @ r, max(damping*.35, 1e-6)
            if gain < 1e-5*cost:
                break
        return x

    def report(self, x):
        """누르는 손끝 오차, 받침점 틈, 악기 · 손가락 겹침(mm), 관절 한계를 넘은 각도"""
        h, mm = self.hand, lambda v: round(float(v)*10, 2)
        P, _, _ = h.pose(x)
        contact = {f: mm(np.linalg.norm(P[0, h.sample_pad[f]] - t)) for f, (t, _, on) in self.goal.items() if on}
        support = P[0, h.sample_base] if h.side == "l" else P[:, h.sample_pad["thumb"]].reshape(-1, 3)
        V, q = h.pose(x, full=True)[0][0], x[6:]
        return dict(contact=contact, support=mm((np.hypot(support[:, 1], support[:, 2]) - self.flute.R).min()),
                    into_flute=mm(self.flute.depth(P, self.pressed).max()), fingers=mm(finger_overlap(h, V)),
                    over_limit=round(float(np.degrees(max((q - h.hi).max(), (h.lo - q).max(), 0))), 1))


def finger_overlap(hand, V):
    """이웃 손가락 살이 서로 파고든 가장 깊은 곳(cm)"""
    F = hand.faces
    n = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    N = np.zeros_like(V)
    for k in range(3):
        np.add.at(N, F[:, k], n)
    N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-12
    part = {f: np.where(np.isin(hand.dominant, [hand.joint(f + "2"), hand.joint(f + "3")]))[0] for f in FINGERS + ["thumb"]}
    worst = 0
    for a in part:
        for b in part:
            if a != b:
                distance, i = cKDTree(V[part[b]]).query(V[part[a]])
                near = part[b][i]
                deep = -((V[part[a]] - V[near])*N[near]).sum(1)
                hit = (distance < .6) & (deep > 0)
                worst = max(worst, deep[hit].max() if hit.any() else 0)
    return worst
