"""Meta의 공개 손 모델 MHR에서 손과 아래팔만 잘라 numpy로 움직인다.

MHR(Momentum Human Rig, Apache-2.0)  https://github.com/facebookresearch/MHR
길이는 cm, 각도는 라디안, 회전은 사원수(x, y, z, w), 관절 상태는 [위치 3, 회전 4, 크기 1].
"""
import os
import numpy as np

FINGERS = ["index", "middle", "ring", "pinky"]
FOREARM = 23.0  # 손목에서 이만큼까지의 팔을 남긴다(모델이 허용하는 끝은 약 21.7cm)


def quat_mul(a, b):
    x1, y1, z1, w1 = np.moveaxis(a, -1, 0)
    x2, y2, z2, w2 = np.moveaxis(b, -1, 0)
    return np.stack((w1*x2 + x1*w2 + y1*z2 - z1*y2, w1*y2 - x1*z2 + y1*w2 + z1*x2,
                     w1*z2 + x1*y2 - y1*x2 + z1*w2, w1*w2 - x1*x2 - y1*y2 - z1*z2), -1)


def quat_rotate(q, v):
    axis, s = q[..., :3], q[..., 3:]
    c = np.cross(axis, v)
    return v + 2*(s*c + np.cross(axis, c))


def quat_inverse(q):
    return q * np.array([-1, -1, -1, 1])


def euler_to_quat(e):
    r, p, y = np.moveaxis(e, -1, 0)
    cy, sy, cp, sp, cr, sr = np.cos(y/2), np.sin(y/2), np.cos(p/2), np.sin(p/2), np.cos(r/2), np.sin(r/2)
    return np.stack((sr*cp*cy - cr*sp*sy, cr*sp*cy + sr*cp*sy, cr*cp*sy - sr*sp*cy, cr*cp*cy + sr*sp*sy), -1)


def compose(a, b):
    """관절 상태 둘을 잇는다 (a 다음 b)"""
    return np.concatenate((a[..., :3] + a[..., 7:]*quat_rotate(a[..., 3:7], b[..., :3]),
                           quat_mul(a[..., 3:7], b[..., 3:7]), a[..., 7:]*b[..., 7:]), -1)


def rotation_features(e):
    """자세 보정 신경망의 입력: 관절마다 회전 행렬의 앞 두 열(항등이면 0)"""
    cx, cy, cz = np.cos(e[..., 0]), np.cos(e[..., 1]), np.cos(e[..., 2])
    sx, sy, sz = np.sin(e[..., 0]), np.sin(e[..., 1]), np.sin(e[..., 2])
    f = np.stack((cy*cz, cy*sz, -sy, -cx*sz + sx*sy*cz, cx*cz + sx*sy*sz, sx*cy), -1)
    f[..., 0] -= 1
    f[..., 4] -= 1
    return f


class Rig:
    """온몸 뼈대와 자세 보정 가중치"""

    def __init__(self, assets):
        self.assets = assets
        r = np.load(os.path.join(assets, "rig.npz"))
        self.joints = [str(n) for n in r["joint_names"]]
        self.params = [str(n) for n in r["parameter_names"]]
        self.transform = r["parameter_transform"].astype(np.float64)[:, :204]
        self.offsets = r["joint_offsets"].astype(np.float64)
        self.prerotations = r["joint_prerotations"].astype(np.float64)
        self.parents = r["joint_parents"]
        self.inverse_bind = r["inverse_bind_pose"].astype(np.float64)
        self.limits = {}
        for lo, hi, i in zip(r["limit_min"], r["limit_max"], r["limit_parameter_index"]):
            if i < 204:
                a, b = self.limits.get(int(i), (-9, 9))
                self.limits[int(i)] = (max(a, float(lo)), min(b, float(hi)))
        self.corrective = np.zeros((3000, 750), np.float32)
        index = r["0.sparse_indices"]
        self.corrective[index[0], index[1]] = r["0.sparse_weight"]
        self.order = []  # 부모가 먼저 오는 순서
        for i in range(len(self.joints)):
            chain = []
            while i >= 0 and i not in self.order:
                chain.append(i)
                i = int(self.parents[i])
            self.order += chain[::-1]

    def ancestors(self, joints):
        need = set()
        for j in joints:
            while j >= 0 and j not in need:
                need.add(int(j))
                j = int(self.parents[j])
        return [i for i in self.order if i in need]

    def states(self, q, only=None):
        """매개변수 q(…, 204) → 관절 상태(…, 관절, 8)와 관절별 입력값"""
        values = (q @ self.transform.T).reshape(q.shape[:-1] + (-1, 7))
        pre = np.broadcast_to(self.prerotations, values.shape[:-1] + (4,))
        local = np.concatenate((values[..., :3] + self.offsets, quat_mul(pre, euler_to_quat(values[..., 3:6])),
                                np.exp(np.log(2)*values[..., 6:])), -1)
        world = np.zeros_like(local)
        for i in only or self.order:
            p = int(self.parents[i])
            world[..., i, :] = local[..., i, :] if p < 0 else compose(world[..., p, :], local[..., i, :])
        return world, values


