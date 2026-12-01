// Cấu hình công khai. Khóa Firebase Web KHÔNG phải bí mật:
// an toàn thực sự đến từ database.rules.json + danh sách "Authorized domains".
export const firebaseConfig = {
  apiKey: "AIzaSyBweH5smxv4DJmnQaj_IqeJEoX6LrH81Yo",
  authDomain: "duqhtestdb.firebaseapp.com",
  databaseURL: "https://duqhtestdb-default-rtdb.firebaseio.com",
  projectId: "duqhtestdb",
  storageBucket: "duqhtestdb.firebasestorage.app",
  messagingSenderId: "95763727672",
  appId: "1:95763727672:web:0a3cc4eb815c9bbe2aedcd",
  measurementId: "G-435RWC76FP"
};

// Web App của Google Apps Script (xem apps-script/Code.gs)
export const SHEET_WEBHOOK_URL =
  "https://script.google.com/macros/s/AKfycbxjX-njUjMO7FT2KX7tg2zm-5pnzHdFnlWOz_axAv-myIznDsPwcvnY10SYd_6r5lxENQ/exec";

export const DB_PATH = "de_xuat_mua_sam";

export const STATUS = Object.freeze({
  PENDING: "Chờ duyệt",
  APPROVED: "Đã duyệt",
  REJECTED: "Từ chối"
});

export const CATEGORIES = [
  "Sửa chữa máy in / Thiết bị CNTT",
  "Mua văn phòng phẩm",
  "Phục vụ hội nghị / Sự kiện",
  "Thay thế / Sửa chữa cơ sở vật chất",
  "Đề xuất khác"
];
