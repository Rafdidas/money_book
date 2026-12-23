# 2026-12-23 effect 안의 setState 경고 정리 (Stage 5-4b)

**변경:** `refactor/stage-5-4b-effects` 브랜치. 새 의존성, DB, 문구, 스타일 변경 없음.

- 남은 `react-hooks/set-state-in-effect` 5건(대시보드 로딩, 내역·적금·고정지출 폼, 자동 종가 갱신)을 고치고 `eslint.config.mjs`의 경고 목록을 삭제. 이제 모든 파일에서 오류.
- 적금·고정지출 수정 폼은 같은 항목의 값이 바뀌면(월 이동, 날짜 선택, 다시 불러오기) 손대지 않은 칸만 새 값으로 바꾸고 입력한 값은 유지. 날짜와 "없음" 선택은 하나만 고쳐도 둘 다 유지. "이번 달 부터 변경" 선택도 유지. 병합은 `_home/recurringFormMerge.ts`.
- 대시보드 조회에 실패한 동안에는 위 폼의 수정 모드, 선택, 입력을 건드리지 않음.
- 수정 중인 항목을 만기·종료 처리하면 처리한 값으로 폼을 다시 채움. 고치던 날짜가 남아 다시 저장할 때 처리가 되돌아가는 것을 막음.
- 자동 종가 갱신 여부는 투자 기록 불러오기가 끝날 때 결정.
- 월·인증·모드가 바뀌면 첫 렌더부터 로딩 표시.
- 기존 테스트는 `HomeClient.recurringForms`의 "수정 입력은 저장값으로 다시 채운다" 1건(2케이스)만 새 동작에 맞게 수정.

**검증:** `npx eslint src next.config.ts e2e` 오류 0, 경고 0. `npx tsc --noEmit` 통과. vitest(`--no-experimental-webstorage`, `.claude/**` 제외) 995/995. `npm run build` 통과. E2E 54/54. 로컬 PostgreSQL 16 + PostgREST(저장소 마이그레이션 적용, pg_cron 예약 파일 제외)로 로그인해 1280px·375px 확인: 달을 바꾸면 손대지 않은 금액은 그 달 값, 입력한 금액·이름은 유지, 조회 실패 뒤 다시 시도해도 유지, 저장하면 선택한 달부터만 새 금액, 만기·종료 처리 뒤 날짜는 처리한 값. 브라우저에서는 계좌 방식만 확인했고 메모 방식 병합은 단위 테스트로만 확인. 운영 Supabase에서는 확인하지 않음.

**남은 일:**

- "이번 달 부터 변경"을 끈 채 달을 바꾸면 끈 상태가 유지되며, 적용 시작 달 안내는 다시 뜨지 않음.
- 기존 동작: 종가 요청 중 계정이 바뀌면 이전 계정의 응답이 새 계정 화면의 종가에 섞이고 이전 계정 키에 저장될 수 있음.
- 기존 동작: 메모 방식 적금·고정지출 수정은 삭제 뒤 추가라 추가에 실패하면 기록이 사라진 채로 남을 수 있음.

# 2026-12-23 effect 안의 setState 경고 정리 (Stage 5-4a)

**변경:** `refactor/stage-5-4a-effects` 브랜치. 새 의존성, DB 변경 없음.

- 분석, 문의, 사용자 카테고리, 상세 내역 선택, 종목 검색의 `react-hooks/set-state-in-effect` 6건을 고치고 해당 파일은 다시 오류로 검사.
- 분석 화면 조회 실패 시 "기록 없음" 대신 다시 시도 안내를 표시.
- 문의 등록과 답변 저장 버튼에 `type="submit"`이 빠져(fca4ee8부터) 클릭해도 제출되지 않던 문제 수정.
- E2E `expectSummary`, `summaryCard`는 보이는 요소만 고르게 수정.
- 분석·문의 화면, 종목 검색, 카테고리, 상세 선택 테스트 추가.

**검증:** ESLint 오류 0건(경고 5건), `tsc --noEmit`, Vitest 941/941, `npm run build`, E2E 54/54 통과. 로컬 가짜 Supabase 서버로 로그인해 1280px 라이트·375px 다크에서 확인: 문의 등록·답변 저장 클릭 시 각 1회 저장, 분석 실패 안내·재시도 재실패·복구, 빠른 연도 전환 시 마지막 해만 표시. 운영 Supabase에서는 확인하지 않음.

**남은 일:**

- `useStockQuotes`의 자동 종가 갱신 경고는 남김. 갱신 여부를 투자 기록 불러오기가 끝날 때 정하도록 바꾸면 없앨 수 있어 다음 차례에 함께 처리.
- `HomeClient`, `useEntryForm`, `useSavingsForm`, `useFixedExpenseForm` 경고는 다음 차례.

# 2026-12-23 옛 브라우저 투자 기록 이전 다시 시도

**변경:** `fix/invest-legacy-import-retry` 브랜치. 새 의존성, DB 변경 없음.

- 옛 기록을 보내기 전에 기록별 DB id를 `money-book:stock-holdings-legacy-pending:{owner}`에 저장하고, 실패하면 다음 방문에 같은 id로 다시 시도. 그 사이에 종목을 추가해도 옮김.
- `createInvestmentStocks`는 id를 받아 이미 있는 id를 건너뛰는 upsert로 저장. DB에 그 id가 하나라도 있으면 다시 넣지 않고 옛 기록과 대기 표시만 삭제.
- 대기 표시가 없거나 맞지 않는 상태에서 DB에 기록이 있으면 이전처럼 올리지 않음. 옮기지 않기로 한 표시가 있으면 항상 올리지 않음.
- 종목 이전 실패 안내 문구 변경. 조회 중이나 종목 이전 중에 화면을 벗어나거나 계정이 바뀌면 다음 이전을 시작하지 않음.

**검증:** 바꾸거나 추가한 테스트 중 21건이 수정 전 코드에서 실패하는 것을 확인. `npx eslint src next.config.ts e2e` 오류 0, 경고 11. `npx tsc --noEmit` 통과. vitest(`--no-experimental-webstorage`, `.claude/**` 제외) 916/916. `npm run build` 통과. 로컬 PostgreSQL 16 + PostgREST에 저장소의 마이그레이션을 적용하고(pg_cron 예약 파일 제외, `expenses`와 `auth`는 대체본) 1280px·375px 브라우저로 확인: 저장 전에 실패한 뒤 종목을 추가하고 다시 열면 모두 표시, 저장 후 응답만 잃으면 다시 열어도 중복 없음, 같은 요청을 다시 보내도 새 행 0. E2E는 첫 실행에서 53/54(`dashboard-recurring` 내역 추가·수정·삭제, 새로고침 직후 요약 카드가 잠깐 2개로 잡힘), 전체 재실행 54/54, 그 시험만 16회 반복 통과. 운영 Supabase와 다크 모드는 확인하지 않았습니다.

**남은 일:** 이번 변경 전에 이미 이전을 포기한 기록(옮기지 않기로 한 표시가 있는 경우)은 그대로 브라우저에 남음. 이전이 실패한 뒤 같은 종목을 직접 다시 입력하면 다음 이전 때 중복될 수 있어 안내 문구에 다시 입력하지 않아도 된다고 적음. 위 E2E 1회 실패는 CPU를 8배 늦춘 새로고침 15회 중 11회에서 재현: 스트리밍용 숨은 사본(`#S:0`)이 최대 약 0.25초 남아 선택자가 2개를 잡음. 보이는 카드는 항상 1개라 화면 문제는 아니며, 시험 선택자를 보이는 요소로 좁히는 일이 남음. DB가 거절하는 기록이 하나라도 있으면 전체 이전이 방문할 때마다 실패함.

# 2026-12-23 투자 화면 종가 중복 조회와 불러오기 실패 안내

**변경:** `fix/invest-quote-requests-and-load-error` 브랜치. 새 의존성, DB 변경 없음.

- 자동 종가 갱신은 투자 기록 불러오기가 성공할 때마다 한 번만 판단. 추가·수정은 그 종목만 요청하고 삭제는 요청하지 않음.
- 마지막 성공 시각은 요청 시점의 보유 종목 전체를 포함한 요청이 성공했을 때만 기록.
- 불러오기에 실패하면 본문 대신 안내와 "다시 시도"를 표시. 대시보드의 안내 컴포넌트를 `components/common/LoadErrorCard.tsx`로 옮겨 함께 사용. `invest.scss`에 안내 위 여백 추가.
- 옛 브라우저 기록·한도 이전만 실패하면 한 번 알리고 조회한 데이터를 표시. 옛 기록은 남김.

**검증:** 바꾸거나 추가한 화면 테스트 중 22건이 수정 전 코드에서 실패하는 것을 확인. `npx eslint src next.config.ts e2e` 오류 0, 경고 11. `npx tsc --noEmit` 통과. vitest(`--no-experimental-webstorage`, `.claude/**` 제외) 893/893. `npm run build` 통과. E2E 54/54. 로컬 가짜 Supabase 서버로 로그인한 상태에서 1280px·375px 확인: 자동 종가 요청이 실패한 뒤 추가·수정은 그 종목만 1회, 삭제는 0회 요청. 불러오기 실패 안내, 재시도 실패, 복구 정상. 다크 모드는 확인하지 않았습니다.

**남은 일:** 종가 요청 중이나 새 계정을 불러오는 중에 계정이 바뀌는 경우의 처리, 이전에 실패한 뒤 종목을 새로 추가하면 옛 기록을 더 이상 올리지 않는 동작은 그대로.

# 2026-12-23 투자 화면 상태·effect·입력 패널 분리 (동작 변화 없음)

**변경:** `refactor/stage-5-3c-invest-hooks` 브랜치. 새 의존성, DB, SCSS 변경 없음.

- `app/invest/page.tsx`의 상태, effect, 핸들러, 입력 패널을 `src/app/_invest/`의 `useStockSearch`, `useInvestments`, `useStockQuotes`, `useInvestmentForm`, `InvestEditorPanel`로 분리(814줄 → 230줄).
- 불러오기 effect가 종가 상태를 쓰고 자동 갱신 effect보다 먼저 실행되어야 해서 `stockQuotes`와 안내 문구는 `useInvestments`에 둠. page의 훅 호출 순서가 effect 순서.
- `eslint.config.mjs`의 경고 목록에서 invest page를 빼고 `useStockQuotes`, `useStockSearch`를 추가.

**검증:** 요청 횟수 테스트 16건(`InvestPage.requests.test.tsx`)을 추가해 옮기기 전 코드와 옮긴 뒤 코드에서 수정 없이 통과. 고정 시각의 대표 상태에서 렌더 HTML, 입력값, API·fetch·localStorage 쓰기 기록이 전후 동일(비교 파일은 남기지 않음). `npx eslint src next.config.ts e2e` 오류 0, 경고 11. `npx tsc --noEmit` 통과. vitest(`--no-experimental-webstorage`, `.claude/**` 제외) 868/868. `npm run build` 통과. 더미 Supabase 값의 `next start`에서 전체 E2E 54/54. 로컬 가짜 Supabase 서버의 로그인 상태에서 종가 성공·실패 각 15단계(불러오기, 검색, 추가, 수정, 삭제, 새로고침 등)의 요청·화면 글자·입력값·localStorage가 옮기기 전과 동일. 운영 Supabase와 실제 종가 API는 확인하지 않았습니다.

**남은 일:** 5-4(lint 경고 정리). 기존 동작: 마지막 종가 갱신이 없거나 12시간이 지난 상태에서 종가 조회가 실패하면 보유 목록이 바뀔 때마다 전체 종목을 다시 요청함. 투자 기록 불러오기 실패 시 알림 뒤 빈 화면.

# 2026-12-23 투자 화면 표시 카드 분리 (동작 변화 없음)

**변경:** `refactor/stage-5-3b-invest-sections` 브랜치. 새 의존성, DB, SCSS 변경 없음.

- `app/invest/page.tsx`의 표시 JSX를 `src/app/_invest/`의 `InvestSummaryCards`, `InvestLimitSection`, `InvestAllocationSection`, `InvestHoldingsTable`, `InvestDetailSection`으로 분리(1,286줄 → 814줄).
- 상태, effect, 핸들러, 저장 코드는 page에 두고 props로 전달. 헤더와 종목 추가/수정 패널은 옮기지 않음.

**검증:** 추가한 화면 테스트 5건이 옮기기 전 코드와 옮긴 뒤 코드에서 통과. 고정 시각·데이터의 28개 화면 상태에서 렌더 HTML과 입력값이 전후 동일(비교 파일은 남기지 않음). 옮긴 JSX는 공백을 빼면 이전 코드와 줄 단위로 동일. `npx eslint src next.config.ts e2e` 오류 0, 경고 11. `npx tsc --noEmit` 통과. vitest(`--no-experimental-webstorage`, `.claude/**` 제외) 852/852. `npm run build` 통과. 더미 Supabase 값의 `next start`에서 전체 E2E 54/54. 데모 모드 1280px·375px의 기본·수정 화면 캡처가 옮기기 전과 픽셀까지 동일. 로그인 상태의 화면은 확인하지 않았습니다.

**남은 일:** 5-3의 3차(검색·폼·종가 훅).

# 2026-12-23 투자 수정 폼 정밀도와 옛 브라우저 기록 이전

**변경:** `fix/invest-precision-and-legacy` 브랜치. 새 의존성, DB, SCSS 변경 없음.

- 수정 폼의 수량·단가를 `formatEditableNumber`(`_invest/format.ts`)로 채워 저장 값이 반올림되지 않음. 표의 표시와 입력 자릿수 제한은 그대로.
- DB에 보유 기록이 있는 상태로 불러왔고 이 브라우저에 옛 기록이 남아 있으면 사용자별 키 `money-book:stock-holdings-legacy-skip:{owner}`를 남기고, 이후 DB가 비어도 옛 기록을 올리지 않음. 옛 기록은 삭제하지 않음.

**검증:** 바꾸거나 추가한 화면 테스트 중 13건이 수정 전 코드에서 실패하는 것을 확인(나머지는 기존 동작 유지 확인). `npx eslint src next.config.ts e2e` 오류 0, 경고 11. `npx tsc --noEmit` 통과. vitest(`--no-experimental-webstorage`, `.claude/**` 제외) 847/847. `npm run build` 통과. 더미 Supabase 값의 `next start`에서 전체 E2E 54/54, 데모 모드 1280px·375px에서 1,234.123456주를 수정 저장해도 값이 같음을 확인. 로그인 상태의 화면은 확인하지 않았습니다.

**남은 일:** 5-3의 2차(카드), 3차(검색·폼·종가 훅). 표의 수량은 소수 셋째 자리까지만 표시함(기존 동작).

# 2026-12-23 투자 화면 계산·저장 분리 (동작 변화 없음)

**변경:** `refactor/stage-5-3a-invest-logic` 브랜치. 새 의존성, DB, SCSS 변경 없음.

- `app/invest/page.tsx`에서 순수 로직을 `src/app/_invest/`의 `calculations.ts`, `format.ts`, `storage.ts`, `types.ts`로 분리(1,730줄 → 1,280줄). 대시보드의 `src/app/_home`과 같은 배치.
- JSX, 상태, effect, 핸들러, 검색 캐시와 요청 묶음 크기는 page에 둠. `useMemo`의 의존성 배열은 그대로.
- `formatWon`만 결과가 같은 `utils/money.ts`의 것을 사용. `formatSignedWon`은 결과가 달라 합치지 않음.

**검증:** 새 화면 테스트 83건(`app/invest/InvestPage.*.test.tsx`)이 옮기기 전 코드와 옮긴 뒤 코드에서 수정 없이 통과. 옮긴 뒤 순수 함수 단위 테스트 6건 추가. 고정 시각·데이터의 여러 종목·수정 모드·빈 상태·데모 화면 렌더 HTML과 입력값이 전후 동일(비교 파일은 남기지 않음). `npx eslint src next.config.ts e2e` 오류 0, 경고 11. `npx tsc --noEmit` 통과. vitest(`--no-experimental-webstorage`, `.claude/**` 제외) 829/829. `npm run build` 통과. 더미 Supabase 값의 `next start`에서 전체 E2E 54/54, 데모 모드 1280px·375px에서 투자 화면 요약 수치와 가로 넘침 없음을 확인. 로그인 상태의 화면은 확인하지 않았습니다.

**남은 일:** 5-3의 2차(카드), 3차(검색·폼·종가 훅) 분리. 수정 폼은 소수 넷째 자리 이하 수량을 반올림해 저장함(기존 동작, 테스트로 고정).

# 2026-12-23 수정 중 달력 날짜를 눌러도 입력 유지

**변경:** `refactor/stage-5-2c-recurring` 브랜치(분리 작업과 별개). `useEntryForm.ts`만 수정. 새 의존성, DB, SCSS 변경 없음.

- 수정 모드에서 대상 항목과 저장 내용(금액, 카테고리, 메모, 날짜, 분류)이 그대로면 폼을 다시 채우지 않음. 다시 불러와 객체만 새로워진 경우도 입력을 남김.
- 수정 저장에 성공하면 내용이 전과 같아도 저장 값으로 다시 채움(앞뒤 공백 정리 유지).
- 다른 달로 이동하면 입력이 유지되지 않는 것은 그대로.

**검증:** 바꾸거나 추가한 테스트 중 6건이 수정 전 코드에서 실패하는 것을 확인. `npx eslint src next.config.ts e2e` 오류 0, 경고 11. `npx tsc --noEmit` 통과. vitest(`--no-experimental-webstorage`, `.claude/**` 제외) 740/740. `npm run build` 통과. 더미 Supabase 값의 `next start`에서 전체 E2E 54/54, 데모 모드 1280px·375px에서 날짜를 눌러도 입력이 남고 저장되는 것을 확인. 로그인 상태의 화면은 확인하지 않았습니다.

**남은 일:** 적금·고정지출 수정 폼은 달을 바꾸면 저장하지 않은 입력이 저장 값으로 다시 채워짐(기존 동작).

# 2026-12-23 대시보드 적금·고정지출 분리 (동작 변화 없음)

**변경:** `refactor/stage-5-2c-recurring` 브랜치. 새 의존성, DB, SCSS 변경 없음.

- `HomeClient.tsx`에서 `SavingsCard.tsx`, `SavingsMaturityModal.tsx`, `useSavingsForm.ts`, `FixedExpenseCard.tsx`, `useFixedExpenseForm.ts`를 분리(2,391줄 → 775줄). 적금과 고정지출은 합치지 않음.
- 훅은 HomeClient에서 호출해 로딩 실패로 본문이 언마운트돼도 입력과 열린 메뉴가 남음. 데이터 상태, 조회, 계좌·규칙 목록 계산은 HomeClient에 둠.
- 두 곳이 함께 쓰던 선택 월 필터만 `recurringPayments.ts`의 `getItemsInRange`로 옮김.
- effect를 옮겨 온 두 훅을 `eslint.config.mjs`의 `set-state-in-effect` 경고 목록에 추가.

**검증:** 새 테스트 `HomeClient.recurringForms.test.tsx` 44건이 옮기기 전 코드와 옮긴 뒤 코드에서 수정 없이 통과. 고정 날짜·데이터의 추가·수정·메뉴·만기 모달 화면 렌더 HTML과 입력값이 애니메이션 중간값 외 전후 동일(비교 파일은 남기지 않음). `npx eslint src next.config.ts e2e` 오류 0, 경고 11. `npx tsc --noEmit` 통과. vitest(`--no-experimental-webstorage`, `.claude/**` 제외) 727/727. `npm run build` 통과. 옮긴 구문을 AST로 원본과 대조해 122개 중 121개 동일(나머지는 `getItemsInRange` 호출), 카드 JSX는 줄 단위로 동일. 더미 Supabase 값의 `next start`에서 전체 E2E 54/54. 로그인 상태의 화면은 확인하지 않았습니다.

**남은 일:** 5-3(투자 화면 분리), 5-4(lint 경고 정리).

# 2026-12-23 선택 삭제 합계를 수입/지출/저축으로 분리

**변경:** `refactor/stage-5-2b-entry-form` 브랜치(분리 작업과 별개). 새 의존성, DB 변경 없음. 삭제 동작, API, 선택 로직은 그대로.

- 하단 바와 삭제 확인창의 합계를 수입 · 지출 · 저축(투자 포함)으로 나눠 표시. 0원 그룹은 숨기고, 모두 0원이면 금액 부분을 뺌. 두 곳 모두 `detailBulkDelete.ts`의 `getDetailBulkAmountLabels`를 사용.
- 분류는 `dashboardSummary.ts`의 저축·투자 판별 함수를 재사용. 선택한 항목은 상태와 상관없이 전부 셈.
- 확인창 금액 표기를 `₩`에서 바와 같은 `원`으로 통일. `page.scss`에서 금액 묶음만 nowrap 처리.

**검증:** 바꾼 테스트 15건이 수정 전 코드에서 실패하는 것을 확인. `npx eslint src next.config.ts e2e` 오류 0, 경고 11. `npx tsc --noEmit` 통과. vitest(`--no-experimental-webstorage`, `.claude/**` 제외) 682/682. `npm run build` 통과. 375px 너비는 빌드된 CSS를 적용한 정적 마크업(Edge)에서 금액 묶음이 끊기지 않는 것을 확인. 더미 Supabase 값의 `next start`에서 전체 E2E 54/54, 데모 모드 1280px·375px에서 바와 확인창 문구를 확인(가로 넘침 없음).

# 2026-12-23 대시보드 내역 추가/수정 분리 (동작 변화 없음)

**변경:** `refactor/stage-5-2b-entry-form` 브랜치. 새 의존성, DB, SCSS 변경 없음.

- `HomeClient.tsx`에서 `EntryFormCard.tsx`와 폼 상태·계산·저장·삭제 훅 `useEntryForm.ts`를 분리(2,872줄 → 2,391줄).
- 훅은 HomeClient에서 호출해 로딩 실패로 본문이 언마운트돼도 입력값이 남음. 카테고리 관리 모달은 HomeClient에 두고 훅의 값과 핸들러를 연결.
- 삭제 뒤 추가 모드로 돌아가는 세 곳의 같은 코드는 훅 안 함수 하나로 합침(조건은 각각 그대로).
- effect를 옮겨 온 `useEntryForm.ts`를 `eslint.config.mjs`의 `set-state-in-effect` 경고 목록에 추가.

**검증:** 새 테스트 `HomeClient.entryForm.test.tsx` 30건이 옮기기 전 코드와 옮긴 뒤 코드에서 수정 없이 통과. 고정 날짜·데이터의 추가·직접 입력·투자·수정 화면 렌더 HTML과 입력값이 전후 동일(비교 파일은 남기지 않음). `npx eslint src next.config.ts e2e` 오류 0, 경고 11. `npx tsc --noEmit` 통과. vitest(`--no-experimental-webstorage`, `.claude/**` 제외) 671/671. `npm run build` 통과. 더미 Supabase 값의 `next start`에서 전체 E2E 54/54(데스크톱·모바일). 로그인 상태의 화면은 확인하지 않았습니다.

**남은 일:** 5-2의 3차(적금·고정지출) 분리. 수정 모드에서 선택일을 바꾸면 저장하지 않은 입력이 저장된 값으로 다시 채워짐(기존 동작).

# 2026-12-23 대시보드 표시 영역 분리 (동작 변화 없음)

**변경:** `refactor/stage-5-2a-display-sections` 브랜치. 새 의존성, DB, SCSS 변경 없음.

- `HomeClient.tsx`에서 `DashboardCalendarCard.tsx`, `CategoryRateCard.tsx`, `DashboardDetailSection.tsx`와 상세 내역 상태·계산·핸들러 훅 `useDetailSelection.ts`를 분리(3,332줄 → 2,872줄).
- 훅은 HomeClient에서 호출해 로딩 실패로 본문이 언마운트돼도 정렬이 유지됨. 선택 삭제 뒤 입력 폼 초기화는 `onDeleted` 콜백으로 연결.
- effect를 옮겨 온 `useDetailSelection.ts`를 `eslint.config.mjs`의 `set-state-in-effect` 경고 목록에 추가.

