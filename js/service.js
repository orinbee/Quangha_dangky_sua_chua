import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth, GoogleAuthProvider, signInWithPopup, signInWithEmailAndPassword,
  onAuthStateChanged, signOut
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  getDatabase, ref, set, update, get, onValue, query, orderByChild, equalTo
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";
import { firebaseConfig, SHEET_WEBHOOK_URL, DB_PATH, STATUS } from "./config.js";
import { genTicketCode } from "./utils.js";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getDatabase(app);

/* ---------- Xác thực ---------- */
export const loginGoogle = () => signInWithPopup(auth, new GoogleAuthProvider());
export const loginEmail = (email, pass) => signInWithEmailAndPassword(auth, email, pass);
export const logout = () => signOut(auth);
export const watchAuth = (cb) => onAuthStateChanged(auth, cb);

/** Quyền Văn thư lấy từ DB (/admins/{uid} = true, chỉ sửa được trong Firebase Console),
 *  KHÔNG suy ra từ cách đăng nhập như bản cũ. */
export async function checkAdmin(uid) {
  try {
    const snap = await get(ref(db, `admins/${uid}`));
    return snap.val() === true;
  } catch {
    return false;
  }
}

/* ---------- Phiếu ---------- */
/** Admin: xem tất cả. Cán bộ: chỉ truy vấn phiếu của chính mình (khớp với rules). Trả về hàm hủy lắng nghe. */
export function subscribeTickets({ isAdmin, uid }, onData, onError) {
  const base = ref(db, DB_PATH);
  const q = isAdmin ? base : query(base, orderByChild("uid"), equalTo(uid));
  return onValue(
    q,
    (snap) => onData(Object.values(snap.val() || {}).sort((a, b) => b.timestamp - a.timestamp)),
    onError
  );
}

export async function createTicket(user, form) {
  const now = new Date();
  const maPhieu = genTicketCode(now);
  const ticket = {
    maPhieu,
    thoiGian: now.toLocaleString("vi-VN"),
    timestamp: Date.now(),
    uid: user.uid,
    email: user.email,
    nguoiDeXuat: form.nguoiDeXuat,
    boPhan: form.boPhan,
    ngayCan: form.ngayCan,
    phanLoai: form.phanLoai,
    noiDung: form.noiDung,
    ghiChu: form.ghiChu,
    trangThai: STATUS.PENDING,
    thongTinDuyet: ""
  };
  await set(ref(db, `${DB_PATH}/${maPhieu}`), ticket);
  const synced = await syncSheet("CREATE", maPhieu);
  return { maPhieu, synced };
}

export async function decideTicket(maPhieu, trangThai, thongTinDuyet) {
  await update(ref(db, `${DB_PATH}/${maPhieu}`), { trangThai, thongTinDuyet });
  return syncSheet("APPROVE", maPhieu);
}

/** Chỉ gửi {action, maPhieu, idToken}. Apps Script tự xác thực token và đọc lại phiếu từ DB,
 *  nên client không thể giả mạo nội dung/ trạng thái ghi vào Sheet hay gửi mail. */
export async function createTicket(user, form) {
  const now = new Date();
  const maPhieu = genTicketCode(now);
  const ticket = {
    maPhieu,
    thoiGian: now.toLocaleString("vi-VN"),
    timestamp: Date.now(),
    uid: user.uid,
    email: user.email,
    nguoiDeXuat: form.nguoiDeXuat,
    boPhan: form.boPhan,
    ngayCan: form.ngayCan,
    phanLoai: form.phanLoai,
    noiDung: form.noiDung,
    ghiChu: form.ghiChu,
    trangThai: STATUS.PENDING,
    thongTinDuyet: ""
  };
  await set(ref(db, `${DB_PATH}/${maPhieu}`), ticket);
  const synced = await syncSheet("CREATE", ticket);
  return { maPhieu, synced };
}

export async function decideTicket(maPhieu, trangThai, thongTinDuyet) {
  await update(ref(db, `${DB_PATH}/${maPhieu}`), { trangThai, thongTinDuyet });
  return syncSheet("APPROVE", { maPhieu, trangThai, thongTinDuyet });
}

async function syncSheet(action, payload) {
  try {
    const idToken = await auth.currentUser.getIdToken();
    const params = new URLSearchParams({ action, idToken, ...payload });
    await fetch(SHEET_WEBHOOK_URL, {
      method: "POST",
      mode: "no-cors",
      body: params
    });
    return true;
  } catch (err) {
    console.warn("Đồng bộ Google Sheet thất bại:", err);
    return false;
  }
}