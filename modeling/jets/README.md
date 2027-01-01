# 상판 v6: 추진 장갑 (2027-01-01)

`public/models/suit.glb`, `public/models/suit-parts.bin.gz`, `src/jetplates.json`을 만듭니다. 바탕은 v5 모델(`suit_v5.glb`, `parts_v5.bin.gz`)입니다.

1. `scripts/jetplates.py`: 종아리 덮개 네 장을 v5 모델에서 찾아 `src/jetplates.json`에 씁니다 (v5 기준으로 한 번만).
2. `build.py /tmp/jets.npz`: 갈비뼈 장갑(한쪽 세 장)과 견갑골 아래 장갑(한쪽 한 장)을 새로 뜨고, 옛 장갑을 윤곽대로 잘라 내고, 안쪽 공간을 만듭니다.
3. `pack.py /tmp/jets.npz`: 모델, 색 번호, 경첩 자료로 묶습니다. 옛 정점 번호는 그대로이고 새 정점은 뒤에 붙습니다.
