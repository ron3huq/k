# Dịch Trang 📚✨

Thả file truyện (PDF, EPUB, DOCX, TXT) vào là có **bản dịch tiếng Việt mượt như sách in**, đọc ngay trong một giao diện sống động với phông nền động do bạn chọn.

## Tải về — mở là dùng, không cần cài đặt gì thêm

👉 **[Trang tải về (bản mới nhất)](https://github.com/ron3huq/k/releases/latest)**

| Máy của bạn | Tải tệp | Cách mở |
|---|---|---|
| 🪟 Windows | `DichTrang-win-x64.exe` | Bấm đúp. Nếu Windows báo "đã bảo vệ máy tính" → *Thông tin thêm* → *Vẫn chạy* (app chưa mua chữ ký số) |
| 🍎 Mac | `DichTrang-mac-universal.dmg` | Kéo vào Applications. Lần đầu: chuột phải vào app → *Mở* |
| 🐧 Linux | `.AppImage` | Chuột phải → Cho phép chạy → mở |
| 🤖 Android | `DichTrang-android.apk` | Mở tệp → cho phép *cài ứng dụng từ nguồn này* |
| 📱 iPhone / iPad | Bản web | Mở bằng Safari → nút Chia sẻ → *Thêm vào MH chính* |

**Bản web** (dùng trên mọi máy, cài thành app 1 chạm): https://ron3huq.github.io/k/
> Lần đầu cần bật 1 lần: vào kho GitHub → **Settings → Pages → Source: GitHub Actions**. Sau đó mỗi bản cập nhật tự lên web.

## Lần đầu mở app (1 phút)
1. **Chọn phông nền** bạn thích (rừng thông, hoa anh đào, biển đêm, cực quang, neon… hoặc ảnh/video của bạn).
2. **Dán API key AI** — đây là "bộ não" dịch văn chương. Chưa có? Bấm *Lấy key* → Google Gemini có gói miễn phí. Có thể bỏ qua và thêm sau trong *Cài đặt → AI & API key*.
3. **Thêm truyện** hoặc **đọc thử truyện mẫu**.

Mọi thứ (sách, bản dịch, key) chỉ nằm trên máy bạn. Chỉ có đoạn văn cần dịch được gửi tới nhà cung cấp AI bạn chọn.

## Có gì bên trong
- **Dịch 3 bước**: phân tích ngữ cảnh → dịch → tự rà soát; sổ tay thuật ngữ & xưng hô tự xây; chế độ nghiêm ngặt kiểm tra không sót câu. Giữ nguyên vị trí ảnh minh họa. Đọc được cả PDF scan (OCR).
- **Hàng đợi không giới hạn**: tắt app, mất mạng, hết hạn mức → lần sau tự chạy tiếp đúng chỗ.
- **Trình đọc**: kính mờ trên phông động hoặc giấy đặc, 11 phông chữ, song ngữ, đánh dấu màu, ghi chú, tra từ, dịch lại một đoạn, nghe đọc, **dấu trang (M)**, **tự cuộn (A)**, chạm mép để lật trang, giữ màn hình sáng, toàn màn hình (F), báo "còn ~X phút", Night Shift.
- **Phông nền**: 15 khung cảnh vẽ tay chuyển động, tự đổi theo giờ, hoặc ảnh/video riêng; chỉnh mờ, tối, độ rực, độ trong của kính. Màu cả app đổi theo phông.
- Biên tập + lịch sử phiên bản, Xưởng viết, thống kê đọc, xuất EPUB/PDF/DOCX/HTML, sao lưu/khôi phục, nhiều tủ sách.

## Dành cho người phát triển
```bash
npm ci
npm run dev        # chạy thử
npm test           # tự kiểm tra trong trình duyệt thật (không cần key: dùng AI giả lập)
npm run desktop    # chạy bản máy tính
```
Bộ máy dịch chạy ngay trong app (Web Worker + SQLite trong bộ nhớ trình duyệt/OPFS) — không có máy chủ.
Mỗi lần đẩy code, GitHub Actions tự build bản Windows/Mac/Linux/Android/web và đăng lên trang Releases (`.github/workflows/release.yml`).
