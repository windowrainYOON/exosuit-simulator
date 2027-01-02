# 슈트 v7

사용자의 도면(앞·뒤·옆)으로 새로 만든 슈트. `public/models/suit.glb`, `public/models/suit-parts.bin.gz`, `src/jetplates.json`, `src/reactors.ts`의 `SLOTS` / `RINGS`를 만드는 스크립트입니다. 뼈대(77개 + 피스톤 핀 40개)와 모션은 v6 그대로입니다.

규칙: 도면에 없는 이음매를 만들지 않고, 도면의 선을 바꾸지 않습니다. 예외는 겨드랑이 밑에 가려지는 앞뒤 분할선 하나입니다(갈비판과 등판이 따로 열리도록).

1. `p.py x`: 도면 윤곽(`ln.py`)과 몸통(`t.py`), 장면 도구(`kit.py`)로 판을 잘라 `game.pkl` (Blender `bpy` 5.1)
2. `g.py`: `game.pkl` + v6의 `suit.glb`, `suit-parts.bin.gz` → 게임 모델, 판 번호, 분사판 경첩
3. `slots.py`: 리액터를 새 이음매 위로 옮김 (`g.py`를 돌릴 때마다)
4. `viewer.html`: 저장소 맨 위에 두고 `npx vite`로 열면 게임 코드로 판을 하나씩 열어 볼 수 있음 (`window.view({...})`)

경로(`/home/claude/w` 등)는 작업 환경의 것이라 고쳐 써야 하고, 도면 그림은 저장소에 없습니다.

판 381개, 두께 5 mm (`THICK`, 작은 판은 더 얇게), 삼각형 약 107,000 (`Suit` 82,035 + `Mechanism` 12,170 + `Lining` 12,986), 2.8 MB. 열리는 판에는 안쪽 면이 있고 판 번호는 0입니다. 분사 노즐은 모델이 아니라 `src/suitModel.ts`가 만들며, 자리(`mouth`)는 `g.py`가 판 아래 몸통에서 찾습니다. 등판 에어브레이크의 봉은 밑동이 `chest`, 끝이 날개 뼈에 붙어 있어 코드 없이 늘어납니다. v6에 있던 골반·허리·팔꿈치·발목의 피스톤과 모터는 없고 오금 것만 있습니다.
