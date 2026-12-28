import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const loopDir = fileURLToPath(new URL("./loop/", import.meta.url));

// why: git のフックの中では GIT_DIR などが設定されていて、引き継ぐと一時ディレクトリの git 操作が本物のリポジトリを書き換える
const cleanEnv = Object.fromEntries(
  Object.entries(process.env).filter(([name]) => !name.startsWith("GIT_")),
);

function run(script, input, env = {}) {
  const result = spawnSync("bash", [join(loopDir, script)], {
    input: JSON.stringify(input),
    encoding: "utf8",
    env: { ...cleanEnv, ...env },
  });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.trim();
}

function escalate(decision) {
  const dir = mkdtempSync(join(tmpdir(), "loop-test-"));
  try {
    const log = join(dir, "calls.log");
    writeFileSync(log, "");
    writeFileSync(
      join(dir, "gh"),
      '#!/bin/sh\n[ "$1" = repo ] && echo owner/name\necho "$*" >> "$GH_CALLS"\n',
    );
    chmodSync(join(dir, "gh"), 0o755);
    const summary = run("escalate.sh", decision, {
      GH_CALLS: log,
      PATH: `${dir}${delimiter}${process.env.PATH}`,
    });
    return { summary, calls: readFileSync(log, "utf8").trim().split("\n") };
  } finally {
    rmSync(dir, { recursive: true });
  }
}

function pullRequest(overrides = {}) {
  return {
    number: 10,
    branch: "loop/issue-5-example",
    head: "abcdef0123456789",
    merge_state: "BLOCKED",
    review_decision: "CHANGES_REQUESTED",
    ci_complete: "SUCCESS",
    coderabbit: "SUCCESS",
    head_committed_at: "2026-01-01T00:00:00Z",
    nudged_at: null,
    fix_rounds: 2,
    issue: null,
    escalated: false,
    threads: { coderabbit_unresolved: 1, codeql_unresolved: 0, human_unresolved: 0 },
    coderabbit_review: null,
    ...overrides,
  };
}

function decide(pr) {
  const state = { main: { ci: "success", title: "" }, prs: [pr], issues: [] };
  return JSON.parse(run("decide.sh", state, { LOOP_MAX_FIX_ROUNDS: "2" }));
}

test("Issue の無い PR のエスカレーションは、理由を Issue 番号と取り違えず PR 自身にラベルを付ける", () => {
  const { summary, calls } = escalate({
    escalations: [{ pr: 10, issue: null, reason: "budget-exceeded" }],
  });
  assert.equal(summary, "escalated=1 flagged=0 nudged=0 unblocked=0");
  assert.equal(calls[0], "pr edit 10 --add-label loop:human");
  assert.match(calls[1], /^pr comment 10 .*LOOP_MAX_FIX_ROUNDS/);
  assert.equal(calls.length, 2);
});

test("Issue のある PR のエスカレーションは、Issue のラベルを付け替える", () => {
  const { calls } = escalate({
    escalations: [{ pr: 10, issue: 5, reason: "human-review" }],
  });
  assert.equal(calls[0], "issue edit 5 --remove-label loop:wip --add-label loop:human");
  assert.match(calls[1], /^pr comment 10 /);
  assert.match(calls[2], /^issue comment 5 .*reason=human-review/);
});

test("unblocks の途中の欄が空でも、後ろの欄がずれない", () => {
  const { summary, calls } = escalate({
    unblocks: [
      { pr: 10, review_id: 99, review_commit: "", head: "abcdef0123", reason: "stale-changes-requested" },
    ],
  });
  assert.equal(summary, "escalated=0 flagged=0 nudged=0 unblocked=1");
  assert.ok(calls.some((call) => call.includes("reviews/99/dismissals") && call.includes("head abcdef01 ")));
});

test("修正ラウンドを使い切った PR は 1 度だけエスカレーションし、ラベルが付いた後は対象外にする", () => {
  assert.deepEqual(decide(pullRequest()).escalations, [
    { pr: 10, issue: null, reason: "budget-exceeded" },
  ]);
  const escalatedPr = decide(pullRequest({ escalated: true }));
  assert.deepEqual(escalatedPr.escalations, []);
  assert.equal(escalatedPr.action, "none");
  const escalatedIssue = decide(pullRequest({ issue: { number: 5, labels: [], escalated: true } }));
  assert.deepEqual(escalatedIssue.escalations, []);
});

test("待機中は、状態が変わらなくても催促の時刻が来たら次の tick を回す", () => {
  const dir = mkdtempSync(join(tmpdir(), "loop-test-"));
  try {
    const scripts = join(dir, "scripts");
    mkdirSync(join(scripts, "loop"), { recursive: true });
    copyFileSync(join(loopDir, "../loop.sh"), join(scripts, "loop.sh"));
    copyFileSync(join(loopDir, "decide.sh"), join(scripts, "loop/decide.sh"));
    const waiting = pullRequest({
      coderabbit: "RATE_LIMITED",
      nudged_at: "2026-01-01T00:00:00Z",
      threads: { coderabbit_unresolved: 0, codeql_unresolved: 0, human_unresolved: 0 },
    });
    const state = { main: { ci: "success", title: "" }, prs: [waiting], issues: [] };
    writeFileSync(join(dir, "state.json"), JSON.stringify(state));
    writeFileSync(join(scripts, "loop/state.sh"), "#!/bin/sh\ncat state.json\n");
    writeFileSync(
      join(scripts, "loop-once.sh"),
      "#!/bin/sh\n[ -e ticked ] && exit 2\ntouch ticked\nexit 4\n",
    );
    for (const file of ["loop.sh", "loop-once.sh", "loop/state.sh", "loop/decide.sh"]) {
      chmodSync(join(scripts, file), 0o755);
    }
    const init = spawnSync("git", ["init", "-q", "-b", "main"], { cwd: dir, env: cleanEnv });
    assert.equal(init.status, 0);
    const result = spawnSync("bash", [join(scripts, "loop.sh"), "1"], {
      encoding: "utf8",
      env: { ...cleanEnv, LOOP_WAIT_SECONDS: "1", LOOP_MAX_WAIT_SECONDS: "3" },
    });
    assert.match(result.stdout, /時間の経過でランナーの仕事ができました/);
    assert.match(result.stdout, /LOOP_RUN_RESULT: NO_TASK/);
  } finally {
    rmSync(dir, { recursive: true });
  }
});
