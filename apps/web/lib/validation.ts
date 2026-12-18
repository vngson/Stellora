import { z } from "zod";
export const password = z
  .string()
  .min(12, "Mật khẩu cần ít nhất 12 ký tự.")
  .max(128);
export const accountSchema = z.object({
  name: z.string().trim().min(1).max(80),
  email: z.email(),
  role: z.enum(["admin", "user"]),
  password: password.optional(),
  status: z.enum(["active", "blocked"]).optional(),
  confirmEmail: z.email().optional(),
  reason: z.string().max(500).optional(),
});
export const idSchema = z.uuid();
export function protectAccount(
  actor: string,
  target: { id: string; role: string; status: string },
  action: string,
  activeAdmins: number,
  nextRole?: string,
) {
  if (
    actor === target.id &&
    (["block", "delete"].includes(action) ||
      (action === "update" && nextRole && nextRole !== "admin"))
  )
    throw Error("Không thể tự khóa, xóa hoặc hạ quyền chính mình.");
  if (
    target.role === "admin" &&
    target.status === "active" &&
    activeAdmins <= 1 &&
    (["block", "delete"].includes(action) ||
      (action === "update" && nextRole === "user"))
  )
    throw Error("Không thể thay đổi quản trị viên cuối cùng.");
}
export function fresh(at: string | null) {
  if (!at) return "Chưa có vị trí";
  const min = (Date.now() - Date.parse(at)) / 60000;
  return min <= 10 ? "Vị trí mới" : min <= 30 ? "Cập nhật chậm" : "Vị trí cũ";
}
