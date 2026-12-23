// @vitest-environment node

import { describe, expect, it } from "vitest";

import { isSameOriginRequest, readBodyWithLimit, readJsonObject } from "./request-guard";

const headers = (values: Record<string, string>) => new Headers(values);
const SITE_URL = "https://monibuk.com";

describe("isSameOriginRequest", () => {
  it.each([
    ["로컬 개발", { host: "localhost:3000", origin: "http://localhost:3000" }],
    ["Vercel 미리보기", { host: "mb-abc.vercel.app", origin: "https://mb-abc.vercel.app" }],
    ["사이트 URL 출처", { host: "internal:3000", origin: "https://monibuk.com" }],
    ["기본 포트가 붙은 Host", { host: "monibuk.com:443", origin: "https://monibuk.com" }],
    ["same-origin 표시", { host: "a.test", origin: "https://a.test", "sec-fetch-site": "same-origin" }],
  ])("허용: %s", (_name, values) => {
    expect(isSameOriginRequest(headers(values), SITE_URL)).toBe(true);
  });

  it.each([
    ["다른 출처", { host: "monibuk.com", origin: "https://evil.example" }],
    ["Origin 없음", { host: "monibuk.com" }],
    ["null Origin", { host: "monibuk.com", origin: "null" }],
    ["파싱 불가", { host: "monibuk.com", origin: "not a url" }],
    ["http가 아닌 Origin", { host: "monibuk.com", origin: "file://monibuk.com" }],
    ["cross-site", { host: "monibuk.com", origin: "https://monibuk.com", "sec-fetch-site": "cross-site" }],
    ["하위 도메인", { host: "monibuk.com", origin: "https://evil.monibuk.com" }],
    ["다른 포트", { host: "localhost:3000", origin: "http://localhost:4000" }],
    ["Host 없음", { origin: "https://evil.example" }],
  ])("거절: %s", (_name, values) => {
    expect(isSameOriginRequest(headers(values as Record<string, string>), SITE_URL)).toBe(false);
  });

  it("사이트 URL이 없거나 잘못돼도 Host 비교는 동작한다", () => {
    const same = headers({ host: "a.test", origin: "https://a.test" });
    const other = headers({ host: "a.test", origin: "https://b.test" });

    expect(isSameOriginRequest(same, undefined)).toBe(true);
    expect(isSameOriginRequest(same, "잘못된 값")).toBe(true);
    expect(isSameOriginRequest(other, undefined)).toBe(false);
  });
});

const post = (body: BodyInit, contentType: string | null = "application/json") => {
  const request = new Request("http://localhost/api", { method: "POST", body });
  if (contentType === null) request.headers.delete("content-type");
  else request.headers.set("content-type", contentType);
  return request;
};

const streamOf = (chunkSize: number, chunks: number) => {
  const state = { pulled: 0, cancelled: false };
  const stream = new ReadableStream<Uint8Array>(
    {
      pull(controller) {
        if (state.pulled === chunks) return controller.close();
        state.pulled += 1;
        controller.enqueue(new Uint8Array(chunkSize).fill(97));
      },
      cancel() {
        state.cancelled = true;
      },
    },
    { highWaterMark: 0 },
  );
  const request = new Request("http://localhost/api", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: stream,
    duplex: "half",
  } as RequestInit);

  return { request, state };
};

describe("readBodyWithLimit", () => {
  it("상한까지는 읽고 넘으면 끝까지 읽지 않고 중단한다", async () => {
    await expect(readBodyWithLimit(post("a".repeat(10)), 10)).resolves.toBe("a".repeat(10));
    await expect(readBodyWithLimit(post("a".repeat(11)), 10)).resolves.toBeNull();

    const { request, state } = streamOf(1024, 1000);
    await expect(readBodyWithLimit(request, 2048)).resolves.toBeNull();
    expect(state.pulled).toBeLessThan(10);
    expect(state.cancelled).toBe(true);
  });

  it("문자 수가 아니라 바이트로 센다", async () => {
    await expect(readBodyWithLimit(post("가가"), 5)).resolves.toBeNull();
    await expect(readBodyWithLimit(post("가가"), 6)).resolves.toBe("가가");
  });
});

describe("readJsonObject", () => {
  it("charset 매개변수가 있는 JSON 객체를 읽는다", async () => {
    await expect(
      readJsonObject(post('{"a":1}', "Application/JSON; charset=utf-8"), 100),
    ).resolves.toEqual({ ok: true, body: { a: 1 } });
  });

  it.each(["text/plain", "application/x-www-form-urlencoded", "application/jsonx", null])(
    "Content-Type %s는 415",
    async (contentType) => {
      await expect(readJsonObject(post("{}", contentType), 100)).resolves.toMatchObject({
        ok: false,
        status: 415,
        code: "UNSUPPORTED_CONTENT_TYPE",
      });
    },
  );

  it("큰 본문은 413", async () => {
    await expect(
      readJsonObject(post(JSON.stringify({ a: "x".repeat(200) })), 100),
    ).resolves.toMatchObject({ ok: false, status: 413, code: "PAYLOAD_TOO_LARGE" });
  });

  it.each(["not json", "", "null", "[1]", "1", '"text"'])("객체가 아닌 %s는 400", async (body) => {
    await expect(readJsonObject(post(body), 100)).resolves.toMatchObject({
      ok: false,
      status: 400,
      code: "INVALID_JSON",
    });
  });
});
