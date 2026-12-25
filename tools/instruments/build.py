#!/usr/bin/env python3
"""알토 · 피콜로 · 베이스 플루트를 쥔 손 데이터를 만든다. 설명: README.md

  python3 build.py --assets <MHR 에셋 폴더>          poses.json으로 세 악기의 *-hands.json을 만든다
  python3 build.py --assets <MHR 에셋 폴더> bass     한 악기만
"""
import argparse, json, pathlib, subprocess, sys, time
import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parent.parent
sys.path.insert(0, str(HERE.parent/"human-hands"))
from mhr_hand import FINGERS, Hand, Rig   # noqa: E402
import pack as base                       # noqa: E402

ORDER = ["thumb", *FINGERS]
LEFT = {"thumbBb", "thumbB", "L1", "L2", "L3", "gis"}   # human-hands.js의 LEFT_KEYS
DOF = {finger: [6 + i for i, name in enumerate(Hand.NAMES) if name.startswith(finger)] for finger in ORDER}


def pose_vector(saved, side, keys, fingers):
    """손가락마다 따로 푼 상태를 이어 붙여 그 운지의 자세 벡터를 만든다"""
    values, at = np.array(saved["x"]), saved["states"]
    x = np.zeros(6 + len(Hand.NAMES))
    x[:9] = values[:9]                                   # 손목과 아래팔은 모든 운지에서 같다
    states = [] if side == "l" else ["thumb:hold"]       # 오른손 엄지는 늘 관을 받친다
    for finger in ORDER:
        if side == "r" and finger == "thumb":
            continue
        mine = [k for k in keys if k in fingers[side.upper()][finger]]
        states.append(f"{finger}:{mine[0] if mine else 'up'}")
    for state in states:
        if state not in at:
            raise SystemExit(f"poses.json에 없는 손가락 상태예요: {side} {state} — 자세를 새로 풀어야 합니다 (README.md)")
        start, length = at[state]
        x[DOF[state.split(":")[0]]] = values[start:start + length]
    return x


class Shade(base.Shade):
    """그늘(AO)을 이 악기의 3D 모양으로 굽는다. 누른 키와 컵은 눌린 각도로 돌린다"""
    def __init__(self, nodes):
        super().__init__(None)
        self.nodes = nodes

    def instrument(self, pressed):
        out = []
        for node in self.nodes:
            angle = node["angle"] if pressed & set(node["movers"]) else 0.
            c, s = np.cos(angle), np.sin(angle)
            turn, pivot = np.array([[1, 0, 0], [0, c, -s], [0, s, c]]), np.array(node["pivot"])
            for V, F in node["parts"]:
                V = np.array(V)
                out.append(self.trimesh.Trimesh((V - pivot) @ turn.T + pivot if angle else V, np.array(F), process=False))
        return out


class Instrument:
    """pack()이 읽는 모양: 키 위치와 담당 손가락"""
    def __init__(self, data):
        self.R, self.keys = data["R"], data["keys"]
        self.owner = {key: tuple(value) for key, value in data["owner"].items()}


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("instruments", nargs="*", help="alto piccolo bass (비우면 모두)")
    ap.add_argument("--assets", required=True, help="mhr-download-assets로 받은 폴더 (rig.npz, mesh-lod1.npz가 있는 곳)")
    ap.add_argument("--out", default=str(ROOT/"vendor"/"human-hands-0.1.0"))
    args = ap.parse_args()
    read = subprocess.run(["node", str(HERE/"read_instruments.mjs")], capture_output=True, text=True, check=True).stdout
    data, poses = json.loads(read), json.loads((HERE/"poses.json").read_text(encoding="utf-8"))
    rig = Rig(args.assets)
    hands = {side: Hand(rig, side) for side in "lr"}
    for name in args.instruments or data:
        started, one, shapes = time.time(), data[name], {"l": {}, "r": {}}
        for keys in one["fingerings"]:
            for side in "lr":
                mine = [k for k in keys if (k in LEFT) == (side == "l")]
                label = "+".join(sorted(mine))
                if label not in shapes[side]:
                    shapes[side][label] = pose_vector(poses[name][side], side, mine, one["fingers"])
        text = base.pack(hands, Instrument(one), shapes, shade=Shade(one["nodes"]))
        out = pathlib.Path(args.out)/f"{name}-hands.json"
        out.write_text(text, encoding="utf-8")
        print(f"{out}  왼손 {len(shapes['l'])} · 오른손 {len(shapes['r'])}  {len(text.encode())/1000:.0f} kB  {time.time() - started:.0f}초", flush=True)


if __name__ == "__main__":
    main()
