# 사람 손 0.1.0

3D 화면(`index.html`)에서 플루트를 쥔 두 손입니다. 버전이 0.1인 것은 **피부가 임시**이기 때문입니다.

| 파일 | 내용 |
|---|---|
| `flute-hands.json` | 손 메시, 피부 속성, 손 모양 27가지(왼손 14 · 오른손 13). 451 kB, 압축 전송 약 185 kB |
| `alto-hands.json` · `piccolo-hands.json` · `bass-hands.json` | 같은 형식으로 알토 · 피콜로 · 베이스를 쥔 손(440~462 kB). 그 악기를 처음 고를 때 받습니다. 만드는 법은 `tools/instruments/README.md` |
| `human-hands.js` | 위 데이터를 풀어 그리는 모듈. three.js를 인자로 받고 다른 의존성은 없습니다 |
| `LICENSE-MHR.txt` | 손 형태의 라이선스(Apache License 2.0) |

## 출처와 바꾼 점

손 형태는 Meta의 공개 인체 모델 [MHR(Momentum Human Rig)](https://github.com/facebookresearch/MHR)에서 가져왔습니다(Apache License 2.0, 상업 이용과 재배포 가능). 원본에서 다음을 바꿨습니다.

- LOD 1 메시에서 손과 아래팔만 잘라 냈습니다.
- 플루트 키와 받침점에 맞춰 자세를 계산해 손 모양 27가지로 저장했습니다(뼈대는 넣지 않았습니다).
- 손톱, 마디 주름, 손금, 힘줄, 핏줄, 피부색은 원본에 없어서 식으로 그렸습니다. 사진이나 실제 사람의 피부 자료는 쓰지 않았습니다.

## 쓰는 법

```js
import { createHumanHands } from "./vendor/human-hands-0.1.0/human-hands.js";
const data = await (await fetch("./vendor/human-hands-0.1.0/flute-hands.json")).json();
const hands = createHumanHands(THREE, data, { lite: 휴대폰인가 });
scene.add(hands.group);

hands.aim("L", ["thumbB", "L1", "L2", "L3"]);   // 다음 손 모양. 움직이던 중이면 지금 모습에서 이어 간다
hands.progress("L", 1, 0.5);                    // 0 엄지 1 검지 2 중지 3 약지 4 새끼 5 손바닥과 팔, 진행도 0~1
hands.mark([["L", 1, new THREE.Color(0x3498db)]]); // 손톱 색
hands.setOpacity(0.42);
```

`lite`는 세분화를 한 단계만 하고(손당 삼각형 약 2만 2천 개, 기본은 약 8만 9천 개) 피부 계산을 줄입니다. 화면에서 구분되는 차이는 아주 가까이 볼 때의 잔주름과 피부결입니다.

## 데이터 형식 (`human-hands/1`)

- 두 손은 거울 대칭이라 메시(`tri`)와 피부 속성을 한 벌만 담습니다. 오른손은 삼각형 방향만 뒤집습니다.
- 숫자는 91글자로 적은 정수입니다. 값 대신 **앞 번호 이웃 정점들의 평균과의 차이**를 적어 크기를 줄였습니다. 간격은 `step`에 있습니다(위치 0.05 mm).
- `rest` 손 기준 좌표(mm): 손목에서 손끝 쪽 · 엄지 쪽 · 손등 쪽. 피부 무늬를 이 좌표에 그립니다.
- `S` 마디 셋까지의 거리, `D` 등/바닥 · 옆 거리 · 손가락에 속한 정도 · 손끝에 가까운 정도, `nail` 손톱 가장자리까지의 거리. 한 번 세분화한 정점 기준입니다.
- `shapes.L["L1+L2+thumbB"]`처럼 누르는 키 이름을 정렬해 이은 것이 손 모양의 이름입니다. `v` 정점, `a` 미리 구운 그늘, `fx` 마디가 굽은 정도, `base` 차이를 적은 기준 모양.
- `keys` · `fingers`는 자세를 계산할 때 쓴 키 위치와 담당 손가락입니다. `qa/check-3d-hands.mjs`가 지금 `index.html`과 같은지 봅니다.

## 바꿀 때

- **키 위치나 담당 손가락, 운지를 고치면** 자세를 다시 계산합니다: `tools/human-hands/README.md`.
- **피부를 바꾸려면** `human-hands.js`의 「2. 피부」만 고칩니다. 실제 손 사진으로 만든 피부를 넣을 때 자세 데이터는 그대로 쓸 수 있습니다.
- 배포한 뒤에 내용을 바꾸면 **폴더 이름의 버전을 올리고** `index.html`의 `HAND_DIR` · `modulepreload` · 바닥글 링크, `sw.js`의 `HAND_DIR` · `CACHE_VERSION`을 함께 고칩니다. 같은 이름으로 덮어쓰면 예전에 열어 본 사람에게는 옛 파일이 계속 보입니다.
