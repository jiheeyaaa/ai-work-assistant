# AI Work Assistant

회의 메모와 텍스트 회의록을 요약·결정사항·실행 업무로 구조화하고, 사용자가 원문과 비교해 수정한 뒤 저장하도록 돕는 AI 업무 도구입니다.

**GitHub:** [jiheeyaaa/ai-work-assistant](https://github.com/jiheeyaaa/ai-work-assistant)

## 지원 환경

PC와 노트북 사용에 최적화되어 있습니다. 모바일에서는 표를 좌우로 스크롤해 확인할 수 있으며, 전체 기능은 데스크톱 화면에서 이용하는 것을 권장합니다.

## 서비스 흐름

```mermaid
flowchart LR
  A[회의 메모 또는 TXT] --> B[AI 분석]
  B --> C[요약·결정사항·업무 검토]
  C --> D[원문과 비교·수정]
  D --> E[저장]
  E --> F[Dashboard·Tasks에서 관리]
```

## 주요 기능

- Supabase Auth 이메일·비밀번호 회원가입 및 로그인
- 회의 메모와 TXT 파일을 함께 입력해 분석
- OpenAI API로 회의 요약, 주요 결정사항, 실행 업무 후보 생성
- 분석 결과와 원문을 확인하며 업무 추가·수정·삭제
- 사용자가 검토한 회의·결정사항·업무를 함께 저장
- 업무 상태, 담당자, 마감일 관리
- 회의별 업무 상세 보기 및 회의 삭제
- 상태별 필터, 정렬, 10개 단위 페이지 이동
- 메모·파일 내용 합계 30,000자 및 TXT 파일 1MB 제한

AI 결과는 검토용 초안입니다. 사용자는 원문과 비교하고 결과를 수정한 뒤 저장합니다. 원문에 근거가 없는 담당자나 확정 날짜는 임의로 만들지 않습니다.

## 화면

아래 이미지는 주요 화면을 실제 앱에서 캡처한 이미지입니다.
공개용 사본에서는 사이드바에 표시된 로그인 이메일을 가렸습니다.

| 화면 | 앱 캡처 |
| --- | --- |
| 대시보드 | ![대시보드 실제 화면](docs/screenshots/dashboard.png) |
| 업무 목록 | ![업무 목록 실제 화면](docs/screenshots/tasks.png) |
| 새 회의 입력 | ![새 회의 입력 화면](docs/screenshots/new-meeting-empty.png) |
| 메모·파일 첨부 | ![메모와 파일 첨부 화면](docs/screenshots/new-meeting.png) |
| AI 분석 결과 | ![AI 분석 결과 화면](docs/screenshots/ai-analysis-result.png) |
| 분석 결과의 업무 편집 | ![분석 결과의 업무 편집 화면](docs/screenshots/ai-analysis-result-tasks.png) |
| 회의 상세 예시 1 | ![회의 상세 화면 예시 1](docs/screenshots/meeting-detail-example.png) |
| 회의 상세 예시 2 | ![회의 상세 화면 예시 2](docs/screenshots/meeting-detail.png) |

## 기술 구조

```mermaid
flowchart TB
  B[Next.js 브라우저 앱] -->|로그인 토큰·회의 내용| A[분석 API]
  A -->|사용자 인증 확인| S[Supabase Auth]
  A -->|분석 요청| O[OpenAI Responses API]
  O --> A
  A -->|검토용 결과| B
  B -->|검토 완료 데이터| F[save_meeting_analysis]
  F --> M[(meetings)]
  F --> D[(decisions)]
  F --> T[(tasks)]
  B -->|인증된 CRUD| DB[(Supabase PostgreSQL)]
  DB --> R[RLS: 사용자별 접근 정책]
```

### 데이터 모델

- `meetings`: 회의 제목, 원문, 요약, 소유 사용자
- `decisions`: 회의에서 추출한 결정사항
- `tasks`: 실행 업무, 담당자, 마감일, 상태, 연결 회의
- `meetings`와 하위 레코드는 사용자 ID를 함께 확인해 소유권을 유지합니다.
- 분석 결과 저장은 `save_meeting_analysis` DB 함수에서 처리합니다.

### 보안

- `meetings`, `decisions`, `tasks`에 RLS 정책을 적용해 로그인 사용자 본인의 데이터만 허용합니다.
- OpenAI API 키는 서버 환경변수로만 사용합니다. 클라이언트 환경변수에 넣지 않습니다.
- 분석 API는 로그인 토큰을 검증한 뒤 요청을 처리합니다.

## 기술 스택

- Next.js App Router, React, TypeScript
- Supabase Auth, PostgreSQL, Row Level Security
- OpenAI Responses API
- CSS 기반 반응형 UI

## 로컬에서 실행하기

### 준비물

- Node.js 20.9 이상
- Supabase 프로젝트 및 적용된 SQL 마이그레이션
- OpenAI API 키

### 설치 및 환경 변수

```bash
npm install
```

`.env.example`을 참고해 `.env.local`을 만들고 값을 입력합니다.

```env
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
OPENAI_API_KEY=
```

`OPENAI_API_KEY`에는 `NEXT_PUBLIC_` 접두사를 붙이지 않습니다. 환경 변수는 저장소에 커밋하지 않습니다.

Supabase SQL Editor에서 `supabase/migrations/` 안의 SQL 파일을 파일명 순서대로 실행한 다음 개발 서버를 시작합니다.

```bash
npm run dev
```

## 프로젝트 기여와 AI 활용

제품 요구사항과 수용 기준은 직접 정하고, AI 코딩 도구를 구현 초안과 반복 수정에 활용했습니다. 구체적으로 상태를 `대기 / 진행 중 / 완료`로 통일하고, 업무명·마감일 형식·입력 유효성 규칙을 확정했습니다. 분석 중 화면 잠금, 원문 비교, 저장 성공·실패 흐름, Tasks의 기본 정렬과 페이지 크기, 대시보드의 필터 이동·빈 상태, 링크 표현과 모바일 레이아웃도 화면을 확인하며 수정 요청했습니다.

구현 중에는 회의 메모 분석 누락, 저장된 업무의 목록 미노출, 입력 커서가 사라지는 문제, 저장 완료 안내 누락 등 실제 동작 차이를 발견해 수정 기준을 다시 제시했습니다. 백엔드에서는 사용자별 데이터 접근을 위한 RLS, 회의·결정사항·업무 저장 규칙, 서버 환경변수의 API 키 보호를 요구사항으로 정했습니다. 구체 사례와 AI가 보조한 범위는 [포트폴리오 사례 문서](docs/portfolio-case-study.md)에 정리했습니다.

AI는 회의 내용에서 요약, 결정사항, 업무 후보를 만듭니다. 업무 확정과 저장 전 검토는 사용자가 수행합니다. AI 도구 사용 범위와 직접 판단한 영역은 [포트폴리오 사례 문서](docs/portfolio-case-study.md)에 정리했습니다.

## 현재 공개 준비 상태

- 주요 기능과 데이터 구조 구현 완료
- 공개 데모: [ai-work-assistant-snowy.vercel.app](https://ai-work-assistant-snowy.vercel.app)
- 주요 화면의 실제 앱 캡처를 `docs/screenshots/`에 포함했다. 실제 사용자 검증 결과는 아직 없다.
- 사용성 테스트나 정량 성과는 아직 확인되지 않아 수치를 기재하지 않음