class Hand:
    """한쪽 손과 아래팔. 자세 벡터 x = [손목 회전벡터 3, 손목 위치 3, 관절 각도들]"""

    NAMES = (["wrist_ry", "wrist_rz", "lowarm_twist", "thumb0_ry", "thumb0_rz", "thumb1_rx", "thumb1_ry", "thumb1_rz", "thumb2_rz", "thumb3_rz"]
             + [f"{f}{k}" for f in FINGERS for k in ("1_ry", "1_rz", "1_rx", "2_rz", "3_rz")])

    def __init__(self, rig, side):
        self.rig, self.side = rig, side
        self._cut_mesh()
        index = np.array([rig.params.index(f"{side}_{n}") for n in self.NAMES])
        self.param_index = index
        self.lo = np.array([rig.limits.get(i, (-9, 9))[0] for i in index])
        self.hi = np.array([rig.limits.get(i, (-9, 9))[1] for i in index])
        self.rest_world, _ = rig.states(np.zeros(204), self.chain)
        self.rest = self._skin(self.base[None], self.rest_world[None], slice(None))[0]
        self._find_contacts()

    def joint(self, name):
        return self.rig.joints.index(f"{self.side}_{name}")

    def at(self, name):
        """편 자세에서 관절의 위치"""
        return self.rest_world[self.joint(name)][:3]

    # ── 메시 자르기 ──────────────────────────────────────────────
    def _cut_mesh(self):
        rig, p = self.rig, self.side + "_"
        z = np.load(os.path.join(rig.assets, "lod1.npz"))
        V, F, SI, SW = z["base_shape"].astype(np.float64), z["faces"], z["skin_indices"], z["skin_weights"]
        hand = [i for i, n in enumerate(rig.joints) if n.startswith(p) and any(k in n for k in ["wrist", "thumb"] + FINGERS)]
        arm = [i for i, n in enumerate(rig.joints) if n.startswith(p + "lowarm")]
        on_hand, on_arm = (SW*np.isin(SI, hand)).sum(1), (SW*np.isin(SI, arm)).sum(1)

        def bind_position(name):
            t, q, scale = np.split(rig.inverse_bind[rig.joints.index(name)], [3, 7])
            return quat_rotate(quat_inverse(q), -t) / scale
        wrist, elbow = bind_position(p + "wrist"), bind_position(p + "lowarm")
        along = (V - wrist) @ ((elbow - wrist)/np.linalg.norm(elbow - wrist))
        keep = np.where((on_hand > .5) | ((on_hand + on_arm > .9) & (along < FOREARM)))[0]
        number = -np.ones(len(V), int)
        number[keep] = np.arange(len(keep))
        self.base, self.faces = V[keep], number[F[(number[F] >= 0).all(1)]]
        weights, joints = SW[keep].astype(np.float64), SI[keep]
        top = np.argsort(-weights, 1)[:, :4]  # 영향이 큰 관절 넷만
        self.skin_joints = np.take_along_axis(joints, top, 1)
        w = np.take_along_axis(weights, top, 1)
        self.skin_weights = w/w.sum(1, keepdims=True)
        self.full_joints, self.full_weights = joints, weights
        self.dominant = joints[np.arange(len(keep)), weights.argmax(1)]
        shapes = z["corrective_blendshapes"][:, keep].astype(np.float32)
        active = np.abs(shapes).reshape(3000, -1).max(1) > 1e-5
        self.shapes, self.shape_weights = shapes[active], rig.corrective[active]
        ends = [i for i, n in enumerate(rig.joints) if n.startswith(p) and ("null" in n or "thumb" in n or "pinky" in n)]
        used = sorted(set(joints[weights > 1e-5].ravel().tolist()))
        self.chain = rig.ancestors(used + ends)
        self.used = sorted(set(self.skin_joints.ravel().tolist()))
        lookup = -np.ones(len(rig.joints), int)
        lookup[self.used] = np.arange(len(self.used))
        self.slot = lookup[self.skin_joints]

    # ── 닿는 자리 찾기 ───────────────────────────────────────────
    def _find_contacts(self):
        """손끝 살(pad), 왼손 검지 뿌리(base), 손가락 굵기(bones)"""
        rig, rest = self.rig, self.rest
        unit = lambda v: v/np.linalg.norm(v)
        self.pad, self.palmar, self.bones = {}, {}, {}
        for f in FINGERS + ["thumb"]:
            q = np.zeros(204)
            q[rig.params.index(f"{self.side}_{f}3_rz")] = 1e-3
            bent, _ = rig.states(q, self.chain)
            A, B = self.at(f + "3"), self.at(f + "_null")
            d = unit(bent[self.joint(f + "_null")][:3] - B)  # 굽히는 쪽 = 바닥 쪽
            self.palmar[f] = d
            u, length = unit(B - A), np.linalg.norm(B - A)
            t = (rest - A) @ u / length
            height = (rest - A - np.outer((rest - A) @ u, u)) @ d
            radius = np.linalg.norm(np.cross(rest - A, u), axis=1)
            score = height - 1.2*np.abs(t - (.56 if f != "thumb" else .55)) - .6*np.sqrt(np.maximum(radius**2 - height**2, 0))
            self.pad[f] = int(np.where(self.dominant == self.joint(f + "3"), score, -9).argmax())
            names, thick = [f + k for k in ("1", "2", "3", "_null")], []
            for a, b in zip(names, names[1:]):
                A, B = self.at(a), self.at(b)
                u, rel = unit(B - A), rest - A
                t = rel @ u / np.linalg.norm(B - A)
                m = (t > .3) & (t < .8) & (self.dominant == self.joint(a))
                thick.append(np.linalg.norm(rel[m] - np.outer(rel[m] @ u, u), axis=1).mean() if m.any() else .8)
            self.bones[f] = (names, thick)
        A, u = self.at("index1"), unit(self.at("index2") - self.at("index1"))
        thumb_side = self.at("index1") - self.at("middle1")
        thumb_side = unit(thumb_side - thumb_side @ u * u)
        palm = unit(self.palmar["index"] - self.palmar["index"] @ u * u)
        rel = rest - A
        t = rel @ u / np.linalg.norm(self.at("index2") - A)
        out = rel - np.outer(rel @ u, u)
        out /= np.linalg.norm(out, axis=1, keepdims=True) + 1e-9
        self.base_of_index = np.where((t > .02) & (t < .55) & (out @ ((palm + thumb_side)/np.sqrt(2)) > .55) & (self.dominant == self.joint("index1")))[0]
        # 자세를 풀 때는 팔을 뺀 정점만 본다
        arm = [i for i, n in enumerate(rig.joints) if "lowarm" in n]
        self.sample = np.unique(np.concatenate([np.where(~np.isin(self.dominant, arm))[0], self.base_of_index, list(self.pad.values())]))
        where = -np.ones(len(rest), int)
        where[self.sample] = np.arange(len(self.sample))
        self.sample_pad = {f: where[i] for f, i in self.pad.items()}
        self.sample_base = where[self.base_of_index]

    # ── 움직이기 ────────────────────────────────────────────────
    def _skin(self, V, world, pick):
        move = compose(world[:, self.used], np.broadcast_to(self.rig.inverse_bind[self.used], (len(world), len(self.used), 8)))
        s = move[:, self.slot[pick]]
        moved = s[..., :3] + s[..., 7:]*quat_rotate(s[..., 3:7], V[:, :, None])
        return (moved*self.skin_weights[pick][..., None]).sum(2)

    def pose(self, X, full=False):
        """자세 여러 개 → 정점, 관절 위치, 손끝 살이 향하는 쪽"""
        X = np.atleast_2d(X)
        q = np.zeros((len(X), 204))
        q[:, self.param_index] = X[:, 6:]
        world, values = self.rig.states(q, self.chain)
        amount = np.maximum(rotation_features(values[:, 2:, 3:6]).reshape(len(X), -1).astype(np.float32) @ self.shape_weights.T, 0)
        pick = slice(None) if full else self.sample
        V = self.base[pick] + np.tensordot(amount, self.shapes[:, pick], (1, 0))
        P, wrist = self._skin(V, world, pick), world[:, self.joint("wrist")]
        angle = np.linalg.norm(X[:, :3], axis=1, keepdims=True) + 1e-12
        turn = quat_mul(np.concatenate((X[:, :3]/angle*np.sin(angle/2), np.cos(angle/2)), 1), quat_inverse(wrist[:, 3:7]))
        place = lambda p: quat_rotate(turn[:, None], p - wrist[:, None, :3]) + X[:, None, 3:6]
        facing = {}
        for f, d in self.palmar.items():
            j = self.joint(f + "3")
            back = np.broadcast_to(quat_inverse(self.rest_world[j, 3:7]), (len(X), 4))
            facing[f] = quat_rotate(quat_mul(turn, quat_mul(world[:, j, 3:7], back)), np.broadcast_to(d, (len(X), 3)))
        return place(P), place(world[..., :3]), facing
