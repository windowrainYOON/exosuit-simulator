# 이펙트 모음

빔, 로켓 추력, 비행운, 착지 먼지, 폭발. three 0.188 `WebGLRenderer`용이고 다른 라이브러리나 이미지 파일은 쓰지 않습니다. **아직 시뮬레이터(`src/`)에는 연결하지 않았습니다.**

미리보기: `npm run dev` 후 주소 끝에 `effect/demo.html` (휴대폰 화질은 `effect/demo.html?low`).

## 시작

```ts
import { Effects, THRUST, vapourStrength } from '../effect';

const fx = new Effects(scene, { quality: mobile ? 'low' : 'high', seed: 1 }); // 한 번만 만든다
// 매 프레임, 자세와 카메라가 정해진 뒤 renderer.render 바로 전에
fx.update(dt, camera);   // 멈춤이면 dt = 0, 슬로 모션이면 느려진 dt
```

모든 이펙트는 `update(dt, camera)`, `shift(offset)`(좌표 원점을 옮길 때), `dispose()`를 가집니다.

## 이펙트별 사용법

**빔** 손마다 하나, 가슴에 하나 만들어 계속 씁니다.
```ts
const palm = fx.beam({ radius: 0.035 }), chest = fx.beam({ radius: 0.075 });
palm.aim(from, to, hit, normal); // 매 프레임. hit = 무언가에 맞았는지, normal = 맞은 면의 방향(생략 가능)
palm.charge(k);                  // 충전 0..1
palm.fire(0.25);                 // 초. Infinity면 stop()까지
palm.stop();                     // 발사를 끝내거나 충전을 취소
```

**로켓 추력** 불꽃은 부모의 -Y로 나갑니다. 다른 방향이면 `group`을 돌립니다.
```ts
const foot = fx.nozzle(ankleBone, { radius: 0.075 });
foot.set(THRUST.hover * 0.075);  // 불꽃 길이(m). off, idle, hover, cruise, climb, boost
foot.floorY = floor; foot.wind.copy(airVelocity); // 바닥 높이, 슈트 기준 바람(보통 -속도)
```
새 모델의 `thruster_foot_*`, `thruster_palm_*` 노드에 붙일 때는 `foot.group.rotation.x = -Math.PI / 2`.

**비행운** 출발점 4개(손 둘, 발 둘). 순간 이동이나 다시 시작한 뒤에는 `fx.trails.clear()`.
```ts
fx.trails.set(0, leftHandWorld, vapourStrength(speed, g)); // 속도 m/s, 하중 g. 매 프레임
```

**착지 먼지**
```ts
fx.landing(groundPoint, downSpeed, { color: 0xcfc6b4, drift: velocity, debris: 1 }); // 1 약함, 6 보통, 15 이상 강함
```

**폭발**
```ts
fx.explode(point, { size: 4, duration: 2.6, floorY: ground }); // 불덩이 반지름 m, 연기가 사라질 때까지 초
```

## 시뮬레이터에 연결할 자리

| 지금 코드 | 바꿀 호출 |
|---|---|
| `flame(...)`과 `flames` | `fx.nozzle(...)`, `set` |
| 손 충전 빛, `sparks` | `palm.charge(k)` |
| `shootBeam(side, to)` | `palm.aim(from, to, true)`, `palm.fire(0.25)` |
| 가슴 빔 충전과 발사 | `chest.charge(k)`, `chest.fire(...)` |
| `suit.softLanded` / `hardLanded` | `fx.landing(발밑, 닿기 직전의 하강 속도)` |
| 발 궤적 선(`trailGeo`) | `fx.trails.set(...)`, 순항에서만 |
| `explode(at)` | `fx.explode(at, { size: 8 })` |

- 착지한 프레임에는 속도가 이미 0일 수 있으니 직전 프레임의 `vel.y`를 넘깁니다.
- 주먹을 쥔 손의 추력은 `set(0)`.

## 비용

| 이펙트 | 그리기 호출 | 삼각형 (높음 / 낮음) | 픽셀당 텍스처 읽기 |
|---|---|---|---|
| 입자 전체(먼지, 폭발, 불꽃) | 모두 합쳐 1 | 1,280 / 640 | 1 |
| 빔 하나 | 충전 1, 발사 3 | 36 | 2~3 |
| 노즐 하나 | 1, 바닥에 닿으면 2 | 168 + 2 | 한 광선에 최대 40 / 22 |
| 비행운 전체 | 1 | 4,224 / 1,664 | 3 |

- 입자는 최대 640개(낮음 320개)이고, 다 차면 가장 오래된 것부터 다시 씁니다. 위치는 셰이더가 나이로 계산합니다.
- 안 쓰는 이펙트는 그리지 않습니다. 텍스처는 256과 128 픽셀 두 장이고 시작할 때 코드로 만듭니다.
- 화면을 많이 덮는 먼지와 연기가 휴대폰에서 가장 무겁습니다. 그래서 화면에서의 크기를 제한하고(낮음이면 더 작게) 렌즈 바로 앞에서는 지웁니다.
- 폭발의 조명은 높은 화질에서만 켜집니다. 처음부터 장면에 넣어 두므로 터지는 순간 셰이더를 다시 만들지 않습니다.
- **실제 휴대폰 속도는 재지 않았습니다.** 데모 왼쪽 위의 fps로 확인하세요.

## 알아 둘 점

- 색은 화면 색으로 바로 씁니다. 렌더러의 톤 매핑은 적용되지 않고, 후처리를 넣으면 밝기를 다시 맞춰야 합니다.
- 로그 깊이 버퍼와 선형 안개(`THREE.Fog`)를 지원합니다.
- 먼지는 평평한 바닥(`at.y`)을 기준으로 합니다. 벽이나 계단에 부딪히지 않습니다.
- 빔과 추력은 주변을 비추지 않습니다. 필요하면 시뮬레이터에서 조명 하나를 따로 둡니다.
- 비슷한 밝기의 하늘이나 바닥 앞에서는 비행운이 옅게 보입니다.

테스트는 `effects.test.ts`에 있고 `npm test`가 함께 돌립니다. 타입 검사는 `src`만 보므로 `src`에서 불러오기 전에는 `effect`가 빠집니다.
