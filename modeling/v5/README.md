# 슈트 v5

`public/models/suit.glb`를 만드는 스크립트입니다. 바탕은 v4(`modeling/detail`)이고 몸통의 정점과 UV는 그대로입니다. 뼈대 77개에 피스톤 핀 40개(`pin_a_*` 통, `pin_b_*` 막대)를 더했습니다.

Blender 장면 (`~/Developer/suit-blender/`):
1. `c1.py`: 백업, 부위별 분리, 판 두께와 베벨 (적용하지 않음)
2. `c2.py`: 재질과 약한 웨더링. `c3.py` + `mech.py`: 관절 모터, 장갑 아래 피스톤, 전원 케이블
3. `c4.py`: 스튜디오 조명, 카메라, 최종 렌더

게임 모델:
1. `c2_game.diff`를 적용한 `c2.py`(까짐과 흠집을 더 진하게, 부품 없이) → `bk.py`로 색과 거칠기·금속을 아틀라스에 굽기 → `bk_col.png`, `bk_rm.png`
2. `low.py`: 같은 자리의 가벼운 부품 → `body.npz`, `mech.npz`, `mech.json` (v4의 `final.blend` 필요)
3. `pack.py suit_v4.glb suit.glb`

삼각형 약 95,000(몸 84,564 + 부품 10,448), 6.2 MB, 재질 2개. 피스톤은 `src/suitModel.ts`의 `slidePistons`가 매 프레임 두 핀을 서로 향하게 돌립니다.
