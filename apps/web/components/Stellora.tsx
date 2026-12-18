"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import type { Session } from "@supabase/supabase-js";
import { configured, supabase } from "@/lib/supabase";
import { loginError } from "@/lib/auth-errors";
import type {
  Audit,
  Device,
  Family,
  Invitation,
  Member,
  Point,
  Profile,
} from "@/lib/types";
import { fresh, password } from "@/lib/validation";
import Icon from "./Icon";
import EmptyState from "./EmptyState";
import Dropdown from "./Dropdown";
const Map = dynamic(() => import("./Map"), {
  ssr: false,
  loading: () => <div className="empty">Đang tải bản đồ…</div>,
});
const routes = [
  ["map", "Bản đồ", "map"],
  ["history", "Lịch sử", "history"],
  ["family", "Gia đình", "users"],
  ["devices", "Thiết bị", "phone"],
  ["notifications", "Thông báo", "bell"],
  ["settings", "Cài đặt", "settings"],
  ["accounts", "Quản lý tài khoản", "users"],
  ["audit", "Nhật ký quản trị", "shield"],
];
const auditActions: Record<string, string> = {
  account_created: "Tạo tài khoản",
  account_updated: "Cập nhật tài khoản",
  account_blocked: "Khóa tài khoản",
  account_unblocked: "Mở khóa tài khoản",
  password_reset: "Đặt lại mật khẩu",
  account_deleted: "Xóa tài khoản",
  role_changed: "Thay đổi vai trò",
};
const date = (v: string | null | undefined) =>
  v ? new Date(v).toLocaleString("vi-VN") : "Chưa có";
