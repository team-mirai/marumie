#!/usr/bin/env node
import { spawnSync } from "node:child_process";

const REQUIRED_VARS = [
	"SUPABASE_URL",
	"SUPABASE_ANON_KEY",
	"SUPABASE_SERVICE_ROLE_KEY",
];

const [, , command, ...args] = process.argv;
if (!command) {
	console.error("usage: node scripts/supabase-env.mjs <command> [args...]");
	process.exit(2);
}

function readSupabaseStatus() {
	const result = spawnSync(
		"pnpm",
		["exec", "supabase", "status", "--output", "json"],
		{ encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
	);
	if (result.status !== 0) {
		return { ok: false, error: (result.stderr || result.stdout || "").trim() };
	}
	try {
		return { ok: true, status: JSON.parse(result.stdout) };
	} catch (e) {
		return { ok: false, error: `status の JSON を解釈できません: ${e.message}` };
	}
}

function resolveEnv(status) {
	const missing = ["API_URL", "ANON_KEY", "SERVICE_ROLE_KEY"].filter(
		(key) => !status[key],
	);
	if (missing.length > 0) {
		throw new Error(
			`supabase status に ${missing.join(", ")} がありません。` +
				"supabase/config.toml の [api] enabled が true になっているか確認してください。",
		);
	}
	return {
		SUPABASE_URL: status.API_URL,
		SUPABASE_ANON_KEY: status.ANON_KEY,
		SUPABASE_SERVICE_ROLE_KEY: status.SERVICE_ROLE_KEY,
		NEXT_PUBLIC_SUPABASE_URL: status.API_URL,
		NEXT_PUBLIC_SUPABASE_ANON_KEY: status.ANON_KEY,
	};
}

const env = { ...process.env };
const result = readSupabaseStatus();

if (result.ok) {
	const resolved = resolveEnv(result.status);
	Object.assign(env, resolved);
	console.error(`🔑 supabase-env: ${resolved.SUPABASE_URL} の接続情報を使用します`);
} else {
	const alreadySet = REQUIRED_VARS.every((key) => env[key]);
	const optional = env.SUPABASE_ENV_OPTIONAL === "1";
	if (!alreadySet && !optional) {
		console.error("❌ supabase-env: ローカル supabase の状態を取得できませんでした。");
		console.error("   `pnpm supabase:start` で起動してから再実行してください。");
		if (result.error) console.error(`   (${result.error.split("\n")[0]})`);
		process.exit(1);
	}
	console.error(
		alreadySet
			? "⚠️  supabase-env: ローカル supabase が起動していないため、既存の環境変数をそのまま使用します。"
			: "⚠️  supabase-env: ローカル supabase が起動していません（SUPABASE_ENV_OPTIONAL=1 のため続行します）。",
	);
}

const child = spawnSync(command, args, { env, stdio: "inherit" });
if (child.error) {
	console.error(`❌ supabase-env: ${command} を起動できません: ${child.error.message}`);
	process.exit(1);
}
process.exit(child.status ?? 1);
