import { esc, fmtDateVN } from "./utils.js";
import { STATUS } from "./config.js";

const $ = (id) => document.getElementById(id);

/* ---------- Toast + âm báo ---------- */
export function toast(title, body = "", type = "info") {
  const el = document.createElement("div");
  el.className = `toast toast--${type}`;
  el.setAttribute("role", "status");
  el.innerHTML = `<strong>${esc(title)}</strong>${body ? `<span>${esc(body)}</span>` : ""}`;
  $("toast-container").appendChild(el);
  setTimeout(() => el.remove(), 6000);
}

export function notify(title, body, type = "info") {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    osc.frequency.value = type === "success" ? 880 : 660;
    osc.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.15);
  } catch { /* trình duyệt chặn âm thanh: bỏ qua */ }
  toast(title, body, type);
  if ("Notification" in window && Notification.permission === "granted") {
    new Notification(title, { body });
  }
}

/* ---------- Hộp thoại ghi chú ---------- */
export function askDecision(trangThai, maPhieu) {
  const dlg = $("decisionDialog");
  $("decisionTitle").textContent = trangThai === STATUS.APPROVED ? "Duyệt phiếu" : "Từ chối phiếu";
  $("decisionCode").textContent = maPhieu;
  $("decisionNote").value = "";
  const ok = $("decisionOk");
  ok.className = `btn ${trangThai === STATUS.APPROVED ? "btn--approve" : "btn--reject"}`;
  dlg.showModal();
  return new Promise((resolve) => {
    const done = (val) => { dlg.close(); cleanup(); resolve(val); };
    const onSubmit = (e) => { e.preventDefault(); done($("decisionNote").value.trim()); };
    const onCancel = () => done(null);
    const cleanup = () => {
      $("decisionForm").removeEventListener("submit", onSubmit);
      $("decisionCancel").removeEventListener("click", onCancel);
      dlg.removeEventListener("cancel", onCancel);
    };
    $("decisionForm").addEventListener("submit", onSubmit);
    $("decisionCancel").addEventListener("click", onCancel);
    dlg.addEventListener("cancel", onCancel);
  });
}

/* ---------- Tiện ích lọc tháng & Thống kê ---------- */
export function getTicketMonthKey(t) {
  if (t.timestamp) {
    const d = new Date(t.timestamp);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  }
  const m = /^DX-(\d{4})(\d{2})/.exec(t.maPhieu || "");
  return m ? `${m[1]}-${m[2]}` : "";
}

export function formatMonthLabel(key) {
  const [y, m] = key.split("-");
  return `Tháng ${Number(m)}/${y}`;
}

export function renderMonthOptions(list) {
  const sel = $("filterMonth");
  const current = sel.value || "ALL";
  const keys = [...new Set(list.map(getTicketMonthKey).filter(Boolean))].sort().reverse();
  sel.innerHTML =
    `<option value="ALL">Tất cả các tháng (${list.length})</option>` +
    keys.map((k) => {
      const cnt = list.filter((t) => getTicketMonthKey(t) === k).length;
      return `<option value="${k}">${formatMonthLabel(k)} (${cnt} phiếu)</option>`;
    }).join("");
  sel.value = keys.includes(current) ? current : "ALL";
}

export function renderStats(list, monthLabel = "Tất cả thời gian") {
  const count = (s) => list.filter((t) => t.trangThai === s).length;
  $("stats").innerHTML = `
    <div class="stat"><b>${list.length}</b><span>Tổng phiếu (${esc(monthLabel)})</span></div>
    <div class="stat stat--pending"><b>${count(STATUS.PENDING)}</b><span>Chờ duyệt</span></div>
    <div class="stat stat--approved"><b>${count(STATUS.APPROVED)}</b><span>Đã duyệt</span></div>
    <div class="stat stat--rejected"><b>${count(STATUS.REJECTED)}</b><span>Từ chối</span></div>`;

  // 1. Thống kê theo Cá nhân & Đơn vị
  const byPerson = new Map();
  list.forEach((t) => {
    const key = `${t.email || t.nguoiDeXuat}__${t.boPhan}`;
    if (!byPerson.has(key)) {
      byPerson.set(key, {
        name: t.nguoiDeXuat || "Chưa rõ",
        dept: t.boPhan || "Chưa rõ",
        total: 0,
        approved: 0
      });
    }
    const item = byPerson.get(key);
    item.total += 1;
    if (t.trangThai === STATUS.APPROVED) item.approved += 1;
  });
  const personRows = [...byPerson.values()].sort((a, b) => b.total - a.total);

  // 2. Thống kê theo Hạng mục
  const byCategory = new Map();
  list.forEach((t) => {
    const cat = t.phanLoai || "Khác";
    byCategory.set(cat, (byCategory.get(cat) || 0) + 1);
  });
  const catRows = [...byCategory.entries()].sort((a, b) => b[1] - a[1]);

  $("detailStats").innerHTML = `
    <div class="stat-card">
      <div class="stat-card__head">
        <h3>Thống kê theo cá nhân & đơn vị</h3>
        <span>${personRows.length} cán bộ</span>
      </div>
      <div class="stat-table-wrap">
        ${personRows.length ? `
          <table class="stat-table">
            <thead>
              <tr>
                <th>Cán bộ / Đơn vị</th>
                <th class="num">Số lần gửi</th>
                <th class="num">Đã duyệt</th>
              </tr>
            </thead>
            <tbody>
              ${personRows.map((p) => `
                <tr>
                  <td><b>${esc(p.name)}</b><span class="sub">${esc(p.dept)}</span></td>
                  <td class="num">${p.total}</td>
                  <td class="num ok">${p.approved}</td>
                </tr>`).join("")}
            </tbody>
          </table>` : `<p class="sub">Chưa có dữ liệu trong kỳ này.</p>`}
      </div>
    </div>

    <div class="stat-card">
      <div class="stat-card__head">
        <h3>Thống kê theo hạng mục</h3>
        <span>${list.length} lượt tạo</span>
      </div>
      <div class="stat-table-wrap">
        ${catRows.length ? `
          <table class="stat-table">
            <thead>
              <tr>
                <th>Hạng mục đề xuất</th>
                <th class="num">Số lượng</th>
              </tr>
            </thead>
            <tbody>
              ${catRows.map(([cat, total]) => `
                <tr>
                  <td>${esc(cat)}</td>
                  <td class="num">${total}</td>
                </tr>`).join("")}
            </tbody>
          </table>` : `<p class="sub">Chưa có dữ liệu trong kỳ này.</p>`}
      </div>
    </div>`;
}

