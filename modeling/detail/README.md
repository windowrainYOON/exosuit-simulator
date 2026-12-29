# 슈트 디테일 업 (v4)

`public/models/suit.glb`를 만드는 스크립트입니다. 바탕은 `modeling/suit_mobile.glb`(v3)이고, 뼈대와 이름은 그대로입니다. Blender 5.3 (`pip install bpy`), numpy, Pillow가 필요합니다.

1. `ex.py`: v3를 `suit_v3.glb`라는 이름으로 옆에 두고 실행 → `base.blend`와 옛 텍스처
2. `parts.py`: 겹판, 볼트, 방열 핀, 발목 실린더 추가 (`design.py`가 도면: 왼쪽만 적으면 오른쪽은 거울상) → `detail.blend`
3. `tex.py 2048 5`: 새 펼친 그림 한 장에 색, AO·거칠기·금속, 노멀 굽기 (CPU 약 15분) → `final.blend`
4. `pack.py suit_v3.glb suit.glb`: 게임 파일로 묶기

삼각형 85,270, 정점 102,105, 5.3 MB, 메시 1개, 재질 1개. 팔등 덮개는 손대지 않았습니다.
