import { act, cleanup, fireEvent, render, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import InquiriesPage from "./page";

const mocks = vi.hoisted(() => ({
  alert: vi.fn(),
  api: {
    answerInquiry: vi.fn(),
    createInquiry: vi.fn(),
    getCurrentProfileRole: vi.fn(),
    getInquiries: vi.fn(),
    markInquiryAnswerAsRead: vi.fn(),
  },
  appData: {
    displayName: "테스트",
    displayEmail: "test@example.com",
    isDemoMode: false,
    isAuthResolved: true,
  },
}));

vi.mock("@/app/providers", () => ({ useAppData: () => mocks.appData }));
vi.mock("@/components/app-alert/AppAlertProvider", () => {
  const value = { alert: mocks.alert };
  return { useAppAlert: () => value };
});
vi.mock("@/components/common/SideMenu", () => ({ default: () => null }));
vi.mock("@/lib/api/inquiries", () => mocks.api);

const inquiry = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  user_email: `${id}@example.com`,
  title: `제목 ${id}`,
  content: `내용 ${id}`,
  status: "PENDING",
  answer_title: null,
  answer_content: null,
  answered_at: null,
  answer_read_at: null,
  created_at: "2026-03-01T00:00:00.000Z",
  ...extra,
});
const answered = inquiry("b", { status: "ANSWERED", answer_title: "답 b", answer_content: "본문 b" });
const page = (items: unknown[], hasMore = false) => ({
  items,
  hasMore,
  nextCursor: hasMore ? { id: "cursor" } : null,
});

const flush = () => act(async () => {});

const setup = async () => {
  const view = render(<InquiriesPage />);
  await flush();
  const screen = within(view.container);
  return {
    ...view,
    screen,
    click: async (name: RegExp) => {
      fireEvent.click(screen.getByRole("button", { name }));
      await flush();
    },
    answerTitle: () => screen.getByLabelText("답변 제목") as HTMLInputElement,
    answerContent: () => screen.getByLabelText("답변 내용") as HTMLTextAreaElement,
    refresh: async () => {
      view.rerender(<InquiriesPage />);
      await flush();
    },
  };
};

beforeEach(() => {
  mocks.alert.mockReset();
  mocks.api.getCurrentProfileRole.mockReset().mockResolvedValue("ADMIN");
  mocks.api.getInquiries.mockReset().mockResolvedValue(page([inquiry("a"), answered]));
  mocks.api.answerInquiry.mockReset();
  mocks.api.createInquiry.mockReset();
  mocks.api.markInquiryAnswerAsRead.mockReset().mockResolvedValue(undefined);
  Object.assign(mocks.appData, { isDemoMode: false, isAuthResolved: true });
});

afterEach(cleanup);

describe("문의 화면 불러오기", () => {
  it("인증 뒤에 권한과 목록을 한 번 불러오고 그동안 안내 문구를 보인다", async () => {
    let resolve!: (value: unknown) => void;
    mocks.api.getInquiries.mockReturnValue(new Promise((yes) => (resolve = yes)));
    mocks.appData.isAuthResolved = false;
    const view = await setup();
    expect(view.container).toBeEmptyDOMElement();
    expect(mocks.api.getInquiries).not.toHaveBeenCalled();

    mocks.appData.isAuthResolved = true;
    await view.refresh();
    expect(view.screen.getByText("문의 목록을 불러오는 중입니다.")).toBeInTheDocument();

    resolve(page([inquiry("a")]));
    await flush();
    expect(view.screen.queryByText("문의 목록을 불러오는 중입니다.")).toBeNull();
    expect(view.screen.getByRole("heading", { name: "제목 a" })).toBeInTheDocument();
    expect(mocks.api.getInquiries).toHaveBeenCalledTimes(1);
  });

  it("데모 모드는 요청하지 않고, 해제하면 불러온다", async () => {
    mocks.appData.isDemoMode = true;
    const view = await setup();
    expect(view.screen.getByText("문의하기는 로그인 후 이용할 수 있습니다.")).toBeInTheDocument();
    expect(mocks.api.getInquiries).not.toHaveBeenCalled();

    mocks.appData.isDemoMode = false;
    await view.refresh();
    expect(view.screen.getByRole("heading", { name: "제목 a" })).toBeInTheDocument();
  });

  it("실패하면 알리고 로딩을 끝낸다", async () => {
    mocks.api.getInquiries.mockRejectedValue(new Error("조회 실패"));
    const view = await setup();

    expect(mocks.alert.mock.calls).toEqual([["조회 실패"]]);
    expect(view.screen.queryByText("문의 목록을 불러오는 중입니다.")).toBeNull();
  });
});

