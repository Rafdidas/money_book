import { toDataError } from "@/lib/api/session";

export const PAGE_SIZE = 1000;

type PageResult = {
  data: unknown;
  error: { message?: string; code?: string } | null;
  count?: number | null;
};

// 요청당 행 수 상한이 있어 나눠 읽는다. 정확한 전체 건수는 첫 페이지에서만 요청한다.
export const fetchAllRows = async <T extends { id: string }>(
  fetchPage: (from: number, to: number, count?: "exact") => PromiseLike<PageResult>,
) => {
  // 페이지 사이에 행이 추가되면 같은 행이 다시 올 수 있어 id로 거른다.
  const rows = new Map<string, T>();
  let offset = 0;
  let total: number | null = null;

  while (true) {
    const { data, error, count } = await fetchPage(
      offset,
      offset + PAGE_SIZE - 1,
      offset ? undefined : "exact",
    );

    // 페이지 사이에 행이 삭제되어 범위를 벗어났으면 목록의 끝이다.
    if (offset && error?.code === "PGRST103") break;
    if (error) throw toDataError(error);

    const page = (data || []) as T[];
    const previousSize = rows.size;
    page.forEach((row) => rows.set(row.id, row));

    if (!offset) total = count ?? null;
    offset += page.length;

    // 새 행이 없으면 멈춰 무한 반복을 막는다.
    if (rows.size === previousSize || (total !== null && rows.size >= total)) break;
  }

  return [...rows.values()];
};
