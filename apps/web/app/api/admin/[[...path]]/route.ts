import "server-only";
import { createClient } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";
import {
  accountSchema,
  idSchema,
  password,
  protectAccount,
} from "@/lib/validation";
export const dynamic = "force-dynamic";
const fail = (message: string, status = 400) =>
  NextResponse.json(
    { error: message },
    { status, headers: { "Cache-Control": "no-store" } },
  );
async function handle(
  req: NextRequest,
  { params }: { params: Promise<{ path?: string[] }> },
) {
  try {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
      key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
      secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key || !secret)
      return fail("Chưa cấu hình Supabase phía máy chủ.", 503);
    const token = req.headers.get("authorization")?.match(/^Bearer (.+)$/)?.[1];
    if (!token) return fail("Vui lòng đăng nhập.", 401);
    if (
      req.method !== "GET" &&
      req.headers.get("origin") !== new URL(req.url).origin
    )
      return fail("Nguồn yêu cầu không hợp lệ.", 403);
    const client = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const {
      data: { user },
      error: authError,
    } = await client.auth.getUser(token);
    if (authError || !user) return fail("Phiên đăng nhập đã hết hạn.", 401);
    const db = createClient(url, secret, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const sid = JSON.parse(
      Buffer.from(token.split(".")[1], "base64url").toString(),
    ).session_id;
    const { data: live } = await db.rpc("live_session", { who: user.id, sid });
    if (!live) return fail("Phiên đăng nhập đã bị thu hồi.", 401);
    const { data: actor } = await db
      .from("profiles")
      .select("id,role,status,must_change_password")
      .eq("id", user.id)
      .single();
    if (
      !actor ||
      actor.role !== "admin" ||
      actor.status !== "active" ||
      actor.must_change_password
    )
      return fail("Bạn không có quyền quản trị.", 403);
    const { data: allowed, error: rateError } = await db.rpc(
      "admin_rate_limit",
      { actor: user.id },
    );
    if (rateError) throw Error("Không kiểm tra được giới hạn truy cập.");
    if (!allowed) return fail("Thao tác quá nhanh. Thử lại sau một phút.", 429);
    const path = (await params).path || [];
    if (path[0] === "audit-logs" && req.method === "GET") {
      const { data, error } = await db
        .from("admin_audit_logs")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(100);
      if (error) throw Error("Không đọc được nhật ký.");
      const ids = [
        ...new Set(
          (data || [])
            .flatMap((log) => [log.actor_id, log.target_user_id])
            .filter(Boolean),
        ),
      ];
      const { data: names, error: nameError } = ids.length
        ? await db.from("profiles").select("id,name,email").in("id", ids)
        : { data: [], error: null };
      if (nameError) throw Error("Không đọc được tên tài khoản trong nhật ký.");
      return NextResponse.json(
        (data || []).map((log) => ({
          ...log,
          actor_name: names?.find((p) => p.id === log.actor_id)?.name || null,
          target_name:
            names?.find((p) => p.id === log.target_user_id)?.name || null,
          target_email:
            names?.find((p) => p.id === log.target_user_id)?.email || null,
        })),
        {
          headers: { "Cache-Control": "no-store" },
        },
      );
    }
    if (path[0] !== "accounts") return fail("Không tìm thấy chức năng.", 404);
    const id = path[1],
      action =
        path[2] ||
        (req.method === "DELETE"
          ? "delete"
          : req.method === "PATCH"
            ? "update"
            : "");
    if (req.method === "GET") {
      const page = Math.max(
        1,
        Math.min(10000, Number(req.nextUrl.searchParams.get("page")) || 1),
      );
      const { data, error } = await db.auth.admin.listUsers({
        page,
        perPage: 100,
      });
      if (error) throw Error("Không đọc được danh sách tài khoản.");
      const ids = data.users.map((u) => u.id);
      if (!ids.length) return NextResponse.json([]);
      const { data: profiles, error: pe } = await db
        .from("profiles")
        .select("*")
        .in("id", ids);
      if (pe) throw Error("Không đọc được hồ sơ.");
      const { data: devices, error: de } = await db
        .from("devices")
        .select("user_id")
        .in("user_id", ids)
        .is("revoked_at", null);
      if (de) throw Error("Không đọc được thiết bị.");
      return NextResponse.json(
        profiles?.map((p) => ({
          ...p,
          last_sign_in_at: data.users.find((u) => u.id === p.id)
            ?.last_sign_in_at,
          device_count: devices?.filter((d) => d.user_id === p.id).length || 0,
        })),
        { headers: { "Cache-Control": "no-store" } },
      );
    }
    const input = await req.json();
    const log = async (target: string, operation: string) => {
      const { error } = await db.from("admin_audit_logs").insert({
        actor_id: user.id,
        target_user_id: target,
        action: operation,
      });
      if (error)
        throw Error(
          "Thao tác đã thực hiện nhưng không ghi được nhật ký. Vui lòng kiểm tra.",
        );
    };
    if (!id && req.method === "POST") {
      const body = accountSchema.extend({ password }).parse(input);
      const { data, error } = await db.auth.admin.createUser({
        email: body.email,
        password: body.password,
        email_confirm: true,
        user_metadata: { name: body.name },
      });
      if (error)
        throw Error("Không tạo được tài khoản. Kiểm tra email và thử lại.");
      const { error: pe } = await db
        .from("profiles")
        .update({
          role: body.role,
          status: body.status || "active",
          must_change_password: true,
        })
        .eq("id", data.user.id);
      if (pe) throw Error("Đã tạo tài khoản nhưng chưa cập nhật được quyền.");
      if (body.status === "blocked") {
        const { error: be } = await db.auth.admin.updateUserById(data.user.id, {
          ban_duration: "876000h",
        });
        if (be) throw Error("Chưa đồng bộ được trạng thái khóa.");
      }
      await log(data.user.id, "account_created");
      return NextResponse.json({ ok: true }, { status: 201 });
    }
    idSchema.parse(id);
    const { data: target, error: te } = await db
      .from("profiles")
      .select("*")
      .eq("id", id)
      .single();
    if (te || !target) return fail("Không tìm thấy tài khoản.", 404);
    const { count } = await db
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .eq("role", "admin")
      .eq("status", "active");
    protectAccount(user.id, target, action, count || 0, input.role);
    if (action === "update" && req.method === "PATCH") {
      const body = accountSchema
        .omit({ password: true, status: true })
        .parse(input);
      const { error } = await db
        .from("profiles")
        .update({ name: body.name, email: body.email, role: body.role })
        .eq("id", id);
      if (error) throw Error(error.message);
      const { error: ae } = await db.auth.admin.updateUserById(id!, {
        email: body.email,
        email_confirm: true,
        user_metadata: { name: body.name },
      });
      if (ae) {
        await db
          .from("profiles")
          .update({ name: target.name, email: target.email, role: target.role })
          .eq("id", id);
        throw Error("Không cập nhật được email tài khoản.");
      }
      await log(id!, "account_updated");
    } else if (
      (action === "block" || action === "unblock") &&
      req.method === "POST"
    ) {
      // Database guard serializes last-admin changes and denies stale JWTs immediately.
      const { error } = await db
        .from("profiles")
        .update({
          status: action === "block" ? "blocked" : "active",
          blocked_at: action === "block" ? new Date().toISOString() : null,
          blocked_by: action === "block" ? user.id : null,
          block_reason:
            typeof input.reason === "string"
              ? input.reason.slice(0, 500)
              : null,
        })
        .eq("id", id);
      if (error) throw Error(error.message);
      const { error: be } = await db.auth.admin.updateUserById(id!, {
        ban_duration: action === "block" ? "876000h" : "none",
      });
      if (be)
        throw Error(
          "Đã đổi quyền dữ liệu, nhưng chưa đồng bộ được trạng thái đăng nhập. Hãy thử lại.",
        );
      await log(
        id!,
        "account_" + (action === "block" ? "blocked" : "unblocked"),
      );
    } else if (action === "reset-password" && req.method === "POST") {
      const pass = password.parse(input.password);
      const { error: guardError } = await db
        .from("profiles")
        .update({ must_change_password: true })
        .eq("id", id);
      if (guardError)
        throw Error("Không khóa được quyền dữ liệu trước khi reset.");
      const { error: revokeError } = await db.rpc("revoke_account_sessions", {
        target: id,
      });
      if (revokeError) throw Error("Không thu hồi được phiên cũ.");
      const { error } = await db.auth.admin.updateUserById(id!, {
        password: pass,
      });
      if (error) throw Error("Không đặt lại được mật khẩu.");
      const { error: pe } = await db
        .from("profiles")
        .update({ must_change_password: true })
        .eq("id", id);
      if (pe) throw Error("Không đánh dấu được yêu cầu đổi mật khẩu.");
      const { error: se } = await db.rpc("revoke_account_sessions", {
        target: id,
      });
      if (se) throw Error("Chưa thu hồi được phiên đăng nhập.");
      await log(id!, "password_reset");
    } else if (action === "delete" && req.method === "DELETE") {
      if (input.confirmEmail !== target.email)
        return fail("Email xác nhận không đúng.");
      const { count: owns } = await db
        .from("families")
        .select("id", { head: true, count: "exact" })
        .eq("owner_id", id);
      if (owns)
        return fail("Hãy chuyển quyền hoặc xóa nhóm của tài khoản trước.");
      const { error } = await db.auth.admin.deleteUser(id!);
      if (error)
        throw Error(
          "Không xóa được tài khoản. Tài khoản có thể là admin cuối cùng hoặc chủ nhóm.",
        );
      await log(id!, "account_deleted");
    } else return fail("Thao tác không hợp lệ.", 405);
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error && typeof error === "object" && "issues" in error)
      return fail("Thông tin chưa hợp lệ. Mật khẩu cần ít nhất 12 ký tự.");
    return fail(
      error instanceof Error ? error.message : "Không thực hiện được thao tác.",
    );
  }
}
export { handle as GET, handle as POST, handle as PATCH, handle as DELETE };