/* ---------- Hiển thị danh sách ---------- */
const BADGE = {
  [STATUS.PENDING]: "stamp stamp--pending",
  [STATUS.APPROVED]: "stamp stamp--approved",
  [STATUS.REJECTED]: "stamp stamp--rejected"
};

export function renderTickets(list, { isAdmin, keyword, status, month }) {
  const kw = keyword.trim().toLowerCase();
  const rows = list.filter((t) => {
    const okMonth = !month || month === "ALL" || getTicketMonthKey(t) === month;
    const okStatus = status === "ALL" || t.trangThai === status;
    const hay = `${t.maPhieu} ${t.nguoiDeXuat} ${t.boPhan} ${t.noiDung}`.toLowerCase();
    return okMonth && okStatus && (!kw || hay.includes(kw));
  });

  const box = $("ticketList");
  if (!rows.length) {
    box.innerHTML = `<div class="empty"><b>Không có phiếu nào</b><span>${
      list.length ? "Thử đổi tháng, từ khóa hoặc bộ lọc trạng thái." : "Phiếu bạn gửi sẽ xuất hiện ở đây."
    }</span></div>`;
    return rows;
  }

  box.innerHTML = rows.map((t) => `
    <article class="ticket ticket--${t.trangThai === STATUS.APPROVED ? "approved" : t.trangThai === STATUS.REJECTED ? "rejected" : "pending"}">
      <div class="ticket__main">
        <div class="ticket__meta">
          <code>${esc(t.maPhieu)}</code>
          <span class="${BADGE[t.trangThai] || BADGE[STATUS.PENDING]}">${esc(t.trangThai)}</span>
          <time>${esc(t.thoiGian)}</time>
        </div>
        <h3>${esc(t.phanLoai)}</h3>
        <p class="ticket__body">${esc(t.noiDung)}</p>
        <dl class="ticket__info">
          <div><dt>Người đăng ký</dt><dd>${esc(t.nguoiDeXuat)} (${esc(t.boPhan)})</dd></div>
          <div><dt>Email</dt><dd>${esc(t.email)}</dd></div>
          <div><dt>Cần trước ngày</dt><dd>${esc(fmtDateVN(t.ngayCan))}</dd></div>
          ${t.ghiChu ? `<div><dt>Ghi chú</dt><dd>${esc(t.ghiChu)}</dd></div>` : ""}
        </dl>
        ${t.thongTinDuyet ? `<p class="ticket__decision">${esc(t.thongTinDuyet)}</p>` : ""}
      </div>
      ${isAdmin && t.trangThai === STATUS.PENDING ? `
        <div class="ticket__actions">
          <button class="btn btn--approve" type="button" data-act="decide" data-status="${esc(STATUS.APPROVED)}" data-id="${esc(t.maPhieu)}">Duyệt</button>
          <button class="btn btn--reject" type="button" data-act="decide" data-status="${esc(STATUS.REJECTED)}" data-id="${esc(t.maPhieu)}">Từ chối</button>
        </div>` : ""}
    </article>`).join("");

  return rows;
}

export function setTab(tab) {
  $("tab-form").hidden = tab !== "form";
  $("tab-list").hidden = tab !== "list";
  $("btn-form").classList.toggle("is-active", tab === "form");
  $("btn-list").classList.toggle("is-active", tab === "list");
}