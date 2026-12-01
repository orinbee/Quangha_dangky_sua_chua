# Cổng đề xuất mua sắm & sửa chữa nội bộ

```
de-xuat-noi-bo/
├── index.html              Giao diện (không còn script/style inline)
├── css/style.css           Giao diện
├── js/
│   ├── config.js           Cấu hình Firebase, URL Apps Script, hằng số
│   ├── utils.js            Escape XSS, sinh mã phiếu, tiện ích
│   ├── service.js          Firebase Auth / Database / gọi Apps Script
│   ├── ui.js               Render, toast, hộp thoại duyệt
│   └── main.js             Điều phối sự kiện
├── vendor/xlsx.full.min.js Thư viện Excel (tự host, không phụ thuộc CDN)
├── apps-script/Code.gs     Đồng bộ Google Sheet + gửi Gmail (đã xác thực)
├── database.rules.json     Quy tắc bảo mật Realtime Database  ← QUAN TRỌNG NHẤT
└── firebase.json           Hosting + security headers
```

## Cài đặt (làm đúng thứ tự)

1. **Database rules**: Firebase Console → Realtime Database → Rules → dán nội dung `database.rules.json` → Publish.
   (hoặc `firebase deploy --only database`)
2. **Cấp quyền Văn thư**: Authentication → tạo user email/mật khẩu cho Văn thư, copy **UID**.
   Realtime Database → Data → thêm node `admins/<UID>` = `true` (kiểu boolean).
   Chỉ sửa được trong Console, client không thể tự cấp quyền.
3. **Authorized domains**: Authentication → Settings → chỉ giữ domain bạn host. Tắt các phương thức đăng nhập không dùng.
4. **Apps Script**: dán `apps-script/Code.gs`, thêm Script property `FIREBASE_API_KEY` = apiKey Firebase,
   Deploy → Web app (Execute as: Me, Access: Anyone) và cập nhật URL trong `js/config.js` nếu đổi.
5. **Chạy**: ES modules không chạy bằng `file://`. Dùng `npx serve .` khi thử, hoặc `firebase deploy --only hosting`.

## Đã sửa so với bản cũ

**Lỗi**
- Mã phiếu chỉ có 3 số ngẫu nhiên → trùng thì **ghi đè phiếu người khác**. Nay dùng 5 ký tự ngẫu nhiên mật mã học + rules chặn ghi đè.
- Mỗi lần đăng nhập lại lại tạo thêm listener (thông báo trùng). Nay hủy listener cũ.
- `prompt()` thay bằng hộp thoại; thiếu `try/catch` khi gửi/duyệt → nay có báo lỗi, nút không bị kẹt.
- Gửi phiếu thành công nhưng Sheet lỗi thì báo rõ thay vì im lặng.

**Bảo mật**
- XSS: toàn bộ dữ liệu người dùng được escape; bỏ `onclick` inline, dùng event delegation.
- Quyền Văn thư trước đây = "đăng nhập bằng mật khẩu" (client tự quyết). Nay lấy từ `/admins/{uid}` và được rules ép ở server.
- Rules: cán bộ chỉ đọc/tạo phiếu của mình, không sửa được trạng thái; chỉ Văn thư duyệt, và chỉ phiếu đang "Chờ duyệt"; validate độ dài/định dạng; chặn trường lạ.
- Apps Script xác thực ID token, tự đọc phiếu từ DB (không tin payload), kiểm tra quyền admin; chống formula injection ở Sheet và file Excel.
- CSP + security headers; thư viện xlsx tự host; bỏ Tailwind CDN (không dành cho production).

> CSP ở `index.html` nên thử trên domain thật; nếu đăng nhập popup bị chặn, kiểm tra Console và bổ sung domain tương ứng.
