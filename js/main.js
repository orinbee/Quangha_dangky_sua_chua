import { CATEGORIES, STATUS } from "./config.js";
import * as svc from "./service.js?v=2";
import {
  renderTickets, renderStats, renderMonthOptions, getTicketMonthKey,
  formatMonthLabel, setTab, askDecision, notify, toast
} from "./ui.js?v=3";
import { debounce, safeCell, todayISO } from "./utils.js";

const $ = (id) => document.getElementById(id);

const state = {
  user: null,
  isAdmin: false,
  tickets: [],
  filteredTickets: [],
  unsubscribe: null,
  seen: new Map(),
  firstLoad: true
};

/* ---------- Khởi tạo ---------- */
$("phanLoai").innerHTML = CATEGORIES.map((c) => `<option>${c}</option>`).join("");
$("ngayCan").min = todayISO();

if ("Notification" in window && Notification.permission === "default") {
  Notification.requestPermission();
}

/* ---------- Đăng nhập ---------- */
const showLoginError = (msg) => {
  const el = $("loginError");
  el.textContent = msg;
  el.hidden = !msg;
};

$("btnGoogle").addEventListener("click", async () => {
  showLoginError("");
  try {
    await svc.loginGoogle();
  } catch (err) {
    if (err.code !== "auth/popup-closed-by-user" && err.code !== "auth/cancelled-popup-request") {
      showLoginError("Không đăng nhập được bằng Google. Vui lòng thử lại.");
    }
  }
});

$("adminLoginForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  showLoginError("");
  const btn = $("btnAdminLogin");
  btn.disabled = true;
  try {
    await svc.loginEmail($("adminEmail").value.trim(), $("adminPass").value);
  } catch {
    showLoginError("Sai tài khoản hoặc mật khẩu.");
  } finally {
    btn.disabled = false;
    $("adminPass").value = "";
  }
});

$("btnLogout").addEventListener("click", () => svc.logout());

svc.watchAuth(async (user) => {
  state.unsubscribe?.();
  state.unsubscribe = null;
  state.seen.clear();
  state.firstLoad = true;
  state.tickets = [];

  if (!user) {
    state.user = null;
    state.isAdmin = false;
    $("login-screen").hidden = false;
    $("app-screen").hidden = true;
    return;
  }

  state.user = user;
  state.isAdmin = await svc.checkAdmin(user.uid);

  const usesPassword = user.providerData.some((p) => p.providerId === "password");
  if (usesPassword && !state.isAdmin) {
    await svc.logout();
    showLoginError("Tài khoản này chưa được cấp quyền Văn thư.");
    return;
  }

  $("login-screen").hidden = true;
  $("app-screen").hidden = false;
  applyRole();
  state.unsubscribe = svc.subscribeTickets(
    { isAdmin: state.isAdmin, uid: user.uid },
    onTickets,
    () => toast("Không tải được dữ liệu", "Bạn không có quyền hoặc mất kết nối.", "error")
  );
});

function applyRole() {
  const { user, isAdmin } = state;
  const label = $("user-role-label");
  label.textContent = isAdmin ? `Văn thư · ${user.email}` : `Cán bộ · ${user.displayName || user.email}`;
  $("user-nav-tabs").hidden = isAdmin;
  $("btnExportExcel").hidden = !isAdmin;
  $("stats").hidden = !isAdmin;
  $("detailStats").hidden = !isAdmin;
  $("filterMonth").hidden = !isAdmin;
  $("nguoiDeXuat").value = user.displayName || "";
  $("emailGoogle").value = user.email || "";
  setTab(isAdmin ? "list" : "form");
}

/* ---------- Dữ liệu realtime ---------- */
function onTickets(list) {
  if (!state.firstLoad) {
    list.forEach((t) => {
      const prev = state.seen.get(t.maPhieu);
      if (state.isAdmin && prev === undefined) {
        notify(`Phiếu mới ${t.maPhieu}`, `${t.nguoiDeXuat} (${t.boPhan}): ${t.phanLoai}`);
      }
      if (!state.isAdmin && prev === STATUS.PENDING && t.trangThai !== STATUS.PENDING) {
        notify(`Phiếu ${t.maPhieu} ${t.trangThai.toLowerCase()}`, t.thongTinDuyet, "success");
      }
    });
  }
  state.seen = new Map(list.map((t) => [t.maPhieu, t.trangThai]));
  state.firstLoad = false;
  state.tickets = list;

  if (state.isAdmin) renderMonthOptions(state.tickets);
  refreshList();
}