**검증:** 새 테스트 `HomeClient.sections.test.tsx` 21건이 옮기기 전 코드와 옮긴 뒤 코드에서 수정 없이 통과. 고정 날짜·데이터의 렌더 HTML을 전후 비교해 애니메이션 중간값(opacity·filter·transform) 외 차이 없음(비교 파일은 남기지 않음). `npx eslint src next.config.ts e2e` 오류 0, 경고 11. `npx tsc --noEmit` 통과. vitest(`--no-experimental-webstorage`, `.claude/**` 제외) 641/641. `npm run build` 통과. 더미 Supabase 값의 `next start`에서 전체 E2E 54/54(데스크톱·모바일). 전후 화면 캡처 비교와 로그인 상태의 화면 확인은 하지 않았습니다.

**남은 일:** 5-2의 2차(내역 추가/수정), 3차(적금·고정지출) 분리. 선택 삭제의 합계는 수입과 지출을 구분 없이 더함(기존 동작).

# 2026-12-23 대시보드 조회 실패 안내

**변경:** `fix/dashboard-load-error` 브랜치. 새 의존성, DB, SCSS 변경 없음.

- 대시보드 조회가 실패하면 헤더는 두고 본문 대신 안내 카드(`DashboardLoadError.tsx`)와 "다시 시도" 버튼을 표시. 이전에는 안내 없이 0원·빈 내역이 보였음.
- 다시 시도는 선택한 달의 범위를 다시 읽음. 실패 표시는 성공하거나 데모·인증 전환 때만 해제하고, 재시도 중에는 카드를 유지한 채 알림 문구만 비움(`aria-disabled`, 핸들러에서 중복 차단).
- 누적액만 실패하는 경우, 데모 모드, 저장 뒤 다시 읽기는 그대로.
- 본문 JSX는 diff를 줄이려고 조건만 감싸고 들여쓰기는 바꾸지 않음.

**검증:** 새 테스트 `HomeClient.loadError.test.tsx` 12건 중 9건이 수정 전 코드에서 실패하는 것을 확인. `npx eslint src next.config.ts e2e` 오류 0, 경고 11. `npx tsc --noEmit` 통과. vitest(`--no-experimental-webstorage`, `.claude/**` 제외) 620/620. 더미 Supabase 값의 `npm run build` 통과. `next start`에서 전체 E2E 54/54. 로컬 가짜 Supabase 서버로 로그인 상태에서 조회 하나를 500으로 만들어 1280px, 375px 화면의 안내·재실패·복구를 확인(가로 넘침 없음, 재시도 중 포커스 유지). 화면 낭독기와 운영 Supabase는 확인하지 않았습니다.

**남은 일:** 저장 뒤 다시 읽기가 실패하는 경우의 안내는 바꾸지 않음.

# 2026-12-23 목록 조회 1,000건 잘림 수정

**변경:** `fix/paginate-range-queries` 브랜치. 새 의존성, DB·화면 변경 없음.

- `src/lib/api/pagination.ts`의 `fetchAllRows`로 1,000건씩 나눠 읽기. 정확한 건수는 첫 페이지에서만 요청해 1,000건 이하는 요청 1번. 서버 상한이 더 작아도 끝까지 읽음.
- 적용: `getSavingsPaymentsByRange`, `getFixedExpensePaymentsByRange`, `getExpenses`, `getExpensesByYear`, `getExpensesByRange`, `getSavingsPaidPayments`(기존 반복문 대체). 정렬 마지막에 `id` 추가.
- 페이지 사이에 행이 추가되면 id로 중복 제거, 삭제로 범위를 벗어난 416(PGRST103)은 목록의 끝으로 처리. 중간 페이지 오류는 전체 실패.

**검증:** 새 테스트가 수정 전 코드에서 실패(86건 중 66건)하는 것을 확인. `npx eslint src next.config.ts e2e` 오류 0, 경고 11. `npx tsc --noEmit` 통과. vitest(`--no-experimental-webstorage`, `.claude/**` 제외) 608/608. 더미 Supabase 값의 `npm run build`와 `next start`에서 전체 E2E 54/54. 로컬 PostgREST v16.8(행 상한 1,000과 500)에서 2,500건을 빠짐·중복 없이 읽고 416 처리도 확인. 운영 Supabase와 로그인 상태의 화면은 확인하지 않았습니다.

**남은 일:** 페이지 사이에 삭제가 있으면 그 수만큼 행이 빠질 수 있음(다시 읽으면 해결). ID 목록을 `.in()`으로 보내는 일괄 삭제·수정은 선택이 수백 건이면 URL 길이 제한에 걸릴 수 있어 별도 확인 필요.

# 2026-12-23 적금 누적액과 정기 항목 시작일 수정

**변경:** `fix/recurring-start-date-and-total` 브랜치. 새 의존성, DB 변경 없음.

- 계좌 방식 적금의 누적 납입액을 조회 범위(선택 월 ±12개월)가 아니라 오늘까지의 전체 납입으로 계산. `getSavingsPaidPayments`가 필요한 열만 1,000건씩 나눠 읽고, 첫 로딩과 적금 저장 뒤 다시 읽기에서 함께 호출.
- 누적액 조회만 실패하면 다른 화면은 그대로 두고 누적 납입액에 "확인 불가"를 표시.
- 적금·고정지출 수정 때 `start_date`를 보내지 않음. 만기 없는 항목의 생성 끝은 저장된 시작일과 조회된 첫 납입일(없으면 선택 날짜) 중 늦은 쪽 + 10년.
- 월을 바꿀 때 누적액도 다시 읽음(계좌·납입 목록과 같은 시점을 유지).

**검증:** 새 테스트가 수정 전 코드에서 실패하는 것을 확인. `npx eslint src next.config.ts e2e` 오류 0, 경고 11. `npx tsc --noEmit` 통과. vitest(`--no-experimental-webstorage`, `.claude/**` 제외) 522/522. 더미 Supabase 값의 `npm run build`와 `next start`에서 전체 E2E 54/54. 실제 Supabase 조회·저장과 로그인 상태의 화면("확인 불가" 표시 포함)은 확인하지 않았습니다.

**남은 일:** 운영 데이터에서 앞당겨진 `start_date`는 발견되지 않아 복구 불필요. 메모 방식 적금의 누적액은 여전히 조회 범위의 내역만 더함. 범위 조회(`get*PaymentsByRange`)는 25개월 안의 행(취소 포함)이 1,000건을 넘으면 오래된 날짜부터 잘릴 수 있어 별도 확인 필요.

# 2026-12-23 리팩터링 5-1단계: 대시보드 계산 로직 분리

**변경:** `origin/main`에서 만든 `refactor/stage-5-1-dashboard-logic` 브랜치. 동작 변경, 새 의존성, DB 변경 없음.

- 코드를 옮기기 전에 현재 동작 고정 테스트 추가: `e2e/dashboard-recurring.spec.ts`(데모 모드의 적금·고정지출·내역 조작 뒤 요약 금액), `src/app/_home/HomeClient.recurring.test.tsx`(비데모 분기의 API 함수·인자·순서와 실패 경로).
- `HomeClient.tsx`의 순수 계산을 `recurringPayments.ts`(납입 유효 상태·일시정지·소유자별 묶기), `recurringAccounts.ts`(적금·고정지출 계좌 계산, 선택 월 거르기), `dashboardItems.ts`(내역 유형, 저장 납입 변환, 상세 정렬, 카테고리 비율)로 분리하고 단위 테스트 추가. 3,672줄 → 3,263줄.
- 그대로 옮기지 않은 부분: 반복되던 납입 변환·묶기·거르기 코드를 공용 함수로 합침. 달력 날짜 지도는 같은 코드인 `getDateMap`을 사용.

**검증:** 새 E2E와 컴포넌트 테스트는 수정 전 `HomeClient`에서 먼저 통과(E2E 16/16 3회, vitest 33/33). 분리 후 `npx eslint src next.config.ts e2e` 오류 0, 경고 11. `npx tsc --noEmit` 통과. vitest(`--no-experimental-webstorage`, `.claude/**` 제외) 496/496. 더미 Supabase 값의 `npm run build`와 `next start`에서 전체 E2E 54/54(데스크톱·모바일), 새 E2E 3회 16/16. 실제 Supabase 저장과 배포 환경은 확인하지 않았습니다.

**남은 일:** 5-2단계에서 JSX와 상태 분리. 테스트가 현재 동작으로 고정한 것 중 메모 방식 정기 항목의 "이번 달 일시정지 취소"가 해제되지 않는 문제는 따로 결정.

# 2026-12-23 보안 개선 4-1단계: CSP 강제 적용

**변경:** `origin/main`에서 만든 `security/stage-4-csp` 브랜치. 새 의존성, DB 변경 없음.

- `Content-Security-Policy-Report-Only`를 강제 `Content-Security-Policy`로 교체. 정책은 `src/lib/security/csp.ts`에서 만들고 앱이 실제로 쓰는 출처만 허용. Supabase 출처는 `NEXT_PUBLIC_SUPABASE_URL`에서 가져오며, 값이 없거나 잘못되면 Supabase 연결을 허용하지 않음(빌드 때 값이 필요).
- `'unsafe-eval'`, WebSocket, `va.vercel-scripts.com`은 개발 모드에서만 허용. 페이지는 계속 정적 생성. 로컬 http 실행을 위해 `upgrade-insecure-requests`는 넣지 않음.
- GA4 광고 기능은 유지. Google 공식 CSP 문서의 `Google Analytics` 구성(광고 기능 포함)을 따라 `img-src`·`connect-src`에 `www.googletagmanager.com`, `*.google-analytics.com`, `*.google.com`, `*.google.co.kr`, `*.g.doubleclick.net`을, `connect-src`에 `pagead2.googlesyndication.com`을, `frame-src`에 `www.googletagmanager.com`을 허용. Google 국가 도메인은 `google.co.kr`만 포함. `layout.tsx`는 바꾸지 않음.
- `next.config.test.ts` 갱신, `csp.test.ts`와 `e2e/csp.spec.ts` 추가, 보고 API의 `enforce` 저장 테스트 추가.

**검증:** `npx eslint src next.config.ts e2e` 오류 0, 경고 11. `npx tsc --noEmit` 통과. vitest(`--no-experimental-webstorage`, `.claude/**` 제외) 428/428. `npm run build` 통과. 더미 Supabase 값의 `next start`(127.0.0.1:3100)에서 전체 E2E 38/38(데스크톱·모바일, 설치되어 있던 chromium headless shell 1248 사용). 실제 GA ID로 `analytics.google.com`, `www.google.com`, `stats.g.doubleclick.net`, `www.google.co.kr/ads/ga-audiences` 요청이 위반 없이 시도되는 것을 확인(모두 가로채 실제로 보내지 않음). 외부 스크립트는 `gtag/js`뿐이었고 `pagead2.googlesyndication.com` 요청과 태그 iframe은 관찰되지 않음. 광고 출처를 넣기 전 구성의 프로덕션 실행에서 Pretendard·테마·차트·로딩 lottie·자체 WASM 동작을 확인. 로컬의 `/_vercel/*` 404는 Vercel 밖이라 생기는 것. 로딩 애니메이션을 받는 중에 새로 이동하면 라이브러리의 CDN 대체 주소 시도가 차단 기록으로 남으며 화면에는 영향 없음. 배포 환경, 실제 로그인 상태의 Supabase 호출, GA 관리 화면의 수집 여부는 확인하지 않았습니다.

**남은 일:** 배포 후 로그인·저장·종가 조회, GA 실시간 보고, Vercel Analytics 수집, `csp_reports`의 `enforce` 기록 확인. nonce 적용 여부는 4-2에서 결정.

# 2026-12-23 보안 개선 3단계: DB 권한과 사용량 제한

**변경:** `origin/main`에서 만든 `security/stage-3-db-limits` 브랜치(배포 안 함). 새 의존성 없음.

- 마이그레이션 `20261223000000`~`20261223000004`: anon 테이블 권한과 security definer 함수 실행 회수, authenticated 권한 축소, 두 인자 종가 제한 래퍼 삭제, 사용자별 행 수 상한과 문의 24시간 10건, 입력 열 길이 check(NOT VALID), CSP 보고 24시간 5,000건, 사용자별 하루 외부 조회 500종목.
- 종가 API는 캐시에 없는 종목만 세고, 한도를 넘으면 `DAILY_LIMIT_EXCEEDED`(돌려줄 종가가 없으면 429). 함수나 서비스 키가 없으면 기존처럼 조회.
- `session.ts`에 상한, 문의 제한, check 위반의 한국어 문구.
- `supabase/checks/security_limits.sql`(로컬 전용 검사), `docs/db-limits.md`(사전 점검 SQL, 적용 순서, 되돌리기).

**검증:** 격리한 로컬 스택(Postgres 17.12, GoTrue, PostgREST)에서 기존 마이그레이션 적용과 데이터 입력 후 새 마이그레이션을 3회 실행(파일당 단일 트랜잭션 2회, 문장별 1회). 옛 앱·새 앱의 DB 함수 호출 + 옛 DB 107/107, JWT 역할별 REST 검사(옛 앱 + 새 DB, 격리, 상한, 동시 요청 포함) 339/339, SQL 검사 PASS. pg_cron 삭제 작업 성공, count의 인덱스 사용 확인, 되돌리기 SQL 2회 실행(rollback). `npx eslint src next.config.ts` 오류 0, 경고 11. `npx tsc --noEmit` 통과. `npm audit --omit=dev` 0건. vitest(`--no-experimental-webstorage`, `.claude/**` 제외) 411/411. `npm run build` 통과. 화면을 바꾸지 않아 E2E는 생략. 운영 DB, 배포 사이트, 외부 API, 브라우저 화면은 확인하지 않았습니다. 로컬 `expenses` 기본 테이블은 임시 SQL로 재현한 것입니다.

**남은 일:** 운영 DB 사전 점검은 완료(기존 데이터가 모두 상한 안, 마이그레이션 기록 일치). `main`에 병합하면 운영 DB에 자동 적용되므로 병합 전에 데이터 백업. Vercel의 `SUPABASE_SERVICE_ROLE_KEY` 확인. 병합 후 마이그레이션 적용 여부 확인. 적용 후 로그인해 저장과 종가 조회 확인.

# 2026-12-23 FSC 종가 API V3 주소 전환

**변경:** 금융위원회 API의 옛 주소 폐기(HTTP 400, returnReasonCode 12)에 대응해 주식·ETF 기본 주소와 기능 이름을 `_V3`로 교체(`src/lib/fsc/config.ts`, `stock.ts`). `FSC_STOCK_BASE_URL`, `FSC_SECURITIES_PRODUCT_BASE_URL` 재정의를 없애고 코드 상수로 고정하고 `.env.example`에서 제거. 서비스 키 변수는 유지. V3 경로·옛 환경 변수 무시·ETF 대체 조회 테스트 추가. 커밋·푸시·배포 안 함.

**검증:** 새 테스트가 수정 전 실패하는 것을 확인. `npx eslint src next.config.ts` 오류 0, 경고 11. `npx tsc --noEmit` 통과. vitest(`--no-experimental-webstorage`, `.claude/**` 제외) 400/400. `npm run build` 통과. 새 주소의 실제 키 확인은 조율 담당이 별도로 했고, 삼성전자(005930)와 ETF 360750의 2026-12-22 종가가 조회됐습니다.

**남은 일:** Vercel에 남은 `FSC_STOCK_BASE_URL`, `FSC_SECURITIES_PRODUCT_BASE_URL` 환경 변수 정리, 미리보기에서 종가 조회 확인.

# 2026-12-23 보안 개선 2단계: API 요청 검사, 오류 문구, 세션 만료, 가입 메일 인증

**변경:** `security/stage-1-baseline`에서 이어서 작업(커밋·푸시·배포 안 함). DB 마이그레이션, CSP 강제, 컴포넌트 분리, 새 의존성 없음.

- 탈퇴와 종가 API에 같은 출처 검사(403 `CROSS_ORIGIN`, 세션 조회 전), JSON 전용(415), 실제 읽은 바이트 상한(413), JSON 객체 검사(400)를 추가(`src/lib/security/request-guard.ts`).
- 종가 API는 고정 문구와 `code`(`NOT_FOUND`, `UPSTREAM_ERROR`)만 응답. 로그는 오류 이름과 code만. FSC 8초·KIS 종목 파일 15초 타임아웃. "결과 없음"만 10분 실패 캐시, 성공·실패 캐시 각 500개 상한.
- CSP 보고는 이 앱 문서와 알려진 지시어만 저장. 16KB 초과는 끝까지 읽지 않음. 인스턴스별 분당 60건, 1분 중복 제거.
- 데이터 계층은 Supabase 원문 대신 안전한 한국어 문구를 던지고 `code`를 보존. 세션이 없거나 거절된 경우에만 `/app`에서 로그인으로 한 번 이동(`src/lib/api/session.ts`). 네트워크 오류는 `providers.tsx`에서도 로그아웃으로 보지 않음. 로그아웃·인증 콜백·회원가입의 원문 노출 제거.
- 가입 결과에 session이 없으면 메일 확인 안내와 재발송(60초), 로그인의 `email_not_confirmed` 안내와 재발송. 콜백은 SDK가 코드를 먼저 교환한 경우에도 앱으로 진입.
- 서버 전용 모듈에 `server-only` 추가(Vitest는 `vitest.config.mts` alias).
- `next.config.ts`에 `agentRules: false`, `experimental.agentUpgrade: false`. `agentRules: false`는 관리 블록을 삭제하므로 **`AGENTS.md`의 `BEGIN/END:nextjs-agent-rules` 마커 주석 두 줄을 제거**(본문은 그대로).
- 함께 고친 기존 문제: DB의 `custom_category_favorite_limit`을 화면이 인식하지 못하던 것. 저축·투자 E2E의 선택자를 `tab`으로 수정.
- 계약 변경에 맞춰 고친 기존 테스트: `customCategories.test.ts`의 원문 오류 3건은 안전한 문구와 원본 `cause` 확인으로 바꾸고, API 라우트 테스트의 요청에는 Origin·Host·Content-Type을 추가.

**검증:** `npx eslint src next.config.ts` 오류 0, 경고 11. `npx tsc --noEmit` 통과. vitest(`--no-experimental-webstorage`, `.claude/**` 제외) 399/399. `npm audit --omit=dev` 0건. 더미 값으로 `npm run build` 통과. 임시 폴더에 설치한 Chromium으로 E2E 34/34(데스크톱·모바일). 첫 전체 실행은 31/34였고(개발 서버 `Compiling...`이 `role="status"`와 겹친 1건, 대시보드 제목 대기 시간 초과 2건) 재실행부터 통과. 가입 안내·미인증 로그인 화면은 Supabase 응답을 가로채 스크린샷으로 확인. E2E 전후 `AGENTS.md` 동일. 실제 Supabase, 메일 발송, 배포 환경은 확인하지 않았습니다.

**남은 일 (운영, 순서대로):**
1. 커스텀 SMTP 연결.
2. 가입 인증 메일 템플릿 적용(Redirect URL에 `/auth/callback` 포함 확인).
3. 이 코드를 배포한 뒤 Confirm email 켜기.

그 밖: `src/proxy.ts`는 인증 서버 확인 실패도 비로그인으로 보고 로그인으로 보냅니다. `NEXT_PUBLIC_SITE_URL`이 설정된 미리보기 배포에서는 인증 링크가 운영 주소로 가서 PKCE 교환이 실패합니다. CSP 저장 상한은 DB에서도 필요합니다(3단계). 비로그인 종목 검색과 탈퇴 비밀번호 확인에는 별도 요청 제한이 없습니다.

# 2026-12-23 보안 개선 1단계: Next 16.5.3, lock 정리, CI

**변경:** `security/stage-1-baseline` 브랜치(커밋·푸시·배포 안 함). `next`와 `eslint-config-next`를 16.5.3으로 올렸고, 전이 의존성 `sharp` 0.35.6, `postcss` 8.5.23, `nanoid` 3.3.20, `immutable` 5.2.1, `source-map-js` 1.3.0, `baseline-browser-mapping` 2.11.46으로 올렸습니다. `package-lock.json`에 빠져 있던 `@emnapi/core`·`@emnapi/runtime` 1.11.1을 채웠습니다. CRLF 체크아웃에서 실패하던 `rate-limit-migration.test.ts`와 `login/page.test.tsx`, `demo.test.ts`의 타입 오류를 고쳤습니다(마이그레이션 SQL은 그대로). `.github/workflows/ci.yml`을 추가했습니다(audit, lint, typecheck, test, build, Node 24). `eslint-plugin-react-hooks` 7.1.1이 기존 코드에서 새로 잡는 `set-state-in-effect` 11건은 해당 5개 파일만 경고로 낮췄습니다(`eslint.config.mjs`).

**검증:** `npm ci` 통과(4번 중 2번은 `node_modules` 파일 EBUSY 잠금으로 실패, 점유 프로세스는 확인하지 못했고 재시도로 통과). `npm audit --omit=dev` 0건. `npx eslint src next.config.ts` 오류 0, 경고 11. `npx tsc --noEmit` 통과. vitest(`--no-experimental-webstorage`, `.claude/**` 제외) 291/291 통과. `npm run build` 통과. Docker `node:24-slim`(Linux, Node 24.24.0, npm 11.21.3)의 깨끗한 사본에서 `npm ci`, audit, lint, typegen+tsc, vitest 291/291, build 모두 통과(GitHub Actions에서 실행한 것은 아닙니다). 빌드와 E2E는 더미 Supabase 값으로 실행했습니다. `npm run lint`는 로컬에서 추적되지 않는 `.claude/` 파일 때문에 실패합니다. E2E는 28/30 통과(첫 실행은 27/30). 남은 2건(`public-auth-demo.spec.ts`의 저축·투자 테스트, 데스크톱·모바일)은 변경 전 `HEAD`(Next 16.2.11)에서도 같게 실패합니다. 첫 실행의 나머지 1건(모바일 토스트)은 개발 서버의 `Compiling...` 표시가 `role="status"`로 겹친 타이밍 문제로, 재실행에서 통과했습니다. 그래서 E2E는 CI에 넣지 않았습니다.

**남은 일:** `next dev`(16.5)는 시작할 때마다 `AGENTS.md`의 관리 블록을 다시 써서 한국어 안내 문단을 지우고 업그레이드 안내 블록을 덧붙입니다. E2E 뒤에는 원본으로 복원했습니다. 끄려면 `agentRules: false`와 `experimental.agentUpgrade: false`를 검토하거나, 한국어 문단을 관리 블록 밖으로 옮겨야 합니다. 저축·투자 E2E는 유형 토글이 `role="tab"`인데 `button`으로 찾고 있어 갱신이 필요합니다. 경고로 낮춘 effect 11건 정리. 개발 의존성 audit 19건(critical 2, high 6, moderate 11). CI 첫 실행 확인.

# 2026-12-22 보안 감사: 6건 운영 배포

**변경:** `20261106000000` 마이그레이션을 운영 DB에 적용한 뒤(함수 2개, anon 실행 불가, authenticated 실행 가능 확인) `security/audit-fixes`를 `main`에 fast-forward 병합해 `6b578b5`를 배포했습니다.

**검증:** Vercel 배포 성공, `monibuk.com`이 새 번들(해시 토큰 `setSession` 제거, 복구 신호 추가)을 제공함을 확인. 공개 페이지 200, 비로그인 `/app`은 로그인으로 이동, 탈퇴와 주가 API는 비로그인 401. HSTS는 `max-age=63072000` 한 번만 전송. 운영 메일 템플릿과 Redirect URL 설정도 확인했습니다.

**남은 일:** 운영에서 로그인해 쿠키 Secure와 만료, 재설정 메일, 종가 업데이트 확인. 두 인자 `take_stock_quote_rate_limit` 래퍼를 삭제하는 후속 마이그레이션. 미확정 5건(NV-2, 8~11). `npm ci` lock 파일 불일치. 이 기록은 배포 후 작성해 아직 커밋하지 않았습니다.

# 2026-12-22 보안 감사: 고친 6건 로컬 동작 확인

**변경:** HSTS `max-age`를 1년에서 2년으로 변경(`next.config.ts`). 그 외 앱 코드 변경 없음. 저장소 밖의 임시 사본(프로덕션 빌드, 로컬 HTTPS)과 로컬 Supabase, Chromium으로 NV-1, 3, 4, 5, 6, 7을 실제로 실행해 확인했습니다. 운영 DB와 외부 API는 호출하지 않았고 임시 환경은 삭제했습니다.

