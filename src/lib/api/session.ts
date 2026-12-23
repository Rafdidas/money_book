import { CUSTOM_CATEGORY_FAVORITE_LIMIT_MESSAGE } from "@/lib/customCategoryRules";
import { isDemoModeEnabled } from "@/lib/demo";
import { supabase } from "@/lib/supabase/client";

type ErrorLike = { message?: string; code?: string };

const GENERIC_MESSAGE = "요청을 처리하지 못했습니다. 잠시 후 다시 시도해주세요.";
const EXPIRED_MESSAGE = "로그인이 만료되었습니다. 다시 로그인해주세요.";
// PostgREST가 토큰 자체를 거절할 때의 code. 권한 없음(42501)은 만료가 아니다.
const JWT_REJECTED_CODES = ["PGRST301", "PGRST303"];
const MESSAGES_BY_CODE: Record<string, string> = {
  "23505": "이미 등록된 항목입니다.",
  "23514": "입력한 값이 허용 범위를 벗어났습니다. 글자 수와 입력한 값을 확인해주세요.",
  "42501": "접근 권한이 없습니다.",
  PGRST301: EXPIRED_MESSAGE,
  PGRST303: EXPIRED_MESSAGE,
};
// DB 트리거가 P0001로 올리는 고정 메시지.
const MESSAGES_BY_TRIGGER: Record<string, string> = {
  custom_category_favorite_limit: CUSTOM_CATEGORY_FAVORITE_LIMIT_MESSAGE,
  user_row_limit_exceeded:
    "저장할 수 있는 항목 수를 넘었습니다. 필요 없는 항목을 삭제한 뒤 다시 시도해주세요.",
  inquiry_daily_limit_exceeded:
    "문의는 24시간 동안 10건까지 등록할 수 있습니다. 나중에 다시 시도해주세요.",
};
const SESSION_REJECTED_CODES = new Set([
  "bad_jwt",
  "session_not_found",
  "session_expired",
  "refresh_token_not_found",
  "refresh_token_already_used",
  "user_not_found",
  "user_banned",
]);

/** 화면에 보여도 되는 문구만 메시지에 담는다. 원래 오류는 `cause`에 남는다. */
export class DataError extends Error {
  readonly code?: string;

  constructor(message: string, cause?: ErrorLike | null) {
    super(message, { cause });
    this.name = "DataError";
    this.code = cause?.code;
  }
}

const getSafeMessage = ({ message = "", code }: ErrorLike) => {
  if (Object.hasOwn(MESSAGES_BY_TRIGGER, message)) return MESSAGES_BY_TRIGGER[message];
  if (!code && /failed to fetch|fetch failed|load failed|networkerror/i.test(message)) {
    return "네트워크 연결을 확인한 뒤 다시 시도해주세요.";
  }

  return MESSAGES_BY_CODE[code ?? ""] ?? GENERIC_MESSAGE;
};

/**
 * 인증 서버가 세션이 없거나 쓸 수 없다고 답한 경우만 참이다. 네트워크 오류
 * (AuthRetryableFetchError), 5xx, 요청 제한은 세션이 살아 있을 수 있어 제외한다.
 */
export const isSessionRejected = (error: unknown) => {
  const { name, status, code } = (error ?? {}) as { name?: string; status?: number; code?: string };

  if (name === "AuthSessionMissingError" || name === "AuthInvalidJwtError") return true;

  return (
    name === "AuthApiError" &&
    (status === 401 || status === 403 || SESSION_REJECTED_CODES.has(code ?? ""))
  );
};

let hasRedirected = false;

const redirectToLogin = () => {
  if (hasRedirected || typeof window === "undefined" || isDemoModeEnabled()) return;

  // 로그인·가입·재설정 화면은 세션이 없는 것이 정상이다.
  const { pathname } = window.location;
  if (pathname !== "/app" && !pathname.startsWith("/app/")) return;

  hasRedirected = true;
  // 문서를 통째로 바꿔 메모리에 남은 사용자 데이터를 버린다.
  window.location.replace("/auth/login");
};

/** 다른 경로로 거절 신호를 받았을 때, 인증 서버에 다시 물어 만료가 맞으면 이동한다. */
export const verifySession = async () => {
  try {
    const { data, error } = await supabase.auth.getUser();
    if (!data.user && isSessionRejected(error)) redirectToLogin();
  } catch {
    // 확인하지 못했으면 만료로 보지 않는다.
  }
};

export const toDataError = (error: ErrorLike) => {
  if (JWT_REJECTED_CODES.includes(error.code ?? "")) void verifySession();

  return new DataError(getSafeMessage(error), error);
};

export const requireUser = async () => {
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (user) return user;
  if (error && !isSessionRejected(error)) throw toDataError(error);

  redirectToLogin();
  throw new DataError("로그인이 필요합니다.", error);
};
