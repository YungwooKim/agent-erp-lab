#!/usr/bin/env node
// QA 결과를 정리한다. 의존성 없이 Node 22 이상에서 동작한다.
//
//   node .github/scripts/qa-report.mjs summary
//     실패한 테스트 요약(Markdown)을 표준 출력으로 낸다. PR 코멘트와 실행 요약에 쓴다.
//
//   node .github/scripts/qa-report.mjs notion
//     Notion 「QA 보고서」 데이터 소스에 1행을 기록한다.
//     NOTION_TOKEN 또는 NOTION_QA_DATA_SOURCE_ID가 없으면 건너뛴다.
//     NOTION_DRY_RUN=1 이면 보내지 않고 요청 본문만 출력한다.
//
// 입력 환경 변수
//   RESULTS_JSON   Playwright JSON 리포트 경로 (기본 e2e/reports/results.json)
//   QA_RESULT      pass | test_fail | env_fail
//   HEAD_SHA, BRANCH, PR_URL, RUN_URL, TICKET_TEXT (PR 제목·본문·브랜치. #번호를 찾는다)
//
// 「QA 보고서」 데이터 소스 스키마 (속성 이름이 정확히 같아야 한다)
//   이름(제목) · 결과(선택: 통과/테스트 실패/환경 실패) · 구분(선택: 자동 QA/사람 QA)
//   커밋(텍스트) · 브랜치(텍스트) · 티켓(텍스트) · PR(URL) · 실행(URL)
//   통과 · 실패 · 불안정 · 건너뜀 (숫자) · 실행 시각(날짜)

import { existsSync, readFileSync } from 'node:fs';

const RESULTS = process.env.RESULTS_JSON || 'e2e/reports/results.json';
const NOTION_VERSION = '2026-03-11';
const RESULT_LABEL = { pass: '통과', test_fail: '테스트 실패', env_fail: '환경 실패' };

function loadReport() {
  if (!existsSync(RESULTS)) return null;
  try {
    return JSON.parse(readFileSync(RESULTS, 'utf8'));
  } catch {
    return null;
  }
}

function* specs(suites) {
  for (const suite of suites ?? []) {
    for (const spec of suite.specs ?? []) yield spec;
    yield* specs(suite.suites);
  }
}

const stripAnsi = (s) => s.replace(/\u001b\[[0-9;]*m/g, '');

function failures(report) {
  const out = [];
  for (const spec of specs(report?.suites)) {
    for (const test of spec.tests ?? []) {
      if (test.status !== 'unexpected') continue;
      const last = test.results?.at(-1);
      const raw = last?.errors?.[0]?.message ?? last?.error?.message ?? '';
      const message = stripAnsi(raw).split('\n').slice(0, 8).join('\n').trim();
      out.push({ title: spec.title, where: `${spec.file}:${spec.line}`, message });
    }
  }
  return out;
}

function summary() {
  const report = loadReport();
  if (!report) {
    return '테스트 리포트가 없습니다. 앱 기동이나 테스트 설치 단계에서 실패했을 수 있습니다 (환경 실패).';
  }
  const s = report.stats ?? {};
  const lines = [
    `통과 ${s.expected ?? 0} · 실패 ${s.unexpected ?? 0} · 불안정 ${s.flaky ?? 0} · 건너뜀 ${s.skipped ?? 0}`,
  ];
  for (const err of report.errors ?? []) {
    lines.push('', '**테스트 실행 오류**', '```', stripAnsi(err.message ?? '').slice(0, 1500), '```');
  }
  const failed = failures(report);
  if (failed.length) {
    lines.push('', '**실패한 테스트**');
    for (const f of failed.slice(0, 10)) {
      lines.push('', `- \`${f.title}\` (${f.where})`, '```', f.message.slice(0, 1200), '```');
    }
    if (failed.length > 10) lines.push('', `외 ${failed.length - 10}건`);
  }
  return lines.join('\n');
}

const text = (value) => ({ rich_text: [{ text: { content: String(value ?? '').slice(0, 2000) } }] });
const url = (value) => ({ url: value ? String(value) : null });
const num = (value) => ({ number: Number.isFinite(value) ? value : null });

function tickets(source) {
  const ids = new Set();
  for (const m of String(source ?? '').matchAll(/#(\d+)/g)) ids.add(`#${m[1]}`);
  return [...ids].join(', ');
}

async function notion() {
  const token = process.env.NOTION_TOKEN;
  const dataSource = process.env.NOTION_QA_DATA_SOURCE_ID;
  const dryRun = process.env.NOTION_DRY_RUN === '1';
  if (!dryRun && (!token || !dataSource)) {
    console.log('Notion 설정(NOTION_TOKEN, NOTION_QA_DATA_SOURCE_ID)이 없어 기록을 건너뜁니다.');
    return;
  }

  const report = loadReport();
  const stats = report?.stats ?? {};
  const result = RESULT_LABEL[process.env.QA_RESULT] ?? '환경 실패';
  const sha = process.env.HEAD_SHA ?? '';
  const branch = process.env.BRANCH ?? '';

  const body = {
    parent: { data_source_id: dataSource || 'DRY_RUN' },
    properties: {
      이름: { title: [{ text: { content: `${result} · ${branch} · ${sha.slice(0, 7)}` } }] },
      결과: { select: { name: result } },
      구분: { select: { name: '자동 QA' } },
      커밋: text(sha),
      브랜치: text(branch),
      티켓: text(tickets(process.env.TICKET_TEXT)),
      PR: url(process.env.PR_URL),
      실행: url(process.env.RUN_URL),
      통과: num(stats.expected),
      실패: num(stats.unexpected),
      불안정: num(stats.flaky),
      건너뜀: num(stats.skipped),
      '실행 시각': { date: { start: new Date().toISOString() } },
    },
  };

  if (dryRun) {
    console.log(JSON.stringify(body, null, 2));
    return;
  }

  const res = await fetch('https://api.notion.com/v1/pages', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Notion-Version': NOTION_VERSION,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    console.error(`Notion 기록 실패: HTTP ${res.status}\n${await res.text()}`);
    process.exit(1);
  }
  const page = await res.json();
  console.log(`Notion 기록 완료: ${page.url ?? page.id}`);
}

const mode = process.argv[2];
if (mode === 'summary') {
  console.log(summary());
} else if (mode === 'notion') {
  await notion();
} else {
  console.error('사용법: qa-report.mjs summary|notion');
  process.exit(2);
}