**검증:** 이 브랜치는 브라우저 검사 36개 모두 통과. 같은 검사를 `main`에 돌리면 18개가 실패합니다(NV-5 라우트는 양쪽 통과). NV-5 마이그레이션은 로컬 DB에서 적용 전 초기화 문제를 재현했고, 적용 후 31번째 호출 차단, 옛 두 인자 호출로 초기화 불가, anon 거부, 옛 라우트 호환을 확인했습니다. 정상 재설정 링크, 탈퇴 화면, 브라우저 재시작 후 로그인 유지, 프록시 토큰 갱신 후 쿠키 수명과 Secure도 확인했습니다. `npx eslint src next.config.ts`와 `next build` 통과. 단위 테스트는 291개 중 287 통과, `src/lib/demo.test.ts` 4개는 Node 26 내장 localStorage 충돌로 실패하며 `NODE_OPTIONS=--no-experimental-webstorage`로는 통과합니다(이번 브랜치와 무관).

**남은 일:** 배포는 `20261106000000` 마이그레이션을 운영 DB에 먼저 적용한 뒤 앱을 배포하는 순서여야 합니다(반대면 주가 조회가 실패). Supabase 대시보드에서 메일 템플릿 링크 형식과 비밀번호 변경 보호 설정 확인. HSTS는 운영의 Vercel 기본값과 같은 2년(`max-age=63072000`)으로 맞췄습니다(`next.config.ts`). 배포 후 운영 쿠키와 HSTS 헤더 확인. `npm ci`는 lock 파일에 `@emnapi/core`, `@emnapi/runtime` 1.11.1이 없어 실패하므로 별도 정리 필요. 미확정 5건(NV-2, 8~11).

# 2026-11-06 보안 감사: 세션 쿠키 Secure와 HSTS

**변경:** 세션 쿠키에 `Secure`가 없고 앱이 HSTS를 설정하지 않던 문제를 고쳤습니다(보안 감사 NV-7). `next.config.ts`에 `Strict-Transport-Security: max-age=31536000`을 추가했습니다(`includeSubDomains`와 `preload`는 하위 도메인 영향을 확인한 뒤 정하도록 일부러 뺐습니다). `src/lib/supabase/cookie-security.ts`의 `withSecureFlag`로 브라우저는 `https:`일 때, 프록시와 서버 클라이언트는 `NODE_ENV === "production"`일 때 인증 쿠키와 로그인 유지 쿠키에 `Secure`를 붙입니다. 로컬 개발(http)은 그대로입니다.

**검증:** `cookie-security`, `browser-cookies-https` 테스트 신규와 `next.config`, 프록시, 서버 쿠키 테스트 추가(먼저 실패 확인). `npx eslint src next.config.ts` 통과, 단위 테스트 291 통과(`.claude/**`·e2e 제외), `npm run build` 통과.

**남은 일:** 배포 후 운영에서 `sb-*-auth-token` 쿠키의 Secure 표시와 응답 헤더의 Strict-Transport-Security를 확인. HSTS는 브라우저가 1년간 기억하므로 `monibuk.com`을 http로 쓰는 곳이 없는지 확인. Vercel이 이미 HSTS를 보낸다면 헤더가 중복되지 않는지 확인. 나머지 미확정 5건.

# 2026-11-06 보안 감사: 로그인 유지 옵션이 쿠키 수명을 정하도록 복구

**변경:** 로그인 유지를 꺼도 세션 쿠키가 400일 유지되던 문제를 고쳤습니다(보안 감사 NV-6). "로그인 유지" 선택을 `money-book-remember-login` 쿠키로 남기고(`auth-storage.ts`), 선택하지 않았다면 인증 쿠키에서 `maxAge`/`expires`를 빼 브라우저 세션 쿠키로 씁니다(`login-lifetime.ts`). 브라우저(`browser-cookies.ts`, `client.ts`), 프록시(`proxy.ts`), 서버 클라이언트(`server.ts`)가 모두 같은 규칙으로 쿠키를 씁니다. 프록시가 토큰 갱신 때 400일 쿠키로 되돌리지 않게 하려는 것입니다. 쓰지 않던 `authStorage`와 레거시 정리 코드는 지웠습니다. 새 의존성은 없고 `@supabase/ssr`가 내보내는 쿠키 함수를 씁니다.

**동작 변화:** 로그인 유지를 켜지 않은 기존 사용자는 다음 토큰 갱신부터 세션 쿠키가 되어, 브라우저를 닫으면 다시 로그인해야 합니다. 의도한 동작입니다.

**검증:** `login-lifetime`, `browser-cookies`, `auth-storage`, `server` 테스트 신규와 프록시·client 테스트 갱신(`server.test.ts`는 구현과 함께 작성). `npx eslint src` 통과, 단위 테스트 283 통과(`.claude/**`·e2e 제외), `npm run build` 통과. `npx tsc --noEmit`은 이번 변경과 무관한 `login/page.test.tsx`, `demo.test.ts` 타입 오류가 있습니다.

**남은 일:** 브라우저에서 실제 확인 필요. 로그인 유지를 끄고 로그인 후 개발자 도구에서 `sb-*-auth-token` 쿠키 만료가 "세션"인지, 켜면 약 400일인지 확인. 브라우저를 완전히 닫았다 열어 `/app` 접근. 토큰 갱신 후에도 유지되는지. 나머지 미확정 6건.

# 2026-11-06 보안 감사: 주가 조회 제한 한도를 DB에 고정

**변경:** 로그인 사용자가 `take_stock_quote_rate_limit(max_requests, window_seconds)`를 직접 호출해 `window_seconds <= 0`으로 카운터를 초기화할 수 있던 문제를 막았습니다(보안 감사 NV-5). 새 마이그레이션 `20261106000000_fix_stock_quote_rate_limit_fixed_policy.sql`이 한도(30회/60초)를 함수 안에 고정한 인자 없는 `take_stock_quote_rate_limit()`를 만들고, 옛 두 인자 함수는 값을 무시하고 새 함수를 부르는 래퍼로 남겼습니다(앱 배포보다 마이그레이션이 먼저 적용돼도 이전 라우트가 안 깨지도록). 두 함수 모두 `anon` 실행 권한을 회수했습니다. `/api/stocks/quotes`는 이제 인자 없이 RPC를 호출합니다.

**검증:** 라우트 테스트 1개와 마이그레이션 SQL 텍스트 테스트 `rate-limit-migration.test.ts` 신규(먼저 실패 확인). `npx eslint src` 통과, 단위 테스트 268 통과(`.claude/**`·e2e 제외), `npm run build` 통과. **SQL은 실행하지 못했고 DB에 적용하지도 않았습니다.**

**남은 일:** 마이그레이션을 비운영 DB에서 먼저 적용해 `select * from take_stock_quote_rate_limit()` 31번째 호출이 막히는지, `rpc(take_stock_quote_rate_limit, {max_requests: 30, window_seconds: 0})`로도 초기화되지 않는지 확인. 새 라우트 배포 후 두 인자 래퍼를 삭제하는 후속 마이그레이션. 나머지 미확정 7건.

# 2026-11-06 보안 감사: 탈퇴 비밀번호 서버 재검증

**변경:** `POST /api/account/delete`가 본문의 `{ password }`를 받아, 서버가 세션 사용자의 이메일로 비밀번호를 다시 확인한 뒤에만 삭제합니다(보안 감사 NV-4). 확인은 세션을 저장하지 않는 일회용 클라이언트(`src/lib/supabase/verify-password.ts`)로 하고, 본문의 id·이메일은 무시합니다. 본문이 없거나 비밀번호가 비면 400, 틀리면 403입니다. 클라이언트 `deleteAccount`는 브라우저 재로그인을 없애고 비밀번호만 보내며, `WithdrawCard`의 `email` prop을 제거했습니다. `changePassword`는 `current_password`를 함께 보내 서버의 "현재 비밀번호 요구" 설정이 켜져 있으면 강제되게 했습니다.

**검증:** 라우트 테스트를 새 계약으로 다시 쓰고 `verify-password.test.ts`를 신규 추가(먼저 실패 확인). `npx eslint src` 통과, 단위 테스트 263 통과(`.claude/**`·e2e 제외), `npm run build` 통과. `npx tsc --noEmit`은 이번 변경과 무관한 `auth/login/page.test.tsx`의 타입 오류 2건이 있습니다.

**남은 일:** 로컬 Supabase로 실제 탈퇴(틀린 비밀번호 403, 맞는 비밀번호 삭제) 확인. 비밀번호 변경은 Supabase 대시보드의 Secure password change / 현재 비밀번호 요구 설정을 켜야 서버에서 강제됩니다. 나머지 미확정 8건.

# 2026-11-06 보안 감사: 재설정 페이지 복구 증거 요구

**변경:** 재설정 페이지가 기존 세션만으로 비밀번호 폼을 열던 문제(보안 감사 NV-3)를 고쳤습니다. `src/lib/supabase/recovery.ts`가 클라이언트 생성 직후 `PASSWORD_RECOVERY` 이벤트를 구독해 기록하고(`client.ts`에서 연결), 페이지는 이 방문에서 코드 교환이 성공했거나 이 신호가 있을 때만 폼을 엽니다. 링크 없이 직접 열거나 잘못된 code로 열면 만료 화면이 나옵니다. 비밀번호 변경 성공 시 신호를 지웁니다.

**검증:** `recovery.test.ts` 신규와 reset-password 테스트 4개 추가(먼저 실패 확인). `npx eslint src` 통과, 단위 테스트 255 통과(`.claude/**`·e2e 제외), `npm run build` 통과.

**남은 일:** 로컬 Supabase로 정상 재설정 링크가 실제로 폼을 여는지 확인(SDK가 코드를 먼저 소비하는 경로 포함). 이벤트가 늦게 오면 정상 사용자가 만료 화면을 볼 수 있으니 확인 필요. 나머지 미확정 9건.

# 2026-11-06 보안 감사: URL 해시 토큰 세션 제거

**변경:** `consumeAuthHashSession`을 없애고 `discardAuthHash`(주소창에서 토큰만 제거, 세션 미생성)로 바꿨습니다. 호출처 `auth/callback`, `auth/reset-password`, `providers`에서 해시 토큰을 `setSession`에 넘기지 않습니다. 클라이언트는 PKCE로 고정되어 정상 링크는 `?code`로 도착합니다. 조작된 링크로 방문자가 공격자 계정에 로그인되는 문제(보안 감사 NV-1)를 막습니다.

**검증:** `auth-url.test.ts`, `auth/callback/page.test.tsx` 신규(먼저 실패 확인), 기존 reset-password·providers 테스트 갱신. `npx eslint src` 통과, 단위 테스트 246 통과(`.claude/**`·e2e 제외), `npm run build` 통과. `npm run lint`와 `npm test`는 미추적 스킬 파일(`.claude/skills`)의 `.cjs`가 걸려 실패하며 이번 변경과 무관합니다.

**남은 일:** 로컬 Supabase로 해시 링크가 세션을 바꾸지 않는지 실제 확인, 운영 메일 템플릿 링크가 `?code` 형식인지 대시보드 확인, 나머지 미확정 10건.

# 2026-09-21 2차+3차 공통 UI 통합 정리 (Task 7 최종)

**변경:** 공통 컴포넌트(`src/components/ui`: Button, Card, Badge, Tabs, TextInput/Select/DateField 등)와 컨트롤 높이 토큰(24/32/40/48, `_control-tokens.scss`)을 대시보드·분석·투자·문의·마이페이지·CategoryManager·알림 다이얼로그·공개 CTA·오류 화면에 적용. 레거시 `_input.scss`(`.form-input`, 참조 0)와 죽은 className(`button--negative`, `button--outline`) 삭제.

**의도적 예외:** `auth/*`(자체 히어로: 입력 52/버튼 56), `global-error.tsx`, `Link` 기반 nav·`auth/callback` 링크 버튼, SideMenu 커스텀 버튼, intro 커스텀 CTA, 투자 종목 자동완성 내부 input(`autocomplete__input`), 달력 월 이동 28px 아이콘 버튼, 표 정렬 버튼(`sort-btn`), 캘린더/월 카드 셀 버튼, HomeClient 모달 패널 `.card`(2곳), 죽은 코드 `ExpenseForm/ExpenseList/CalendarView`(미사용).

**검증:** `npm test` 230 통과, lint 통과, build 통과. e2e(desktop+mobile) 28 통과/2 실패(기지: public-auth-demo.spec.ts:51). 8개 라우트 x 1440/390 x 라이트/다크 스윕: 가로 오버플로 0, 콘솔 error 0, 스케일 밖 높이는 위 예외뿐.

**남은 일:** 실계정으로 문의·마이페이지 폼 검증, 실기기 모바일 날짜 선택기, alert/confirm 다이얼로그·드로어 시각 미검증, 다크 모드 로고 텍스트 대비(헤더/사이드바 "머니북가계부"가 어두운 배경에서 거의 안 보임, 본 작업 범위 밖), 미푸시.

# 2026-09-21 Task 7: 표 셀 패딩 토큰화

**Task 7 완료:**
- `src/styles/_control-tokens.scss`에 두 개의 표 셀 패딩 토큰을 추가했습니다.
  - `--table-cell-pad-block: 5px`
  - `--table-cell-pad-inline: 10px`
- 기존 `src/styles/_table.scss`의 세 곳에서 `padding: 5px 10px;` 리터럴 값을 
  `padding: var(--table-cell-pad-block) var(--table-cell-pad-inline);`로 치환했습니다
  (정규 표 thead th 줄 28, tbody td 줄 37, 투자 표 thead th 줄 63).
- **밀도는 값이 동일하므로 바뀌지 않았습니다** — 순수 중앙화만 수행했으며, 표 스타일 
  시각적 변화는 없습니다. Task 2·5의 버튼·배지 스케일과는 독립적으로 작동합니다.
- 테스트 주도 구현:
  - `src/styles/control-tokens.test.ts`에 신규 테스트 추가 후 RED 확인
  - 토큰 정의 및 _table.scss 수정 후 4개 테스트 모두 GREEN 확인
- 검증:
  - `npm run lint` ✓
  - `npm run build` ✓
  - `npx playwright test e2e/dashboard-detail-scroll.spec.ts --project=desktop-chromium --project=mobile-chromium`: 
    2 passed ✓ (표 내부 세로 오버플로 0 유지, 마지막 행 가시성 확인)

# 2026-09-18 Task 4: Button 공통 컴포넌트

**Task 4 완료:**
- `src/components/ui/Button.tsx`를 추가했습니다. 기존 `.button` 클래스 체계를
  그대로 출력하는 얇은 래퍼로, `variant`(default/primary/secondary/outline/
  outline-primary/subtle/negative), `size`(xs/sm/md/lg), `full` prop과 나머지
  `ButtonHTMLAttributes`를 받습니다.
- `Badge.tsx`와 동일한 패턴으로 `motion/react`의 `motion.button`을 사용해
  `PRESS_TRANSITION`(`src/lib/motion/tokens.ts`) 기반 누름 모션(`whileTap:
  scale 0.98`)을 추가했고, `useReducedMotionPreference` 또는 `disabled`일 때는
  비활성화합니다.
- 전체 `.button` 사용처(~220곳)는 계획대로 이관하지 않았습니다. `HomeClient.tsx`의
  인라인 입력 폼(추가/수정) 삭제·제출 버튼 2개만 `<Button>`으로 교체했습니다
  (`main-overview--delete`, `main-overview--submit`, 2666~2692번째 줄 근처).
  동일한 클래스 패턴을 가진 다른 2쌍(2883/2896, 3158/3171번째 줄 근처)은 브리프
  범위 밖이라 건드리지 않았습니다.
- 테스트 주도 구현:
  - `src/components/ui/Button.test.tsx` 신규 테스트 6개가 `Button` 모듈 부재로
    실패(`Failed to resolve import "./Button"`) 확인
  - 구현 후 6개 테스트 통과 확인
- 검증:
  - `npm test`: 52 files, 213 tests 통과
  - `npm run lint`: 통과
  - `npm run build`: 통과
  - `npx playwright test --project=desktop-chromium --project=mobile-chromium`:
    27 passed, 3 failed — 실패 3건은 이 작업 전 `git stash`로 재현해 기존
    결함(직접입력 저축·투자 버튼 타임아웃 2건, 모바일 컨트롤 높이 40px 기대치
    2건 중 1건)임을 확인했습니다. Button 이관과 무관합니다.
- 남은 일: 나머지 `.button` 사용처의 `<Button>` 이관은 이후 태스크에서 범위가
  정해지면 진행합니다.

# 2026-09-18 Task 3: 반투명 표면 토큰 정의

**Task 3 완료:**
- `src/styles/_control-tokens.scss`에 반투명 표면 토큰 4개를 라이트·다크 모두 정의했습니다.
  - `--surface-translucent`: 라이트 color-mix(in srgb, var(--surface-lowest) 78%, transparent) / 다크 70%
  - `--surface-translucent-strong`: 라이트 88% / 다크 84%
  - `--surface-border-translucent`: 라이트 62% / 다크 70%
  - `--surface-shadow-soft`: 라이트 0 2px 8px rgba(9, 11, 17, 0.06) / 다크 0 2px 10px rgba(0, 0, 0, 0.32)
  - 패턴: `src/app/color_tokens.scss`와 동일하게 `:root` + `[data-theme="dark"]` 블록
- 테스트 주도 구현:
  - `src/styles/control-tokens.test.ts` 신규 테스트가 반투명 토큰 부재로 실패 확인
  - 구현 후 3개 테스트 통과 (컨트롤 높이, 반투명 토큰, backdrop-filter 불포함)
- 검증: `npm run lint` ✓, `npm run build` ✓
- 값은 초기값이며, Task 6의 대시보드 카드 리디자인에서 실제 대비를 보고 조정할 수 있습니다.

# 2026-09-18 Task 2: 기존 컨트롤 스타일을 토큰에 연결

**Task 2 완료:**
- 기존 버튼·입력·배지·달력 높이를 공통 스케일 토큰에 연결했습니다.
  - `_button.scss`: 기본(md), `--lg`(lg), `--md`(md), `--sm`(sm), `--xs`(badge) 높이를 각각 토큰으로 변경
  - `_input.scss`: sm/md/lg 변형의 높이와 패딩을 토큰으로 변경
  - `_badge.scss`: 높이를 `--badge-height` 토큰으로 변경
  - `_calendar-picker.scss`: 네비게이션 라벨과 화살표 높이를 `--control-height-md` 토큰으로 변경
- `--xmd`(36px) 정의를 제거하고 유일한 사용처(`src/app/app/invest/page.tsx:1189`)를 `--sm`으로 교체했습니다.
- TDD 검증:
  - e2e 테스트 추가 후 실패 확인 (usesScale false)
  - 구현 후 통과 확인 (usesScale true, button--sm 높이 32px)
  - `npm run lint` ✓, `npm run build` ✓
  - `npx playwright test e2e/control-alignment.spec.ts --project=desktop-chromium` 2 passed ✓
  - 전체 e2e 스펙 14 passed (1 flaky timeout 제외, 구현과 무관)
- 남은 일: 컴포넌트 이관은 Task 4부터 시작합니다.

# 2026-09-18 공통 컨트롤 높이 토큰 도입

- `src/styles/_control-tokens.scss`에 sm 32 / md 40 / lg 48 높이 스케일과 패딩·반경·배지 높이 토큰을 정의했습니다.
- 1차 공통 UI가 쓰던 42px 입력과 38px 타입 토글을 md(40px)로, 탭을 sm(32px)으로 맞췄습니다.
- 검증: `e2e/control-alignment.spec.ts` 신규 테스트가 수정 전 42px로 실패하고 수정 후 통과했습니다. `npm run lint`, `npm run build`, 기존 Playwright 스펙도 통과했습니다.
- 남은 일: 기존 `.button`·`.form-input`·`.badge`는 아직 리터럴 값을 씁니다. Task 2에서 연결합니다.

# 2026-09-17 공통 모션 UI — 대시보드 강화 적용

- `motion` 기반 공통 UI 레이어를 추가했습니다. `Tabs`, `Badge`, `ToastProvider`, `AnimatedNumber`는 `src/components/ui`에 두고 Sass 토큰 및 `prefers-reduced-motion`을 공유합니다.
- 대시보드의 추가/수정 전환과 거래 유형(지출·수입·저축·투자)을 강한 파란 선택 배경과 레이아웃 모션이 있는 공통 탭으로 교체했습니다. 기존 도메인 상태·저장 로직은 바꾸지 않았습니다.
- 직접 입력 저장·삭제에는 비차단 완료 토스트를, 핵심 요약 금액에는 변화 시 숫자 진입 모션을 추가했습니다.
- React Strict Mode에서 토스트가 중복 생성되던 문제를 ref 기반 ID 발급으로 수정하고 회귀 테스트를 추가했습니다.
- 프로덕션 DB/데이터 변경 및 배포: 없음.
- 검증: `npm test`(49개 파일·201개), `npm run lint`, `npm run build` 통과. Playwright의 저장 완료 알림 시나리오는 데스크톱·모바일 2개 통과. 전체 데모 E2E는 기존 시나리오의 종료 대기 현상으로 이 작업에서는 완료 확인하지 못했으므로 다음 작업에서 별도 점검이 필요합니다.
- 시각 확인: 데모 모드에서 1280×900 및 390×844로 선택 탭·저장 완료 토스트가 잘 보이고, 모바일에서 4개 거래 유형 탭과 폼이 가로 넘침 없이 표시되는 것을 확인했습니다.

# 2026-09-17 공통 폼 컨트롤 강화

- 공통 `TextInput`·`Select`를 `src/components/ui/FormControl.tsx`에 추가했습니다. 네이티브 input/select의 접근성·동작은 유지하면서 공통 클래스, 입력값 강조, `aria-invalid` 오류 상태를 제공합니다.
- 직접 입력·적금·고정지출 대시보드 폼의 input/select를 새 공통 컨트롤로 교체했습니다.
- 기본·hover·focus·입력 완료·오류·비활성 상태를 Sass로 통일했습니다. 포커스는 파란 테두리와 4px 글로우로 명확하게 보이고, 컨트롤 높이는 42px으로 모바일 터치에 맞췄습니다.
- 테스트 주도 구현: FormControl 테스트를 먼저 추가해 공통 클래스, 값 변경, 오류, 입력값 강조를 확인했습니다. 구현 전에는 해당 클래스가 없어 실패했고 구현 후 통과했습니다.
- 검증: `npm test`(50개 파일·204개), `npm run lint`, `npm run build`, `git diff --check` 통과. 데모 모드에서 1280×900 및 390×844로 금액 인풋의 포커스·입력값 표시와 셀렉트 레이아웃을 확인했습니다.
- 프로덕션 DB/데이터 변경 및 배포: 없음.

# 2026-09-04 README 제품 소개 개편

- README를 기술 구현·수치 나열 중심 문서에서 제품 소개 중심 문서로 전면 개편했습니다.
- 핵심 가치, 주요 기능, 데모·데이터 분리·RLS 안내, 기술 구성, 로컬 실행과 데이터베이스 설정을 현재 코드 기준으로 정리했습니다.
- 검증: README의 로컬 이미지 경로 존재 여부와 주요 섹션·링크를 확인했고 `git diff --check`를 통과했습니다.

# 2026-09-04 적금 만기 월 납입 선택

- 적금 만기 처리 시 선택한 월의 납입을 `납입함` 또는 `납입 안 함`으로 고를 수 있는 모달을 추가했습니다.
- `납입 안 함`을 고르면 선택 월의 예정 납입과 이후 예정 납입을 취소하고, `납입함`은 선택 월 납입을 유지한 채 이후 납입만 취소합니다.
- 완료 상태는 저장된 적금 계정의 `status`를 기준으로 표시해, 만기 월에도 처리 전에는 선택 모달을 열 수 있습니다.
- 이미 완료된 저장형 적금에는 `만기 월 납입 수정` 버튼을 표시해, 메뉴를 찾지 않아도 같은 선택 모달을 다시 열 수 있습니다.
- 기존 거래 기반 적금도 만기 월이면 같은 `만기 월 납입 수정` 버튼을 표시하도록 보완했습니다.
- 회귀 테스트: 완료 상태 적금의 만기 월 납입 수정 가능 여부를 검증했습니다. 구현 전 실패, 구현 후 통과했습니다.
- 회귀 테스트: `src/app/_home/utils.test.ts`에 만기 월 납입 포함·제외 분기 테스트를 추가했습니다. 구현 전 두 분기가 실패했고, 구현 후 통과했습니다.
- 검증: 구현 전 대상 테스트가 실패하고 구현 후 통과했으며, `npm test`(44개 파일·190개 테스트), `npm run lint`, `npm run build`, `git diff --check`를 통과했습니다. 데모 모드에서 데스크톱(1280×900)·모바일(390×844)로 만기 처리 모달과 `납입 안 함` 선택 후 저축 50만 원 집계가 사라지는 흐름을 확인했습니다.

