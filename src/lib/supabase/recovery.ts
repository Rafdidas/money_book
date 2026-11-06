// 이 페이지 방문에서 비밀번호 복구 링크가 실제로 소비됐는지 기록한다.
//
// SDK는 복구 링크를 소비한 뒤 PASSWORD_RECOVERY 이벤트를 한 번 보낸다. 재설정 페이지가
// 마운트된 뒤에 구독하면 이 이벤트를 놓칠 수 있으므로, 클라이언트를 만든 직후 모듈
// 수준에서 구독해 둔다. 기존 세션만 있고 이 신호가 없으면 복구 링크를 연 것이 아니다.

type AuthEventSource = {
  auth?: {
    onAuthStateChange: (callback: (event: string) => void) => unknown;
  };
};

let passwordRecovery = false;

export const trackPasswordRecovery = (client: AuthEventSource) => {
  client.auth?.onAuthStateChange((event) => {
    if (event === "PASSWORD_RECOVERY") {
      passwordRecovery = true;
    } else if (event === "SIGNED_OUT") {
      passwordRecovery = false;
    }
  });
};

export const hasPasswordRecovery = () => passwordRecovery;

export const clearPasswordRecovery = () => {
  passwordRecovery = false;
};
