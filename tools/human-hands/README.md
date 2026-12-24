# 손 자세 다시 계산하기

3D 화면의 사람 손은 플루트 키 위치에 맞춰 계산한 손 모양 27가지입니다.
**키 위치(`index.html`의 `KEY3D`), 담당 손가락(`FINGER_KEYS`), 운지(`NOTES`)를 고치면** 손끝이 어긋나므로 여기서 다시 계산합니다.
`node qa/check-3d-hands.mjs`가 어긋남을 알려 줍니다. 화면에는 쓰이지 않는 개발용 도구입니다.

## 준비

```bash
pip install numpy scipy trimesh embreex
pip install mhr --no-deps
mhr-download-assets --lod 1 --dest ~/mhr     # Meta 공식 파일 약 25 MB, 풀면 약 700 MB (Apache License 2.0)
```

Node 18 이상도 필요합니다(`index.html`의 치수를 읽을 때 씁니다).

## 실행

```bash
python3 tools/human-hands/build.py solve --assets ~/mhr/assets   # 자세 계산 → poses.json (약 2분)
python3 tools/human-hands/build.py pack  --assets ~/mhr/assets   # 앱 데이터 → vendor/human-hands-…/flute-hands.json (약 6초)
node qa/check-3d-hands.mjs                                       # 검사
```

`solve`는 지금의 `poses.json`에서 시작해 새 조건에 맞춥니다. 배포한 뒤라면 손 폴더의 버전도 올립니다(손 폴더의 README 참고).

## 무엇을 맞추나

| 조건 | 지금 결과 |
|---|---|
| 누르는 손끝이 눌린 키 윗면에 닿는다 | 67곳 평균 0.41 mm, 최대 1.02 mm |
| 왼손 검지 뿌리와 오른손 엄지가 관을 받친다 | 관 표면에서 1.0 mm 이내 |
| 손이 악기를 파고들지 않는다 | 최대 1.5 mm (살이 눌리는 정도) |
| 손가락끼리 겹치지 않는다 | 최대 1.0 mm |
| 관절이 꺾이는 한계를 지킨다 | 초과 최대 3.4° |
| 음이 바뀌어도 아래팔이 흔들리지 않는다 | 1.4° 이내(낮은 도 · 도♯에서만 움직임) |

조건의 세기는 `grip.py`의 `residuals()`에 있습니다. **강사가 자세를 고쳐 달라고 할 때 손댈 곳:**

- 왼손 검지로 받치는 자리: `26.6`(관 위의 x 위치, cm)
- 오른손 엄지 자리: `44.3`(x 위치), `163`(관 둘레의 각도)
- 뗀 손가락이 떠 있는 높이: `HOVER`
- 아래팔 방향: `FOREARM`
- 왼손 엄지의 굽힘: 「자연스러운 굽힘」의 `thumb` 줄

## 파일

| 파일 | 역할 |
|---|---|
| `build.py` | 실행 파일 |
| `poses.json` | 손 모양 27가지의 관절 각도와 손목 위치(MHR 관절 이름). 같은 모델로 만든 다른 손에도 쓸 수 있습니다 |
| `mhr_hand.py` | MHR에서 손과 아래팔을 잘라 numpy로 움직임 |
| `grip.py` | 플루트 치수와 자세 계산 |
| `pack.py` | 피부 속성, 그늘, 데이터 묶기 |
| `read_page.mjs` | `index.html`에서 치수와 운지를 읽음 |