# 2026-09-03 로그인 세션 쿠키 회귀 수정

- 원인: `422429d`가 Supabase SSR 브라우저 클라이언트의 기본 쿠키 저장소를 `localStorage`/`sessionStorage` 전용 저장소로 덮어썼습니다. 그 결과 비밀번호 로그인 직후 `/app` 프록시가 세션 쿠키를 받지 못해 `/auth/login`으로 되돌렸습니다.
- 수정: `src/lib/supabase/client.ts`에서 해당 저장소 재정의를 제거해 Supabase SSR의 기본 쿠키 기반 세션 동기화를 복구했습니다.
- 회귀 테스트: `src/lib/supabase/client.test.ts`가 서버 보호 경로를 위한 기본 쿠키 저장소를 유지하는지 확인합니다. 수정 전 실패, 수정 후 `npm test -- src/lib/supabase/client.test.ts` 통과.
- 검증: `npm test -- src/lib/supabase/client.test.ts`, `npm run lint`, `npm run build` 통과. `git diff --check` 통과.

# 2026-08-26 사용자 카테고리 관리 — 현재 상태와 복구 원칙

- 작업 브랜치: `codex/custom-category-management`.
- 설계·계획 기준: `docs/superpowers/specs/2026-08-25-custom-category-management-design.md`, `docs/superpowers/plans/2026-08-25-custom-category-management.md`.
- `cc4065f`(다른 브랜치에 잘못 쌓였던 미완성 구현)를 병합했습니다. 병합 커밋은 `d007926`이며, 원본 `codex/bulk-transaction-delete`는 보존합니다.
- 병합 코드는 완료 기능이 아닙니다. API/migration·데모 v2·초안 훅·초안 CategoryManager·마이페이지 카드·홈 즐겨찾기 정렬/버튼이 있으나, 공유 규칙, 훅 계약/테스트, CRUD 검증/수정/삭제 확인, 접근성 모달, 홈 관리 모달 연동, 전체 검증은 미완성입니다.
- 검증: `npm run build` 통과. API·데모·홈 헬퍼 테스트는 통과했으나, 마이페이지 테스트는 훅 mock 누락으로 Supabase 초기화 오류가 발생합니다. 전체 테스트·시각 검증은 미완료입니다.
- 이후 원칙: 계획 Task 1부터 테스트·구현·검증·커밋 단위로 재검토하며, 미완성 코드를 완료로 보고하지 않습니다. 수정·삭제해도 기존 거래의 문자열 카테고리는 바꾸지 않습니다.
- 운영 DB에는 migration을 적용하지 않았습니다. 완료·검토 전 적용하지 않습니다.

# 2026-08-25 거래 다중 선택·일괄 삭제

- 상세내용 표에서 직접 입력한 지출·수입·저축·투자를 개별 또는 전체 선택해 한 번에 삭제할 수 있습니다.
- 정기 적금·고정지출 납입과 일시정지 항목은 선택할 수 없으며, 데모와 로그인 사용자 모두 기존 다중 삭제 API를 사용합니다.
- 코드 리뷰 후 표 전용 체크박스 라벨을 44×44px으로 보완해 모바일 터치 영역을 확보했습니다.
- 선택 건수·합계와 확인창을 추가했고, 모바일에서는 작업 바가 하단 내비게이션 위에 표시됩니다.
- 프로덕션 DB/데이터 변경: 없음.
- 검증: `npm test` 36 files, 146 tests 통과; `npm run lint` 통과; `npm run build` 통과.
- 브라우저 실측: Browser 연결이 작업공간 `helper_unknown_error`로 초기화되지 않아 1280px/390px 실제 렌더링 검증은 다음 작업에서 재시도해야 합니다.

# 2026-08-11 마이페이지 레이아웃 개선

- 데스크톱(1040px 초과)에서 카드를 2열로 배치했습니다. 왼쪽은 내 정보와 약관 동의 현황, 오른쪽은 비밀번호 변경입니다. DOM 순서를 내 정보 → 비밀번호 변경 → 약관 동의로 두어, 1열로 떨어질 때 모바일 순서가 자연스럽게 유지되도록 했습니다.
- 회원 탈퇴를 카드에서 빼고 화면 맨 아래 구분선 밑의 작은 텍스트 버튼으로 내렸습니다. 비밀번호 변경과 같은 시각적 무게를 갖는 것이 어색했습니다. 펼친 뒤의 확인 절차와 삭제 동작은 그대로입니다.
- 프로덕션 DB/데이터 변경: 없음.
- 검증:
  - `npm run lint`: 통과
  - `npm run test`: 통과 (34 files, 140 tests)
  - `npm run build`: 통과
  - 브라우저 실측은 하지 못했습니다. 데모 모드에서는 마이페이지 카드가 렌더되지 않고, 실제 로그인 계정이 필요한데 이 환경에는 그런 계정/자격 증명을 안전하게 쓸 방법이 없었습니다(자격 증명 입력은 정책상 금지). 1280px/1040px/375px 레이아웃과 탈퇴 토글의 실제 동작은 다음 작업자가 실 계정으로 확인해야 합니다.

# 2026-08-10 마이페이지

- `/app/mypage`를 추가하고 사이드 메뉴에 연결했습니다. 내 정보(이름 수정), 비밀번호 변경, 약관 동의 현황, 회원 탈퇴 네 카드로 구성했습니다.
- `expenses.user_id`에 `on delete cascade` 외래키를 추가하는 마이그레이션을 넣었습니다. 제약이 없어 계정을 삭제해도 가계부 기록이 주인 없이 남는 상태였습니다.
- 계정 삭제는 `POST /api/account/delete`에서 처리하며, 삭제 대상은 서버가 세션에서 확인한 사용자로 한정합니다. 요청 본문은 읽지 않습니다.
- 비밀번호 변경과 탈퇴 모두 `signInWithPassword` 재인증을 거칩니다. Supabase에 현재 비밀번호만 검증하는 API가 없기 때문입니다.
- 이메일 변경은 넣지 않았습니다. 가입 이메일 인증이 꺼져 있어 오타 시 재설정 경로까지 잃습니다.
- 프로덕션 DB/데이터 변경: `expenses` 외래키 추가 마이그레이션이 있습니다. **코드보다 먼저 적용해야 합니다.**
- 검증:
  - `npm run lint`: 통과
  - `npm run test`: 통과 (34 files, 136 tests)
  - `npm run build`: 통과, `/app/mypage` 라우트 확인
  - 데스크톱 1280px, 모바일 375px 확인 완료 (임시로 데모 게이트를 우회해 카드 네 개와 회원 탈퇴 카드의 접힘/펼침 상태를 모두 확인한 뒤 원복)
- 남은 작업: 마이그레이션을 운영 DB에 적용해야 합니다. 이 환경에는 Docker와 psql이 없어 로컬 실행 검증을 하지 못했습니다.

# 2026-08-06 비밀번호 재설정

- `/auth/forgot-password`, `/auth/reset-password` 두 화면을 추가하고 로그인 화면에서 연결했습니다.
- `src/lib/auth/password.ts`로 비밀번호 규칙(8자 이상, 영문·숫자 포함, 72바이트 이하)을 분리해 회원가입과 재설정이 공유합니다.
- 회원가입 화면의 `alert` 검증을 인라인 오류로 교체했습니다. 오류 문구는 어느 필드가 문제인지 구체적으로 짚어줍니다.
- `/auth/reset-password`는 링크가 해시, `?code=`, 또는 이미 Supabase SDK가 소비한 세션 등 여러 형태로 도착할 수 있어, 링크 유효성을 오직 사후 `getSession()` 확인 결과로만 판단합니다(교환/소비 호출 자체의 성공 여부로는 판단하지 않음).
- 비밀번호 변경 성공 후 `signOut({ scope: "others" })`로 다른 기기 세션을 끊습니다. 이 세션 해제가 실패해도 사용자에게는 비밀번호 변경이 성공했다고 안내하며, 다른 기기는 여전히 로그인 상태일 수 있다는 안내를 덧붙입니다.
- 로그인 화면의 "비밀번호 찾기" 자리를 `/auth/forgot-password` 링크로 채우고, 이메일 필드 아래에 "가입하신 이메일이 아이디입니다." 안내를 추가했습니다.
- 아이디 찾기는 만들지 않았습니다. 근거는 `docs/superpowers/specs/2026-08-06-password-reset-design.md`에 기록했습니다.
- 프로덕션 DB/데이터 변경: 없음.
- 남은 작업(수동):
  - Supabase 대시보드 Auth 비밀번호 정책을 최소 8자, 영문+숫자 필수로 맞춰야 화면과 서버 규칙이 일치합니다.
  - Supabase 대시보드 Authentication > URL Configuration의 Redirect URLs에 `/auth/reset-password`가 허용되어 있는지 확인해야 합니다.
- 검증:
  - `npm run lint`: 통과
  - `npm run test`: 통과
  - `npm run build`: 통과
  - 데스크톱 1280px, 모바일 375px 확인 완료

# 2026-07-14 main merge verification

- Added `.worktrees/**` exclusions to ESLint and Vitest so the root checkout does not recursively lint or collect tests from an active isolated worktree.
- Production DB/data changes: none.
- Verification on merged `main`:
  - `npm audit --audit-level=high`: passed; 4 moderate and 1 low findings remain.
  - `npm run lint`: passed.
  - `npm run test`: 12 tests passed.
  - `npm run build`: passed.
  - `npm run test:e2e`: 6 tests passed across desktop and mobile Chromium.
  - `git diff --check`: passed.
- Note: existing intro image aspect-ratio warnings remain visible in browser logs and are outside this stabilization slice.

# 2026-07-14 security and test baseline - release gate

- Next.js: `16.2.10`.
- Vitest excludes `e2e/**`, leaving Playwright as the sole runner for browser specifications.
- Production DB/data changes: none.
- Product behavior changes: none intended.
- Verification:
  - `npm audit --audit-level=high`: passed; 4 moderate and 1 low findings remain.
  - `npm run lint`: passed.
  - `npm run test`: 12 tests passed.
  - `npm run build`: passed.
  - `npm run test:e2e`: 6 tests passed across desktop and mobile Chromium.
  - `git diff --check`: passed.
- Note: local worktree lockfile and existing intro image aspect-ratio warnings remain non-blocking follow-up items.
- Deployment: not executed in this implementation slice.

# 2026-07-14 browser regression baseline

- Added Playwright desktop/mobile Chromium coverage for the public landing page, unauthenticated app redirect, and demo entry.
- Production DB/data changes: none; the browser suite uses local demo storage only.
- Verification:
  - `npm run test:e2e`: 6 tests passed.
  - `npm run lint`: passed.
  - `npm run build`: passed.
- Note: Next.js reports the expected local worktree lockfile warning; existing intro image aspect-ratio warnings appeared in browser logs.
- Remaining: final release gate and handoff.

# 2026-07-14 Proxy regression contract

- Added matcher coverage for protected `/app` paths and public auth/API paths.
- Added access coverage for unauthenticated redirect, authenticated access, and demo-cookie access.
- Used the installed Next.js `unstable_doesMiddlewareMatch` testing adapter export; Proxy implementation remains unchanged.
- Production DB/data changes: none.
- Verification:
  - `npm run test -- src/proxy.test.ts`: 4 tests passed.
  - `npm run test`: 12 tests passed.
  - `npm run lint`: passed.
  - `npm run build`: passed.
- Remaining: browser smoke coverage.

# 2026-07-14 test baseline catch-up

- Vitest harness and finance-summary/stock-normalization characterization were added in the preceding commits.
- Production DB/data changes: none.
- Verification:
  - date formatting: 2 tests passed.
  - finance summary and stock normalization: 6 tests passed.
  - all current unit tests: 12 tests passed.
# 2026-07-14 Next.js security patch

- Updated Next.js from `16.2.4` to `16.2.10` with a targeted install.
- React and React DOM remain `19.2.4`.
- Production DB/data changes: none.
- Verification:
  - `npm audit --audit-level=high`: passed; remaining audit findings are 4 moderate and 1 low.
  - `npm run lint`: passed.
  - `npm run build`: passed.
- Note: the remaining PostCSS remediation proposes a breaking downgrade to Next.js `9.3.3` when forced, so it is intentionally excluded from this patch-only release.
- Remaining: Vitest and Playwright regression baseline.

# 2026-07-14 security and test baseline - pre-change

- Scope: Next.js patch update and regression-test foundation only.
- Production DB/data changes: none.
- Baseline:
  - Node: `v24.12.0`
  - npm: `11.6.2`
  - Next.js: `16.2.4`
  - `npm audit --audit-level=high`: 1 high, 3 moderate, 1 low; high finding is Next.js.
  - `npm run lint`: passed.
  - `npm run build`: passed after copying the ignored local `.env.local` into the isolated worktree.
- Note: build warns that the parent checkout's `package-lock.json` is also visible from the worktree. This is a local worktree warning only; no `next.config.ts` change is included in this release.
- Remaining: targeted Next.js update and automated regression coverage.
# 2026-07-14 security and test baseline implementation plan

- User approved `docs/superpowers/specs/2026-07-14-production-stabilization-design.md`.
- Added `docs/superpowers/plans/2026-07-14-security-test-baseline.md` for the first independently releasable slice.
- Plan scope:
  - targeted Next.js `16.2.10` patch without `npm audit fix`;
  - Vitest regression harness and finance-summary/stock-normalization characterization;
  - Next.js Proxy matcher and access tests;
  - desktop/mobile Playwright smoke tests for public, unauthenticated, and demo flows;
  - a final audit, lint, test, build, E2E, and diff release gate.
- Production DB/data changes: none in this first implementation plan.
- Production deployment: separate verified checkpoint after the A+B implementation passes.
- Verification:
  - Next.js 16 local upgrade, Proxy, Vitest, and Playwright guides reviewed;
  - placeholder and type-consistency self-review completed;
  - `git diff --check`: passed.
- Remaining: commit the plan, request the model change, and execute only after user confirmation.

# Money Book Handoff

## 2026-07-20 최근 직접입력 카테고리 폼 연결

- 직접입력 내역 저장 뒤 지출·수입·저축·투자 유형별 최근 카테고리를 저장·갱신하고, 추가·수정 폼에서 최근 5개를 다시 선택할 수 있게 했습니다.
- 추천 클릭은 직접입력 텍스트만 채우며 기존 내역을 바꾸지 않습니다. 추천 삭제는 해당 추천만 저장소·목록에서 제거합니다.
- 후속 검토 수정: 데모 카테고리의 저장·삭제는 React 상태 업데이터 밖에서 저장소 쓰기를 먼저 수행한 뒤 상태를 갱신하므로, 쓰기 실패 시 해당 한국어 안내가 확실히 표시됩니다.
- 재검토 수정: 데모 내역 생성·수정도 저장소 기록을 상태 업데이터 밖에서 먼저 완료하므로, 내역 저장 실패가 최근 카테고리 저장보다 앞서 같은 저장 오류 처리로 전달됩니다.
- 검증: 삭제 헬퍼 RED 확인 후 GREEN, `npm run lint`, `npm run test`(13 files, 30 tests), `npm run build` 통과.
- 남은 일: Task 4에서 추천 칩의 반응형 시각 다듬기 및 데스크톱·모바일 브라우저 상호작용 검증.

## README 포트폴리오 정리 (2026-06-30)

- README를 문제→해결 구조로 재작성.
- 배포 링크(`https://monibuk.com/`), 프로젝트 목적, 결과 수치, 트러블슈팅 기록을 추가.
- 기술 스택 단순 나열을 제거하고 Next.js, React, Supabase, Chart.js, 외부 API를 어떻게 활용했는지 서술형으로 변경.
- 결과 수치는 코드에서 확인한 값 기준으로 작성:
  - 사용자 화면 11개
  - 서버 API 2개
  - Supabase 마이그레이션 7개
  - 종목 검색 최대 12개
  - 종목 마스터 12시간 캐시
  - 종가 6시간 캐시
  - 요청당 20개 종목, 5개 동시 조회, 사용자당 분당 30개 배치 요청 제한
- 검증: `npm run lint` 통과, `npm run build` 통과.
- 남은 일: README의 성과 수치에 실제 사용자/성능 지표가 생기면 교체 가능.
## 다크모드 (2026-06-24)

- 설계 문서: `docs/superpowers/specs/2026-06-24-dark-mode-design.md`
- 인트로(`/`, `/intro`) 제외 앱 전체 다크모드. 기본 라이트, `localStorage["mb-theme"]` 저장.
- 토글 버튼: `SideMenu`의 nav 리스트 문의하기 아래 (데스크톱/모바일 둘 다).
- 구현:
  - `src/app/color_tokens.scss`: `[data-theme="dark"]` 블록 추가 (핵심 토큰 손튜닝).
  - `src/components/common/ThemeProvider.tsx` (신규): context/토글/저장, 인트로 강제 light.
  - `src/app/layout.tsx`: `<head>` FOUC 방지 인라인 스크립트.
  - `src/app/providers.tsx`: ThemeProvider로 감쌈.
  - `src/components/common/SideMenu.tsx`: 토글 `<li>` 추가, `dark_mode`/`light_mode` 아이콘.
  - `src/components/common/AppIcon.tsx`: 두 아이콘 path 추가.
  - `src/components/common/side-menu.scss`: 모바일 하단 네비/헤더 글래스 다크 보정.
- 버그 수정: `.button--primary`가 다크에서 흰배경+흰글씨로 사라지던 문제 →
  `_button.scss`에 `[data-theme="dark"] .button--primary` 브랜드 블루 오버라이드.
- 하드코딩 색 전면 토큰화 (다크에서 안 바뀌던 레거시 컴포넌트):
  `_field.scss`, `_input.scss`, `expense-form.scss`, `expense-list.scss`,
  `calendar-view.scss`, `expense-pie-chart.scss`, `footer.scss`, `auth.scss`.
  (캘린더 선택일은 `var(--primary)`+흰 글씨로 통일)
- 검증: `npm run lint` 통과, `npm run build` 통과.
- 남은 일: 실기기/브라우저에서 라이트·다크 색감 미세조정 (팔레트는 손튜닝값이라 함께 확인 권장).

## Current Goal

Refine the monthly analysis page into a clearer "summary -> comparison ->
detail" flow. The current direction removes the Sankey chart and replaces it
with a simpler monthly cash-flow summary.

## Decisions Made

- Use a real data based SVG chart.
- Do not use Lottie as the main chart renderer.
- Do not add `d3-sankey` for the first implementation.
- Classify fixed expenses by current data source:
  - `fixed_expense_payment`
  - `legacy_fixed_expense`
- Treat other `expense` entries as variable expenses.
- Keep `saving` and `investment` as separate allocation groups.
- Use a mobile-specific compact chart instead of horizontal scrolling.

## Work Completed

- Reviewed project structure.
- Confirmed this is a Next.js 16 / React 19 app.
- Confirmed relevant files:
  - `src/app/app/analysis/page.tsx`
  - `src/app/analysis/analysis.scss`
  - `src/components/chart/MonthlyFlowChart.tsx`
  - `src/lib/api/moneyBookEntries.ts`
  - `src/lib/demo.ts`
- Confirmed existing chart stack:
  - Chart.js
  - react-chartjs-2
  - `@lottiefiles/dotlottie-react`
- Wrote the feature design spec:
  - `docs/superpowers/specs/2026-06-16-monthly-sankey-flow-design.md`
- Wrote the implementation plan:
  - `docs/superpowers/plans/2026-06-16-monthly-sankey-flow.md`

## Next Work

1. Execute the implementation plan task by task.
2. Read relevant Next.js docs before code changes, per `AGENTS.md`.
3. Implement the pure Sankey data builder.
4. Implement `MonthlySankeyFlowChart.tsx`.
5. Insert the chart into the monthly analysis page.
6. Add SCSS for desktop and mobile chart layouts.
7. Run lint and build.
8. Verify demo mode on desktop and mobile widths.

## 2026-06-16 Update

- Added the implementation plan for monthly Sankey flow.
- Next step is choosing an execution mode and then implementing task by task.

## 2026-06-16 Implementation Update

- User chose to continue in the main working tree instead of a worktree.
- Updated `AGENTS.md` with Money Book-specific project rules.
- Added pure Sankey data transformation:
  - `src/components/chart/monthlySankeyFlow.ts`
- Added real-data SVG chart component:
  - `src/components/chart/MonthlySankeyFlowChart.tsx`
- Added the new chart card to 월별 분석:
  - `src/app/app/analysis/page.tsx`
- Added desktop and mobile compact styles:
  - `src/app/analysis/analysis.scss`
- Verified:
  - `npm run lint` passes
  - `npm run build` passes
  - Browser check on `http://localhost:3001/app/analysis`
  - Desktop uses the full Sankey chart
  - Mobile uses the compact Sankey chart
  - Month select changes the Sankey data
- Known note:
  - Browser console still shows the pre-existing Next image aspect-ratio warning
    for the logo asset. It is unrelated to the Sankey work.
- Local dev server was started on port `3001` for review.

## 2026-06-16 Size Tuning Update

- Kept the mobile compact Sankey because the user was satisfied with it.
- Reduced the chart's visual weight:
  - smaller desktop and mobile SVG heights
  - thinner node bars
  - lower maximum ribbon width
  - smaller summary chips and chart labels
- Verified:
  - `npm run lint` passes
  - `npm run build` passes

## 2026-06-16 Node Shape Update

- Adjusted Sankey nodes to read closer to the reference:
  - thinner node bars
  - longer node height range
  - kept the overall chart/card size from the previous size tuning
- Verified:
  - `npm run lint` passes
  - `npm run build` passes

## 2026-06-16 Ribbon Shape Update

- Changed Sankey links from thick stroked curves to filled ribbon paths.
- Stacked link attachment points along each node so ribbons connect to the
  vertical bars more like the reference image.
- Removed ribbon stroke outlines while keeping node bars crisp.
- Verified:
  - `npm run lint` passes
  - `npm run build` passes
  - browser render check confirms ribbon paths are closed filled areas and
    link stroke is `none`

## 2026-06-16 Overflow Fix

- Fixed oversized node bars overflowing outside the chart area.
- Root cause: per-node min/max heights could exceed the available SVG height
  when a column had many nodes.
- Changed node layout to fit each column's total node height inside the SVG
  before placing nodes.
- Verified:
  - `npm run lint` passes
  - `npm run build` passes
  - browser render check confirms desktop node bars are inside the SVG bounds

## 2026-06-16 Reference Scale Update

- Reduced the gap between the current chart and the reference infographic.
- Root cause: desktop SVG scaled up to the full card width, making labels, nodes,
  and ribbons much larger than the copied reference.
- Changed desktop SVG to render as a centered fixed-width infographic with
  `max-width: 920px`.
- Reduced desktop label and amount text sizes.
- Reduced maximum ribbon width slightly.
- Verified:
  - `npm run lint` passes
  - `npm run build` passes
  - browser render check confirms the SVG renders at `920px` inside a wider card
    and node bars remain inside bounds

## 2026-06-16 Scope Correction

- User clarified that the concern was the node bars, not the overall chart
  scale, labels, or ribbon size.
- Reverted the broad reference-scale changes:
  - desktop SVG no longer has a fixed `920px` cap
  - desktop/mobile label sizes restored
  - ribbon maximum width restored
  - label offsets restored
- Kept node-focused fixes:
  - thin vertical node bars
  - column-fit layout so nodes do not overflow
  - filled ribbon paths that attach to nodes
- Verified:
  - `npm run lint` passes
  - `npm run build` passes

## 2026-06-16 Analysis IA Update