describe("문의 등록", () => {
  it("등록 버튼을 누르면 저장하고 목록에 보인다", async () => {
    mocks.api.getCurrentProfileRole.mockResolvedValue("USER");
    mocks.api.getInquiries.mockResolvedValue(page([]));
    mocks.api.createInquiry.mockResolvedValue(inquiry("new"));
    const view = await setup();
    fireEvent.change(view.screen.getByLabelText(/^제목/), { target: { value: " 새 문의 " } });
    fireEvent.change(view.screen.getByLabelText(/^내용/), { target: { value: "열 글자가 넘는 문의 내용입니다" } });
    await view.click(/^문의 등록$/);

    expect(mocks.api.createInquiry.mock.calls).toEqual([
      [{ title: "새 문의", content: "열 글자가 넘는 문의 내용입니다" }],
    ]);
    expect(view.screen.getByRole("heading", { name: "제목 new" })).toBeInTheDocument();
  });
});

describe("문의 화면 답변 입력", () => {
  it("선택한 문의의 답변으로 채우고, 다른 문의를 골랐다 돌아오면 다시 채운다", async () => {
    const view = await setup();
    expect(view.answerTitle().value).toBe("");

    await view.click(/제목 b/);
    expect(view.answerTitle().value).toBe("답 b");
    expect(view.answerContent().value).toBe("본문 b");

    fireEvent.change(view.answerTitle(), { target: { value: "수정 중" } });
    await view.click(/제목 a/);
    expect(view.answerTitle().value).toBe("");
    await view.click(/제목 b/);
    expect(view.answerTitle().value).toBe("답 b");
  });

  it("더 보기처럼 선택과 무관한 갱신에는 입력을 유지한다", async () => {
    mocks.api.getInquiries.mockResolvedValueOnce(page([inquiry("a")], true));
    mocks.api.getInquiries.mockResolvedValueOnce(page([answered]));
    const view = await setup();
    fireEvent.change(view.answerTitle(), { target: { value: "작성 중" } });
    fireEvent.change(view.answerContent(), { target: { value: "작성 중 본문" } });

    await view.click(/더 보기/);

    expect(view.screen.getByRole("button", { name: /제목 b/ })).toBeInTheDocument();
    expect(view.answerTitle().value).toBe("작성 중");
    expect(view.answerContent().value).toBe("작성 중 본문");
  });

  it("선택한 문의가 저장 결과로 바뀌면 저장된 값으로 채운다", async () => {
    mocks.api.answerInquiry.mockResolvedValue(
      inquiry("a", { status: "ANSWERED", answer_title: "저장 제목", answer_content: "저장 본문" }),
    );
    const view = await setup();
    fireEvent.change(view.answerTitle(), { target: { value: "  저장 제목  " } });
    fireEvent.change(view.answerContent(), { target: { value: "저장 본문" } });
    await view.click(/^답변 저장$/);

    expect(mocks.api.answerInquiry.mock.calls).toEqual([
      ["a", { answerTitle: "저장 제목", answerContent: "저장 본문" }],
    ]);
    expect(view.answerTitle().value).toBe("저장 제목");
  });

  it("일반 회원은 읽지 않은 답변을 읽음 처리한다", async () => {
    mocks.api.getCurrentProfileRole.mockResolvedValue("USER");
    mocks.api.getInquiries.mockResolvedValue(page([answered]));
    await setup();

    expect(mocks.api.markInquiryAnswerAsRead.mock.calls).toEqual([["b"]]);
  });
});
