import "server-only";

export type FscErrorCode =
  | "NOT_FOUND"
  | "CONFIG_MISSING"
  | "UPSTREAM_TIMEOUT"
  | "UPSTREAM_NETWORK"
  | "UPSTREAM_HTTP"
  | "UPSTREAM_PARSE"
  | "UPSTREAM_RESULT";

/** 메시지에는 code만 담는다. 사용자 문구는 라우트가 정한다. */
export class FscError extends Error {
  constructor(readonly code: FscErrorCode) {
    super(code);
    this.name = "FscError";
  }
}