- Applied the attached critique's 1st-pass information architecture changes.
- Removed the Sankey chart from 월별 분석.
- Deleted the untracked Sankey implementation files:
  - `src/components/chart/MonthlySankeyFlowChart.tsx`
  - `src/components/chart/monthlySankeyFlow.ts`
- Added a simpler selected-month cash-flow summary:
  - income
  - expense
  - savings/investment
  - remaining money
  - stacked ratio bar for expense / savings-investment / remaining
- Reworked top overview cards:
  - selected-month remaining money
  - selected-month expense
  - savings/investment
  - top expense category
- Moved category analysis above the 12-month summary grid.
- Simplified 12-month cards around "remaining money" plus income, expense, and
  savings/investment.
- Verified:
  - `npm run lint` passes without warnings
  - `npm run build` passes
  - browser render check confirms no `.monthly-sankey` element remains and the
    new flow summary and ratio bar render
- Known note:
  - The existing logo image aspect-ratio warning still appears in browser logs
    and is unrelated to this monthly analysis change.

## 2026-06-16 Actual vs Scheduled Monthly Analysis Update

- Applied the attached design for separating actual money from scheduled future
  cash flow.
- Changed monthly analysis calculations so recurring `scheduled` fixed expenses
  and savings payments no longer reduce actual remaining money.
- Actual monthly totals now use:
  - entries dated through today
  - recurring payment entries only when `status === "paid"`
- Future month cards now use scheduled copy:
  - `예정 N건`
  - `예상 흐름`
  - `예정 수입`
  - `예정 지출`
  - `예정 저축/투자`
- Future month cards get a lower-contrast scheduled style.
- Current/past month cards keep actual `남은 돈`, with scheduled outflow shown
  separately when present.
- Monthly bar chart now hides future month values by zeroing future bars, so it
  reads as actual data through the current month.
- Verified:
  - `npm run lint` passes
  - `npm run build` passes
  - Browser check through demo mode on `http://localhost:3001/app/analysis`
    confirms 12 month cards render, future cards are scheduled, and the chart
    meta says it compares actual values through the current month.

## 2026-06-16 Category Empty State Update

- Reworked the 월별 분석 category empty state.
- When the selected month has no expense categories, the section now renders one
  intentional empty-state panel instead of separate empty messages in the chart
  and list columns.
- Added responsive styling for desktop and mobile widths.
- Verified:
  - `npm run lint` passes
  - `npm run build` passes
  - Browser check on `http://localhost:3001/app/analysis`
  - Desktop 7월 empty category state renders as a single panel and removes the
    chart/list layout
  - Mobile 390px empty category state stacks vertically and text fits inside
    the panel
- Known note:
  - Browser console still shows the pre-existing Next image aspect-ratio
    warning for the logo asset. It is unrelated to this empty-state change.

## 2026-06-16 AGENTS Localization Update

- Updated `AGENTS.md` with Korean translations alongside the existing English
  project rules.
- Added token-saving rules for scoped file reads, concise progress updates, and
  summarized verification output.
- Verified:
  - `git diff --check` reports no whitespace errors

## 2026-06-16 Dashboard/Analysis Renewal Spec

- User approved starting with a local design document before implementation.
- Wrote the scoped renewal design:
  - `docs/superpowers/specs/2026-06-16-dashboard-analysis-renewal-design.md`
- Scope:
  - common currency/status terminology
  - dashboard current remaining and scheduled expected balance
  - dashboard remaining scheduled/outdated card
  - monthly analysis yearly cumulative summary
  - stronger month states
- Explicitly excluded investment management changes for this pass.
- Next step:
  - review/approve the spec, then write the implementation plan and execute it
    step by step.

## 2026-06-16 Dashboard/Analysis Renewal Plan

- Wrote the implementation plan:
  - `docs/superpowers/plans/2026-06-16-dashboard-analysis-renewal.md`
- Plan sequence:
  - shared won formatter
  - dashboard summary calculation extraction
  - dashboard summary and schedule cards
  - monthly analysis yearly cumulative summary
  - monthly state labels
  - lint/build/browser verification
- Next step:
  - choose execution mode and implement task by task.

## 2026-06-16 Dashboard/Analysis Renewal Implementation

- Created feature branch:
  - `codex/dashboard-analysis-renewal`
- Implemented common won formatting for renewed dashboard/analysis areas.
- Extracted dashboard monthly summary and schedule calculations:
  - `src/app/_home/dashboardSummary.ts`
- Added dashboard summary components:
  - `src/app/_home/DashboardSummaryCards.tsx`
  - `src/app/_home/DashboardScheduleCard.tsx`
- Dashboard now shows:
  - `현재 남은 돈`
  - `예정 반영 후 예상 잔액`
  - `이번 달 남은 예정`
- Monthly analysis now shows:
  - yearly actual cumulative summary
  - month state labels for `기록 없음`, `완료`, `진행 중`, `예정`
- Investment management was intentionally left unchanged.
- Verified:
  - `npm run lint` passes
  - `npm run build` passes
  - browser check on `http://localhost:3001/app`
  - browser check on `http://localhost:3001/app/analysis`
  - desktop and 390px mobile widths for the renewed dashboard/analysis areas
- Known note:
  - Mobile overflow detection still sees the offscreen side menu/drawer, which
    appears to be existing layout behavior and not caused by the renewed cards.

## 2026-06-16 Dashboard/Analysis Design Polish & Bug Fixes

- Applied consistent grid style to renewed cards:
  - `예정 반영 후 예상 잔액` grid: stacked label/value cells with 1px dividers
    via `gap: 1px + background: outline` trick, `surface-lowest` cell background
  - `이번 달 남은 예정` list: bordered container, row dividers, status-based row
    backgrounds (overdue = red-lower, paid/skipped = reduced opacity)
  - Monthly analysis yearly summary grid: same grid style applied
  - Mobile: grid items switch to horizontal label↔value layout in 1-column view
- Fixed memo metadata leak in `DashboardScheduleCard`:
  - `[[recurring-paused]]` and `[[savings:...]]` markers were rendered as item
    labels; fixed by applying `getVisibleMemo` in `dashboardSummary.ts`
- Fixed fixed-expense actual/scheduled classification bug:
  - Root cause: the actual-vs-scheduled renewal applied `status === "paid"` check
    to both `savings_payment` and `fixed_expense_payment` entries, but
    `fixed_expense_payment` entries have no payment-completion flow and are always
    `status: "scheduled"` in the DB
  - Result: all past fixed expense payments were treated as "scheduled", causing
    "완료되지 않은 예정 XXX원 별도" to appear on every past month analysis card
    and excluding fixed expenses from dashboard "현재 남은 돈" entirely
  - Fix in `analysis/page.tsx`: replaced `isRecurringPaymentEntry` (savings +
    fixed) with `isSavingsPaymentEntry` (savings only); fixed expense payments
    use date-based actual/scheduled classification
  - Fix in `HomeClient.tsx`: `storedFixedExpenseItems` status mapped as
    `payment_date <= todayKey ? "paid" : "scheduled"` instead of raw DB status
- Verified:
  - `npm run lint` passes
  - `npm run build` passes
- Merged `codex/dashboard-analysis-renewal` into `main`; branch deleted

## Notes For Future Work Sessions

- Update this file after each meaningful work step.
- Keep entries short:
  - what changed
  - what was verified
  - what remains
- Do not remove previous context unless it is clearly obsolete.
- Follow `AGENTS.md`: read relevant Next.js docs in `node_modules/next/dist/docs/`
  before writing Next.js code.
# 2026-06-18 QA follow-up fixes

- Investigated QA items reported from demo mode for production-shared code paths.
- Root causes found:
  - Dashboard/common calendar grid used fixed day counts, so 6-week months could be clipped.
  - Dashboard recurring forms nested checkbox labels inside field labels, producing invalid HTML and a likely hydration warning source.
  - Shared modal did not lock body scroll or compensate scrollbar width, causing background layout shifts.
  - Investment stock autocomplete allowed free typing after a stock was selected.
  - Investment holding account badges had tight vertical padding inside table rows.
- Changed:
  - Added shared dynamic month calendar day generation in `src/utils/calendar.ts`.
  - Reused it in dashboard and `CalendarView`.
  - Removed nested field labels around dashboard checkbox groups.
  - Locked/restored body overflow and scrollbar padding in `Modal`.
  - Made selected investment stock search read-only with a clear button.
  - Loosened investment holdings badge padding.
  - Clarified dashboard edit target copy as current-month direct-entry records.
- Verification:
  - `npm run lint`: passed.
  - `npm run build`: passed.
  - Browser QA on `http://localhost:3001`:
    - No hydration/runtime errors observed on `/`, `/app`, or `/app/invest`.
    - Existing unrelated Next image warnings remain for the logo dimensions/LCP.
    - Dashboard August 2026 calendar renders 42 cells and includes August 31.
    - Modal open locks body overflow and applies 15px scrollbar compensation, then restores both on close.
    - Dashboard form DOM has 0 nested labels and explicit labels for fields whose wrappers were changed.
    - Investment stock search becomes read-only after selecting `삼성전자 (005930)` and shows a clear button.
  - Screenshot capture through the in-app browser timed out at the CDP screenshot step; DOM/state checks were used instead.

# 2026-06-18 intro renewal pass 1

- Implemented the first-pass intro renewal from the reviewed design direction.
- Changed:
  - Replaced generic hero copy with the approved value proposition:
    `수입, 지출, 저축, 투자까지 한눈에 정리하는 나만의 가계부`.
  - Added a secondary hero anchor CTA to jump to 주요 기능.
  - Reworked the concerns section with sharper user problem copy.
  - Added a 3-card core value section:
    - 월별 흐름 파악
    - 반복 예정 관리
    - 자산 흐름 정리
  - Replaced the old 5-card feature list with a compressed product-showcase section:
    - 기록
    - 예정
    - 분석
  - Strengthened free/mobile copy and badges.
  - Changed the final CTA from a fixed bottom banner into a regular page-ending CTA.
  - Updated public header CTA copy from `로그인` to `무료로 시작하기`.
- Files changed:
  - `src/app/_intro/IntroPage.tsx`
  - `src/app/intro/intro.scss`
  - `src/components/common/PublicCta.tsx`
- Verification:
  - `npm run lint`: passed.
  - `npm run build`: passed.
  - Browser QA on `http://localhost:3001/`:
    - Desktop DOM check found the renewed hero, concerns, value, feature showcase, free/mobile, and final CTA sections.
    - `주요 기능 보기` anchor moves to `#intro-features`.
    - Mobile 390px check found no horizontal overflow, 4 concern cards, 3 value cards, and 3 feature cards.
    - Mobile screenshot verified the hero copy, CTA stack, and mockup image fit the first viewport.
    - Existing unrelated Next image warnings remain for logo dimensions/LCP.

# 2026-06-18 intro renewal pass 2

- Polished the approved first-pass intro renewal without changing the section order.
- Changed:
  - Added code-native monthly summary cards over the feature showcase screenshot:
    - 이번 달 남은 돈
    - 예정 반영 후
    - 투자 원금
  - Kept the summary cards as a desktop overlay and stacked them under the
    screenshot on mobile.
  - Updated the public header logo image for Next 16 image behavior with
    ratio-preserving style and responsive CSS-variable height.
  - Set both reused intro screenshot images to eager loading so the duplicated
    LCP image no longer produces a dev console warning.
- Files changed:
  - `src/app/_intro/IntroPage.tsx`
  - `src/app/intro/intro.scss`
  - `src/components/common/Header.tsx`
  - `src/components/common/header.scss`
- Verification:
  - `npm run lint`: passed.
  - `npm run build`: passed.
  - Browser plugin desktop DOM check on `http://localhost:3001/`:
    - logo renders at 178x40 with no Next warning portal
    - feature summary cards render as an overlay
    - no horizontal overflow
  - Chrome checks at `1280x900` and `390x1000`:
    - no hydration, image aspect-ratio, or LCP warnings in console
    - no horizontal overflow
    - mobile feature summary cards render as stacked static cards

# 2026-06-18 intro footer polish

- Reworked `.intro-banner` from a standalone primary-color CTA band into a
  quieter footer-style closing section.
- Changed the footer background to the existing low surface color with a subtle
  top border so it matches the intro page rhythm.
- Changed the footer CTA to the existing primary button style for a clearer
  final action.
- Verified:
  - `npm run lint`: passed.
  - `npm run build`: passed.
  - Chrome checks at `1280x900` and `390x900` show no horizontal overflow or
    console warnings.

# 2026-06-18 intro footer Lottie

- User approved trying `diffusionstudio/lottie` in the intro footer.
- Installed the `diffusionstudio/lottie` text-to-lottie skill into:
  - `C:\Users\박현규\.codex\skills\text-to-lottie`
- Created a small footer animation:
  - cards represent money flow being organized
  - moving dot connects the flow
  - final blue check confirms completion
- Added app asset:
  - `public/animations/intro-footer-flow.json`
- Added app renderer:
  - `src/app/_intro/IntroFooterLottie.tsx`
- Inserted the animation into `.intro-banner` between the copy and CTA.
- Added local dotLottie WASM asset to avoid CDN runtime failures:
  - `public/dotlottie-player.wasm`
- Set the WASM URL globally in `src/app/providers.tsx`, which also stabilizes
  existing `DotLottieReact` usages.
- Verified:
  - Lottie JSON parses successfully with Node.
  - Official diffusionstudio player at `http://127.0.0.1:3030/money-book-footer/scene-1`
    renders frames 0, 48, and 95 with no player warnings.
  - App footer renders the Lottie canvas on desktop and mobile.
  - Chrome checks show no dotLottie WASM/CDN failures after local WASM setup.
  - `npm run lint`: passed.
  - `npm run build`: passed.
- Note:
  - Codex may need a restart before the newly installed `text-to-lottie` skill
    appears in the automatic skill list, but it was read directly for this work.

# 2026-06-29 intro design HTML transfer

- Started the screen-by-screen transfer from the provided design HTML.
- Scope for this pass is intro/landing only.
- Changed:
  - Copied only design SVG assets into `src/assets/img/renewal`.
  - Did not copy `support.js` or `image-slot.js` into the app runtime.
  - Replaced the intro page structure with the design HTML section order:
    header, hero, problem cards, solution cards, feature section, two access cards, final CTA, footer.
  - Converted repeated design markup into React arrays and `map` rendering.
  - Added `IntroCta` for signup/app/demo actions while keeping the page body server-rendered.
  - Replaced the old public intro header with the new in-page header to avoid duplicate chrome.
  - Rewrote `intro.scss` with transferred spacing, typography, radius, button, card, grid, shadow, and color values from the design HTML.
  - Used `머니북가계부` for the visible service name and checked the touched intro code/assets for banned source-brand traces.
- Verification so far:
  - `npm run lint`: passed.
- Remaining:
  - Run `npm run build`.
  - Verify desktop and mobile renderings.

# 2026-06-29 intro design HTML transfer verification

- Completed verification for the intro-only design HTML transfer.
- Verification:
  - `npm run lint`: passed.
  - `npm run build`: passed.
  - Chrome headless screenshots captured:
    - `C:\tmp\money-book-intro-desktop.png` at 1280x900.
    - `C:\tmp\money-book-intro-mobile.png` at 390x1000.
  - CDP layout checks at 1280x900 and 390x1000:
    - Section order is header, hero, concerns, values, features, access, final CTA, footer.
    - Rendered card counts match the design transfer: 4 concern cards, 3 value cards, 3 feature items, 2 access cards.
    - Visible brand is `머니북가계부`.
    - Hero title is `수입, 지출, 저축, 투자까지 한눈에 정리해요` with design line breaks.
    - CTA buttons render at 56px height on desktop and mobile.
    - No horizontal overflow on desktop or mobile.
    - Final CTA background resolves to `rgb(49, 130, 246)` from the design brand color.
- Note:
  - The in-app browser and image viewer tools failed with the current sandbox helper error, so visual QA used Chrome headless screenshots plus CDP layout metrics.
- Remaining:
  - None for the intro-only implementation pass.

# 2026-06-29 intro fixed header polish

- Adjusted the transferred intro header per follow-up feedback.
- Changed:
  - Made `.intro-header` fixed at the top with translucent chrome, blur, and bottom border.
  - Added `.intro-page` top padding to match the fixed header height.
  - Standardized the header `로그인` and `시작하기` buttons to the same 40px height on desktop and mobile.
- Verification:
  - `npm run lint`: passed.
  - `npm run build`: passed.
  - Chrome headless CDP checks at 1280x900 and 390x1000:
    - header `position` is `fixed`.
    - header top remains `0` after scrolling.
    - header height is `77px` and page padding-top is `77px`.
    - `로그인` button height is `40px`.
    - `시작하기` button height is `40px`.
    - no horizontal overflow.

# 2026-06-29 auth design HTML transfer

- Transferred the provided design HTML structure to `/auth/login` and `/auth/signup`.
- Changed:
  - Copied only the auth illustration SVG assets into `src/assets/img/renewal`:
    - `safe.svg`
    - `rocket.svg`
  - Did not copy `support.js` or `image-slot.js` into the app runtime.
  - Rebuilt login as the design's two-panel layout while preserving Supabase login, remember-login, demo mode, and redirect logic.
  - Rebuilt signup as the design's two-panel layout while preserving Supabase signup, callback URL, validation, and redirect logic.
  - Rewrote `auth.scss` with transferred values for panel width, form width, gradient side panel, brand marks, typography, input heights, button heights, radii, colors, and mobile collapse.
  - Kept minimal legacy auth styles for callback/status surfaces that still use `signup-stage`, `signup-wrap`, and `signup-card`.
  - Used `머니북가계부` for visible service naming and checked the touched auth code/assets for banned source-brand traces.
- Verification:
  - banned source-brand search in touched auth files/assets: no matches.
  - `npm run lint`: passed.
  - `npm run build`: passed.
  - Chrome headless CDP checks at 1280x900 and 390x1000:
    - `/auth/login`: title `로그인`, brand `머니북가계부`, desktop side panel visible, mobile side panel hidden.
    - `/auth/signup`: title `회원가입`, brand `머니북가계부`, desktop side panel visible, mobile side panel hidden.
    - desktop panel width: 480px; form width: 380px.
    - login inputs: 52px; login/demo buttons: 56px.
    - signup inputs: 50px; signup button: 56px.
    - no horizontal overflow on desktop or mobile.

# 2026-06-29 auth project2 design transfer

- Updated `/auth/login` and `/auth/signup` to the revised auth design from the second provided design package.
- Changed:
  - Rebuilt both auth pages into a single centered card shell with a gradient side panel and a white form panel.
  - Kept Supabase login/signup behavior, remember-login behavior, demo login behavior, callback URL handling, validation, and redirects intact.
  - Updated the auth Sass values to match the revised design card shell:
    - page background `#e9ecef`
    - shell max-width `1080px`
    - shell min-height `600px`
    - shell radius `28px`
    - shell shadow `0 30px 70px rgba(20, 40, 80, 0.16)`
    - desktop panel direction `row`
    - mobile panel direction `column`
    - login input height `52px`
    - signup input height `50px`
    - primary/auth action button height `56px`
  - Kept the visible service name as `머니북가계부`.
  - Did not copy `support.js` or `image-slot.js` into the app runtime.
- Verification:
  - source-brand search in touched auth files/assets: no matches.
  - `npm run lint`: passed.
  - `npm run build`: passed.
  - Chrome headless CDP checks at 1280x900 and 390x1000:
    - `/auth/login`: title `로그인`, subtitle `머니북 계정으로 로그인해요`, brand `머니북가계부`.
    - `/auth/signup`: title `회원가입`, subtitle `무료로 머니북을 시작해요`, brand `머니북가계부`.
    - desktop card width is `1080px`, radius is `28px`, shell padding is `40px`, and direction is `row`.
    - mobile card width is `390px`, radius is `0px`, shell padding is `0px`, and direction is `column`.
    - desktop and mobile side panels are visible for both pages.
    - login inputs are `52px`; login action buttons are `56px`.
    - signup inputs are `50px`; signup action button is `56px`.
    - no horizontal overflow on desktop or mobile.

# 2026-06-30 dashboard design HTML transfer

- Transferred the revised dashboard screen structure to `/app`.
- Changed:
  - Reordered the dashboard surface to match the agreed screen order: hero, summary stats, expected balance, schedule/category grid, calendar/quick record grid, savings/fixed expense grid, recent entries.
  - Rebuilt `DashboardSummaryCards` into the design stat grid and full expected-balance card while keeping existing dashboard summary data.
  - Rebuilt `DashboardScheduleCard` into the design card/list shape while keeping existing schedule summary data.
  - Converted the old detail table into a recent entries full card using the existing monthly entry list.
  - Kept calendar, quick record, savings, fixed expense, and recurring management behavior intact while restyling their containers and controls.
  - Added dashboard tokens and transferred style values in `src/app/page.scss`: 36px desktop app padding, 20px mobile app padding, 18px card radius, 14px stat gap, 16px section grid gap, 44px header action height, 48px form control height, and 52px submit height.
- Verification:
  - source-brand search in touched dashboard files: no matches.
  - `npm run lint`: passed.
  - `npm run build`: passed.
  - Chrome CDP checks on the existing 3000 dev server with demo mode enabled:
    - desktop 1280x900: schedule/category, calendar/quick record, and savings/fixed expense grids render as two columns.
    - mobile 390x1000: the same grids collapse to one column.
    - section order matches the requested dashboard order.
    - card radius is `18px`, main padding is `36px` desktop and `20px 20px 104px` mobile.
    - add button height is `44px`, input height is `48px`, submit height is `52px`.
    - no horizontal overflow on desktop or mobile.

# 2026-06-30 dashboard transfer reverted by user

- User reverted the dashboard implementation files after the dashboard transfer pass.
- Confirmed current state:
  - `src/app/_home/HomeClient.tsx`: no diff.
  - `src/app/_home/DashboardSummaryCards.tsx`: no diff.
  - `src/app/_home/DashboardScheduleCard.tsx`: no diff.
  - `src/app/page.scss`: no diff.
- Result:
  - Dashboard transfer changes are no longer present in the working tree.
  - Remaining modified files are from the intro/auth transfer work and this handoff log.
- Remaining:
  - Re-plan the dashboard transfer before re-implementation if the work resumes.

# 2026-07-14 Release C 계획 검토

- 운영 안정화 3차 범위를 계획으로 확정했습니다: 복구 가능한 App Router 오류 화면, 주식 API 오류 정규화·입력 길이 제한, 기본 보안 헤더, 문의 목록 20건 단위 더 보기입니다.
- Next.js 16 공식 `error.md`, `headers.md`, `route-handlers.md`를 확인했습니다.
- Next.js 16의 재시도 API는 `reset`이 아닌 `unstable_retry`임을 반영했습니다.
- HSTS와 CSP 강제, 분산 환경 검색 API rate limit, DB 스키마 변경은 추가 운영 호환성 검토가 필요해 이번 범위에서 제외했습니다.
- 운영 데이터·Supabase 원격·마이그레이션·배포는 수행하지 않았습니다.
- 남은 작업:
  - `dev` 브랜치에서 구현과 테스트를 수행하고, 전체 검증 뒤 `main`에 fast-forward 병합합니다.

# 2026-07-14 Release C 운영 안정화