function Field({
  label,
  name,
  type = "text",
  value = "",
  required = true,
}: {
  label: string;
  name: string;
  type?: string;
  value?: string;
  required?: boolean;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="field">
      <label htmlFor={name}>{label}</label>
      <div className={type === "password" ? "password-row" : undefined}>
        <input
          id={name}
          name={name}
          type={type === "password" && visible ? "text" : type}
          minLength={type === "password" ? 12 : undefined}
          defaultValue={value}
          required={required}
          maxLength={type === "password" ? 128 : 100}
          autoComplete={type === "password" ? "new-password" : undefined}
        />
        {type === "password" && (
          <button
            type="button"
            aria-label={(visible ? "Ẩn " : "Hiện ") + label.toLowerCase()}
            aria-pressed={visible}
            onClick={() => setVisible(!visible)}
          >
            {visible ? "Ẩn" : "Hiện"}
          </button>
        )}
      </div>
    </div>
  );
}
export default function Stellora({
  initialPage = "map",
}: {
  initialPage?: string;
}) {
  const [session, setSession] = useState<Session | null>(null),
    [ready, setReady] = useState(!configured),
    [profile, setProfile] = useState<Profile | null>(null);
  const [page, setPage] = useState(initialPage),
    [dark, setDark] = useState(false),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [loadError, setLoadError] = useState("");
  const [families, setFamilies] = useState<Family[]>([]),
    [fid, setFid] = useState(""),
    [members, setMembers] = useState<Member[]>([]),
    [profiles, setProfiles] = useState<Profile[]>([]),
    [devices, setDevices] = useState<Device[]>([]),
    [points, setPoints] = useState<Point[]>([]),
    [invitations, setInvitations] = useState<Invitation[]>([]);
  const [selected, setSelected] = useState(""),
    [query, setQuery] = useState(""),
    [day, setDay] = useState(new Date().toLocaleDateString("en-CA")),
    [history, setHistory] = useState<Point[]>([]),
    [historyMore, setHistoryMore] = useState(false);
  const [accounts, setAccounts] = useState<Profile[]>([]),
    [audit, setAudit] = useState<Audit[]>([]),
    [status, setStatus] = useState("all"),
    [role, setRole] = useState("all"),
    [accountPage, setAccountPage] = useState(1),
    [serverPage, setServerPage] = useState(1),
    [adminLoading, setAdminLoading] = useState(false),
    [adminError, setAdminError] = useState(""),
    [adminReload, setAdminReload] = useState(0);
  const [modal, setModal] = useState<{
      kind: string;
      target?: Profile | Device | Family;
    } | null>(null),
    [showPassword, setShowPassword] = useState(false),
    [now, setNow] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null),
    generation = useRef(0);
  const clear = useCallback((keepProfile = false) => {
    generation.current++;
    if (!keepProfile) setProfile(null);
    setProfiles([]);
    setFamilies([]);
    setMembers([]);
    setDevices([]);
    setPoints([]);
    setHistory([]);
    setAccounts([]);
    setAudit([]);
    setAdminError("");
    setAdminLoading(false);
    setInvitations([]);
    setModal(null);
  }, []);
  useEffect(() => {
    setNow(Date.now());
    setDark(localStorage.getItem("stellora-theme") === "dark");
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setReady(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, s) => {
      if (!s) clear();
      setSession(s);
      setReady(true);
    });
    return () => data.subscription.unsubscribe();
  }, [clear]);
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    localStorage.setItem("stellora-theme", dark ? "dark" : "light");
  }, [dark]);
  useEffect(() => {
    if (modal) {
      setMessage("");
      dialog.current?.showModal();
    } else dialog.current?.close();
  }, [modal]);
  const logout = useCallback(async () => {
    clear();
    setSession(null);
    await supabase?.auth.signOut({ scope: "local" });
  }, [clear]);
  const load = useCallback(async () => {
    if (!supabase || !session) return;
    const version = ++generation.current;
    const current = await supabase
      .from("profiles")
      .select("*")
      .eq("id", session.user.id)
      .single();
    if (version !== generation.current) return;
    if (current.error) {
      // Clear sensitive data on a failed permission check without remounting the map.
      clear(true);
      setLoadError("Không tải được hồ sơ. Kiểm tra kết nối và thử lại.");
      return;
    }
    if (current.data.status !== "active") {
      await logout();
      setMessage("Tài khoản đã bị khóa. Liên hệ quản trị viên.");
      return;
    }
    setProfile(current.data);
    setNow(Date.now());
    if (current.data.must_change_password) {
      setFamilies([]);
      setDevices([]);
      setPoints([]);
      setHistory([]);
      return;
    }
    const results = await Promise.all([
      supabase.from("families").select("*"),
      supabase.from("family_members").select("*"),
      supabase.from("profiles").select("*"),
      supabase.from("devices").select("*").order("created_at"),
      supabase.from("latest_locations").select("*"),
      supabase.from("invitations").select("*"),
    ]);
    if (version !== generation.current) return;
    if (results.some((r) => r.error)) {
      setProfiles([]);
      setMembers([]);
      setDevices([]);
      setPoints([]);
      setHistory([]);
      setLoadError(
        "Không tải được dữ liệu. Kiểm tra kết nối hoặc cấu hình Supabase rồi thử lại.",
      );
      return;
    }
    setFamilies(results[0].data || []);
    setMembers(results[1].data || []);
    setProfiles(results[2].data || []);
    setDevices(results[3].data || []);
    setPoints(results[4].data || []);
    setInvitations(results[5].data || []);
    setLoadError("");
  }, [session, clear, logout]);
  useEffect(() => {
    if (!session) return;
    void load();
    const timer = setInterval(() => void load(), 15000);
    const channel = supabase!
      .channel("stellora-live")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "latest_locations" },
        () => void load(),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "devices" },
        () => void load(),
      )
      .subscribe();
    return () => {
      clearInterval(timer);
      void supabase!.removeChannel(channel);
    };
  }, [session, load]);
  const family = families.find((f) => f.id === fid) || families[0];
  const familyMembers = members.filter((m) => m.family_id === family?.id);
  const mine = familyMembers.find((m) => m.user_id === profile?.id);
  const owner = family?.owner_id === profile?.id;
  const familyDevices = devices.filter(
    (d) =>
      d.user_id === profile?.id ||
      familyMembers.some((m) => m.user_id === d.user_id),
  );
  const alerts = familyDevices.filter(
    (d) =>
      !d.revoked_at &&
      ((d.battery_level ?? 100) < 20 ||
        !d.last_seen_at ||
        now - Date.parse(d.last_seen_at) > 30 * 60000),
  );
  const visibleDevices = familyDevices.filter((d) =>
    (d.name + " " + (profiles.find((p) => p.id === d.user_id)?.name || ""))
      .toLowerCase()
      .includes(query.toLowerCase()),
  );
  const device =
    familyDevices.find((d) => d.id === selected) || familyDevices[0];
  const point = points.find((p) => p.device_id === device?.id);
  const mapPoints = familyDevices.flatMap((d) => {
    const point = points.find((p) => p.device_id === d.id);
    return point ? [point] : [];
  });
  const rpc = async (name: string, args: Record<string, unknown>) => {
    const { error } = await supabase!.rpc(name, args);
    if (error) throw Error(error.message);
  };
  const perform = async (fn: () => Promise<void>) => {
    setBusy(true);
    setMessage("");
    try {
      await fn();
      setModal(null);
      await load();
      setMessage("Đã lưu thay đổi.");
    } catch (e) {
      setMessage(
        e instanceof Error ? e.message : "Không thực hiện được thao tác.",
      );
    } finally {
      setBusy(false);
    }
  };
  const adminFetch = useCallback(
    async (path: string, method = "GET", body?: unknown) => {
      const token = session?.access_token;
      if (!token)
        throw Error("Phiên đăng nhập không khả dụng. Vui lòng đăng nhập lại.");
      const res = await fetch("/api/admin/" + path, {
        method,
        cache: "no-store",
        signal: method === "GET" ? AbortSignal.timeout(20000) : undefined,
        headers: {
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
        },
        body: body ? JSON.stringify(body) : undefined,
      });
      const json = await res.json();
      if (!res.ok) throw Error(json.error || "Không thực hiện được yêu cầu.");
      return json;
    },
    [session?.access_token],
  );
  useEffect(() => {
    setAccounts([]);
    setAudit([]);
    setAdminError("");
    if (
      !session?.user.id ||
      profile?.role !== "admin" ||
      profile.must_change_password ||
      profile.status !== "active" ||
      !["accounts", "audit"].includes(page)
    ) {
      setAdminLoading(false);
      return;
    }
    let alive = true;
    let pending = false;
    const refresh = async () => {
      if (pending) return;
      pending = true;
      setAdminLoading(true);
      setAdminError("");
      try {
        const data = await adminFetch(
          page === "accounts" ? "accounts?page=" + serverPage : "audit-logs",
        );
        if (!Array.isArray(data))
          throw Error("Dữ liệu quản trị không hợp lệ. Vui lòng thử lại.");
        if (alive) {
          if (page === "accounts") {
            setAccounts(data);
            setAccountPage((current) =>
              Math.min(current, Math.max(1, Math.ceil(data.length / 8))),
            );
          } else setAudit(data);
        }
      } catch (error) {
        if (alive) {
          setAccounts([]);
          setAudit([]);
          setAdminError(
            error instanceof Error && error.name !== "TimeoutError"
              ? error.message
              : "Yêu cầu quá lâu. Kiểm tra kết nối và thử lại.",
          );
        }
      } finally {
        pending = false;
        if (alive) setAdminLoading(false);
      }
    };
    void refresh();
    const timer = setInterval(() => void refresh(), 60000);
    const focus = () => void refresh();
    window.addEventListener("focus", focus);
    return () => {
      alive = false;
      clearInterval(timer);
      window.removeEventListener("focus", focus);
    };
  }, [
    page,
    session?.user.id,
    profile?.role,
    profile?.must_change_password,
    profile?.status,
    serverPage,
    adminFetch,
    adminReload,
  ]);
  const loadHistory = async (append = false) => {
    if (!supabase || !device || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return;
    const stamp = generation.current,
      start = new Date(day + "T00:00:00"),
      end = new Date(start);
    end.setDate(end.getDate() + 1);
    const offset = append ? history.length : 0;
    const { data, error } = await supabase
      .from("location_history")
      .select("*")
      .eq("device_id", device.id)
      .gte("recorded_at", start.toISOString())
      .lt("recorded_at", end.toISOString())
      .order("recorded_at")
      .range(offset, offset + 499);
    if (stamp !== generation.current) return;
    if (error) {
      setHistory([]);
      setMessage("Không tải được lịch sử.");
      return;
    }
    setHistory(append ? [...history, ...(data || [])] : data || []);
    setHistoryMore(data?.length === 500);
  };
  const historyDeviceId = device?.id;
  useEffect(() => {
    setHistory([]);
    setHistoryMore(false);
  }, [page, historyDeviceId, day]);
  useEffect(() => {
    // Refresh in place; clearing first would unmount the history map on every poll.
    if (
      page === "history" &&
      historyDeviceId &&
      /^\d{4}-\d{2}-\d{2}$/.test(day)
    ) {
      let alive = true;
      const start = new Date(day + "T00:00:00"),
        end = new Date(start);
      end.setDate(end.getDate() + 1);
      supabase!
        .from("location_history")
        .select("*")
        .eq("device_id", historyDeviceId)
        .gte("recorded_at", start.toISOString())
        .lt("recorded_at", end.toISOString())
        .order("recorded_at")
        .limit(500)
        .then(({ data, error }) => {
          if (alive) {
            setHistory(data || []);
            setHistoryMore(data?.length === 500);
            if (error) setMessage("Không tải được lịch sử.");
          }
        });
      return () => {
        alive = false;
      };
    }
  }, [page, historyDeviceId, day, points]);
  const btn = (
    text: string,
    fn: () => void,
    icon?: string,
    primary = false,
  ) => (
    <button
      type="button"
      disabled={busy}
      className={primary ? "primary" : ""}
      onClick={fn}
    >
      {icon && <Icon name={icon} />} {text}
    </button>
  );
  const head = (title: string, subtitle: string, action?: React.ReactNode) => (
    <div className="head">
      <div>
        <h1>{title}</h1>
        <p>{subtitle}</p>
      </div>
      {action}
    </div>
  );
  const empty = (
    title: string,
    description?: string,
    icon?: string,
    action?: React.ReactNode,
  ) => (
    <div className="panel">
      <EmptyState
        title={title}
        description={description}
        icon={icon}
        action={action}
      />
    </div>
  );
  const name = (uid: string) =>
    profiles.find((p) => p.id === uid)?.name || "Thành viên";
  const deviceControls = (d: Device) => (
    <div className="row wrap">
      {btn("Đổi tên", () => setModal({ kind: "renameDevice", target: d }))}
      {btn("Xóa lịch sử", () => setModal({ kind: "clear", target: d }))}
      {!d.revoked_at &&
        btn("Thu hồi", () => setModal({ kind: "revoke", target: d }))}
    </div>
  );
  const changeSharing = (location: boolean, hist: boolean) =>
    void perform(() =>
      rpc("family_action", {
        operation: "sharing",
        fid: family?.id,
        location,
        history: hist,
      }),
    );
  const toggle = (
    label: string,
    on: boolean,
    fn: () => void,
    disabled = false,
  ) => (
    <button
      className="toggle"
      role="switch"
      aria-label={label}
      aria-checked={on}
      disabled={busy || disabled}
      onClick={fn}
    />
  );
  const passwordForm = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    void perform(async () => {
      const pass = password.parse(f.get("password"));
      if (pass !== f.get("confirm")) throw Error("Hai mật khẩu chưa khớp.");
      const { error } = await supabase!.auth.updateUser({ password: pass });
      if (error)
        throw Error("Không đổi được mật khẩu. Hãy đăng nhập lại và thử lại.");
      await rpc("complete_password_change", {});
    });
  };
  const showMessage = message && (
    <div className="app-message" role="status">
      {message}
      <button aria-label="Đóng thông báo" onClick={() => setMessage("")}>
        ×
      </button>
    </div>
  );
  if (!ready)
    return <main className="empty">Đang khôi phục phiên đăng nhập…</main>;
  if (!session)
    return (
      <main className="login-layout">
        <section className="panel login-card">
          <div className="login-brand">
            <img
              src="/brand-0.webp"
              width="144"
              height="144"
              alt="Logo Stellora"
            />
          </div>
          <h1>Chào mừng trở lại</h1>
          <p className="muted">
            Đăng nhập bằng tài khoản được quản trị viên cấp.
          </p>
          {!configured && (
            <div className="notice">
              Chưa kết nối Supabase. Cấu hình URL và khóa dự án theo README để
              đăng nhập.
            </div>
          )}
          <form
            className="formgrid"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!supabase) return;
              const f = new FormData(e.currentTarget);
              setBusy(true);
              setMessage("");
              const { error } = await supabase.auth.signInWithPassword({
                email: String(f.get("email")).trim(),
                password: String(f.get("password")),
              });
              setBusy(false);
              if (error) setMessage(loginError(error));
            }}
          >
            <div className="field">
              <label htmlFor="email">Email</label>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="username"
                required
              />
            </div>
            <div className="field">
              <label htmlFor="password">Mật khẩu</label>
              <div className="password-row">
                <input
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                />
                <button
                  type="button"
                  aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                  onClick={() => setShowPassword(!showPassword)}
                >
                  {showPassword ? "Ẩn" : "Hiện"}
                </button>
              </div>
            </div>
            <button className="primary" disabled={busy || !configured}>
              {busy ? "Đang đăng nhập…" : "Đăng nhập"}
            </button>
          </form>
          <small>Cần cấp lại mật khẩu? Liên hệ quản trị viên gia đình.</small>
          {showMessage}
        </section>
      </main>
    );
  if (!profile)
    return (
      <main className="empty">
        <h1>Stellora</h1>
        <p>{loadError || "Đang tải hồ sơ…"}</p>
        {btn("Thử lại", () => void load())}
        {btn("Đăng xuất", () => void logout())}
        {showMessage}
      </main>
    );
  if (profile.must_change_password)
    return (
      <main className="login-layout">
        <section className="panel login-card">
          <h1>Đổi mật khẩu</h1>
          <p>Hãy thay mật khẩu tạm thời trước khi sử dụng Stellora.</p>
          <form className="formgrid" onSubmit={passwordForm}>
            <Field
              label="Mật khẩu mới (ít nhất 12 ký tự)"
              name="password"
              type="password"
            />
            <Field label="Nhập lại mật khẩu" name="confirm" type="password" />
            <button className="primary" disabled={busy}>
              Lưu mật khẩu mới
            </button>
          </form>
          {btn("Đăng xuất", () => void logout())}
          {showMessage}
        </section>
      </main>
    );
  const filteredAccounts = accounts.filter(
    (a) =>
      (a.name + " " + a.email).toLowerCase().includes(query.toLowerCase()) &&
      (status === "all" || a.status === status) &&
      (role === "all" || a.role === role),
  );
  const openPage = (p: string) => {
    setPage(p);
    setQuery("");
    setModal(null);
  };
  async function submitModal(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget),
      kind = modal!.kind,
      target = modal!.target;
    void perform(async () => {
      if (kind === "account" || kind === "editAccount") {
        const values = Object.fromEntries(f);
        const path = kind === "account" ? "accounts" : "accounts/" + target!.id;
        await adminFetch(path, kind === "account" ? "POST" : "PATCH", values);
        setAccounts(await adminFetch("accounts?page=" + serverPage));
      } else if (kind === "resetPassword") {
        await adminFetch("accounts/" + target!.id + "/reset-password", "POST", {
          password: f.get("password"),
        });
      } else if (kind === "block" || kind === "unblock" || kind === "delete") {
        await adminFetch(
          "accounts/" + target!.id + (kind === "delete" ? "" : "/" + kind),
          kind === "delete" ? "DELETE" : "POST",
          Object.fromEntries(f),
        );
        setAccounts(await adminFetch("accounts?page=" + serverPage));
      } else if (kind === "createFamily") {
        await rpc("family_action", {
          operation: "create",
          label: f.get("name"),
        });
      } else if (kind === "invite") {
        await rpc("family_action", {
          operation: "invite",
          fid: family!.id,
          label: f.get("email"),
        });
      } else if (kind === "renameFamily") {
        await rpc("family_action", {
          operation: "rename",
          fid: family!.id,
          label: f.get("name"),
        });
      } else if (kind === "deleteFamily") {
        await rpc("family_action", { operation: "delete", fid: family!.id });
      } else if (kind === "renameDevice") {
        await rpc("device_action", {
          operation: "rename",
          did: target!.id,
          label: f.get("name"),
        });
      } else if (kind === "clear" || kind === "revoke") {
        await rpc("device_action", { operation: kind, did: target!.id });
      }
    });
  }
  const modalTitles: Record<string, string> = {
    account: "Thêm tài khoản",
    editAccount: "Chỉnh sửa tài khoản",
    resetPassword: "Đặt lại mật khẩu",
    block: "Khóa tài khoản",
    unblock: "Mở khóa tài khoản",
    delete: "Xóa tài khoản",
    createFamily: "Tạo nhóm gia đình",
    invite: "Mời thành viên",
    renameFamily: "Đổi tên gia đình",
    deleteFamily: "Xóa nhóm gia đình",
    renameDevice: "Đổi tên thiết bị",
    clear: "Xóa lịch sử",
    revoke: "Thu hồi thiết bị",
  };
  const modalActions: Record<string, string> = {
    account: "Tạo tài khoản",
    editAccount: "Lưu thay đổi",
    resetPassword: "Đặt lại mật khẩu",
    block: "Khóa tài khoản",
    unblock: "Mở khóa tài khoản",
    delete: "Xóa tài khoản",
    createFamily: "Tạo gia đình",
    invite: "Gửi lời mời",
    renameFamily: "Lưu tên gia đình",
    deleteFamily: "Xóa nhóm",
    renameDevice: "Lưu tên thiết bị",
    clear: "Xóa lịch sử",
    revoke: "Thu hồi thiết bị",
  };
  const destructiveModal =
    !!modal &&
    ["delete", "deleteFamily", "clear", "revoke", "block"].includes(modal.kind);
  return (
    <div className="shell">
      <a className="skip-link" href="#main-content">
        Đến nội dung chính
      </a>
      <aside className="sidebar">
        <div className="brand">
          <img src="/brand-0.webp" alt="Logo Stellora" />
          <div>
            <b>Stellora</b>
            <small>Kết nối gia đình</small>
          </div>
        </div>
        <div className="family-select">
          <Icon name="users" />
          <Dropdown
            aria-label="Chọn gia đình"
            value={family?.id || ""}
            onValueChange={setFid}
            options={
              families.length
                ? families.map((f) => ({ value: f.id, label: f.name }))
                : [{ value: "", label: "Chưa có gia đình" }]
            }
          />
        </div>
        <nav className="nav" aria-label="Điều hướng">
          {routes
            .filter(
              ([key]) =>
                !["accounts", "audit"].includes(key) ||
                profile.role === "admin",
            )
            .map(([key, title, icon]) => (
              <button
                key={key}
                onClick={() => openPage(key)}
                className={page === key ? "active" : ""}
                aria-current={page === key ? "page" : undefined}
                title={title}
                aria-label={title}
              >
                <Icon name={icon} />
                <span>{title}</span>
              </button>
            ))}
        </nav>
        <div className="sidebar-bottom">
          <button onClick={() => openPage("settings")}>
            <Icon name="shield" />
            <span>Quyền riêng tư</span>
          </button>
          <span>Stellora · Thuộc hệ sinh thái Faedra</span>
        </div>
      </aside>
      <div className="workspace">
        <header className="top">
          <div className="bread">
            <span>Faedra</span>
            <span>›</span>
            <span>Stellora</span>
            <span>›</span>
            <strong>{routes.find((r) => r[0] === page)?.[1]}</strong>
          </div>
          <Dropdown
            className="compact-family"
            aria-label="Chọn gia đình trên thiết bị nhỏ"
            value={family?.id || ""}
            onValueChange={setFid}
            options={
              families.length
                ? families.map((f) => ({ value: f.id, label: f.name }))
                : [{ value: "", label: "Chưa có gia đình" }]
            }
          />
          <div className="top-actions">
            <button aria-label="Đổi giao diện" onClick={() => setDark(!dark)}>
              <Icon name={dark ? "sun" : "moon"} />
            </button>
            <button
              aria-label="Thông báo"
              onClick={() => openPage("notifications")}
            >
              <Icon name="bell" />
            </button>
            <button
              className="avatar"
              aria-label="Cài đặt tài khoản"
              onClick={() => openPage("settings")}
            >
              {profile.name.slice(0, 1)}
            </button>
          </div>
        </header>
        <main
          id="main-content"
          tabIndex={-1}
          className={"screen" + (page === "map" ? " map-screen" : "")}
        >
          {loadError && (
            <div className="notice" role="alert">
              {loadError}
              {btn("Thử lại", () => void load())}
            </div>
          )}
          {page === "map" && (
            <>
              {head(
                family?.name || "Bản đồ gia đình",
                "Vị trí gần nhất của các thành viên đang chia sẻ.",
                family
                  ? btn("Làm mới", () => void load(), "refresh")
                  : btn(
                      "Tạo gia đình",
                      () => setModal({ kind: "createFamily" }),
                      "plus",
                      true,
                    ),
              )}
              <div className="map-layout">
                <section className="panel people">
                  <div className="people-head">
                    <h3>Thành viên</h3>
                    <div className="search">
                      <Icon name="search" />
                      <input
                        aria-label="Tìm thành viên"
                        placeholder="Tìm thành viên"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="member-list">
                    {visibleDevices.map((d, i) => {
                      const p = points.find((x) => x.device_id === d.id);
                      return (
                        <button
                          className={
                            "member" +
                            (device?.id === d.id ? " selected" : "") +
                            (!d.sharing ||
                            d.revoked_at ||
                            fresh(p?.recorded_at || null) !== "Vị trí mới"
                              ? " off"
                              : "")
                          }
                          key={d.id}
                          onClick={() => setSelected(d.id)}
                        >
                          <span className="avatar">{i + 1}</span>
                          <div>
                            <strong>{name(d.user_id)}</strong>
                            <p>{d.name}</p>
                            <div className="tiny">
                              <span>{fresh(p?.recorded_at || null)}</span>
                              <span>{p?.battery_level ?? "—"}%</span>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                    {!visibleDevices.length && (
                      <EmptyState
                        icon="phone"
                        title={
                          query
                            ? "Không tìm thấy thành viên"
                            : "Chưa có thiết bị chia sẻ"
                        }
                        description={
                          query
                            ? "Thử tìm bằng tên khác hoặc xóa từ khóa."
                            : "Đăng nhập Stellora trên Android, bật chia sẻ và cấp quyền vị trí."
                        }
                        action={
                          query
                            ? btn("Xóa tìm kiếm", () => setQuery(""))
                            : btn("Xem thiết bị", () => openPage("devices"))
                        }
                      />
                    )}
                  </div>
                  <div className="people-foot">
                    Chia sẻ vị trí chỉ hiển thị khi thành viên cho phép.
                  </div>
                </section>
                <section className="panel map-panel">
                  <div className="map-toolbar">
                    <b>Bản đồ gia đình</b>
                    <span className="pill">
                      {mapPoints.length} vị trí được chia sẻ
                    </span>
                  </div>
                  <Map
                    points={mapPoints}
                    selected={device?.id}
                    onSelect={setSelected}
                    dark={dark}
                  />
                  <div className="detail">
                    <div>
                      <div className="detail-title">
                        <span className="avatar">
                          {device ? name(device.user_id).slice(0, 1) : "S"}
                        </span>
                        <div>
                          <h3>
                            {device ? name(device.user_id) : "Chưa có vị trí"}
                          </h3>
                          <p>
                            {device?.name ||
                              "Kết nối thiết bị Android để bắt đầu."}
                          </p>
                        </div>
                      </div>
                      {point ? (
                        <>
                          <div className="metrics">
                            <span className="metric">
                              <Icon name="clock" />
                              {date(point.recorded_at)}
                            </span>
                            <span className="metric">
                              <Icon name="battery" />
                              {point.battery_level ?? "—"}%
                            </span>
                            <span className="metric">
                              GPS ±{point.accuracy} m
                            </span>
                          </div>
                          <p className="muted">
                            {point.address || "Chưa có địa chỉ"}
                          </p>
                          <p className="tiny">
                            {point.latitude.toFixed(6)},{" "}
                            {point.longitude.toFixed(6)} ·{" "}
                            {fresh(point.recorded_at)}
                          </p>
                          <p className="tiny">
                            Kết nối gần nhất: {date(device?.last_seen_at)}
                          </p>
                        </>
                      ) : (
                        <p className="muted">
                          Chưa có vị trí hoặc chưa được chia sẻ.
                        </p>
                      )}
                    </div>
                    {point && (
                      <div className="detail-actions">
                        <a
                          className="primary"
                          href={
                            "https://www.google.com/maps/dir/?api=1&destination=" +
                            point.latitude +
                            "," +
                            point.longitude
                          }
                          target="_blank"
                          rel="noreferrer"
                        >
                          <Icon name="nav" />
                          Chỉ đường · Google Maps
                        </a>
                        {btn("Lịch sử", () => openPage("history"), "history")}
                      </div>
                    )}
                  </div>
                </section>
              </div>
            </>
          )}
          {page === "history" && (
            <>
              {head(
                "Lịch sử vị trí",
                "Lịch sử trong 90 ngày. Đường nối điểm không phải tuyến đường chỉ dẫn.",
              )}
              <div className="panel card row wrap">
                <label>
                  Thiết bị{" "}
                  <Dropdown
                    aria-label="Thiết bị"
                    value={device?.id || ""}
                    onValueChange={setSelected}
                    options={familyDevices.map((d) => ({
                      value: d.id,
                      label: `${name(d.user_id)} · ${d.name}`,
                    }))}
                  />
                </label>
                <label>
                  Ngày{" "}
                  <input
                    type="date"
                    value={day}
                    onChange={(e) => setDay(e.target.value)}
                  />
                </label>
              </div>
              {history.length ? (
                <div className="history-layout">
                  <section className="panel card">
                    <h2>Điểm đã ghi nhận</h2>
                    <div className="timeline">
                      {history.map((p, i) => (
                        <div className="event" key={p.id}>
                          <span className="symbol">{i + 1}</span>
                          <div>
                            <b>
                              {p.latitude.toFixed(5)}, {p.longitude.toFixed(5)}
                            </b>
                            <p>
                              GPS ±{p.accuracy} m · Pin {p.battery_level ?? "—"}
                              %
                            </p>
                            <time>{date(p.recorded_at)}</time>
                          </div>
                        </div>
                      ))}
                    </div>
                    {historyMore &&
                      btn("Tải thêm điểm", () => void loadHistory(true))}
                  </section>
                  <section className="panel history-map">
                    <Map
                      points={history}
                      history
                      dark={dark}
                      viewKey={`${device?.id}:${day}`}
                    />
                  </section>
                </div>
              ) : (
                empty(
                  "Chưa có lịch sử để hiển thị",
                  "Chọn ngày có dữ liệu hoặc kiểm tra xem thành viên đã cho phép chia sẻ lịch sử chưa.",
                  "history",
                )
              )}
            </>
          )}
          {page === "family" && (
            <>
              {head(
                "Gia đình",
                "Quản lý thành viên và quyền chia sẻ tự nguyện.",
                btn(
                  "Tạo nhóm",
                  () => setModal({ kind: "createFamily" }),
                  "plus",
                  true,
                ),
              )}
              {invitations
                .filter(
                  (i) =>
                    i.user_id === profile.id &&
                    new Date(i.expires_at) > new Date(),
                )
                .map((i) => (
                  <div className="notice row wrap" key={i.id}>
                    <p>
                      Bạn có lời mời tham gia gia đình. Tham gia không tự bật
                      chia sẻ.
                    </p>
                    {btn(
                      "Chấp nhận",
                      () =>
                        void perform(() =>
                          rpc("family_action", {
                            operation: "accept",
                            target: i.id,
                          }),
                        ),
                    )}
                    {btn(
                      "Từ chối",
                      () =>
                        void perform(() =>
                          rpc("family_action", {
                            operation: "decline",
                            target: i.id,
                          }),
                        ),
                    )}
                  </div>
                ))}
              {family ? (
                <>
                  <section className="panel card">
                    <div className="row wrap">
                      <h2>{family.name}</h2>
                      {owner && (
                        <div className="row wrap">
                          {btn(
                            "Mời thành viên",
                            () => setModal({ kind: "invite" }),
                            "plus",
                          )}
                          {btn("Đổi tên", () =>
                            setModal({ kind: "renameFamily" }),
                          )}
                          {btn("Xóa nhóm", () =>
                            setModal({ kind: "deleteFamily" }),
                          )}
                        </div>
                      )}
                    </div>
                    <div className="table-scroll">
                      <table>
                        <thead>
                          <tr>
                            <th>Thành viên</th>
                            <th>Vị trí</th>
                            <th>Lịch sử</th>
                            <th>Vai trò</th>
                            {owner && <th>Thao tác</th>}
                          </tr>
                        </thead>
                        <tbody>
                          {familyMembers.map((m) => (
                            <tr key={m.user_id}>
                              <td>{name(m.user_id)}</td>
                              <td>
                                {m.share_location
                                  ? "Đang chia sẻ"
                                  : "Không chia sẻ"}
                              </td>
                              <td>
                                {m.share_history
                                  ? "Được chia sẻ"
                                  : "Không chia sẻ"}
                              </td>
                              <td>
                                {family.owner_id === m.user_id
                                  ? "Chủ nhóm"
                                  : "Thành viên"}
                              </td>
                              {owner && (
                                <td>
                                  {m.user_id !== profile.id && (
                                    <div className="row">
                                      {btn("Xóa khỏi nhóm", () => {
                                        if (
                                          confirm("Xóa thành viên khỏi nhóm?")
                                        )
                                          void perform(() =>
                                            rpc("family_action", {
                                              operation: "remove",
                                              fid: family.id,
                                              target: m.user_id,
                                            }),
                                          );
                                      })}
                                      {btn("Chuyển chủ nhóm", () => {
                                        if (
                                          confirm(
                                            "Chuyển quyền chủ nhóm cho thành viên này?",
                                          )
                                        )
                                          void perform(() =>
                                            rpc("family_action", {
                                              operation: "transfer",
                                              fid: family.id,
                                              target: m.user_id,
                                            }),
                                          );
                                      })}
                                    </div>
                                  )}
                                </td>
                              )}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>
                  {owner && (
                    <section className="panel card section-gap">
                      <h2>Lời mời đang chờ</h2>
                      {invitations
                        .filter((i) => i.family_id === family.id)
                        .map((i) => (
                          <div className="pref row" key={i.id}>
                            <span>Hết hạn {date(i.expires_at)}</span>
                            {btn(
                              "Hủy lời mời",
                              () =>
                                void perform(() =>
                                  rpc("family_action", {
                                    operation: "cancel",
                                    fid: family.id,
                                    target: i.id,
                                  }),
                                ),
                            )}
                          </div>
                        ))}
                    </section>
                  )}
                  <div className="notice section-gap">
                    Mỗi thành viên tự quản lý chia sẻ tại Cài đặt. Quyền chủ
                    nhóm hoặc admin không tự cấp quyền xem vị trí.
                  </div>
                </>
              ) : (
                empty(
                  "Chưa có nhóm gia đình",
                  "Tạo nhóm cho gia đình bạn hoặc chờ lời mời từ chủ nhóm. Tham gia nhóm không tự bật chia sẻ vị trí.",
                  "users",
                  btn(
                    "Tạo gia đình",
                    () => setModal({ kind: "createFamily" }),
                    "plus",
                    true,
                  ),
                )
              )}
            </>
          )}
          {page === "devices" && (
            <>
              {head(
                "Thiết bị",
                "Thiết bị Android đã đăng ký với tài khoản của bạn.",
              )}
              <div className="grid two">
                {devices
                  .filter((d) => d.user_id === profile.id)
                  .map((d) => (
                    <section className="panel card" key={d.id}>
                      <div className="row">
                        <Icon name="phone" />
                        <span
                          className={"pill " + (d.revoked_at ? "warn" : "good")}
                        >
                          {d.revoked_at
                            ? "Đã thu hồi"
                            : d.sharing
                              ? "Đang chia sẻ"
                              : "Đã dừng"}
                        </span>
                      </div>
                      <h2>{d.name}</h2>
                      <p className="muted">Kết nối: {date(d.last_seen_at)}</p>
                      <p>Pin {d.battery_level ?? "—"}%</p>
                      <div className="divider" />
                      {deviceControls(d)}
                    </section>
                  ))}
              </div>
              {!devices.some((d) => d.user_id === profile.id) &&
                empty(
                  "Chưa có thiết bị Android",
                  "Cài Stellora trên điện thoại, đăng nhập cùng tài khoản rồi chọn Bắt đầu chia sẻ. Thiết bị sẽ tự xuất hiện ở đây.",
                  "phone",
                  btn("Làm mới", () => void load(), "refresh"),
                )}
            </>
          )}
          {page === "notifications" && (
            <>
              {head(
                "Thông báo",
                "Trạng thái pin và thời gian cập nhật từ dữ liệu mới nhất.",
              )}
              <section className="panel card">
                {alerts.map((d) => (
                  <div className="event" key={d.id}>
                    <span className="symbol">
                      <Icon name="bell" />
                    </span>
                    <div>
                      <b>{d.name}</b>
                      <p>
                        {(d.battery_level ?? 100) < 20 ? "Pin dưới 20%. " : ""}
                        Kết nối gần nhất: {date(d.last_seen_at)}
                      </p>
                    </div>
                  </div>
                ))}
                {!alerts.length && (
                  <EmptyState
                    icon="bell"
                    title="Chưa có cảnh báo"
                    description={
                      familyDevices.length
                        ? "Các thiết bị chưa có cảnh báo pin yếu hoặc mất kết nối."
                        : "Khi có thiết bị chia sẻ, cảnh báo pin yếu và cập nhật chậm sẽ xuất hiện tại đây."
                    }
                  />
                )}
                <p className="muted">
                  Cảnh báo được tính khi mở web; không gửi email hoặc thông báo
                  đẩy.
                </p>
              </section>
            </>
          )}
          {page === "settings" && (
            <>
              {head("Cài đặt", "Quyền riêng tư và tùy chọn tài khoản.")}
              <div className="grid two">
                <section className="panel card">
                  <h2>Quyền riêng tư</h2>
                  {family ? (
                    <>
                      <div className="pref row">
                        <div>
                          <b>Chia sẻ vị trí với {family.name}</b>
                          <p>Tắt để dừng chia sẻ với nhóm này.</p>
                        </div>
                        {toggle("Chia sẻ vị trí", !!mine?.share_location, () =>
                          changeSharing(!mine?.share_location, false),
                        )}
                      </div>
                      <div className="pref row">
                        <div>
                          <b>Cho phép xem lịch sử</b>
                          <p>
                            {mine?.share_location
                              ? "Chỉ bật khi bạn đồng ý chia sẻ hành trình."
                              : "Bật chia sẻ vị trí trước khi cho phép xem lịch sử."}
                          </p>
                        </div>
                        {toggle(
                          "Chia sẻ lịch sử",
                          !!mine?.share_history,
                          () => changeSharing(true, !mine?.share_history),
                          !mine?.share_location,
                        )}
                      </div>
                    </>
                  ) : (
                    <p className="empty">
                      Tham gia nhóm để quản lý quyền chia sẻ.
                    </p>
                  )}
                  <div className="pref row">
                    <span>Thời gian lưu lịch sử</span>
                    <span className="pill">90 ngày</span>
                  </div>
                  <p className="muted">
                    Bật hoặc dừng thu thập vị trí tại ứng dụng Android. Thu hồi
                    thiết bị tại mục Thiết bị.
                  </p>
                </section>
                <section className="panel card">
                  <h2>Giao diện</h2>
                  <div className="pref row">
                    <b>Chế độ tối</b>
                    {toggle("Chế độ tối", dark, () => setDark(!dark))}
                  </div>
                  <p>Ngôn ngữ: Tiếng Việt</p>
                </section>
                <section className="panel card">
                  <h2>Tài khoản</h2>
                  <p>
                    {profile.name} · {profile.email}
                  </p>
                  <form
                    className="formgrid section-gap"
                    onSubmit={passwordForm}
                  >
                    <Field
                      label="Mật khẩu mới (ít nhất 12 ký tự)"
                      name="password"
                      type="password"
                    />
                    <Field
                      label="Nhập lại mật khẩu"
                      name="confirm"
                      type="password"
                    />
                    <button disabled={busy}>Đổi mật khẩu</button>
                  </form>
                  <div className="divider" />
                  {btn("Đăng xuất", () => void logout())}
                </section>
              </div>
            </>
          )}
          {page === "accounts" &&
            (profile.role !== "admin" ? (
              empty("Bạn không có quyền quản trị.")
            ) : (
              <>
                {head(
                  "Quản lý tài khoản",
                  "Cấp tài khoản và quản lý quyền truy cập Stellora.",
                  btn(
                    "Thêm tài khoản",
                    () => setModal({ kind: "account" }),
                    "plus",
                    true,
                  ),
                )}
                <div className="row wrap section-gap">
                  <button
                    disabled={adminLoading}
                    onClick={() => setAdminReload((n) => n + 1)}
                  >
                    <Icon name="refresh" />
                    Làm mới danh sách
                  </button>
                  {adminLoading && (
                    <p role="status">Đang tải tài khoản từ Supabase…</p>
                  )}
                  {adminError && (
                    <p role="alert" className="danger">
                      {adminError}
                    </p>
                  )}
                </div>
                <div
                  className="panel card section-gap"
                  aria-busy={adminLoading}
                >
                  <div className="account-filters">
                    <div className="field account-search">
                      <label htmlFor="account-search">Tìm tài khoản</label>
                      <div className="search">
                        <Icon name="search" />
                        <input
                          id="account-search"
                          aria-label="Tìm tài khoản"
                          placeholder="Tìm tên hoặc email"
                          value={query}
                          onChange={(e) => {
                            setQuery(e.target.value);
                            setAccountPage(1);
                          }}
                        />
                      </div>
                    </div>
                    <div className="field">
                      <label htmlFor="account-status">Trạng thái</label>
                      <Dropdown
                        id="account-status"
                        aria-label="Trạng thái"
                        value={status}
                        onValueChange={(next) => {
                          setStatus(next);
                          setAccountPage(1);
                        }}
                        options={[
                          { value: "all", label: "Tất cả trạng thái" },
                          { value: "active", label: "Hoạt động" },
                          { value: "blocked", label: "Đã khóa" },
                        ]}
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="account-role">Vai trò</label>
                      <Dropdown
                        id="account-role"
                        aria-label="Vai trò"
                        value={role}
                        onValueChange={(next) => {
                          setRole(next);
                          setAccountPage(1);
                        }}
                        options={[
                          { value: "all", label: "Tất cả vai trò" },
                          { value: "admin", label: "Quản trị viên" },
                          { value: "user", label: "Thành viên" },
                        ]}
                      />
                    </div>
                  </div>
                  <div
                    className="table-scroll"
                    tabIndex={0}
                    role="region"
                    aria-label="Danh sách tài khoản"
                  >
                    <table className="account-table">
                      <thead>
                        <tr>
                          <th>Tài khoản</th>
                          <th>Vai trò</th>
                          <th>Trạng thái</th>
                          <th>Thiết bị</th>
                          <th>Ngày tạo</th>
                          <th>Đăng nhập</th>
                          <th>Thao tác</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredAccounts
                          .slice((accountPage - 1) * 8, accountPage * 8)
                          .map((a) => (
                            <tr key={a.id}>
                              <td className="account-name-cell">
                                <b>{a.name}</b>
                                <p className="muted">{a.email}</p>
                              </td>
                              <td data-label="Vai trò">
                                {a.role === "admin"
                                  ? "Quản trị viên"
                                  : "Thành viên"}
                              </td>
                              <td data-label="Trạng thái">
                                <span
                                  className={
                                    "pill " +
                                    (a.status === "active" ? "good" : "warn")
                                  }
                                >
                                  {a.status === "active"
                                    ? "Hoạt động"
                                    : "Đã khóa"}
                                </span>
                              </td>
                              <td data-label="Thiết bị">{a.device_count}</td>
                              <td data-label="Ngày tạo">
                                {new Date(a.created_at).toLocaleDateString(
                                  "vi-VN",
                                )}
                              </td>
                              <td data-label="Đăng nhập">
                                {a.last_sign_in_at
                                  ? date(a.last_sign_in_at)
                                  : "Chưa đăng nhập"}
                              </td>
                              <td>
                                <div className="account-row-actions">
                                  {btn("Sửa", () =>
                                    setModal({
                                      kind: "editAccount",
                                      target: a,
                                    }),
                                  )}
                                  {btn("Mật khẩu", () =>
                                    setModal({
                                      kind: "resetPassword",
                                      target: a,
                                    }),
                                  )}
                                  {a.id !== profile.id && (
                                    <>
                                      {btn(
                                        a.status === "active"
                                          ? "Khóa"
                                          : "Mở khóa",
                                        () =>
                                          setModal({
                                            kind:
                                              a.status === "active"
                                                ? "block"
                                                : "unblock",
                                            target: a,
                                          }),
                                      )}
                                      {btn("Xóa", () =>
                                        setModal({ kind: "delete", target: a }),
                                      )}
                                    </>
                                  )}
                                </div>
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                  {!adminLoading && !adminError && !filteredAccounts.length && (
                    <EmptyState
                      title="Không tìm thấy tài khoản"
                      description="Thử tên hoặc email khác, hoặc xóa bộ lọc để xem tất cả."
                      action={btn("Xóa bộ lọc", () => {
                        setQuery("");
                        setStatus("all");
                        setRole("all");
                        setAccountPage(1);
                      })}
                    />
                  )}
                  <nav className="pagination" aria-label="Phân trang tài khoản">
                    <small aria-live="polite">
                      {filteredAccounts.length} tài khoản · Trang {accountPage}/
                      {Math.max(1, Math.ceil(filteredAccounts.length / 8))}
                    </small>
                    <div className="row wrap">
                      <button
                        disabled={accountPage <= 1}
                        onClick={() => setAccountPage(accountPage - 1)}
                      >
                        Trước
                      </button>
                      <button
                        disabled={accountPage * 8 >= filteredAccounts.length}
                        onClick={() => setAccountPage(accountPage + 1)}
                      >
                        Sau
                      </button>
                      <button
                        hidden={serverPage === 1 && accounts.length < 100}
                        disabled={serverPage <= 1 || adminLoading}
                        onClick={() => {
                          setServerPage(serverPage - 1);
                          setAccountPage(1);
                        }}
                      >
                        Nhóm 100 trước
                      </button>
                      <button
                        hidden={serverPage === 1 && accounts.length < 100}
                        disabled={accounts.length < 100 || adminLoading}
                        onClick={() => {
                          setServerPage(serverPage + 1);
                          setAccountPage(1);
                        }}
                      >
                        Nhóm 100 tiếp
                      </button>
                    </div>
                  </nav>
                </div>
              </>
            ))}
          {page === "audit" &&
            (profile.role !== "admin" ? (
              empty("Bạn không có quyền quản trị.")
            ) : (
              <>
                {head(
                  "Nhật ký quản trị",
                  "100 thao tác quản trị gần nhất. Không chứa mật khẩu hoặc tọa độ.",
                )}
                <div className="row wrap section-gap">
                  <button
                    disabled={adminLoading}
                    onClick={() => setAdminReload((n) => n + 1)}
                  >
                    Làm mới nhật ký
                  </button>
                  {adminLoading && (
                    <p role="status">Đang tải nhật ký từ Supabase…</p>
                  )}
                  {adminError && (
                    <p role="alert" className="danger">
                      {adminError}
                    </p>
                  )}
                </div>
                <div
                  className="panel card table-scroll section-gap"
                  aria-busy={adminLoading}
                >
                  <table>
                    <thead>
                      <tr>
                        <th>Thời gian</th>
                        <th>Người thực hiện</th>
                        <th>Thao tác</th>
                        <th>Tài khoản</th>
                      </tr>
                    </thead>
                    <tbody>
                      {audit.map((a) => (
                        <tr key={a.id}>
                          <td>{date(a.created_at)}</td>
                          <td>
                            {a.actor_name ||
                              (a.actor_id === profile.id
                                ? profile.name
                                : "Quản trị viên")}
                          </td>
                          <td>
                            {auditActions[a.action] || "Thao tác quản trị"}
                          </td>
                          <td>
                            <b>{a.target_name || "Tài khoản đã xóa"}</b>
                            {a.target_email && (
                              <p className="muted">{a.target_email}</p>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {!adminLoading && !adminError && !audit.length && (
                    <EmptyState
                      icon="shield"
                      title="Chưa có thao tác quản trị"
                      description="Các lần tạo, chỉnh sửa, khóa hoặc xóa tài khoản sẽ được ghi lại tại đây."
                    />
                  )}
                </div>
              </>
            ))}
        </main>
      </div>
      {showMessage}
      <dialog
        ref={dialog}
        aria-labelledby="dialog-title"
        onCancel={(e) => {
          if (busy) e.preventDefault();
          else setModal(null);
        }}
        onClose={() => setModal(null)}
      >
        <div className="row dialog-head">
          <h2 id="dialog-title">{modal && modalTitles[modal.kind]}</h2>
          <button
            type="button"
            disabled={busy}
            aria-label="Đóng"
            onClick={() => setModal(null)}
          >
            ×
          </button>
        </div>
        {modal && (
          <form
            className="formgrid"
            onSubmit={submitModal}
            key={modal.kind + modal.target?.id}
          >
            {["account", "editAccount"].includes(modal.kind) && (
              <>
                <Field
                  label="Họ và tên"
                  name="name"
                  value={(modal.target as Profile)?.name}
                />
                <Field
                  label="Email"
                  name="email"
                  type="email"
                  value={(modal.target as Profile)?.email}
                />
                <div className="field">
                  <label htmlFor="role">Vai trò</label>
                  <Dropdown
                    id="role"
                    name="role"
                    defaultValue={(modal.target as Profile)?.role || "user"}
                    options={[
                      { value: "user", label: "Thành viên" },
                      { value: "admin", label: "Quản trị viên" },
                    ]}
                  />
                </div>
              </>
            )}
            {["account", "resetPassword"].includes(modal.kind) && (
              <>
                <Field
                  label="Mật khẩu tạm thời (ít nhất 12 ký tự)"
                  name="password"
                  type="password"
                />
                <button
                  type="button"
                  onClick={() => {
                    const input =
                      dialog.current?.querySelector<HTMLInputElement>(
                        "[name=password]",
                      );
                    if (input)
                      input.value = Array.from(
                        crypto.getRandomValues(new Uint8Array(18)),
                        (n) =>
                          "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#"[
                            n % 58
                          ],
                      ).join("");
                  }}
                >
                  Tạo mật khẩu ngẫu nhiên
                </button>
                <p className="muted">
                  Thành viên phải đổi mật khẩu tạm thời khi đăng nhập.
                </p>
              </>
            )}
            {modal.kind === "account" && (
              <div className="field">
                <label htmlFor="status">Trạng thái</label>
                <Dropdown
                  name="status"
                  id="status"
                  defaultValue="active"
                  options={[
                    { value: "active", label: "Hoạt động" },
                    { value: "blocked", label: "Đã khóa" },
                  ]}
                />
              </div>
            )}
            {modal.kind === "delete" && (
              <>
                <p className="danger">
                  Tài khoản và dữ liệu cá nhân sẽ bị xóa vĩnh viễn. Nhập đúng
                  email để xác nhận.
                </p>
                <Field
                  label={(modal.target as Profile).email}
                  name="confirmEmail"
                  type="email"
                />
              </>
            )}
            {modal.kind === "block" && (
              <>
                <p>
                  Tài khoản sẽ mất quyền truy cập và dừng chia sẻ. Lịch sử được
                  giữ lại.
                </p>
                <Field label="Lý do khóa" name="reason" required={false} />
              </>
            )}
            {modal.kind === "unblock" && (
              <p>
                Mở khóa không tự bật lại chia sẻ vị trí. Thành viên phải chủ
                động bật lại.
              </p>
            )}
            {["createFamily", "renameFamily", "renameDevice"].includes(
              modal.kind,
            ) && (
              <Field
                label="Tên"
                name="name"
                value={(modal.target as Family | Device)?.name}
              />
            )}
            {modal.kind === "invite" && (
              <>
                <Field
                  label="Email tài khoản đã được cấp"
                  name="email"
                  type="email"
                />
                <p className="muted">
                  Thành viên cần chấp nhận lời mời và tự bật chia sẻ.
                </p>
              </>
            )}
            {modal.kind === "clear" && (
              <p>
                Xóa toàn bộ lịch sử vị trí của thiết bị này? Thao tác không thể
                hoàn tác.
              </p>
            )}
            {modal.kind === "revoke" && (
              <p>
                Dừng chia sẻ và chặn thiết bị gửi thêm vị trí. Lịch sử hiện có
                vẫn được giữ.
              </p>
            )}
            {modal.kind === "deleteFamily" && (
              <p>
                Xóa nhóm và các lời mời? Tài khoản và lịch sử riêng của thành
                viên được giữ lại.
              </p>
            )}
            {message && (
              <p role="alert" className="danger">
                {message}
              </p>
            )}
            <div className="dialog-foot">
              <button
                type="button"
                disabled={busy}
                onClick={() => setModal(null)}
              >
                Hủy
              </button>
              <button
                className={destructiveModal ? "primary destructive" : "primary"}
                disabled={busy}
              >
                {busy ? "Đang xử lý…" : modalActions[modal.kind]}
              </button>
            </div>
          </form>
        )}
      </dialog>
    </div>
  );
}
