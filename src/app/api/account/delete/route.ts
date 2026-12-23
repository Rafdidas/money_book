import { NextResponse } from "next/server";

import { CROSS_ORIGIN_FAILURE, isSameOriginRequest, readJsonObject } from "@/lib/security/request-guard";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { verifyPassword } from "@/lib/supabase/verify-password";

export const runtime = "nodejs";

const MAX_PASSWORD_LENGTH = 1024;
const MAX_BODY_BYTES = 8 * 1024;

export async function POST(request: Request) {
  // 다른 사이트가 사용자의 쿠키로 탈퇴를 요청하지 못하게 세션을 읽기 전에 거절한다.
  if (!isSameOriginRequest(request.headers, process.env.NEXT_PUBLIC_SITE_URL)) {
    const { status, code, message } = CROSS_ORIGIN_FAILURE;
    return NextResponse.json({ error: message, code }, { status });
  }

  const supabase = await createClient();

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  // 삭제 대상은 반드시 서버가 세션에서 확인한 사용자여야 한다.
  // 본문에서는 비밀번호만 읽는다. id나 이메일을 받으면 남의 계정을 지우거나
  // 확인 대상을 바꿀 수 있다.
  if (error || !user) {
    return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  }

  const parsed = await readJsonObject(request, MAX_BODY_BYTES);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.message, code: parsed.code }, { status: parsed.status });
  }
  const { password } = parsed.body;

  if (typeof password !== "string" || !password || password.length > MAX_PASSWORD_LENGTH) {
    return NextResponse.json({ error: "비밀번호를 입력해주세요." }, { status: 400 });
  }

  // 화면의 비밀번호 확인은 우회할 수 있으므로 서버가 세션 사용자의 이메일로 다시 확인한다.
  // 세션 쿠키만 가진 사람이 비밀번호 없이 계정을 지우지 못하게 하려는 단계다.
  if (!user.email || !(await verifyPassword(user.email, password))) {
    return NextResponse.json(
      { error: "비밀번호가 올바르지 않습니다.", code: "INVALID_PASSWORD" },
      { status: 403 },
    );
  }

  const service = createServiceClient();
  const { error: deleteError } = await service.auth.admin.deleteUser(user.id);

  if (deleteError) {
    return NextResponse.json({ error: "계정을 삭제하지 못했습니다." }, { status: 500 });
  }

  // 마이그레이션(ON DELETE CASCADE)이 아직 적용되지 않았을 수 있으므로,
  // 사용자가 이미 삭제된 뒤에도 남을 수 있는 expenses 행을 서비스 롤로 직접 정리한다.
  // 마이그레이션이 적용된 이후에는 0건 삭제로 끝나는 안전한 중복 작업이 된다.
  const { error: expensesError } = await service.from("expenses").delete().eq("user_id", user.id);

  if (expensesError) {
    // 계정 자체는 이미 삭제되었으므로 요청을 실패로 처리하지 않고, 정리 실패만 best-effort로 보고한다.
    return NextResponse.json({ ok: true, warning: "일부 데이터를 정리하지 못했습니다." });
  }

  return NextResponse.json({ ok: true });
}