function refreshList() {
  const month = state.isAdmin ? $("filterMonth").value : "ALL";
  const monthTickets = month === "ALL"
    ? state.tickets
    : state.tickets.filter((t) => getTicketMonthKey(t) === month);

  if (state.isAdmin) {
    const label = month === "ALL" ? "Tất cả" : formatMonthLabel(month);
    renderStats(monthTickets, label);
  }

  state.filteredTickets = renderTickets(state.tickets, {
    isAdmin: state.isAdmin,
    keyword: $("searchBox").value,
    status: $("filterStatus").value,
    month
  });
}

$("searchBox").addEventListener("input", debounce(refreshList, 150));
$("filterStatus").addEventListener("change", refreshList);
$("filterMonth").addEventListener("change", refreshList);

/* ---------- Tabs ---------- */
document.querySelectorAll("[data-tab]").forEach((b) =>
  b.addEventListener("click", () => setTab(b.dataset.tab))
);

/* ---------- Gửi phiếu ---------- */
$("noiDung").addEventListener("input", (e) => ($("noiDungCount").textContent = e.target.value.length));

$("reqForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const err = $("formError");
  err.hidden = true;

  const form = {
    nguoiDeXuat: $("nguoiDeXuat").value.trim(),
    boPhan: $("boPhan").value.trim(),
    ngayCan: $("ngayCan").value,
    phanLoai: $("phanLoai").value,
    noiDung: $("noiDung").value.trim(),
    ghiChu: $("ghiChu").value.trim()
  };

  if (!form.nguoiDeXuat || !form.boPhan || !form.ngayCan || !form.noiDung) {
    err.textContent = "Vui lòng điền đủ các mục có dấu *.";
    err.hidden = false;
    return;
  }
  if (form.ngayCan < todayISO()) {
    err.textContent = "Ngày cần đáp ứng không được ở quá khứ.";
    err.hidden = false;
    return;
  }

  const btn = $("btnSubmit");
  btn.disabled = true;
  btn.textContent = "Đang gửi…";
  try {
    const { maPhieu, synced } = await svc.createTicket(state.user, form);
    $("reqForm").reset();
    $("nguoiDeXuat").value = state.user.displayName || "";
    $("emailGoogle").value = state.user.email || "";
    $("noiDungCount").textContent = "0";
    toast(`Đã gửi phiếu ${maPhieu}`, synced ? "Văn thư sẽ xem xét sớm." : "Đã lưu, nhưng chưa đồng bộ được Google Sheet.", synced ? "success" : "info");
    setTab("list");
  } catch {
    err.textContent = "Không gửi được phiếu. Kiểm tra kết nối và thử lại.";
    err.hidden = false;
  } finally {
    btn.disabled = false;
    btn.textContent = "Gửi đăng ký cho Văn thư";
  }
});

/* ---------- Duyệt / từ chối ---------- */
$("ticketList").addEventListener("click", async (e) => {
  const btn = e.target.closest('[data-act="decide"]');
  if (!btn || !state.isAdmin) return;

  const { id, status } = btn.dataset;
  const note = await askDecision(status, id);
  if (note === null) return;

  const info = `Văn thư (${state.user.email}) ${status.toLowerCase()} lúc ${new Date().toLocaleString("vi-VN")}${note ? ` - Ghi chú: ${note}` : ""}`;
  btn.disabled = true;
  try {
    const synced = await svc.decideTicket(id, status, info);
    toast(`Phiếu ${id} ${status.toLowerCase()}`, synced ? "" : "Chưa đồng bộ được Google Sheet.", "success");
  } catch {
    toast("Không cập nhật được", "Phiếu có thể đã được xử lý hoặc bạn mất quyền.", "error");
    btn.disabled = false;
  }
});

/* ---------- Xuất Excel ---------- */
$("btnExportExcel").addEventListener("click", () => {
  if (!state.isAdmin) return;
  const month = $("filterMonth").value;
  const exportList = state.filteredTickets.length ? state.filteredTickets : state.tickets;
  const rows = exportList.map((i) => ({
    "Mã phiếu": i.maPhieu,
    "Thời gian gửi": i.thoiGian,
    "Người đăng ký": safeCell(i.nguoiDeXuat),
    "Email Google": i.email,
    "Bộ phận": safeCell(i.boPhan),
    "Hạng mục": i.phanLoai,
    "Nội dung": safeCell(i.noiDung),
    "Ngày cần": i.ngayCan,
    "Ghi chú": safeCell(i.ghiChu),
    "Trạng thái": i.trangThai,
    "Xác nhận Văn thư": safeCell(i.thongTinDuyet)
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  ws["!cols"] = [14, 20, 22, 28, 18, 30, 50, 12, 24, 12, 50].map((wch) => ({ wch }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "ChungTu");
  const suffix = month === "ALL" ? todayISO() : `Thang_${month}`;
  XLSX.writeFile(wb, `So_Theo_Doi_De_Xuat_${suffix}.xlsx`);
});