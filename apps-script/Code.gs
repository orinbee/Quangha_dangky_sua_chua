/**
 * Google Apps Script – đồng bộ Google Sheet + gửi Gmail.
 *
 * BẢO MẬT: script KHÔNG tin dữ liệu client gửi lên. Client chỉ gửi {action, maPhieu, idToken}.
 *  1. Xác thực idToken với Firebase (accounts:lookup).
 *  2. Đọc lại phiếu từ Realtime Database bằng chính token đó (đi qua database rules).
 *  3. APPROVE chỉ chạy nếu uid nằm trong /admins.
 *
 * Cài đặt: Project Settings → Script properties → thêm FIREBASE_API_KEY = <apiKey Firebase>.
 * Deploy: Web app, Execute as: Me, Who has access: Anyone.
 */
const DB_URL = 'https://duqhtestdb-default-rtdb.firebaseio.com';
const DB_PATH = 'de_xuat_mua_sam';
const SHEET_NAME = 'ChungTu';
const PENDING = 'Chờ duyệt';
const HEADERS = ['Mã phiếu', 'Thời gian gửi', 'Người đăng ký', 'Email', 'Bộ phận', 'Hạng mục',
                 'Nội dung', 'Ngày cần', 'Ghi chú', 'Trạng thái', 'Xác nhận Văn thư'];

function doPost(e) {
  try {
    const p = e.parameter || {};
    const action = String(p.action || '');
    const idToken = String(p.idToken || '');
    const maPhieu = String(p.maPhieu || '');

    if (!idToken || !/^DX-\d{8}-[A-Z0-9]{5}$/.test(maPhieu) || ['CREATE', 'APPROVE'].indexOf(action) < 0) {
      return reply('bad_request');
    }

    const user = verifyToken(idToken);
    if (!user) return reply('unauthorized');

    const ticket = dbGet(DB_PATH + '/' + maPhieu, idToken);
    if (!ticket) return reply('not_found');

    if (action === 'CREATE') {
      if (ticket.uid !== user.localId || ticket.trangThai !== PENDING) return reply('forbidden');
    } else {
      if (dbGet('admins/' + user.localId, idToken) !== true) return reply('forbidden');
      if (ticket.trangThai === PENDING) return reply('not_decided');
    }

    const lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
      const previousStatus = upsertRow(ticket);
      if (action === 'APPROVE' && previousStatus !== ticket.trangThai) sendResultMail(ticket);
    } finally {
      lock.releaseLock();
    }
    return reply('ok');
  } catch (err) {
    console.error(err);
    return reply('error');
  }
}

function reply(msg) {
  return ContentService.createTextOutput(msg);
}

function verifyToken(idToken) {
  const key = PropertiesService.getScriptProperties().getProperty('FIREBASE_API_KEY');
  const res = UrlFetchApp.fetch('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=' + encodeURIComponent(key), {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    payload: JSON.stringify({ idToken: idToken })
  });
  if (res.getResponseCode() !== 200) return null;
  const users = JSON.parse(res.getContentText()).users;
  return users && users[0] ? users[0] : null;
}

function dbGet(path, idToken) {
  const res = UrlFetchApp.fetch(DB_URL + '/' + path + '.json?auth=' + encodeURIComponent(idToken), { muteHttpExceptions: true });
  return res.getResponseCode() === 200 ? JSON.parse(res.getContentText()) : null;
}

/** Ghi/cập nhật dòng theo mã phiếu. Trả về trạng thái cũ (hoặc null nếu là dòng mới). */
function upsertRow(t) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);
  if (sh.getLastRow() === 0) {
    sh.appendRow(HEADERS);
    sh.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  const row = [t.maPhieu, t.thoiGian, t.nguoiDeXuat, t.email, t.boPhan, t.phanLoai,
               t.noiDung, t.ngayCan, t.ghiChu || '', t.trangThai, t.thongTinDuyet || '']
    .map(function (v) { return /^[=+\-@]/.test(String(v)) ? "'" + v : v; }); // chống formula injection

  const last = sh.getLastRow();
  const ids = last > 1 ? sh.getRange(2, 1, last - 1, 1).getValues().flat() : [];
  const idx = ids.indexOf(t.maPhieu);
  if (idx < 0) {
    sh.appendRow(row);
    return null;
  }
  const r = idx + 2;
  const prev = sh.getRange(r, 10).getValue();
  sh.getRange(r, 1, 1, row.length).setValues([row]);
  return prev;
}

function sendResultMail(t) {
  MailApp.sendEmail({
    to: t.email,
    subject: '[Đề xuất ' + t.maPhieu + '] ' + t.trangThai,
    body: 'Chào ' + t.nguoiDeXuat + ',\n\n' +
          'Phiếu đề xuất ' + t.maPhieu + ' (' + t.phanLoai + ') đã được xử lý.\n' +
          'Kết quả: ' + t.trangThai + '\n' + (t.thongTinDuyet || '') + '\n\n' +
          'Trân trọng,\nBộ phận Văn thư'
  });
}
