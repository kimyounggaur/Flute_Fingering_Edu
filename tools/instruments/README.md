# 알토 · 피콜로 · 베이스 손 데이터 만들기

`vendor/human-hands-0.1.0/`의 `alto-hands.json` · `piccolo-hands.json` · `bass-hands.json`을 만듭니다. 화면에는 쓰이지 않는 개발용 도구입니다.

| 재료 | 위치 |
|---|---|
| 악기 치수 · 키 · 담당 손가락 · 3D 모양 | `instruments3d.mjs` (화면과 같은 파일) |
| 운지 | `index.html`의 `NOTES` + `instruments3d.mjs`의 `INSTRUMENTS` |
| 손가락 상태별로 풀어 둔 자세 | `poses.json` |
| 손 모델 · 피부 · 데이터 묶기 | `../human-hands/` |

## 실행

준비물은 `../human-hands/README.md`와 같습니다(Python 패키지 · MHR 에셋 · Node).

```bash
python3 tools/instruments/build.py --assets ~/mhr/assets          # 세 악기 모두 (약 40초)
python3 tools/instruments/build.py --assets ~/mhr/assets bass     # 한 악기만
node qa/check-3d-instruments.mjs                                  # 검사
```

## `poses.json`

악기마다 왼손(`l`) · 오른손(`r`) 한 벌씩입니다. 손목과 아래팔은 고정하고 **손가락마다 따로** 풀어 둔 자세를 담았습니다. `states`의 `"index:L1"`은 "검지가 L1을 누름", `"middle:up"`은 "중지를 뗌"이고, 값은 `x`에서 그 상태가 시작하는 자리와 길이입니다. 운지의 손 모양은 손가락 상태를 골라 이어 붙인 것입니다.

## 무엇을 고치면 어떻게 하나

- **운지만 바꾼 경우**: 이미 풀어 둔 손가락 상태의 조합이면 `build.py`만 다시 실행합니다.
- **키 위치 · 담당 손가락을 바꾸거나 새 손가락 상태가 필요한 경우**: `poses.json`을 새로 풀어야 합니다. **자세를 푸는 코드는 이 폴더에 넣지 않았습니다.** (`../human-hands/grip.py`는 플루트 전용입니다.) `qa/check-3d-instruments.mjs`가 어긋난 곳을 알려 줍니다.
- 배포한 뒤에 손 데이터를 바꾸면 `sw.js`의 `CACHE_VERSION`을 올립니다. 안 올리면 예전에 받아 둔 파일이 계속 쓰입니다.
