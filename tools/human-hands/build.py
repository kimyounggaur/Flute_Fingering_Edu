#!/usr/bin/env python3
"""3D 화면의 사람 손을 다시 만든다. 설명: README.md

  python3 build.py solve --assets <MHR 에셋 폴더>   운지마다 손 자세를 다시 계산해 poses.json에 쓴다
  python3 build.py pack  --assets <MHR 에셋 폴더>   poses.json으로 flute-hands.json을 만든다
"""
import argparse, json, pathlib, re, subprocess, time
import numpy as np
from mhr_hand import Hand, Rig
from grip import Flute, Grip, HOME

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parent.parent
PAGE, POSES = ROOT/"index.html", HERE/"poses.json"
SIDES = {"l": "left", "r": "right"}
REACH = {"lowC", "lowCis"}  # 손목이 발관 쪽으로 따라가는 키


def read_poses(hands):
    out = {"l": {}, "r": {}}
    for p in json.loads(POSES.read_text(encoding="utf-8")):
        side = p["hand"][0]
        out[side]["+".join(p["keys"])] = np.concatenate([p["wrist_rotvec"], p["wrist_cm"], np.radians([p["joints_deg"][n] for n in Hand.NAMES])])
    return out


def write_poses(poses, notes):
    rows = [dict(hand=SIDES[side], keys=[k for k in name.split("+") if k], wrist_cm=[round(float(v), 3) for v in x[3:6]], wrist_rotvec=[round(float(v), 5) for v in x[:3]],
                 joints_deg={n: round(float(np.degrees(v)), 2) for n, v in zip(Hand.NAMES, x[6:])}, check_mm=notes[side][name])
            for side in poses for name, x in poses[side].items()]
    POSES.write_text("[\n" + ",\n".join(json.dumps(r, ensure_ascii=False) for r in rows) + "\n]\n", encoding="utf-8")


def solve(hands, flute, page):
    old, new, notes = read_poses(hands), {"l": {}, "r": {}}, {"l": {}, "r": {}}
    for side, hand in hands.items():
        grip, home = Grip(hand, flute), "+".join(sorted(HOME[side]))
        names = sorted({"+".join(sorted(k for k in keys.split("+") if flute.owner[k][0] == side)) for keys in page["fingerings"]}, key=lambda n: (n != home, n))
        for name in names:
            started, keys = time.time(), [k for k in name.split("+") if k]
            start = old[side].get(name, new[side].get(home, old[side].get(home)))
            if name == home:
                _, joints, _ = hand.pose(start)
                grip.forearm, grip.near = grip.forearm_of(joints)[0], (start, (1., .5, .08))
            else:
                far = REACH & set(keys)
                grip.forearm = None if far else forearm
                grip.near = (new[side][home], (1.5, .35, .10) if far else (4., 2.2, .22) if side == "l" else (3., 1.6, .2))
            x = grip.press(keys).solve(start.copy())
            if name == home:
                _, joints, _ = hand.pose(x)
                forearm = grip.forearm_of(joints)[0]
            new[side][name], notes[side][name] = x, grip.report(x)
            print(f"{SIDES[side]:5s} {name or '(모두 뗌)':28s} {notes[side][name]}  {time.time() - started:.0f}초", flush=True)
    write_poses(new, notes)
    contacts = [v for side in notes.values() for n in side.values() for v in n["contact"].values()]
    worst = lambda key: max(n[key] for side in notes.values() for n in side.values())
    print(f"누르는 접촉 {len(contacts)}곳: 평균 {np.mean(contacts):.2f}mm, 최대 {max(contacts):.2f}mm | 악기 파고듦 최대 {worst('into_flute')}mm, 손가락 겹침 최대 {worst('fingers')}mm, 관절 한계 초과 최대 {worst('over_limit')}°")


def main():
    ask = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ask.add_argument("job", choices=["solve", "pack"])
    ask.add_argument("--assets", required=True, help="mhr-download-assets가 만든 assets 폴더 (rig.npz, lod1.npz)")
    args = ask.parse_args()
    page = json.loads(subprocess.check_output(["node", str(HERE/"read_page.mjs"), str(PAGE)]))
    rig, flute = Rig(args.assets), Flute(page)
    hands = {side: Hand(rig, side) for side in "lr"}
    if args.job == "solve":
        return solve(hands, flute, page)
    from pack import pack
    folder = re.search(r'HAND_DIR = "\./(vendor/human-hands-[^"]+)"', PAGE.read_text(encoding="utf-8")).group(1)
    target = ROOT/folder/"flute-hands.json"
    target.write_text(pack(hands, flute, read_poses(hands)), encoding="utf-8")
    print(f"{target.relative_to(ROOT)}  {target.stat().st_size/1000:.0f} kB")


if __name__ == "__main__":
    main()
