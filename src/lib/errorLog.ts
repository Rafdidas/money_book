/**
 * 로그에는 오류 이름과 내부 code만 남긴다. 오류 객체나 메시지에는 서비스 키가 담긴
 * 요청 URL이나 외부 응답 본문이 섞일 수 있다.
 */
export const describeError = (error: unknown) => {
  const { name, code } = (typeof error === "object" && error !== null ? error : {}) as {
    name?: unknown;
    code?: unknown;
  };

  return {
    name: typeof name === "string" ? name : "unknown",
    code: typeof code === "string" && code ? code : "unknown",
  };
};
