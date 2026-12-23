import "server-only";

import { FscError } from "@/lib/fsc/errors";

type FscConfig = {
  serviceKey: string;
  baseUrl: string;
};

// 주소는 stock.ts의 기능 이름(_V3)과 함께 바뀌는 한 묶음이다. 환경 변수 재정의를 두면
// 배포 환경에 남은 옛 주소 때문에 새 코드도 실패하므로 코드 상수로 고정한다.
const FSC_STOCK_BASE_URL =
  "https://apis.data.go.kr/1160100/GetStockSecuritiesInfoService_V3";
const FSC_SECURITIES_PRODUCT_BASE_URL =
  "https://apis.data.go.kr/1160100/GetSecuritiesProductInfoService_V3";

const readRequiredEnv = (name: string) => {
  const value = process.env[name]?.trim();

  if (!value) {
    throw new FscError("CONFIG_MISSING");
  }

  return value;
};

export const getFscConfig = (): FscConfig => ({
  serviceKey: readRequiredEnv("FSC_STOCK_SERVICE_KEY"),
  baseUrl: FSC_STOCK_BASE_URL,
});

export const getFscSecuritiesProductConfig = (): FscConfig => ({
  serviceKey: readRequiredEnv("FSC_SECURITIES_PRODUCT_SERVICE_KEY"),
  baseUrl: FSC_SECURITIES_PRODUCT_BASE_URL,
});
