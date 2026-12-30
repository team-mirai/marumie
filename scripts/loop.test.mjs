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

// why: 頼んでいない欄まで返すと、--json の書き忘れ（番号が常に空になる）をテストで見つけられない
const FAKE_GH = `#!/bin/bash
echo "$*" >> "$GH_CALLS"
fields="" filter="" kind="$2"
while [ $# -gt 0 ]; do
  case "$1" in
    --json) fields="$2"; shift ;;
    --jq) filter="$2"; shift ;;
  esac
  shift
done
pick='with_entries(select(.key as $k | $fields | split(",") | index($k)))'
case "$kind" in
  list) jq -c --arg fields "$fields" "map($pick)" "$GH_PRS" | jq -r "$filter" ;;
  view) jq -c --arg fields "$fields" ".[0] | $pick" "$GH_PRS" | jq -r "$filter" ;;
esac
`;

function verifyImplement(issue, prs) {
  const dir = mkdtempSync(join(tmpdir(), "loop-test-"));
  try {
    const log = join(dir, "calls.log");
    writeFileSync(log, "");
    writeFileSync(join(dir, "prs.json"), JSON.stringify(prs));
    writeFileSync(join(dir, "gh"), FAKE_GH);
    chmodSync(join(dir, "gh"), 0o755);
    const source = readFileSync(join(loopDir, "../loop-once.sh"), "utf8");
    const functions = source.replace(/^main "\$@"$/m, "");
    assert.notEqual(functions, source);
    writeFileSync(
      join(dir, "verify.sh"),
      `${functions}\nset +e\nverify_success implement ${issue} ""\n`,
    );
    const result = spawnSync("bash", [join(dir, "verify.sh")], {
      encoding: "utf8",
      env: {
        ...cleanEnv,
        GH_CALLS: log,
        GH_PRS: join(dir, "prs.json"),
        PATH: `${dir}${delimiter}${process.env.PATH}`,
      },
    });
    return { ...result, calls: readFileSync(log, "utf8").trim().split("\n") };
  } finally {
    rmSync(dir, { recursive: true });
  }
}

test("実装の PR があれば、確認に成功する", () => {
  const { status, stderr } = verifyImplement(5, [
    { number: 10, headRefName: "loop/issue-5-example", closingIssuesReferences: [{ number: 5 }] },
  ]);
  assert.equal(status, 0, stderr);
});

test("実装の PR が Issue に紐づいていなければ、本文に Closes を足す", () => {
  const { status, calls } = verifyImplement(5, [
    { number: 10, headRefName: "loop/issue-5-example", closingIssuesReferences: [], body: "本文" },
  ]);
  assert.equal(status, 0);
  assert.ok(calls.some((call) => call.startsWith("pr edit 10 --body 本文")));
});

test("実装の PR が無ければ、確認に失敗する", () => {
  const { status, stderr } = verifyImplement(5, [
    { number: 10, headRefName: "loop/issue-55-other", closingIssuesReferences: [] },
  ]);
  assert.equal(status, 1);
  assert.match(stderr, /Issue #5 の PR .*見つかりません/);
});
