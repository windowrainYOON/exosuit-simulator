# 엑소슈트 모바일 모델 v3

도면 실루엣을 따른 슈트를 휴대폰용으로 줄이고 뼈대를 넣은 모델입니다. 키 170 cm 착용자를 기준으로 했습니다. 시뮬레이터가 지금 쓰는 슈트는 바꾸지 않았습니다.

## 파일

| 파일 | 내용 | 크기 |
|---|---|---|
| `suit_mobile.glb` | 근거리 모델. 삼각형 44,318, 정점 46,014 | 2.5 MB |
| `suit_mobile_lod.glb` | 원거리 모델. 삼각형 21,998, 뼈대는 같음 | 1.3 MB |
| `suit_motions_all.glb` | 동작 105개. 메시 없이 뼈대만 | 3.6 MB (gzip 약 1.4 MB) |
| `source.tar.gz` | 만드는 스크립트와 가벼운 메시(`light_mesh.npz`). 풀면 `source/` 폴더가 됩니다 | 1.0 MB |

두 모델 모두 메시 1개, 재질 1개, 드로우콜 1회이고 정점당 뼈는 최대 4개입니다. 모프, 천, 물리, IK는 없습니다. 텍스처는 GLB 안에 WebP로 들어 있습니다.

| 텍스처 | 근거리 | 원거리 |
|---|---|---|
| 노멀 | 2048 | 1024 |
| 색 | 1024 | 512 |
| AO·거칠기·금속 | 1024 | 512 |

## three.js에서 쓰기

r188의 `GLTFLoader`로 추가 디코더 없이 열립니다.

```js
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
const loader = new GLTFLoader();
const suit = (await loader.loadAsync('suit_mobile.glb')).scene;
const { animations } = await loader.loadAsync('suit_motions_all.glb');
const mixer = new THREE.AnimationMixer(suit);
mixer.clipAction(THREE.AnimationClip.findByName(animations, 'Run')).play();
```

- 금속 재질이라 `scene.environment`가 없으면 어둡게 보입니다.
- 원거리 모델에도 같은 동작을 그대로 씁니다. 거리로 바꿀 때는 `THREE.LOD`를 쓰면 됩니다.
- 파일을 더 줄이려면 meshopt 압축이 있습니다. three에 디코더가 들어 있지만 `loader.setMeshoptDecoder`를 불러야 하고, 시뮬레이터에는 지금 GLB 로더가 없어 적용하지 않았습니다.

## 시뮬레이터용으로 굽기

`scripts/anim2json.mjs`가 이 동작 파일을 그대로 읽습니다. 105개 모두 구워지는 것을 확인했습니다. 저장소 루트에서 실행합니다.

```sh
node scripts/anim2json.mjs modeling/suit_motions_all.glb public/models/anims.json
```

실행하면 지금의 `anims.json`을 덮어씁니다. 시뮬레이터는 슈트를 뼈대 메시가 아닌 `suit.bin`으로 그리므로, 이 GLB를 화면에 쓰려면 렌더 코드를 따로 고쳐야 합니다.

## 뼈대: 71개

기존 55개의 이름, 부모 관계, 쓰임은 그대로입니다. 팔과 손가락 뼈의 위치만 새 팔에 맞춰 옮겼습니다. 아래 8종을 좌우(`_r`, `_l`)로 추가했습니다.

| 추가한 뼈 | 부모 | 하는 일 |
|---|---|---|
| `pauldron` | `chest` | 어깨 덮개가 팔을 따라 돎 |
| `arm_half` | `chest` | 겨드랑이·어깨 위 주름, 가슴판의 작은 미끄러짐 |
| `elbow_half` | `upper_arm` | 팔꿈치 주름 |
| `lip_up` | `upper_arm` | 위팔 앞 미끄럼판 |
| `slide_fore` | `forearm` | 아래팔 앞판 |
| `hip_half` | `hips` | 고관절 주름, 골반 옆판 |
| `knee_half` | `thigh` | 무릎 주름 |
| `toe` | `foot` | 발꿈치가 들릴 때 앞코가 바닥에 남음 |

추가한 뼈의 움직임은 모두 동작 파일에 들어 있어 실행 중에 계산할 것이 없습니다. 예전 동작 파일도 재생되지만 추가한 뼈가 멈춰 있어 주름과 덮개가 어긋납니다. `thruster_foot_*`, `thruster_palm_*`은 분사 위치 표시용 빈 노드이고 +Z가 분사 방향입니다.

## 동작 검사

105개를 원본과 비교했습니다.

- 빠진 트랙, 모르는 뼈, NaN: 0건. 이름과 길이는 원본과 같습니다.
- 다리·몸통 관절 위치 차이: 최대 1.6 mm, 0.2°. 발 접지는 원본 그대로입니다.
- 반복 동작 55개의 이음매: 최대 0.01 mm
- 손목 위치 차이: 평균 40 mm, 최대 90 mm. 어깨 관절이 안쪽으로 36 mm 옮겨졌고 팔을 4° 더 벌려 생긴 차이입니다. 아래팔 방향은 최대 4.4° 다릅니다.
- 손가락 굽힘은 두꺼워진 손에 맞춰 다시 잡았습니다.

## 남은 한계

- 판 겹침(동작마다 4프레임 검사): 달리기에서 허벅지 위와 골반판 최대 25 mm, 순항 중 팔 뻗기에서 어깨판과 가슴판 최대 27 mm, 깊은 착지에서 발과 정강이 최대 16 mm, 손목을 크게 꺾을 때 최대 15 mm
- 주름 안쪽이나 판 안쪽 면이 보이는 자세가 있어 재질을 양면으로 두었습니다.
- 도면과 다른 곳: 목 뒤 척추판과 허리 옆판이 주름 슈트로 단순화되었고, 엉덩이는 도면보다 각진 한 덩어리입니다. 손가락 끝은 약 9 mm 짧습니다.
- 손바닥 원판, 가슴, 발바닥, 등은 단순한 겉면입니다. 아래팔 덮개 밑은 빈 홈입니다.
- 실제 휴대폰의 프레임 속도와 실물 제작용 강도는 확인하지 않았습니다.

## 다시 만들기

순서는 `source/suit/build.sh`에 있습니다. 스크립트의 경로는 만들 때 쓴 작업 폴더(`/home/claude/...`) 기준이라 고쳐야 합니다. 용량 때문에 중간 파일은 뺐으므로 전체를 처음부터 다시 만들려면 아래가 더 필요합니다.

- `docs/`의 도면 두 장
- 이전 슈트의 STL과 `source/body`가 만드는 상세 판
- MakeHuman 손 자료: github.com/makehumancommunity/makehuman, 커밋 `a8bc2d5`

`light_mesh.npz`에는 부품별 정점, 노멀, UV, 면, 뼈 가중치가 들어 있어 가중치나 원거리 모델은 여기서 바로 고칠 수 있습니다.

## 출처와 라이선스

- 손 크기와 모양의 기준: MakeHuman 자료, CC0 1.0 (`source/licence/`)
- 라이브러리 동작: Quaternius Universal Animation Library, CC0 1.0. 나머지 동작은 이 슈트용으로 만들었습니다.
- 손 치수: PMC3609902 표 1의 평균을 키 170 cm에 맞춰 줄였습니다.
