# 슈트 v7

사용자의 도면(앞·뒤·옆)으로 새로 만든 슈트. `public/models/suit.glb`, `public/models/suit-parts.bin.gz`, `src/jetplates.json`, `src/reactors.ts`의 `SLOTS` / `RINGS`를 만드는 스크립트입니다. 뼈대(77개 + 피스톤 핀 40개)와 모션은 v6 그대로입니다.

규칙: 도면에 없는 이음매를 만들지 않고, 도면의 선을 바꾸지 않습니다. 예외는 겨드랑이 밑에 가려지는 앞뒤 분할선 하나입니다(갈비판과 등판이 따로 열리도록).

1. `p.py x`: 도면 윤곽(`ln.py`)과 몸통(`t.py`), 장면 도구(`kit.py`)로 판을 잘라 `game.pkl` (Blender `bpy` 5.1)
2. `g2.py` (`plate2.py`): 플레이용 `suit.glb`, 판 번호, `src/jetplates.json`. `FILM=1 python3 g2.py`: 점검용 `suit-check.glb.gz`. 판의 변을 곧게 펴고 모서리를 각지게 꺾고 모따기를 깎은 뒤, 모든 판을 한 장에 펼칩니다
3. `bake.py play`, `bake.py film`: 펼친 그림 위에 벗겨짐·긁힘(R), 때·그을음(G), 먼지(B)
4. `works.py`: 판 아래 설비 텍스처 (0.17 m 타일)
5. `slots.py`: 이음매가 바뀌었을 때만, 리액터를 새 이음매 위로 옮김
6. `viewer.html`: 저장소 맨 위에 두고 `npx vite`로 열면 게임 코드로 판을 하나씩 열어 볼 수 있음. `film.html` + `fr.py`, `render.py`: 점검 영상

경로(`/home/claude/w` 등)는 작업 환경의 것이라 고쳐 써야 하고, 도면 그림은 저장소에 없습니다.

플레이용: 삼각형 약 83,000 (`Suit` 51,356 + `Mechanism` 18,124 + `Lining` 12,918). 여닫히는 판(분사판, 에어브레이크, 팔뚝 덮개)에만 안쪽 면이 있습니다. 점검용: 약 262,000 + 유압 실린더. 등판 에어브레이크의 봉은 밑동이 `chest`, 끝이 날개 뼈에 붙어 있어 코드 없이 늘어납니다.
