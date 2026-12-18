#!/usr/bin/env bash
# CI와 같은 순서로 QA를 돌린다: docker compose로 앱 기동 → Playwright E2E → 정리.
# 로컬, Codespaces, 에이전트 환경에서 사용한다.
#
# 사용: ./scripts/qa.sh [playwright test 인자...]
#   예) ./scripts/qa.sh --grep "#12-"
# 종료 코드: 0 통과 / 10 환경 실패 / 20 테스트 실패
# KEEP_UP=1 이면 끝난 뒤에도 앱을 띄워 둔다.
set -uo pipefail
cd "$(dirname "$0")/.."

[ -f .env ] || cp .env.example .env
set -a
# shellcheck disable=SC1091
. ./.env
set +a
export BASE_URL="${BASE_URL:-http://127.0.0.1:${APP_PORT:-3000}}"

cleanup() { [ "${KEEP_UP:-0}" = 1 ] || docker compose down -v >/dev/null 2>&1; }
trap cleanup EXIT

if ! docker compose up -d --build --wait --wait-timeout 180; then
  echo "환경 실패: 앱이 healthy 상태가 되지 않았습니다." >&2
  docker compose logs --no-color | tail -50 >&2
  exit 10
fi

cd e2e
if [ ! -d node_modules ] && ! npm ci; then
  echo "환경 실패: E2E 의존성을 설치하지 못했습니다." >&2
  exit 10
fi
if [ -z "${PW_CHROMIUM_PATH:-}" ] && ! npx playwright install chromium; then
  echo "환경 실패: Playwright 브라우저를 설치하지 못했습니다." >&2
  exit 10
fi

if npx playwright test "$@"; then
  exit 0
fi
exit 20