- 변경:
  - `error.tsx`와 `global-error.tsx`에 한국어 오류 복구 화면 및 `unstable_retry` 재시도 동작을 추가했습니다.
  - 주식 검색은 80자 초과 입력을 거절하고, 검색·종가 API의 예기치 않은 오류를 고정된 한국어 메시지로 응답하도록 변경했습니다.
  - 전 경로에 `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `X-Frame-Options`를 추가했습니다. CSP와 HSTS는 호환성 검토 후속 작업입니다.
  - 문의 목록은 생성일 내림차순의 기존 읽기 쿼리에 20건 look-ahead `range()`를 적용했고, 더 보기 버튼으로 다음 페이지를 이어서 표시합니다.
- 검증:
  - `npm run lint`: 통과.
  - `npm run test`: 8개 파일, 17개 테스트 통과.
  - `npm run build`: Next.js 16.2.10 프로덕션 빌드 통과.
  - `npm run test:e2e`: 데스크톱·모바일 Chromium 6개 통과.
  - `npm audit --audit-level=high`: high 취약점 없음. moderate 4개·low 1개는 남아 있으며, 강제 수정은 Next 다운그레이드를 제안해 적용하지 않았습니다.
- 운영 데이터·Supabase 원격·마이그레이션·배포는 수행하지 않았습니다.

# 2026-07-14 문의 커서 페이지네이션 계획

- offset 기반 더 보기의 새 문의 이후 경계 이동 가능성을 확인했습니다.
- `created_at`과 `id`를 함께 사용하는 복합 커서 설계와 TDD 구현 계획을 추가했습니다.
- 구현은 새 `dev` worktree에서 수행하며, 기존 문의·금융 데이터·Supabase 스키마를 변경하지 않습니다.

# 2026-07-14 문의 복합 커서 페이지네이션

- `getInquiries`를 offset에서 `created_at DESC, id DESC` 복합 커서 조회로 전환했습니다.
- 다음 요청은 마지막 표시 문의의 생성 시각과 ID를 사용하므로, 새 문의가 추가돼도 기존 페이지 경계가 이동하지 않습니다.
- 문의 페이지는 숫자 페이지 대신 `nextCursor`를 보관해 더 보기 요청에 전달합니다.
- 검증:
  - `npm run lint`: 통과.
  - `npm run test`: 8개 파일, 18개 테스트 통과.
  - `npm run build`: Next.js 16.2.10 빌드 통과.

# 2026-07-14 CSP Report-Only

- 전 경로에 현재 리소스 출처를 선언한 `Content-Security-Policy-Report-Only` 헤더를 추가했습니다. 차단 CSP·HSTS·보고 저장 API는 추가하지 않았습니다.
- 검증: `npm run lint`, `npm run test`(9개 파일 19개), `npm run build`, `npm run test:e2e`(6개) 통과.
- `npm audit --audit-level=high`에서 high 취약점은 없고 moderate 4개·low 1개가 남았습니다. 강제 수정은 Next 다운그레이드를 제안해 적용하지 않았습니다.
- 운영 데이터·Supabase 원격·마이그레이션·배포는 수행하지 않았습니다.

# 2026-07-14 CSP 보고 자동 수집 준비

- 로컬 마이그레이션으로 `csp_reports` 테이블, RLS, 30일 초과 보고 삭제 함수를 추가했습니다. 원격 DB에는 실행하지 않았습니다.
- `/api/csp-reports`는 보고 URL의 query·fragment를 제거하고, 허용 필드와 16KiB 본문 제한을 적용한 뒤 서버 전용 서비스 역할 클라이언트로만 저장합니다.
- Report-Only CSP에 `report-uri`, `report-to`와 `Reporting-Endpoints`를 연결했습니다.
- 검증:
  - `npm run lint`: 통과.
  - `npm run test`: 10개 파일, 20개 테스트 통과.
  - `npm run build`: 통과.

# 2026-07-14 CSP 최신 보고 형식 호환

- Reporting API의 `application/reports+json` 배열 형식도 수집하며, Report-Only의 `reporting` 상태값은 기존 스키마 값인 `report`로 저장합니다.
- 구형 `report-uri` 형식은 유지하고, 최신 형식도 URL query·fragment 제거 규칙을 동일하게 적용합니다.
- 원격 데이터·마이그레이션·배포는 수행하지 않았습니다.
- 검증:
  - `npm run lint`: 통과.
  - `npm test`: 10개 파일, 21개 테스트 통과.
  - `npm run build`: 통과. dev worktree에 원본의 비추적 `.env.local`을 복사한 뒤 원본과 같은 환경으로 확인했습니다.

# 2026-07-14 CSP 보고 30일 보관 자동 정리

- `pg_cron`이 활성화된 Supabase에서 매일 UTC 03:15에 `delete_expired_csp_reports()`를 호출하는 로컬 마이그레이션을 추가했습니다.
- 원격 Supabase에 마이그레이션을 적용했고, 로컬·원격 버전 `20260714000001` 일치를 확인했습니다.

# 2026-07-14 미사용 visual_bg preload 제거

- 홈 화면에서 실제 렌더링 없이 `visual_bg.png`를 강제 preload하던 컴포넌트와 이미지 자산을 제거했습니다.
- 이미지의 남은 코드 참조가 없음을 확인했습니다.
- 검증:
  - `npm run lint`: 통과.
  - `npm test`: 10개 파일, 21개 테스트 통과.
  - `npm run build`: 통과.

# 2026-07-20 최근 직접입력 카테고리 데이터 모델과 API

- `user_custom_categories` 로컬 Supabase 마이그레이션을 추가했습니다. 사용자·유형·정규화 이름의 유니크 제약, 최근 사용 인덱스, 그리고 select/insert/update/delete RLS 정책을 포함합니다.
- `src/lib/api/customCategories.ts`에 최근 20개 조회, 공백 제거·영문 로케일 소문자 정규화 upsert, 사용자 소유 삭제 API를 추가했습니다.
- 검증: 집중 테스트 4개, 전체 Vitest 25개, `npm run lint`, `npm run build` 통과.
- 원격 Supabase 마이그레이션 및 배포는 실행하지 않았습니다.
# 2026-07-20 데모 직접입력 카테고리 저장

- `mb-demo-custom-categories:v1` 로컬 저장소에 데모 직접입력 카테고리를 안전하게 복원·저장하도록 했고, 데모 재설정 시 함께 제거합니다.
- 화면 독립 유틸리티는 유형별 최신 5개 목록과 정규화 이름 기준 불변 upsert를 제공합니다.
- 검증: `npm run lint`, `npm run test`(13개 파일, 29개 테스트), `npm run build` 통과.

# 2026-07-20 데모 직접입력 카테고리 저장 검증 보강

- 데모 직접입력 카테고리 복원 시 공백 ID와 파싱 불가한 타임스탬프를 유효하지 않은 레코드로 필터링합니다.
- 검증: 집중 `npm run test -- src/lib/demo.test.ts`(2개), 전체 `npm run test`(13개 파일, 29개 테스트) 통과.

# 2026-07-20 최근 직접입력 카테고리 반응형 제어 스타일

- `src/app/page.scss`에 최근 직접입력 카테고리 목록과 칩의 범위 한정 스타일을 추가했습니다. 목록은 줄바꿈되며, 긴 이름은 선택 버튼 안에서 말줄임 처리됩니다.
- 선택·삭제 버튼은 프로젝트 색상 토큰과 `:focus-visible` 포커스 링을 사용합니다. 모바일(760px 이하)에서는 삭제 버튼이 최소 44px 터치 영역을 유지합니다.
- 변경된 파일: `src/app/page.scss`, `HANDOFF.md`.
- 검증:
  - `npm run test -- src/lib/api/customCategories.test.ts src/app/_home/customCategories.test.ts`: 2개 파일, 7개 테스트 통과.
  - `npm run lint`: 통과.
  - `npm run test`: 13개 파일, 30개 테스트 통과.
  - `npm run build`: Next.js 16.2.10 프로덕션 빌드 통과.
  - `npm run test:e2e`: 데스크톱·모바일 Chromium 6개 통과. 로고 이미지 aspect-ratio 경고는 기존 경고입니다.
- 렌더링 UI 검증:
  - 인앱 Browser Node 런타임이 `windows sandbox failed: helper_unknown_error: setup refresh had errors`로 두 번 실패해 Playwright 대체 검증을 사용했습니다.
  - 프로덕션 로컬 URL `http://127.0.0.1:3002/app`에서 1440x1000 및 390x844 뷰포트를 확인했습니다.
  - 직접입력 카테고리가 저장·렌더링되고, 칩 선택 시 입력란에 이름이 채워지며, 추천 삭제 후에도 입력 텍스트와 기존 지출 내역이 유지됨을 확인했습니다.
  - 페이지 가로 넘침이 없었고, 삭제 버튼은 데스크톱 32x32px·모바일 44x44px 터치 영역을 유지했습니다.
  - 로컬 환경에서만 Vercel Analytics/Speed Insights 스크립트의 404/MIME 콘솔 오류가 관찰됐으며, 기능 런타임 오류는 없었습니다. 스크린샷은 작업 시각화 폴더에 저장했습니다.
- 원격 Supabase 마이그레이션 및 배포는 여전히 수행되지 않았습니다.

# 2026-07-20 최근 직접입력 카테고리 최종 리뷰 수정

- `public.expenses.entry_type` nullable 컬럼과 4개 subtype check를 추가하는 로컬 마이그레이션을 만들었습니다. 신규 직접입력 지출·수입·저축·투자와 데모 내역은 subtype을 명시적으로 저장하며, 기존 null 행은 종전 category/memo 추론을 유지합니다.
- 홈 분류와 월별 분석 매핑은 durable `entry_type`을 우선하고, 추천 카테고리 삭제는 입력값·기존 내역·저장된 subtype을 변경하지 않습니다.
- 최근 직접입력 카테고리는 4개 유형별 `limit(5)` 쿼리를 병렬 실행해 한 유형이 다른 유형을 밀어내지 않습니다. 조회 실패는 빈 추천 목록으로만 격리되고 dashboard expenses/accounts/rules/payments는 유지됩니다.
- 직접입력 필드는 `htmlFor`/`id`를 사용하며, 최근 추천 컨트롤에는 이름이 있는 `role="group"`을 제공합니다.
- 아직 원격에 적용하지 않은 최초 custom-category 마이그레이션에 trim/lower 정규화와 서버 `now()` 갱신 trigger를 추가해 direct PostgREST 쓰기도 동일한 유니크/정렬 규칙을 따릅니다.
- 회귀 검증은 API 유형별 5개·DB 오류 전파, durable create payload·reload 분류·analysis bucket, dashboard 실패 격리, demo storage, 추천 삭제 보존을 포함합니다.
- 검증:
  - 최초 RED: 집중 6개 파일 중 5개 파일, 9개 테스트가 누락 동작으로 실패.
  - 집중 GREEN: 6개 파일, 20개 테스트 통과. self-review precedence 회귀 2개도 RED 확인 후 GREEN.
  - `npm run lint`: 통과.
  - `npm run test`: 16개 파일, 42개 테스트 통과.
  - `npm run build`: Next.js 16.2.10 프로덕션 빌드 통과.
  - Playwright 신규 demo 회귀: desktop/mobile Chromium 2개 통과. 기존 demo-login smoke desktop 1개도 통과.
- 원격 Supabase 마이그레이션과 배포는 수행하지 않았습니다. 배포 시 `20260720000000_create_user_custom_categories.sql`, `20260720010000_add_expense_entry_type.sql`을 애플리케이션보다 먼저 적용해야 합니다.

# 2026-07-21 durable subtype 요약·분석 후속 수정

- dashboard 월 요약·예정 항목 분류가 non-null `entry_type`을 우선해 임의 이름의 직접입력 저축·투자를 각각 저축·투자로 집계합니다. subtype이 null/undefined인 기존 행만 category 문자열 fallback을 사용합니다.
- demo 분석 화면의 Expense 변환을 `entryMapping.ts` 순수 함수로 분리했습니다. durable savings/investment/expense/income을 우선하고 null legacy 행의 저축·주식 category 추론은 유지합니다.
- TDD RED: dashboard durable 임의 이름이 일반 지출로 잘못 집계됐고, analysis pure mapper가 없어 focused 2개 파일이 실패했습니다.
- 검증:
  - 집중 테스트: 2개 파일, 9개 테스트 통과.
  - `npm run lint`: 통과.
  - `npm run test`: 17개 파일, 49개 테스트 통과.
  - `npm run build`: Next.js 16.2.10 프로덕션 빌드 통과.
- 입력 UI나 저장 흐름은 변경하지 않아 Playwright E2E 재실행 대상은 아니며, 변경된 두 분류 경계는 순수 함수 테스트로 직접 검증했습니다.
- 원격 Supabase 마이그레이션과 배포는 여전히 수행하지 않았습니다.

# 2026-07-21 최근 직접입력 카테고리 원격 마이그레이션 적용

- 테스트 중 `Could not find the 'entry_type' column of 'expenses' in the schema cache` 오류를 재현·조사했습니다.
- `npx supabase migration list`에서 로컬 `20260720000000`, `20260720010000`이 원격에는 미적용임을 확인해 원인을 확정했습니다.
- `npx supabase db push --dry-run`으로 두 additive 마이그레이션만 대상임을 확인한 뒤 연결된 원격 Supabase에 적용했습니다.
- 적용 내용: 사용자별 최근 직접입력 카테고리 테이블·RLS·정규화 trigger, `public.expenses.entry_type` nullable 컬럼·4개 subtype check.
- 검증:
  - 로컬·원격 마이그레이션 버전이 `20260720000000`, `20260720010000`까지 일치합니다.
  - Supabase REST 익명 읽기 쿼리에서 `expenses.entry_type`과 `user_custom_categories` 모두 schema-cache 오류 없이 응답했습니다.
- 애플리케이션 배포는 수행하지 않았습니다.

# 2026-07-27 Open Graph 대표 이미지 검증

- `src/app/opengraph-image.png` 응답은 로컬 개발 서버에서 HTTP 200, `Content-Type: image/png`, 275,084바이트로 확인했습니다.
- Supabase 환경 변수가 없는 초기 확인에서는 홈페이지 `/`가 HTTP 500이었고, 스택은 `src/lib/supabase/client.ts`의 URL/API key 부재를 가리켰습니다. Open Graph 변경 커밋은 `layout.tsx` metadata와 정적 이미지/alt 파일만 변경했으며, 해당 Supabase 초기화·홈페이지 컴포넌트·환경 파일은 변경하지 않았습니다. 검증용 `.env.local` 제공 후 `/`는 HTTP 200이었습니다.
- 렌더링된 홈페이지 HTML에서 `og:image`와 `twitter:image`가 Open Graph 이미지(1200×630, PNG)를 가리키고, `twitter:card`는 `summary_large_image`임을 확인했습니다.
- 검증:
  - `npm run lint`: 통과.
  - `npm run build`: 통과. 정적 라우트 목록에 `/`와 `/opengraph-image.png`가 포함됩니다.
  - `npm run test`: 19개 파일, 51개 테스트 통과.
  - `npm run test:e2e`: desktop/mobile Chromium 8개 테스트 통과.
- E2E 실행 전 수동으로 시작한 포트 3001 개발 서버를 종료했습니다. Playwright 설정의 포트 3100에는 충돌하는 수동 서버가 없었습니다.

# 2026-08-04 개인정보 동의 설계 — 기존 가입자 재동의

- 개인정보 설계 문서에 기존 가입자의 로그인 재동의 정책을 추가했습니다.
- 프로필의 현재 동의 요약값과 append-only `user_legal_consents` 이력, `record_current_legal_consent()` RPC를 설계했습니다.
- 기존 27명은 새 동의 열이 NULL이므로 다음 로그인에서 `/auth/consent`로 이동하고, 필수 동의 전 `/app` 접근이 차단됩니다.
- 검증: 설계 문서의 자체 검토와 `git diff --check`를 수행했습니다. 코드·DB 마이그레이션은 아직 변경하지 않았습니다.
- 남은 작업: 사용자 검토 후 구현 계획을 갱신하고, 마이그레이션·인증 가드·재동의 화면을 구현합니다.

# 2026-08-04 개인정보 동의 구현 계획

- 기존 가입자 재동의 설계를 구현 가능한 6개 작업(버전 모델, DB 이력/RPC, 가입 동의, 인증 가드, 재동의 화면, 전체 검증)으로 분해했습니다.
- 계획 문서: `docs/superpowers/plans/2026-08-04-existing-user-legal-consent.md`.
- 검증: 계획의 범위·인터페이스·자리표시자 자체 검토와 `git diff --check`를 수행했습니다.
- 남은 작업: 실행 방식을 선택한 뒤 계획의 TDD 순서로 구현합니다.

# 2026-08-04 기존 가입자 약관 재동의 화면

- `/auth/consent`에 이용약관·개인정보 처리방침·만 14세 이상 세 가지 필수 동의, 한국어 검증/RPC 오류, 로그아웃을 추가했습니다.
- `recordCurrentLegalConsent()` 완료 뒤 `getAuthenticatedDestination()`이 `/app`을 반환할 때만 이동합니다. 그 외에는 현재 화면에 오류를 표시합니다.
- `.auth-consent*` 범위 스타일은 키보드 focus-visible과 모바일 44px 조작 영역을 포함합니다.
- 검증: 집중 Vitest 4개 통과, `npm run lint` 통과, `npm run build` 통과(`/auth/consent` 포함). Browser 런타임은 Windows sandbox 초기화 오류로 시작하지 못했고, Playwright로 1280×900·390×844 스크린샷을 생성했으나 이미지 조회도 같은 sandbox 오류로 막혔습니다.

# 2026-08-05 법적 문서 404 수정

- 누락됐던 공개 `/legal/privacy`, `/legal/terms` App Router 페이지를 추가했습니다.
- Playwright 회귀 테스트로 두 경로의 비로그인 200 응답과 필수 제목·시행일을 데스크톱/모바일에서 확인했습니다.
- 검증: `npx playwright test e2e/legal-pages.spec.ts` 4개 통과, `npm run lint` 통과, `npm run build` 통과. 빌드 라우트 목록에 두 법적 문서가 포함됩니다.
- 운영 Supabase·운영 데이터·배포에는 접근하지 않았습니다.
# 2026-08-06 동의 게이트 안전화 및 치명적 버그 수정

- 배경: `privacy` 브랜치가 마이그레이션 적용 여부와 관계없이 배포 불가 상태였습니다. 마이그레이션 없이 배포하면 `profiles`의 동의 열 조회가 실패해 기존 사용자가 로그인 화면으로 되돌려지고, 적용 후 배포하면 아래 두 버그가 터집니다.
- 게이트 플래그: `src/lib/legal/consentGate.ts`를 추가하고 `NEXT_PUBLIC_LEGAL_CONSENT_GATE=true`일 때만 동의 조회를 수행하도록 했습니다. 기본값(미설정)에서는 조회 자체를 하지 않으므로 마이그레이션 미적용 상태로 배포해도 운영에 영향이 없습니다.
- 버그 1 (가입 전면 실패): 가입 요청이 `termsAccepted`/`privacyAccepted`/`ageConfirmed`를 보내는데 트리거는 `terms_agreed`/`privacy_agreed`/`age_confirmed`를 읽어 키가 하나도 겹치지 않았습니다. 마이그레이션 적용 시 모든 신규 가입이 거부됩니다. 클라이언트를 트리거 기준 snake_case로 통일했습니다.
- 버그 2 (관리자 잠금): `getCurrentUserLegalConsent()`에 사용자 필터가 없어 RLS의 `or public.is_admin()` 때문에 관리자 계정에서 전체 프로필이 조회되고 `maybeSingle()`이 실패했습니다. `userId` 인자를 받아 `.eq("id", userId)`로 좁혔습니다.
- 실패 시 통과: 동의 조회가 실패해도 인증된 사용자를 막지 않고 `/app`으로 보냅니다. 동의 게이트는 보안 경계가 아니라 기록 장치이므로 조회 실패가 서비스 거부로 이어지면 안 됩니다. 기존의 로그인 리다이렉트 동작을 대체합니다.
- 테스트 셋업: `vitest.setup.ts`에 Testing Library `cleanup`을 등록했습니다. `globals: false`라 자동 cleanup이 없어 한 파일에서 `render()`를 두 번 호출하면 이전 DOM이 남아 조회가 중복 실패했습니다.
- 회귀 테스트: 가입 payload의 동의 키 검증, `.eq("id", userId)` 호출 검증, 게이트 비활성 시 조회 생략, 조회 실패 시 통과를 추가했습니다. 키 검증 테스트는 키를 되돌리면 실제로 실패하는 것을 확인했습니다.
- 검증: `npm test` 24개 파일 73개 통과, `npm run lint` 통과, `npm run build` 통과.
- 운영 Supabase·배포에는 접근하지 않았습니다.
- 남은 작업: 버전 상수 이중 관리(TS/SQL) 해소, 마이그레이션 멱등성, `on conflict` 동의 열 누락, 법적 문서 본문 보강, 문서 접근 경로(푸터·sitemap), 분석 동의와 폰트 CDN 제거.

# 2026-08-06 법적 문서 본문 보강 및 접근 경로

- 개인정보 처리방침을 14개 절로 다시 작성했습니다. 기존 24줄 버전에는 없던 국외 이전, 처리위탁, 제3자 제공, 파기 절차, 자동 수집 장치, 안전성 확보 조치, 권익침해 구제, 변경 고지를 추가했습니다.
- 국외 이전 절은 「개인정보 보호법」 제28조의8 제1항 제3호를 근거로 Supabase/AWS(서울 리전, 지원 과정의 국외 접근), Vercel, Google LLC의 이전 국가·시점·방법·항목을 표로 공개합니다. 이 절이 없으면 별도 동의를 갈음하는 근거가 성립하지 않습니다.
- 보호책임자 연락처 `yhu930421@naver.com`이 코드 어디에도 없었습니다. `legalDocuments.ts`에 운영자·보호책임자·연락처·최소 연령·CSP 보유 기간 상수를 추가하고 두 문서가 이를 참조하도록 했습니다.
- 이용약관을 14개 조항으로 다시 작성했습니다. 투자정보 면책(권유 아님, 정확성 미보장, 손익 책임 귀속), 금지행위, 서비스 중단 시 30일 사전 공지, 탈퇴, 지식재산권, 준거법을 포함합니다. 책임 제한 조항에는 고의·중과실과 법률상 배제 불가 책임의 예외를 명시했습니다.
- 접근 경로: `LegalLinks` 공용 컴포넌트를 추가하고 전역 `Footer`를 활성화했습니다. 인트로와 홈은 자체 `intro-footer`에 링크를 넣고 전역 푸터는 억제해 중복을 피합니다. `sitemap.ts`에 두 문서 URL을 등록했습니다.
- 두 페이지의 `metadata.title`이 루트 레이아웃의 `title.template`과 겹쳐 "개인정보 처리방침 | 머니북가계부 | 머니북가계부"로 중복 출력되고 있었습니다. 접미사를 제거했습니다.
- 스타일: `src/app/legal/legal.scss`를 추가하고 `globals.scss`에 등록했습니다. 표는 `overflow-x: auto` 래퍼 안에서만 가로 스크롤합니다.
- 검증: `npm test` 24개 파일 73개 통과, `npm run lint` 통과, `npm run build` 통과. `npx playwright test e2e/legal-pages.spec.ts` 데스크톱·모바일 12개 통과. 브라우저 런타임에서 375px 기준 페이지 가로 오버플로 0(scrollWidth 375 = viewport), 표 3개 모두 자체 영역 내 스크롤, 푸터 링크 조작 영역 44px, 인트로 법적 내비게이션 1개(중복 없음)를 확인했습니다.
- 스크린샷은 브라우저 패널이 표시되지 않아 촬영하지 못했고, 대신 위 수치 검증으로 대체했습니다.
- 사용자가 실행 중이던 포트 3001 개발 서버는 건드리지 않고, 프로덕션 빌드를 포트 3100에 띄워 검증한 뒤 종료했습니다.
- 남은 작업: 분석 동의 배너(현재 GA는 동의 없이 로드되며 처리방침 10절도 이 상태를 그대로 기술함), Pretendard CDN 제거와 CSP 정리, 마이그레이션 버전 이중 관리·멱등성·`on conflict` 정리.

# 2026-08-06 법적 링크를 사이드 메뉴·모바일 드로어로 이동

