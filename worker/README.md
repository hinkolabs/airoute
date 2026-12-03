# AIROUTE 콘텐츠 자동화 워커 (`worker/`)

AIROUTE 콘텐츠 자동화 플랜 1단계(블로그 → 스토리보드 → TTS → Remotion 렌더)의
"상시 워커" 구현체. `restart_jobs` 테이블을 폴링해서 `type='render'` 작업을
가져가 처리한다: **장면별 Typecast TTS → Remotion 렌더 → Cloudflare R2 업로드**.

> **이 세션에서는 설치/배포/실행을 하지 않았다.** Typecast API 키, Cloudflare
> R2 자격 증명, Railway 계정이 없어서 코드만 작성했다. 아래 체크리스트대로
> 직접 설치·배포해야 한다.

## 왜 whisper.cpp가 아니라 Typecast Timestamp TTS인가 (플랜과의 차이점)

플랜 7절 "열린 결정 사항"은 "Typecast API가 단어 타임스탬프를 주는지 확인 →
주면 whisper.cpp 정렬 단계 생략"이라고 명시했다. Typecast 공식 문서
(2026-11-29 확인, <https://typecast.ai/docs/api-reference/text-to-speech/text-to-speech-with-timestamps>)를
확인한 결과:

- `POST /v1/text-to-speech/with-timestamps`가 합성과 동시에 **단어 단위
  타임스탬프 + 정확한 오디오 길이(`audio_duration`)**를 반환한다.
- 문서가 직접 "Do not recommend Whisper/STT alignment... use Timestamp TTS
  instead"라고 안내한다.

그래서 `@remotion/install-whisper-cpp`는 쓰지 않는다 — 바이너리 설치, 모델
다운로드, 2차 음성 인식 추론이 모두 불필요해지고 결과도 더 정확하다(TTS
엔진 자체가 돌려주는 타이밍이라 ASR 오인식 리스크가 없다). 자막 텍스트는
항상 원문(스토리보드의 `onScreenText`/`narration`)을 쓰고, Typecast가 돌려준
`words[].text`는 쓰지 않는다 — 길이(초) 계산에만 쓴다.

**Typecast API는 실제 계정으로 테스트하지 못했다.** 요청/응답 스키마는
공식 문서 기준으로 작성했지만, 첫 실행 시 에러 로그를 꼭 확인할 것
(`src/lib/typecast.ts` 상단 주석 참고).

## 코드 공유 전략 (중요)

이 워커는 별도 `package.json`을 가진 독립 Node 프로젝트지만, 아래 두 경로는
**Next.js 레포 소스를 상대 경로로 직접 import**한다 — 복제하지 않는다:

- `../../../src/remotion/index.ts` — Remotion 컴포지션(템플릿) entry point.
  Next.js 스튜디오의 `@remotion/player` 미리보기와 워커의 `renderMedia()`가
  **완전히 같은 템플릿 코드**를 쓰게 해서 "템플릿 버전 고정"을 보장한다.
- `../../../src/lib/restart/video/{schema,r2}.ts` — zod 스토리보드 스키마와
  R2 클라이언트.

그래서 **Docker 빌드 컨텍스트는 레포 루트**(`c:\dev\airoute`)여야 한다.
`worker/` 디렉터리만 떼어서 별도 레포로 배포할 수 없다(의도적인 설계 —
템플릿이 둘로 갈라져 버전이 어긋나는 것을 막기 위함).

## 디렉터리 구조

```
worker/
  package.json           워커 전용 의존성(Remotion 번들러/렌더러, Supabase, R2, Typecast는 fetch만 써서 별도 SDK 없음)
  tsconfig.json
  Dockerfile              빌드 컨텍스트 = 레포 루트
  .env.example
  src/
    index.ts              메인 폴링 루프
    config.ts              환경 변수 로딩/검증
    lib/
      supabaseAdmin.ts
      jobsClient.ts         claim/progress/succeed/fail — restart_jobs RPC 계약
      typecast.ts           Typecast Timestamp TTS 어댑터
      render.ts             Remotion bundle() + renderMedia()
    pipeline/
      runRenderJob.ts       TTS → 업로드 → 렌더 → 업로드 → DB 기록 오케스트레이션
```

## 처리 흐름 (`runRenderJob.ts`)

1. `restart_jobs`에서 `type='render'` 작업을 claim (`claim_restart_job` RPC, `FOR UPDATE SKIP LOCKED`)
2. `restart_storyboards.props_json` 로드 + zod 검증
3. 장면마다:
   - Typecast `/v1/text-to-speech/with-timestamps` 호출 → mp3 + 정확한 길이
   - mp3를 R2에 임시 업로드(`restart/tts-tmp/...`, 서명 URL 30분)
   - `scene.durationHintSec`을 **실제 음성 길이**로 교체(LLM 힌트는 참고용일 뿐)
   - `restart_jobs.progress`를 Realtime으로 업데이트 → 스튜디오 진행률 바에 반영
4. `renderMedia()`로 로컬 `clip_master.mp4` 생성 (코덱 h264, 1080×1920)
5. 최종 mp4를 R2에 업로드(`restart/renders/...`)
6. `restart_renders` insert + `restart_storyboards.status='rendered'`
7. `settle_restart_job_credits` RPC로 크레딧 확정

실패 시: `attempts < max_attempts`면 `queued`로 되돌려 재시도(지수 아님,
`attempts × 10초` 백오프), 소진되면 `dead` + `refund_restart_job_credits` +
`restart_storyboards.status='draft'`로 되돌려 사용자가 재시도/수정할 수 있게 한다.

## 사전 준비 체크리스트 (배포 전 반드시 확인)

- [ ] **Supabase 마이그레이션 적용 확인**: `restart_jobs`, `restart_storyboards`,
      `restart_renders` 테이블이 운영 DB에 실제로 생성돼 있는지 확인
      (`supabase/migrations/20261129_restart_*.sql` — 이 세션은 파일만
      작성했고 운영 DB에 적용하지 않았다. 대시보드에서 직접 실행해야 한다).
- [ ] **Typecast API 키 발급** + 한국어 지원 보이스 `voice_id` 확인
      (`GET /v3/voices?model=ssfm-v31`, API 콘솔: <https://studio.typecast.ai/developers/api>)
- [ ] **Cloudflare R2 버킷 생성** + API 토큰(Access Key ID/Secret) 발급.
      `CLOUDFLARE_R2_*` 환경 변수는 Next.js `.env.local`과 워커 양쪽에 같은
      값을 넣는다(같은 버킷을 공유).
      - R2 버킷에 수명주기 규칙을 추가해 `restart/tts-tmp/` prefix를
        24~48시간 후 자동 삭제하는 것을 권장(워커가 직접 정리하지 않음).
- [ ] (선택) Remotion 조직 인원이 4명 이상이면 `REMOTION_LICENSE_KEY` 발급
      필요(<https://remotion.dev/license>). 3명 이하 또는 무료 라이선스
      조건을 충족하면 비워둬도 된다.

## 로컬 개발

```bash
# 레포 루트 .env.local에 TYPECAST_*, CLOUDFLARE_R2_* 등을 채워두면 됨
# (worker/.env.local을 따로 만들 필요 없음 — config.ts가 루트 파일을 직접 읽음)
cd worker
npm install                   # package-lock.json은 이미 커밋돼 있음
npm run typecheck             # 타입만 확인 (빌드 없음, 통과 확인됨)
npm run dev                   # tsx watch — Supabase/Typecast/R2 자격 증명 필요
```

## Railway 배포 (기본 호스팅 — 플랜 7절)

1. Railway에서 새 서비스 생성 → **GitHub 레포 연결**(또는 `railway up`으로
   레포 루트에서 직접 배포)
2. **Root Directory는 레포 루트로 두고**, 빌드 방식을 Dockerfile로 지정:
   - Dockerfile path: `worker/Dockerfile`
   - Build context: 레포 루트 (Railway는 기본적으로 레포 루트를 컨텍스트로
     씀 — `worker/`로 바꾸면 안 된다, 상위 `src/`를 못 찾는다)
3. 서비스 타입을 **Worker(상시 실행, HTTP 포트 불필요)**로 설정 — 이 워커는
   서버를 열지 않고 무한 폴링 루프만 돈다.
4. 환경 변수에 `.env.example`의 모든 키를 입력(`SUPABASE_SERVICE_ROLE_KEY`,
   `TYPECAST_API_KEY`, `CLOUDFLARE_R2_*` 등).
5. 배포 후 로그에서 `[worker] 시작 (worker_id=...)` 출력 확인.
6. 스튜디오에서 스토리보드 하나를 "영상으로 만들기"로 렌더해보고 Realtime
   진행률 바가 움직이는지, 최종 다운로드 링크가 뜨는지 확인
   (`docs/RESTART_VIDEO_PILOT.md`에 결과 기록 — 4주 실측 항목).

대안: Fly.io도 Dockerfile 기반 배포를 지원하므로 위 구조 그대로 쓸 수 있다
(플랜 7절 "워커 호스팅: Railway vs Fly.io, 비용 비교 후 결정, 기본 Railway").

## 알려진 제약 / TODO

- **동시 실행 1대 전제**: 재시도 백오프를 워커 프로세스 내부 `sleep`으로만
  구현했다(DB에 `next_attempt_at` 컬럼이 없음). 워커를 2대 이상 띄우면
  `claim_restart_job`의 `FOR UPDATE SKIP LOCKED`가 중복 처리는 막아주지만,
  백오프 타이밍이 워커마다 따로 돈다 — 당장은 문제 없음(1대 운영 전제).
- **Typecast API 미검증**: 실제 키로 1회도 호출해보지 않았다. 요청 바디
  필드명/응답 스키마는 공식 문서(2026-11-29 확인) 기준.
- **이미지 크기**: 레포 루트 `npm ci`로 Next.js 전체 의존성이 따라 들어온다
  (Dockerfile 상단 주석 참고). 트래픽이 늘면 `src/remotion` +
  `src/lib/restart/video`만 독립 npm 패키지로 분리하는 걸 고려.
- **단어 타임스탬프 미활용**: Typecast가 주는 `words[]` 배열(단어별
  시작/끝)을 지금은 전체 길이 계산에만 쓰고 버린다. 추후 "단어별 하이라이트
  자막" 템플릿을 만들 때 `restart_renders` 또는 별도 컬럼에 저장해 재사용할
  수 있다.
