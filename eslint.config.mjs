import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // eslint-plugin-react-hooks 7.1(eslint-config-next 16.5)이 새로 잡아내는 기존 코드입니다.
  // effect를 고치기 전까지 아래 파일만 경고로 두고, 다른 파일에서는 계속 오류입니다.
  {
    files: [
      "src/app/_home/HomeClient.tsx",
      // HomeClient.tsx에서 effect를 그대로 옮긴 훅입니다.
      "src/app/_home/useDetailSelection.ts",
      // HomeClient.tsx에서 effect를 그대로 옮긴 훅입니다.
      "src/app/_home/useEntryForm.ts",
      // HomeClient.tsx에서 effect를 그대로 옮긴 훅입니다.
      "src/app/_home/useFixedExpenseForm.ts",
      // HomeClient.tsx에서 effect를 그대로 옮긴 훅입니다.
      "src/app/_home/useSavingsForm.ts",
      "src/app/app/analysis/page.tsx",
      "src/app/app/inquiries/page.tsx",
      // app/invest/page.tsx에서 effect를 그대로 옮긴 훅입니다.
      "src/app/_invest/useStockQuotes.ts",
      // app/invest/page.tsx에서 effect를 그대로 옮긴 훅입니다.
      "src/app/_invest/useStockSearch.ts",
      "src/lib/hooks/useCustomCategories.ts",
    ],
    rules: { "react-hooks/set-state-in-effect": "warn" },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    ".worktrees/**",
  ]),
]);

export default eslintConfig;