- 전역 `Footer` 활성화를 되돌렸습니다. `layout.tsx`의 `<Footer />`는 다시 주석 처리하고 `Footer.tsx`도 원래 형태로 복원했습니다. 앱 화면 하단 푸터가 디자인상 맞지 않는다는 판단에 따른 것입니다.
- 데스크톱: `LegalLinks`를 `.side-menu--inner`의 마지막 자식으로 넣었습니다. 바로 위 `.side-menu--wrap`이 `flex: 1`이라 링크가 사이드 메뉴 맨 아래에 남습니다.
- 모바일: `#mobile-navigation-drawer` 패널의 마지막 자식으로 넣고 `margin-top: auto`로 하단에 고정했습니다. 패널이 `column-group`(flex column, height 100dvh)이라 동작합니다.
- 인트로·홈의 `intro-footer` 링크는 그대로 두었습니다. 비로그인 방문자가 처리방침에 접근하는 공개 경로이므로 유지가 필요합니다.
- 스타일 정리: `.legal-links` 기본 스타일을 `footer.scss`에서 `src/styles/_legal-links.scss`로 옮기고 `globals.scss`에 등록했습니다. 푸터가 더 이상 이 컴포넌트를 쓰지 않기 때문입니다. 배치별 크기는 `.side-menu--legal`, `.mobile-drawer--legal`, `.intro-footer__legal` modifier로 조정합니다.
- 검증: `npm run lint` 통과, `npm run build` 통과, `npm test` 24개 파일 73개 통과, `npx playwright test e2e/legal-pages.spec.ts` 12개 통과.
- 브라우저 런타임 확인(데모 모드로 `/app` 진입): 데스크톱 1280px에서 링크가 `.side-menu--inner`의 마지막 자식이며 하단에서 11px, 앱 푸터 없음. 모바일 375px에서 드로어 패널 마지막 자식이며 하단에서 16px(safe-area 여백), 뷰포트 안에 보이고 링크 높이 44px. 양쪽 모두 가로 오버플로 0.
- 검증에 사용한 데모 모드 저장소는 정리했고, 포트 3100 서버도 종료했습니다. 사용자의 포트 3001 개발 서버는 건드리지 않았습니다.

# 2026-08-06 Geist 스타일 체크박스 도입

