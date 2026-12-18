# agent-erp-lab

주제 하나("웹 ERP")만 주고 AI 에이전트끼리 기획부터 구현, 검증까지 진행해 **v1.0**까지 갈 수 있는지 관찰하는 실험 저장소입니다.
설계는 [`docs/experiment-design.md`](docs/experiment-design.md)에 있습니다.

| 역할 | 담당 | 규칙 |
| --- | --- | --- |
| PM | Claude (예약 실행, 하루 2회) | [`CLAUDE.md`](CLAUDE.md) |
| 개발 | Codex 클라우드 (`@codex` 코멘트로 시작) | [`AGENTS.md`](AGENTS.md) |
| 자동 QA | GitHub Actions (PR과 `main` 푸시마다) | [`.github/workflows/qa.yml`](.github/workflows/qa.yml) |
| 사람 | 저장소 주인 | v1.0 정의서 승인, 결과 확인, 사람 QA, 제동 |

티켓은 GitHub Issues에 두고 상태는 라벨로 관리합니다. Notion에는 v1.0 정의서, 결정 기록, 실행 로그, QA 보고서, 일시정지 스위치를 둡니다.

## 실행 절차

필요한 것: Docker (Compose 포함), Node.js 22 이상

```bash
cp .env.example .env
./scripts/qa.sh
```

`scripts/qa.sh`는 CI와 같은 순서로 돕니다: `docker compose up -d --wait`로 앱을 띄우고, Playwright E2E를 돌린 뒤 정리합니다.
종료 코드는 0 통과, 10 환경 실패, 20 테스트 실패입니다. `KEEP_UP=1 ./scripts/qa.sh`로 실행하면 끝난 뒤에도 앱이 떠 있어 브라우저로 볼 수 있습니다.

앱만 띄우려면:

```bash
docker compose up -d --wait
```

브라우저에서 http://localhost:3000 을 엽니다. GitHub Codespaces에서 열면 Docker와 테스트 의존성이 자동으로 준비됩니다 (`.devcontainer/`).

## 앱 계약

기술 스택은 v1.0 정의서에서 정하고 바뀔 수 있지만, 아래 계약은 유지합니다. 자동 QA가 이 계약에만 기대기 때문입니다.

- `docker compose up -d --wait`로 앱과 필요한 서비스가 모두 뜬다.
- 앱은 `APP_PORT`(기본 3000)에서 서비스하고, `GET /health`는 200 `OK`를 돌려준다.
- E2E 테스트는 `e2e/`에 있고, 티켓의 완료 조건마다 `[#이슈번호-AC번호]` 이름의 테스트가 있다.

## 자동 QA 설정

`qa.yml`은 설정이 없어도 돌아가고, 없는 설정에 해당하는 단계만 건너뜁니다.

| 종류 | 이름 | 용도 |
| --- | --- | --- |
| Secret | `NOTION_TOKEN` | Notion 「QA 보고서」 기록 |
| Variable | `NOTION_QA_DATA_SOURCE_ID` | 「QA 보고서」 데이터 소스 ID |
| Secret | `CODEX_TRIGGER_PAT` | 테스트 실패 시 `@codex` 코멘트를 사람 명의로 달기 (이 저장소 한정 토큰) |
| Variable | `MAX_FIX_RETRIES` | PR 하나당 자동 수정 요청 상한 (기본 3) |

결과는 '통과 / 테스트 실패 / 환경 실패'로 나뉩니다. 앱 기동이나 설치 단계에서 실패하면 환경 실패, 테스트에서 실패하면 테스트 실패입니다.
PR에서 테스트 실패가 나면 Codex에 수정을 요청하고, 상한을 넘으면 `status:blocked` 라벨을 붙입니다. 환경 실패는 PM이 분류합니다.

`Codex trigger test` 워크플로(수동 실행)는 Actions가 단 `@codex` 코멘트로 Codex가 움직이는지 시험하는 용도입니다.

## 디렉터리

| 경로 | 내용 |
| --- | --- |
| `app/` | 앱. 지금은 파이프라인 검증용 임시 페이지 |
| `e2e/` | Playwright E2E 테스트 |
| `scripts/qa.sh` | 로컬 QA 실행 |
| `.github/workflows/` | 자동 QA, 트리거 시험 |
| `.github/scripts/qa-report.mjs` | 실패 요약, Notion 기록 |
| `.github/ISSUE_TEMPLATE/ticket.yml` | 티켓 형식 |
| `docs/` | 실험 설계 |
