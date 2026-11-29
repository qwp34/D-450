# D+450

사물마다 분해 속도가 다른 것을 체험하는 환경 교육 웹게임 프로토타입.
60초 동안 게임 속 시간이 100년까지 흐르고, 플레이어는 **아직 썩지 않은** 쓰레기를 골라 수거한다.

| 사물 | 분류 (`category`) | 분해 기간 |
| --- | --- | --- |
| 바나나껍질 | organic | 14일 |
| 신문지 | paper | 42일 |
| 비닐봉지 | plastic | 20년 |
| 알루미늄캔 | metal | 200년 |
| 페트병 | plastic | 450년 |

100년이 지나도 캔과 페트병은 그대로 남는다.

## 실행법

Node.js 20.19+ (또는 22.12+) 필요.

```bash
npm install
npm run dev      # 개발 서버 (기본 http://localhost:5173)
npm run build    # 타입 체크 + 프로덕션 빌드 → dist/
npm run preview  # 빌드 결과 미리보기
```

## 게임 규칙

- 화면을 클릭하면 시작. 60초 동안 상단 카운터가 `D+37일 → D+3년 → D+80년` 식으로 흐른다.
- 시간은 로그 스케일로 가속된다: 초반엔 일 단위로 느리게, 후반엔 년 단위로 빠르게. 60초 끝에 정확히 100년.
  - `게임 내 일수 = (100년 + 1) ^ (경과시간 / 60초) - 1`
- 사물 상태: **멀쩡**(불투명) → **부패중**(분해 기간의 50% 경과, 반투명 + 어두운 색) → **소멸**(사라짐)
- 멀쩡한 사물 클릭: **+10점** (수거) / 부패중인 사물 클릭: **−5점** (사물당 1회, 이후 클릭은 무반응)
- 종료 후 결과 화면: "100년이 지났습니다. 아직 남아있는 것들:" (수거되지도 분해되지도 않은 사물) + "수거 완료" 목록, 각각 이름과 실제 분해 기간.

### 폰트·사운드·연출

- 폰트: [갈무리11](https://github.com/quiple/galmuri) (한글 도트 폰트, SIL OFL, npm `galmuri`). 11px 격자 폰트라 크기는 11의 배수(`FONT_SIZE`)만 쓴다. `main.ts`에서 폰트 로드를 기다린 뒤 게임을 만든다.
- 효과음: `src/audio/sfx.ts`에서 Web Audio API로 즉석 합성 (오디오 파일 없음). 시작·수거·감점·남은 5초 틱·종료음, 비 오는 동안 빗소리. **M 키**로 음소거 (브라우저에 저장).
- 연출: 클릭 위치에서 점수 튀어오름, 감점 시 화면 흔들림, 1·10·50년 돌파 시 카운터 강조, 종료 시 페이드아웃.

### 날씨 이벤트: 비

- 20~40초 사이 랜덤 시점에 1회, 8초 동안 내린다. 파란 빗방울 파티클 + 상단 "🌧️ 비가 내립니다".
- 비가 오는 동안 `organic`·`paper` 사물의 분해 속도 2배.
- 비가 시작될 때 `plastic` 사물은 떠내려가서 화면 안 랜덤 위치로 이동 (0.5초 tween, 다른 사물과 겹치지 않게).
- 분해 속도가 사물마다 달라질 수 있으므로, 각 사물은 자기 "분해 나이"(`ageDays`)를 따로 누적하고 상태는 이 값으로 판정한다.

## 폴더 구조

```
src/
├── main.ts               # 폰트 로드 후 Phaser.Game 생성, 씬 등록
├── audio/
│   └── sfx.ts            # Web Audio 합성 효과음 + 빗소리, 음소거
├── style.css
├── config/
│   ├── fonts.ts          # 갈무리 폰트 로드, 폰트 이름·크기 상수
│   ├── objects.ts        # 사물 데이터(이름, 분류, 분해일수, 색) + 기간 표기 함수
│   └── game.ts           # 화면 크기, 플레이 시간(60초), 최종 연수(100년), 점수, 부패 시작 비율, 비 시작 범위, 배치 영역
├── logic/
│   ├── time.ts           # 실제 시간 → 게임 내 일수 (로그 스케일), "D+N일/년" 표기
│   ├── decay.ts          # 일수 → 멀쩡/부패중/소멸 상태 판정
│   └── weather.ts        # WeatherEvent 인터페이스, 비(RAIN) 정의, 예약/진행 관리(WeatherTimeline)
├── render/
│   ├── ObjectView.ts     # 사물의 "보이는 부분"만 담당 (현재는 색깔 네모)
│   └── WeatherView.ts    # 날씨 연출 (빗방울 파티클, 상단 문구)
└── scenes/
    ├── GameScene.ts      # 게임 루프: 시간 진행, 날씨 적용, 상태 갱신, 클릭/점수 처리
    └── ResultScene.ts    # 결과 화면: 점수, 남아있는 사물 / 수거 완료 목록, 다시 하기
```

### 날씨 이벤트 추가하기 (바람, 햇빛 등)

1. `src/logic/weather.ts`에 `WeatherEvent`를 구현한 객체를 추가한다.
   - `decaySpeedMultiplier(def)`: 진행 중 분해 속도 배율 (`def.category`로 대상 판정)
   - `onStart(ctx)` / `onEnd(ctx)`: 일회성 효과. `ctx.relocate(def)`처럼 `WeatherContext`가 제공하는 동작만 사용한다.
     새로운 종류의 효과가 필요하면 `WeatherContext`에 메서드를 추가하고 `GameScene.weatherContext()`에서 구현한다.
2. `GameScene.create()`의 `WeatherTimeline` 예약 목록에 넣는다. 여러 날씨가 겹치면 배율은 곱해진다.
3. 파티클 등 연출이 필요하면 `src/render/WeatherView.ts`의 `createWeatherEffect()`에 이벤트 `id`별로 추가한다.

### 도트 스프라이트로 교체하기

`GameScene`은 `ObjectView` 인터페이스(`x`/`y`, `setDecayState`, `onClick`, `playCollected`, `playWrong`, `moveTo`, `destroy`)만 사용한다.
스프라이트로 바꾸려면:

1. `GameScene`에 `preload()`를 추가해 스프라이트시트를 로드한다 (키는 `ObjectDef.id` 사용 권장).
2. `src/render/`에 `ObjectView`를 구현한 `SpriteObjectView`를 만든다 (예: 상태별 프레임 전환).
3. `src/render/ObjectView.ts`의 `createObjectView()`가 새 클래스를 반환하도록 바꾼다.

게임 로직(`GameScene`, `logic/`)은 수정할 필요가 없다.