- 요청받은 컴포넌트는 Tailwind + shadcn 전제였으나 이 저장소에는 Tailwind·PostCSS·shadcn 설정이 전혀 없고 `globals.css`도 없습니다(Sass 기반). Tailwind를 도입하지 않고 기존 토큰 체계로 포팅했습니다.
- `src/components/common/Checkbox.tsx`와 `checkbox.scss`를 추가하고 `globals.scss`에 등록했습니다. API는 원본과 동일(`checked`, `onChange`, `disabled`, `indeterminate`, `children`)하며 `name`, `required`, `invalid`, `ref`를 추가했습니다.
- 색상은 원본의 `--ds-gray-*` 스케일 대신 기존 `--surface-lowest`, `--outline`, `--primary`, `--on-primary` 토큰에 매핑해 라이트·다크 테마가 자동으로 따라옵니다.
- 원본 대비 고친 점: (1) `checked`만 있고 `onChange`가 없어 React 제어 컴포넌트 경고가 나던 것을 입력 자체에 `onChange`를 붙여 해소, (2) `div` + `onClick` 대신 `label`로 감싸 네이티브 라벨 연결과 키보드 조작을 확보, (3) `indeterminate`일 때 `onChange`를 막던 로직 제거 — 전체 동의가 부분 선택 상태에서 눌리지 않는 문제였습니다, (4) `indeterminate` DOM 프로퍼티를 실제로 설정, (5) `:focus-visible` 링 추가.
- 회원가입과 재동의 화면의 원시 `input[type=checkbox]` 마크업을 이 컴포넌트로 교체하고, 설계 문서에 있던 **전체 동의**(부분 선택 시 indeterminate)를 구현했습니다. 회원가입의 `<label>필수 약관 동의</label>`는 폼 컨트롤이 없는 라벨이라 `<legend>`로 되돌렸습니다.
- 발견해서 고친 문제: `src/styles/_input.scss`의 전역 `input[type="checkbox"]`(우선순위 0,1,1)가 `.checkbox__input`(0,1,0)을 이겨 숨김 입력이 1×1이 아닌 16×16으로 렌더되고 있었습니다. 선택자를 `.checkbox .checkbox__input`으로 좁혀 해결했습니다.
- 직전 작업에서 제가 넣은 `var(--on-surface-variant)`는 정의되지 않은 토큰이었습니다(3곳). `var(--on-surface)`로 교체했습니다.
- 검증: `npm test` 24개 파일 76개 통과(전체 동의 선택·해제·부분 선택 indeterminate 테스트 3개 추가), `npm run lint` 통과, `npm run build` 통과, e2e 12개 통과.
- 브라우저 확인: 미선택 surface-lowest/outline, 선택 primary(#4e86e8)/아이콘 opacity 1, 부분 선택 outline-high + 가로선, 숨김 입력 1×1이며 포커스 가능하고 포커스 링 표시, 항목 높이 44px, 가로 오버플로 0.
- 주의: 브라우저 패널이 표시되지 않으면 페이지가 프레임을 그리지 않아 트랜지션이 시작값에 멈춥니다. 이 상태에서 `getComputedStyle`로 트랜지션 대상 속성(background-color, border-color, opacity)을 읽으면 변경 전 값이 나옵니다. 측정 시 트랜지션을 꺼야 합니다.

# 2026-08-06 남은 체크박스 전면 교체

- 원시 `input[type="checkbox"]` 5곳을 공용 `Checkbox` 컴포넌트로 교체했습니다. 저장소에 남은 원시 체크박스는 이제 없습니다(컴포넌트 내부 제외).
  - `auth/login`: 로그인 유지
  - `_home/HomeClient`: 저축 폼의 "이번 달 부터 변경", "만기일 없음", 고정지출 폼의 "이번 달 부터 변경", "종료일 설정 안함"
- HomeClient의 4곳은 폼 라벨 옆 인라인 자리라 기본 44px 높이가 맞지 않습니다. `Checkbox`에 `className` prop을 추가하고 `.checkbox--compact` 변형(높이 auto, 박스 16px, gap 6px, 글꼴 상속)을 만들어 적용했습니다. 기존 `caption--md` 글꼴 클래스를 함께 넘겨 텍스트 크기를 유지합니다.
- `.auth-check` 스타일은 사용처가 사라져 제거했습니다. `accent-color` 기반 네이티브 체크박스 스타일이었습니다.
- 검증: `npm test` 76개 통과, `npm run lint` 통과, `npm run build` 통과, e2e 12개 통과.
- 브라우저 확인(트랜지션 비활성화 후 측정):
  - 로그인 "로그인 유지": 높이 44px, 토글 시 배경 primary(#4e86e8), 아이콘 opacity 1.
  - `/app` compact 4개: 높이 20px로 옆 `.form-label`(20px)과 상단 정렬 일치, 박스 16px, 글꼴 12px, 토글 시 primary. 가로 오버플로 0.
- 확인에 쓴 데모 모드 저장소는 정리했고 포트 3100 서버도 종료했습니다.

# 2026-08-06 결정: 폰트 CDN·CSP 정리 보류

- Pretendard jsdelivr CDN 제거와 그에 따른 CSP 정리는 당분간 진행하지 않기로 했습니다.
- 공개한 개인정보 처리방침에는 폰트 CDN이 위탁·국외이전 항목으로 기재되어 있지 않으며, 기재할 필요도 없다고 판단했습니다. 폰트 파일 요청은 국내 실무에서 개인정보 처리위탁으로 다루지 않습니다. 따라서 보류해도 문서와 실제 동작이 어긋나지 않습니다.
- 다시 착수할 경우 범위: `layout.tsx`의 preconnect·stylesheet 링크 제거, 서브셋 조각 구조를 유지한 로컬 제공, `next.config.ts`의 `style-src`/`font-src`에서 `https://cdn.jsdelivr.net` 제거, `next.config.test.ts` 갱신, 초기 폰트 전송량 회귀 확인.

# 2026-08-06 결정: 분석 동의 배너 미채택

- 초안에 있던 선택형 분석 동의 배너를 구현하지 않기로 확정했습니다. Google Analytics, Vercel Analytics, Speed Insights는 현재대로 사전 동의 없이 로드합니다.
- 근거 1: 법적 의무가 아닙니다. 개인정보보호법 제30조 1항 7호는 자동 수집 장치의 운영과 거부 방법을 처리방침에 기재하라는 것이고, 사전 동의를 강제하지 않습니다. 공개한 처리방침 제10절이 이미 도구·수집 항목·거부 방법을 기재해 요건을 충족합니다.
- 근거 2: 운영자가 GA 대시보드를 주기적으로 확인하고 있습니다. 사용자 27명 규모에서 동의율만큼 표본이 줄면 GA와 Speed Insights 모두 판단 근거로 쓰기 어려워집니다.
- 재검토 조건: EU·EEA 방문자가 의미 있는 규모로 발생하는 경우(GDPR·ePrivacy는 분석 쿠키에 사전 동의 요구), 또는 사용자 규모가 커져 표본 손실을 감당할 수 있게 되는 경우.
- 설계 문서를 이 결정에 맞춰 갱신했습니다. 목적, 운영 정책 표, 처리위탁 표, 상시 접근 경로(공통 푸터 → 사이드 메뉴·모바일 드로어), 구현 범위, 검증 기준, 자체 검토를 모두 실제 구현과 일치시켰습니다. 미채택·보류 항목은 근거와 재개 조건을 남긴 채 비범위로 옮겼습니다.
- 코드 변경 없음. 검증 불필요.

# 2026-08-06 마이그레이션 정리

- 버전 이중 관리 해소: SQL에 8곳 하드코딩되어 있던 `'2026-08-04'`를 모두 제거했습니다. 이제 문서 버전의 단일 출처는 `src/lib/legal/legalDocuments.ts`이고, 데이터베이스는 전달받은 버전을 기록만 합니다. 양쪽에 버전이 있으면 TS 상수만 올렸을 때 재동의가 영원히 해소되지 않습니다(게이트가 요구 → RPC가 구버전 기록 → 다시 요구).
  - `record_current_legal_consent()` → `record_current_legal_consent(p_terms_version text, p_privacy_version text)`. 구 0-인자 함수는 `drop function if exists`로 제거해 PostgREST 오버로드 노출을 막습니다.
  - 회원가입은 `terms_version`, `privacy_version`을 메타데이터로 함께 전달합니다.
  - `assert_legal_version()`으로 빈 문자열과 32자 초과를 거부합니다.
  - 기록 시각은 종전대로 데이터베이스 `now()`를 씁니다. 클라이언트 시각은 신뢰하지 않습니다.
- 멱등성: `create table if not exists`, `create index if not exists`, 정책은 `do $$ ... pg_policies` 가드로 감쌌습니다. 기존 마이그레이션(20260606 등)의 관례와 일치하며 재적용해도 실패하지 않습니다.
- `on conflict` 누락 수정: 트리거 INSERT 분기가 `set email = excluded.email`만 하고 있어, 프로필이 이미 있으면 `user_legal_consents`에는 기록이 남는데 `profiles` 동의 열은 비는 불일치가 가능했습니다. 동의 열도 함께 갱신하도록 고쳤습니다.
- PL/pgSQL 함정 수정: 지역 변수명이 컬럼명과 같으면 `set terms_version = terms_version`이 모호성 오류를 냅니다. 두 함수 모두 `v_` 접두사로 변경했습니다.
- 트리거 거부 시 한국어 문구를 `getSignupErrorMessage`에 추가했습니다. `Database error saving new user` 등 DB 원문이 alert에 그대로 노출되던 경로입니다.
- 검증: `npm test` 24개 파일 76개 통과, `npm run lint` 통과, `npm run build` 통과. RPC 인자와 가입 메타데이터가 `legalDocuments.ts` 상수와 일치하는지 검증하는 테스트를 포함합니다.
- **SQL은 실행 검증하지 못했습니다.** 이 환경에 Docker와 psql이 없어 `supabase start`로 로컬 DB를 띄울 수 없습니다(`supabase/config.toml`도 없음). 문법·모호성·멱등성은 정적으로 점검했으나, 실제 적용은 로컬 Supabase가 있는 환경에서 확인해야 합니다. 확인 항목은 설계 문서 검증 기준 3~8번입니다.
- **배포 순서(중요):** 코드를 먼저 배포하고 그다음 마이그레이션을 적용해야 합니다. 현재 운영 트리거는 `raw_user_meta_data`를 읽지 않으므로 새 코드가 추가 메타데이터를 보내도 무시합니다. 반대로 마이그레이션을 먼저 적용하면 구 프론트엔드가 동의 메타데이터를 보내지 않아 그 사이 가입이 전부 실패합니다.
- 재동의 게이트는 여전히 `NEXT_PUBLIC_LEGAL_CONSENT_GATE` 미설정으로 꺼져 있습니다. 마이그레이션을 적용해도 기존 27명은 영향받지 않으며, 재동의를 받을지는 별도 결정입니다.

# 2026-08-06 마이그레이션 운영 적용 및 검증

- 운영 Supabase에 `20260804000000_add_legal_consent.sql`을 대시보드 SQL Editor로 적용했습니다(사용자 직접 수행). 오류 없이 완료.
- 이전 기록의 "SQL 실행 검증 못 함" 항목은 아래까지 해소되었습니다.
  - `profiles`에 `terms_version`, `terms_agreed_at`, `privacy_version`, `privacy_agreed_at`, `age_confirmed_at` 5개 열 생성 확인.
  - 함수 3개 확인. `record_current_legal_consent`는 `p_terms_version text, p_privacy_version text` 시그니처 하나만 존재하며, 구 0-인자 버전이 제거되어 PostgREST 오버로드 문제가 없습니다.
  - `record_current_legal_consent` RPC를 `request.jwt.claims`로 사용자를 가장해 트랜잭션 안에서 호출한 뒤 롤백했습니다. 오류 없이 반환되어 `profiles` UPDATE와 `user_legal_consents` INSERT 경로가 정상 동작함을 확인했습니다. 우려했던 변수·컬럼 모호성 오류는 없습니다.
- **아직 검증되지 않은 것: `handle_new_user_profile` 트리거의 INSERT 분기.** 실제 신규 가입이 있어야 실행됩니다. 함수 생성 성공은 문법 검사만 통과했다는 뜻이며 런타임 정확성을 보장하지 않습니다.
- 기존 사용자 3명 조회 결과 동의 열이 모두 NULL입니다. 예상된 상태이며, `NEXT_PUBLIC_LEGAL_CONSENT_GATE`가 꺼져 있는 한 로그인에 영향이 없습니다. 이 플래그를 켜면 기존 사용자 전원이 재동의 화면으로 갑니다.
- **주의: 마이그레이션이 적용된 시점부터 트리거가 동의 메타데이터를 요구합니다.** 새 프론트엔드(커밋 b9ae0b4)가 배포되어 있지 않으면 신규 가입이 실패합니다. 배포 완료 여부 확인이 필요합니다.

# 2026-08-06 신규 가입 트리거 검증 완료

- `test@test.com`으로 실제 신규 가입을 수행해 `handle_new_user_profile` 트리거의 INSERT 분기를 검증했습니다.
- 결과: `terms_version` `2026-08-04`, `privacy_version` `2026-08-04`, `terms_agreed_at`/`age_confirmed_at` 모두 `2026-08-06 07:26:40.220445+00`.
  - 버전은 문서 버전(`legalDocuments.ts` 상수)이고 시각은 서버 시각으로, 버전과 시각의 출처를 분리한 설계가 의도대로 동작합니다.
  - 세 시각이 동일한 것은 트리거가 단일 `consented_at` 변수를 쓰기 때문으로 정상입니다.
- 가입이 성공했다는 사실 자체가 새 프론트엔드(b9ae0b4)가 배포되어 동의 메타데이터를 전송하고 있음을 확인해 줍니다. 구 번들이었다면 트리거가 거부했을 것입니다.
- 이로써 이전 기록의 "SQL 실행 검증 못 함" 항목은 완전히 해소되었습니다. 열 생성, 함수 시그니처, RPC 본문, 트리거 INSERT 분기까지 모두 운영 환경에서 확인했습니다.
- 정리 필요: 검증용 `test@test.com` 계정은 운영 데이터이므로 삭제하는 것이 좋습니다. `profiles`와 `user_legal_consents`는 `auth.users`에 `on delete cascade`로 연결되어 있어 대시보드에서 사용자를 삭제하면 함께 제거됩니다.

# 2026-08-18 CSP 30일 관찰 보완

- 30일 관찰 데이터 153건 중 150건이 WebAssembly 관련으로 판단되는 `script-src` 보고였고, `unsafe-eval` 대신 WebAssembly 전용 `'wasm-unsafe-eval'`을 Report-Only 정책에 추가했습니다.
- 운영 코드·HTML에서 재현되지 않은 `fonts.gstatic.com` 보고 1건과 Vercel Preview의 `manifest-src` 2건은 허용 목록에 추가하지 않았습니다.
- 차단 CSP 전환은 하지 않았으며, 변경 후 7일간 Report-Only 보고를 추가 관찰합니다.

# 2026-08-26 사용자 카테고리·즐겨찾기 관리

- 브랜치: `codex/custom-category-management`; 변경 사항은 아직 커밋되지 않았습니다.
- 완성: `useCustomCategories`가 로딩·오류·작업 중 상태, 이름 검증, 유형별 즐겨찾기 5개 제한, 서버 제한 오류 시 재조회, 데모 저장을 담당합니다. `recordUsedCategory`는 기존 즐겨찾기 상태를 보존합니다.
- 완성: `CategoryManager`에 유형 버튼, 추가, 인라인 이름 수정·취소, 삭제 확인(기존 거래 내역 보존 안내), 즐겨찾기 토글, 재시도·오류 안내를 연결했습니다. 스타일은 모듈 CSS가 아닌 전역 `src/components/category-manager.scss`를 `src/app/globals.scss`에서 불러오는 기존 Sass 규칙을 따릅니다.
- 홈의 추천 칩과 관리 모달이 같은 훅 상태를 사용합니다. 즐겨찾기 우선 정렬은 유지되며, 관리 모달에서 카테고리를 선택하면 직접입력 필드에 적용됩니다.
- 마이페이지의 내 카테고리 카드도 공통 관리 패널을 사용하며, 데스크톱 2×2 배치(내 정보·비밀번호 변경 / 약관 동의·내 카테고리)를 유지합니다.
- `Modal`에 dialog 의미론, Escape·오버레이 닫기, 포커스 트랩·복원을 추가해 관리 모달의 키보드 접근성을 보완했습니다.
- 자동 검증: `npm run lint` 통과, `npm test` 40개 파일 173개 통과, `npm run build` 통과. 새 관리 패널·상태 훅·즐겨찾기 정렬·모달 테스트 및 데모 E2E 테스트를 포함합니다.
- 화면 검증: 별도 프로덕션 서버(3100)에서 데모로 카테고리 추가→즐겨찾기 지정까지 데스크톱 1280px·모바일 393px에서 확인했고, 두 화면 모두 가로 오버플로가 없었습니다. 로컬에서 Vercel Analytics/Speed Insights 스크립트만 404이며 앱 오류는 없었습니다.
- 운영 DB에는 `20260825000000_add_custom_category_favorites.sql`을 아직 적용하지 않았습니다. 코드 배포 후 이 마이그레이션을 적용해야 실제 계정의 즐겨찾기가 작동합니다.

# 2026-08-28 투자관리 진입 JWT 오류 수정

- 원인: `src/lib/supabase/client.ts`가 `authStorage`와 `AUTH_STORAGE_KEY`를 전달하지 않아 Supabase 기본 저장소의 오래된 토큰을 사용했습니다. 투자관리 진입 시 `getUser()`가 이를 검증하며 `JWT issued at future` 오류가 사용자에게 노출됐습니다.
- 수정: 브라우저 Supabase 클라이언트에 앱의 로그인 유지/세션 분리 저장소와 전용 저장소 키를 연결했습니다.
- 회귀 테스트: `src/lib/supabase/client.test.ts`가 해당 저장소 설정 전달을 검증합니다. 환경변수가 없는 단위 테스트에서도 저장소 설정만 정확히 검증하도록 URL·키 기대값을 `undefined`로 고정했습니다.
- 검증: 대상 테스트 통과, `npm run lint` 통과, `npm run build` 통과.
- 참고: 전체 `npm test`는 새 미구현 FAQ 테스트(`src/app/_intro/IntroPage.test.tsx`) 1건이 `자주 묻는 질문` heading을 찾지 못해 실패합니다. 이번 인증 변경과 무관합니다.
- 화면 자동 확인: 브라우저 제어 런타임이 시작 직후 종료되어 로그인한 `/app → /app/invest` 전환을 자동으로 재현하지 못했습니다.

# 2026-09-03 문의 메뉴 읽음 배지

- `inquiries.answer_read_at` 읽음 시각과 `mark_inquiry_answer_as_read(uuid)` 보안 정의 RPC를 추가하는 `20260903000000_add_inquiry_answer_read_state.sql` 마이그레이션을 작성했습니다. **운영 Supabase에는 아직 적용하지 않았습니다.**
- 일반 사용자는 읽지 않은 답변 완료 문의 수를, 운영자는 답변 대기 문의 수를 사이드바·모바일 드로어·하단 메뉴에서 확인합니다. 운영자 메뉴 라벨은 `문의 관리`로 표시됩니다.
- 사용자가 답변 완료 문의의 상세 내용을 열면 읽음 시각을 저장하고, 메뉴 알림 갱신 이벤트로 배지 수를 즉시 새로 고칩니다. 답변을 수정·저장하면 읽음 시각은 다시 비웁니다.
- 검증: `src/lib/inquiryMenu.test.ts` 5개 통과, `npm run lint` 통과, `npm run build` 통과. 요청에 따라 미구현 FAQ를 검사하던 `src/app/_intro/IntroPage.test.tsx`를 제거한 뒤 전체 `npm test`도 43개 파일·180개 테스트 모두 통과했습니다.
- 화면 확인: `http://localhost:3001/app` 데모에서 데스크톱 및 390px 모바일 메뉴 렌더링·상호작용을 확인했습니다. 데모 모드는 실제 문의 데이터를 조회하지 않으므로 답변/대기 배지의 실데이터 표시와 읽음 RPC는 마이그레이션 적용 후 실계정에서 확인이 필요합니다.

# 2026-09-03 로그인 진행 피드백 및 중복 인증 조회 개선

- 원인: 로그인 핸들러의 `finally`가 화면 이동 전에 제출 상태를 해제했습니다. 인증 성공 직후 사용자 재조회 1회, 앱 진입 시 사용자 재조회 2회가 순차 실행됐으며 `replace` 직후 `refresh`도 호출했습니다.
- 로그인 상태를 인증 중/화면 이동 중으로 구분하고 CSS 회전 표시·상태 문구를 추가했습니다. 8초 이상 걸리면 대기 안내를 표시하며 성공 후에는 화면이 바뀔 때까지 중복 제출을 막습니다. 실패 시 입력값을 보존하고 폼 안에서 한국어 오류를 안내합니다.
- 로그인 응답의 검증된 사용자를 이동 경로 판단에 재사용하고 앱 초기화도 사용자 조회 1회로 통합했습니다. 약관 동의 확인과 서버 proxy 인증은 유지합니다. 로그인/데모 진입 시 불필요한 `refresh`를 제거했습니다.
- 초기 세션 확인이 늦게 끝나 진행 중인 로그인과 경합하는 경우를 방지했습니다.
- 자동 검증: 수정 전 회귀 테스트 실패 확인, 수정 후 로그인/Providers 테스트 14개 통과. 전체 `npm test` 44개 파일·187개 통과, `npm run lint` 통과, `npm run build` 통과, `git diff --check` 통과.
- 화면 검증: 로컬 프로덕션 서버 `http://127.0.0.1:3100/auth/login`을 인앱 브라우저로 확인했습니다. 데스크톱 1280×900 및 모바일 390×844에서 가상 로그인 정보로 요청 중 상태·버튼 비활성화·오류 안내·입력값 보존·재시도를 확인했습니다. 가로 오버플로와 로그인 페이지의 콘솔 오류는 없었습니다. 데모 버튼에서 `/app` 대시보드로 정상 전환했습니다.
- 남은 확인: 실제 계정의 로그인 성공 소요 시간은 측정하지 않았습니다. 성공 후 화면 이동까지의 잠금과 약관 동의 분기는 단위 테스트로 검증했습니다. 운영 배포는 하지 않았습니다.

# 2026-09-08 보완점 코드 검토

- 코드 검토 결과: 적금·고정지출 수정이 정보 갱신 → 기존 예정 내역 취소 → 신규 내역 생성의 개별 요청으로 구성되어 중간 실패 시 일부 변경이 남을 수 있습니다. 트랜잭션 RPC로 묶는 보완이 우선입니다.
- 대시보드·분석 조회 실패 시 배열을 비워 정상적인 기록 없음 상태와 구분되지 않습니다. 오류 상태와 재시도 동작 보완이 필요합니다.
- 대시보드의 병렬 조회 5개가 각각 getUser를 호출하고, 문의 배지 조회도 사용자 조회를 중복 수행합니다. 조회 단위 인증 결과 재사용을 검토할 수 있습니다.
- 검증: 관련 화면과 API 호출 경로를 정적으로 확인했습니다. 구현 변경, 테스트 실행, 브라우저 화면 및 운영 DB 확인은 하지 않았습니다.
- 남은 일: 위 항목 수정 및 실패 경로 회귀 검증. 이전 기록의 운영 마이그레이션 적용 여부는 현재 확인되지 않았습니다.

# 2026-09-14 대시보드 상세내용 스크롤 수정

- 원인: 상세내용 표 래퍼에 데스크톱 400px, 모바일 360px 높이 제한이 있어 표에 별도 세로 스크롤이 생기고 페이지 끝에서 뒤쪽 내역이 보이지 않았습니다.
- 수정: 두 높이 제한을 제거해 표의 모든 행이 페이지 높이에 포함되도록 했습니다. 가로 스크롤은 유지합니다.
- 검증: 수정 전 새 Playwright 회귀 테스트가 데스크톱·모바일에서 각각 95px·135px의 표 내부 세로 오버플로로 실패했고, 수정 후 두 화면 모두 통과했습니다. `npm run lint`와 `npm run build`도 통과했습니다.
- 화면 확인: 로컬 프로덕션 빌드의 데모 대시보드 2048×1048, 390×844 화면에서 페이지 맨 아래 마지막 행이 보이고 표 내부 세로 오버플로와 페이지 가로 오버플로가 0이며 프레임워크 오류 화면이 없음을 확인했습니다. 로컬 네트워크 제한으로 외부 Lottie 리소스 로드 오류가, Vercel 기능이 없는 로컬 서버에서 Analytics/Speed Insights 스크립트 404가 콘솔에 남습니다. 실제 사용자 데이터로는 확인하지 않았습니다.
- 배포: 스크롤 수정과 회귀 테스트를 `107218d`로 `origin/main`에 푸시했습니다. GitHub의 Vercel 커밋 상태가 `success`이며 `https://monibuk.com/`에서 HTTP 200을 확인했습니다. 이 HANDOFF 기록에는 이전부터 있던 별도 미커밋 변경이 포함돼 있어 이번 배포 커밋에 넣지 않았습니다.

# 2026-09-14 대시보드 반투명 톤 정리

- 대시보드 화면에만 `dashboard-page` 범위를 추가하고, 파스텔 블루그레이 배경·얇은 전체 테두리·옅은 반투명 카드 표면을 적용했습니다. 개요 카드의 위쪽 단색 선을 제거하고 네 카드에는 미세한 색감 차이만 남겼습니다.
- 사이드 메뉴, 예상 잔액, 일정 카드, 상세 표, 모바일 상·하단 탐색도 같은 표면 톤으로 맞췄습니다. 다크 모드에서는 어두운 반투명 패널과 로고를 읽을 수 있는 밝은 바탕을 적용했습니다. 모바일 예상 잔액의 `원`이 줄바꿈되지 않도록 했습니다.
- 검증: `npm run lint`, `npm run build`, 대시보드 상세내역 Playwright 회귀 테스트 2개가 통과했습니다. 로컬 프로덕션 화면 1440×900, 1024×768, 390×844 및 다크 1440×900, 390×844에서 화면 정체성·오류 오버레이 없음·가로 오버플로 0·요약 카드 위쪽 의사 요소 없음·표 내부 세로 오버플로 0을 확인했습니다. 날짜 선택 모달 열기와 모바일 개요 카드 가로 스크롤도 확인했습니다.
- 남은 일: 실제 사용자 데이터와 외부 폰트·애니메이션 리소스를 이용한 운영 화면은 확인하지 않았고, 이 디자인 변경은 아직 푸시·배포하지 않았습니다. 로컬에서는 외부 Lottie와 Vercel Analytics/Speed Insights 로드 오류만 발생합니다.

# 2026-09-14 창 크기 변경 중 상단 카드 깜빡임 대응

- 사용자 화면에서 창 크기를 조절하는 동안 개요 카드와 일정 목록의 자리는 남지만 내용이 잠시 사라지는 현상이 관찰됐습니다. 로컬 프로덕션 화면에서는 같은 현상을 포착하지 못했으며, 크기 변경에 따른 데이터 재조회나 카드 숨김 스타일은 발견되지 않았습니다.
- 대시보드 카드·사이드 메뉴·상세 표의 `backdrop-filter: blur(8px)`를 제거했습니다. 투명한 배경색, 전체 테두리와 부드러운 그림자는 유지해 기존 반투명 디자인을 보존했습니다. 브라우저 합성 레이어의 일시적인 그리기 문제를 줄이기 위한 변경입니다.
- 검증: `npm run lint`, `npm run build` 통과. 로컬 프로덕션에서 1440→1763→1200→800→1763px 연속 크기 변경 시 요약 카드 4개가 계속 표시됐습니다. 밝은 1440/1024/390px와 어두운 1440/390px에서 가로 넘침·프레임워크 오류가 없고 날짜 모달, 모바일 카드 가로 스크롤, 상세 표 마지막 행을 확인했습니다.
- 남은 확인: 원래의 순간적인 누락은 수정 전에도 자동 캡처에서 재현되지 않아 실제 사용자 브라우저에서 해소됐는지 확인이 필요합니다. 이번 변경은 아직 푸시·배포하지 않았습니다.
# 2026-09-16 beUI 기반 공통 UI 1차 설계

- beUI의 Tailwind·shadcn 스타일 계층은 도입하지 않고, Motion의 상호작용 패턴을 기존 Sass 토큰으로 포팅하기로 결정했습니다.
- 공통 UI는 `src/components/ui`에 두며 거래·카테고리·투자 도메인 로직을 포함하지 않습니다. 첫 사용처는 대시보드입니다.
- 설계: `docs/superpowers/specs/2026-09-16-beui-common-ui-design.md`.
- 구현 계획: `docs/superpowers/plans/2026-09-16-beui-common-ui-phase-one.md`.
- `motion`을 추가하고 공통 transition 토큰·reduced-motion 훅, 접근성 Tabs, tone 기반 Badge, 비차단 ToastProvider를 만들었습니다.
- 대시보드의 일반 내역·적금·고정지출 추가/수정 전환과 일시정지 상태 배지가 첫 공통 UI 소비자입니다. 확인 대화상자는 기존 AppAlertProvider를 유지합니다.
- TDD: 각 신규 모듈의 import 실패를 먼저 확인한 뒤 구현했습니다. 대상 테스트 5개 파일 17개가 통과했습니다.
- 검증: `npm test`(48개 파일·199개), `npm run lint`, `npm run build`를 통과했습니다. Playwright의 대시보드 데모 흐름(추가/수정 탭 전환 포함)은 데스크톱 Chromium과 Pixel 5에서 8개 테스트가 모두 통과했습니다.
- 브라우저 플러그인이 없어 Playwright로 렌더링 검증했습니다. 외부 Lottie 리소스 로드 실패 및 기존 이미지 비율 경고는 네트워크/기존 자산 관련이며, 테스트 실패는 없었습니다.
- 남은 확장: Input, Select/Combobox, Checkbox, Radio Group, Bottom Sheet, Tooltip, Table을 같은 공통 UI 계층으로 점진 이관합니다. 배포는 하지 않았습니다.

# 2026-09-18 Task 5: Badge 통합 (부분 완료 — 브리프 범위 밖 사용처 발견)

- Badge의 tone을 `neutral | info | success | danger | teal | violet`으로 확장하고, `.ui-badge--teal`/`.ui-badge--violet` 스타일을 추가했습니다. `.ui-badge`의 `border-radius`를 `--control-radius-sm` 토큰에 연결했습니다(값은 기존과 동일한 6px).
- TDD: `Badge.test.tsx`에 teal/violet 테스트를 먼저 추가했습니다. vitest는 타입을 검사하지 않아 런타임 RED는 재현되지 않았고(문자열 보간이라 타입 확장 전에도 클래스명은 만들어짐), `npm run build`의 TypeScript 검사 단계가 실질적인 타입 RED/GREEN 역할을 했습니다. 구현 후 `npx vitest run src/components/ui/Badge.test.tsx` 2개 테스트 통과.
- `src/app/app/analysis/page.tsx`(2곳), `src/app/app/inquiries/page.tsx`(3곳), `src/app/app/invest/page.tsx`(6곳 — 브리프에 없던 소비 지점 2곳 포함: 1122번 줄 `limitAccountBadgeClassName` 소비, 1214번 줄 `allocationBadgeClassName` 소비)의 legacy `.badge` 사용처를 `Badge` 컴포넌트로 이전했습니다. invest의 색상 클래스 맵을 `ACCOUNT_BADGE_TONES`/`SECTION_BADGE_TONES` tone 맵으로 교체했습니다.
- **미완료(Step 6/7 보류)**: `rg 'className="badge|badge--' src`로 확인한 결과 브리프에 없는 `src/app/_home/DashboardScheduleCard.tsx`(2곳)와 `src/app/_home/HomeClient.tsx`(6곳, 캘린더 내역/적금 표/상세 표 항목에서 2회 반복되는 패턴)가 여전히 legacy `.badge`/`badge--*` 클래스를 사용 중입니다. `_badge.scss`를 삭제하면 이 두 파일의 배지가 스타일을 잃습니다. 브리프의 파일 목록에 없는 화면이라 임의로 범위를 넓히지 않고 `_badge.scss` 삭제와 `globals.scss`의 `@use "../styles/badge";` 제거를 보류했습니다.
- 이 두 파일의 톤 매핑은 모호하지 않습니다(blue→info, green→success, red→danger, violet→violet, teal→teal — 이미 확정된 매핑과 동일). 다음 세션에서 이 두 파일도 함께 이전한 뒤 `_badge.scss`를 삭제하고 Step 7 검증(`rg 'className="badge|badge--' src` 결과 없음)과 `npm test && npm run lint && npm run build`, 화면 육안 확인을 마무리해야 합니다.
- 검증: `npm test`(52개 파일·214개), `npm run lint`, `npm run build` 모두 통과(단, `_badge.scss`는 아직 존재하는 상태).
- 커밋: `41223e3` — Badge tone 확장 및 3개 화면 이전만 포함, 스타일 삭제는 포함하지 않음.

# 2026-09-18 Task 5: Badge 통합 완료 (DashboardScheduleCard/HomeClient 이전 + legacy 스타일 삭제)

- 이전 세션에서 보류했던 `src/app/_home/DashboardScheduleCard.tsx`(2곳)와 `src/app/_home/HomeClient.tsx`(6곳)의 legacy `.badge`/`badge--*` 사용처를 `Badge` 컴포넌트로 이전했습니다. 톤 매핑은 이미 확정된 규칙을 그대로 적용했습니다: teal→teal, green→success, red→danger, blue→info, violet→violet. 일시정지 상태 배지(`recurring-status badge`)는 `<Badge className="recurring-status">`로 이전해 기존 `margin-left` 오버라이드를 유지했습니다.
- `src/styles/_badge.scss`를 삭제하고 `src/app/globals.scss`의 `@use "../styles/badge";`를 제거했습니다.
- 검증: `rg 'className="badge|badge--' src` 결과 없음(남은 매치는 `ui-badge--*`뿐이며 이는 Badge 컴포넌트 자체 클래스임). `npm test`(52개 파일·214개), `npm run lint`, `npm run build` 모두 통과.
- 남은 일: 화면 육안 확인(데스크톱/모바일)은 이번 세션에서 진행하지 않았습니다. 다음 세션에서 대시보드 일정 카드, 캘린더 내역, 적금/고정지출 표, 상세 표의 tone별 배지 색상을 데스크톱·모바일 폭에서 확인하는 것을 권장합니다.

# 2026-09-21 Task 6: Card 컴포넌트와 반투명 톤 적용

- `src/components/ui/Card.tsx`(tone default|strong, padding default|compact, as div|section|article)와 `.ui-card` 스타일(`ui.scss`)을 추가하고, 대시보드 개요 카드 4개·예상 잔액 카드·일정 카드에 적용했습니다. 기존 legacy `.card` 클래스는 이 카드들에서 제거했고 `overview-card`(레이아웃 전용)는 유지했습니다.
- `page.scss`의 개요 카드 위쪽 단색 선(`::before`)을 제거하고, 카드 4개에 6~7% 수준의 미세한 그라디언트 색감만 남겼습니다.
- 반투명 값은 조정 없이 유지: 라이트 78%/88%, 다크 70%/84%. `backdrop-filter`는 추가하지 않았습니다.
- TDD: Card.test.tsx로 `Failed to resolve import "./Card"` RED 확인 후 4개 통과.
- 검증: `npm test`(53개 파일·218개), `npm run lint`, `npm run build` 통과. Playwright 30개 중 28개 통과, 실패 2개는 기존 `e2e/public-auth-demo.spec.ts:51`(저축·투자 직접입력) 타임아웃으로 두 프로젝트 모두 브랜치 기준선에서도 동일합니다.
- 시각 확인(Playwright 스크린샷, dev 서버): 1440px·390px, 라이트/다크 모두 금액 텍스트가 읽히고 가로 오버플로 0, 모바일 개요 카드 가로 스크롤 유지. 1024px 및 창 크기 연속 변경은 이번에는 확인하지 않았습니다.

# 2026-09-21 Task 8: DateField 컴포넌트

- `src/components/ui/DateField.tsx`(`TextInput type="date"` 래퍼, `onChange`는 문자열)를 추가하고 `HomeClient.tsx`의 날짜 입력 3곳(인라인 추가, 적금 만기일, 고정지출 종료일)을 `DateField`로 이전했습니다. 세 곳 모두 단순 setter라 `onChange={setXxx}`로 옮겼습니다.
- `ui.scss`에 `.ui-date-field.ui-form-control`(높이/패딩 토큰)을 추가했습니다.
- TDD: `DateField.test.tsx`로 `Failed to resolve import "./DateField"` RED 확인 후 5개 통과.
- 높이 실측(임시 Playwright 스크립트, 커밋하지 않음, 프로덕션 빌드): 390px와 1440px 모두 date 입력 3개가 40px(getBoundingClientRect·computed 동일). legacy `.main-overview--control` 규칙과 충돌 없음.
- 모바일 피커 결정: 네이티브 date 피커를 그대로 유지했습니다(실제 기기 확인은 못 함).
- 남은 일: `.calendar-picker` 팝오버를 `DateField` 안으로 통합하는 작업은 하지 않았습니다. 실제 모바일 기기에서 네이티브 피커가 어색하면 후속으로 진행하세요.

## 최종 리뷰 수정 (feat/beui-common-ui-phase-two)

변경:
- Badge: motion 제거, 단순 span (SSR opacity:0/reduced-motion 문제 해소)
- 다크 모드 date input: `color-scheme: dark` 추가 (`:root[data-theme="dark"]`)
- page.scss의 레거시 `--tabs/--type-toggle/--tab/--type` 규칙 및 모바일 min-height 28px 항목 제거 (ui.scss가 스타일 담당, 탭 너비 148px)
- 적금/고정지출 액션 버튼 쌍을 `<Button>`으로 이전
- 대시보드 남은 `.card` 5곳을 `<Card>`로 전환 (Card는 HTML 속성 pass-through 지원). 패딩 18px -> 16px 수용
- control-tokens 테스트 강화(라이트/다크 블록 분리, ui.scss backdrop-filter 검사), 죽은 `.ui-date-field.ui-form-control` 삭제

검증: npm test 225 통과, lint, build 통과. Playwright 28 통과 / 기존 public-auth-demo.spec.ts:51 2건만 실패.
시각: 1440/390, 라이트/다크 모두 가로 오버플로 없음(scrollWidth==clientWidth), `.main-overview--control` 40px, `.ui-tabs__tab` 32px(type-toggle 40px), 탭 폭 148px, 다크에서 date color-scheme=dark.

남은 일: 모바일 네이티브 date picker 실기기 미확인.

## 3차 Task 1: 공통 부품 보강

변경: `Button`에 variant `header-primary/header-ghost/banner`, prop `icon("left"|"right")`, `iconOnly` 추가(레거시 클래스 그대로 출력). `Textarea` 추가(`FormControl.tsx`, `ui-form-control ui-textarea`, invalid/has-value 동일). `.ui-form-control.ui-textarea`: height auto, min-height lg, 패딩 8px/pad-md, 세로 리사이즈.
검증: npm test 229 통과, lint, build 통과. Playwright는 3001 포트 사용 중이라 미실행.
남은 일: Task 2 이후 화면별 치환.

## 3차 Task 2: 대시보드 마무리

변경: `_home`의 남은 `.button` 16곳(HomeClient 14, DetailBulkActionBar 2)을 `<Button>`으로 치환. 핸들러/disabled/aria/type 그대로 보존, 삭제 버튼은 `variant="primary"` + `className="button--negative"` 유지. page.scss의 달력 월 이동 28px 규칙에 의도된 아이콘 버튼 크기 예외 주석 추가.
검증: npm test 229 통과, lint, build 통과. Playwright 28 통과 / 기존 public-auth-demo.spec.ts:51 2건만 실패. 1440/390 라이트/다크 데모 대시보드 육안 확인, 가로 오버플로 없음, 달력 이동 버튼 32x28.
남은 일: Task 3(분석/투자).

## 2026-09-21 beUI 3차 Task 3: 분석·투자 화면

- 변경: 분석/투자 카드 19곳을 `Card`로, 버튼 11곳을 `Button`으로, 투자 입력 6곳·분석 월 선택 1곳을 `TextInput`/`Select`로 치환. `Card`에 `aside` 추가(+테스트).
- scss: `analysis-year-control` 리터럴 28px 버튼 규칙 삭제(sm 32px 토큰 적용), `analysis-month-select` 겹치는 높이/테두리 선언 삭제, `invest-summary > .card`를 `.ui-card`로 이전, 표 배지 min-height 예외에 이유 주석.
- 검증: npm test 230 통과, lint/build 통과, e2e는 기존 실패 2건(public-auth-demo:51)만, 데모 화면 1440/390 라이트·다크 측정(컨트롤 40px, sm 32px, 가로 오버플로 0)과 스크린샷 확인.
- 남음: Task 4(문의·마이페이지).

## 2026-09-21 beUI 3차 Task 4: 문의·마이페이지

- 변경: 문의 카드 4곳·마이페이지 카드 6곳(Profile/Password/Consent/Withdraw, 데모 안내, 내 카테고리)을 `Card`로, 버튼 8곳을 `Button`으로, input 5곳·textarea 2곳·select 1곳을 `TextInput`/`Textarea`/`Select`로 치환. 새 문의 폼은 `Card`(section) 안에 `<form>`을 두는 구조로 변경.
- scss 변경 없음(겹치는 레거시 규칙 없음). 기존 vitest 수정 없이 통과.
- 검증: npm test 230, lint, build 통과. e2e는 기존 public-auth-demo:51 2건만 실패. 데모 모드에서는 안내 카드만 렌더되어 1440/390 라이트·다크로 카드 확인, 가로 오버플로 0.
- 한계: 실제 폼(입력/버튼/textarea)은 실계정이 필요해 렌더 높이를 측정하지 못함(토큰 규칙상 40px/48px 예상).

## Task 5 공통 폼·모달·CategoryManager (beUI 3차)
- CategoryManager: 버튼 11개 → `Button`, 입력 2개 → `TextInput`, scss 중복 선언 제거(입력 40px, 추가 버튼 md 40px, sm 32px 측정).
- AppAlertProvider 확인/취소 버튼 → `Button`(autoFocus, role 유지). SideMenu는 전부 커스텀 클래스 버튼이라 미변경, Modal은 버튼 없음.
- ExpenseForm/ExpenseList/CalendarView는 어디서도 import되지 않는 죽은 코드라 미변경.
- 검증: vitest 230 통과, lint, build, e2e 28 통과(기존 실패 2건만).
- 남은 일: alert/confirm 다이얼로그 화면 육안 미확인.

## 공통 UI 3차 Task 6: 인증·소개·오류 화면 (Button 통일만)
- 변경: `PublicCta` 데모 버튼, `error.tsx` 다시 시도 버튼을 공통 `Button`으로 치환.
- 미변경(의도): 로그인/가입/비밀번호 재설정 등 `auth-input`·`auth-submit`·`auth-demo-button`은 인증 전용 커스텀 디자인이라 유지, `IntroCta`(intro-button)·Link 버튼·`global-error.tsx`(전역 CSS 없음)도 유지. 로그인 동작 변경 없음.
- 검증: npm test 230 통과, lint, build 통과, e2e 28 통과/기존 실패 2건(public-auth-demo:51)만.
- 남은 일: 없음(인증 폼 입력을 TextInput으로 바꾸려면 auth 디자인 토큰 정리가 선행되어야 함).
## 2026-10-15 토스트 자동 닫힘

- 변경: 공통 ToastProvider의 알림이 각각 표시된 시점부터 10초 뒤 자동으로 닫히도록 수정했습니다. 연속 등록해도 이전 알림의 만료 시간이 연장되지 않으며 수동 닫기와 기존 퇴장 애니메이션은 유지됩니다. 알림 제거 및 Provider 해제 시 타이머를 정리합니다.
- 검증: ToastProvider 대상 Vitest 4개 통과(연속 알림의 독립적인 10초 만료 포함), `npm run lint`, `npm run build` 통과. 최초 테스트는 샌드박스 임시 파일 EPERM으로 실행되지 않아 일반 권한으로 재실행했습니다.
- 남음: 실제 브라우저에서 데스크톱·모바일 확인 및 배포는 수행하지 않았습니다. 스타일·레이아웃 변경은 없습니다.
- 배포 준비: 전체 `npm test` 54개 파일·232개 테스트 통과. 사용자 요청으로 이번 토스트 변경만 `main`에 커밋·푸시하여 Vercel 자동 배포를 진행합니다.

## 2026-09-23 적금 납입일 자동 집계

- 저장된 적금 납입 상태가 `scheduled`여도 납입일이 오늘 또는 이전이면 화면에서 `paid`로 해석하도록 공통 함수(`src/lib/savingsPaymentStatus.ts`)를 추가했습니다. 대시보드와 월별 분석 내역 모두 이 기준을 사용합니다. 미래 납입과 취소·건너뜀 상태는 그대로 유지합니다.
- 9월 11일 500,000원 적금이 9월 23일에 예정으로 남아 합계에서 빠지는 사례를 회귀 테스트로 추가했습니다.
- 검증: 대상 Vitest 6개 및 전체 `npm test` 231개 통과, `npm run lint` 통과, `npm run build` 통과.
- 남음: 로그인 계정의 실제 데이터 화면은 로컬에서 재현하지 못했습니다.
- 배포: `5cc87da`를 `origin/main`에 푸시했습니다. GitHub의 Vercel 커밋 상태 `success`, `https://monibuk.com/` HTTP 200을 확인했습니다.

## 2026-11-05 대시보드 상세내용 카테고리 필터 설계

- 설계 확정: `docs/superpowers/specs/2026-11-05-dashboard-detail-filter-design.md`. 제목 → Multi Select 필터 → `총 N건 · 수입 · 지출` 요약 → 테이블.
- beUI Multi Select를 Sass+motion으로 포팅. Center Morph Modal·Date Range Picker는 별도 작업.
- 구현: 공통 `src/components/ui/MultiSelect.tsx`(검색·칩·키보드·combobox ARIA·reduced-motion, 모바일은 "첫 칩 외 N개" 축약), `dashboardSummary.ts`에 `getDetailFilterCategories`(앞쪽 이모지 무시 가나다순)·`filterDetailItemsByCategories`·`getDetailFilterSummary` 추가. HomeClient 상세내용에 필터·요약 연결, 필터 변경 시 일괄 삭제 선택 초기화, 월이 바뀌면 필터 초기화.
- 요약 규칙: 건수는 보이는 행 전체, 금액은 예정·건너뜀·일시정지 제외(대시보드 요약 카드와 같은 기준), 적금·투자는 "저축"으로 분리.
- 검증: npm test 241 통과, lint, build 통과. 데모 모드로 데스크톱·모바일(375px) 육안 확인(전체 합계가 요약 카드와 일치, 식비+교통비 필터 3건·166,000원).
- 추가: 요약 줄에 `padding: 0 5px`.
- 남음: e2e 미실행. Center Morph Modal·Date Range Picker는 별도 작업.
