// @vitest-environment node

import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

// 마이그레이션은 로컬에서 실행할 수 없으므로, 호출자가 한도 값을 정하지 못한다는
// 핵심 계약을 SQL 텍스트로 확인한다. 실제 동작은 로컬 Supabase에서 따로 확인해야 한다.
const migrationsDir = path.join(process.cwd(), "supabase", "migrations");
const fixedPolicyMigration = readdirSync(migrationsDir).find((name) =>
  name.endsWith("_fix_stock_quote_rate_limit_fixed_policy.sql"),
);

// Windows 체크아웃(core.autocrlf)은 CRLF라서 줄바꿈을 LF로 맞춘 뒤 검사한다.
const sql = () =>
  readFileSync(path.join(migrationsDir, fixedPolicyMigration ?? "missing.sql"), "utf8").replace(
    /\r\n/g,
    "\n",
  );

const functionBody = (source: string, signature: string) => {
  const start = source.indexOf(`function ${signature}`);
  expect(start, `${signature} should be defined`).toBeGreaterThanOrEqual(0);
  const bodyStart = source.indexOf("$$", start);
  const bodyEnd = source.indexOf("$$;", bodyStart + 2);

  return source.slice(bodyStart + 2, bodyEnd);
};

describe("stock quote rate limit migration", () => {
  it("exists as a new migration after the original definition", () => {
    expect(fixedPolicyMigration).toBeDefined();
    expect(fixedPolicyMigration! > "20260605010000").toBe(true);
  });

  it("defines a zero-argument function with the limits fixed in the database", () => {
    const body = functionBody(sql(), "public.take_stock_quote_rate_limit()");

    expect(body).toMatch(/v_max_requests\s+constant\s+integer\s*:=\s*30/);
    expect(body).toMatch(/v_window_seconds\s+constant\s+integer\s*:=\s*60/);
    expect(body).not.toMatch(/\bmax_requests\b|\bwindow_seconds\b/);
  });

  it("grants the fixed function to signed-in users only", () => {
    const source = sql();

    expect(source).toMatch(
      /revoke all on function public\.take_stock_quote_rate_limit\(\) from public, anon, authenticated;/,
    );
    expect(source).toMatch(
      /grant execute on function public\.take_stock_quote_rate_limit\(\) to authenticated;/,
    );
  });

  it("keeps the old two-argument signature but ignores what the caller sends", () => {
    // 앱 배포보다 마이그레이션이 먼저 적용돼도 이전 라우트가 깨지지 않게 남겨 둔다.
    const body = functionBody(sql(), "public.take_stock_quote_rate_limit(\n  max_requests");

    expect(body).toMatch(/public\.take_stock_quote_rate_limit\(\)/);
    expect(body).not.toMatch(/make_interval|window_seconds\s*[<>=]|request_count/);
  });
});
