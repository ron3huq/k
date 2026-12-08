# Dịch Trang — Thư viện truyện dịch

Ứng dụng máy tính, chạy **offline-first** trên máy của bạn: nhập PDF / EPUB / DOCX / TXT hoặc văn bản dán vào (mọi ngôn ngữ), tách chữ và ảnh giữ đúng vị trí, dịch sang **tiếng Việt chất lượng văn học** (kèm bản tiếng Anh song song nếu muốn), rồi đọc trong một trình đọc đẹp như ấn phẩm in, biên tập, và cả sáng tác truyện của riêng bạn.

Không có giới hạn nào do ứng dụng đặt ra: không giới hạn số sách, số trang, dung lượng tệp hay số chữ dịch. Bạn dùng API key của chính mình; khi hết hạn mức, hàng đợi tự **tạm dừng — chờ nạp thêm** và tự chạy tiếp khi có hạn mức trở lại.

---

## 1. Cài đặt

Cần **Node.js 22+** (tải tại nodejs.org).

```bash
cd dich-trang
npm install
```

## 2. Chạy

**Cách đơn giản nhất (trình duyệt):**

```bash
npm run app
```

rồi mở http://127.0.0.1:5174. Toàn bộ dữ liệu nằm trong thư mục `~/.dich-trang` (đổi bằng biến `DICHTRANG_DATA_DIR`).

**Chạy như ứng dụng desktop (Electron):**

```bash
npm run desktop
```

Lưu ý: `npm run desktop` biên dịch lại thư viện SQLite cho Electron. Muốn quay lại chạy bằng `npm run app` thì chạy `npm rebuild better-sqlite3` trước.

**Đóng gói thành bộ cài** (`.dmg` / `.exe` / `.AppImage`, nằm trong `release/`):

```bash
npm run dist
```

**Chế độ phát triển** (tự tải lại khi sửa mã): `npm run dev` rồi mở http://localhost:5173.

## 3. Thêm API key

Hai cách, chọn một:

1. Trong ứng dụng: **Cài đặt → Mô hình AI & API key**, dán key, bấm **Kiểm tra kết nối** rồi **Lưu**.
2. Sao chép `.env.example` thành `.env` và điền key:

```
ANTHROPIC_API_KEY=sk-ant-...
OPENAI_API_KEY=sk-...
GEMINI_API_KEY=...
OLLAMA_BASE_URL=http://127.0.0.1:11434
```

Hỗ trợ: Anthropic Claude (mặc định), OpenAI, Google Gemini, Ollama (model chạy hoàn toàn trên máy, không cần key), và mọi dịch vụ tương thích OpenAI (OpenRouter, LM Studio, DeepSeek…). Trong **Phân công mô hình** có thể chọn mô hình riêng cho việc dịch, kiểm tra Strict Mode và trợ lý biên tập.

## 4. Thêm preset văn phong dịch

**Cách 1 — trong ứng dụng:** Cài đặt → Phong cách dịch → Tạo preset (chọn preset gốc + chỉ dẫn của bạn).

**Cách 2 — bằng tệp:** tạo tệp `prompts/preset-<mã>.md`, ví dụ `prompts/preset-kiemhiep.md`. Dòng đầu tiên dạng `PRESET: TÊN HIỂN THỊ` sẽ là tên preset. Ứng dụng tự nhận preset mới, không cần sửa mã. Preset luôn được **nối thêm** vào prompt lõi (`prompts/core.md`), không thay thế nó. Prompt riêng của từng cuốn sách (trong trang sách → Thiết lập dịch) cũng được nối thêm như vậy.

Tất cả prompt đều là tệp văn bản trong `prompts/`, sửa trực tiếp được:

| Tệp | Vai trò |
|---|---|
| `core.md` | Chỉ dẫn lõi của dịch giả văn học (nguyên văn yêu cầu) |
| `pronouns.md` | Bảng xưng hô chuẩn theo quy ước các NXB |
| `preset-*.md` | Light Novel, Tiên hiệp, Ngôn tình/Đô thị, Phương Tây, Thuần Việt, Sát nguyên văn |
| `step1-analysis.md` | Bước 1: phân tích ngữ cảnh, người nói, xưng hô, thuật ngữ |
| `step2-translate*.md` | Bước 2: dịch |
| `step3-review*.md` | Bước 3: tự rà soát, đối chiếu từng câu |
| `verify-strict.md` | Strict Mode: kiểm tra không sót ý |
| `book-profile.md` | Hồ sơ tác phẩm (thể loại, giọng kể, chính sách xưng hô) |
| `assist.md`, `studio.md` | Trợ lý biên tập và Xưởng viết |

## 5. Kiểm thử

```bash
npm test          # kiểm thử đầu-cuối phần lõi (25 kiểm tra), dùng một "AI giả" chạy cục bộ, không cần key
npm run build && npm run test:ui   # kiểm thử giao diện trong trình duyệt thật (cần Playwright)
```

`npm test` kiểm tra: nhập PDF có ảnh/2 cột/scan (OCR)/520 trang/rỗng/hỏng; quy trình 3 bước + Strict Mode; ảnh đúng vị trí; sửa lỗi thiếu đoạn; **tắt ngang tiến trình (kill -9) rồi chạy lại vẫn dịch tiếp đúng chỗ**; hết hạn mức → tạm dừng → tự chạy tiếp; API lỗi ngẫu nhiên 40% vẫn hoàn tất; biên tập / lịch sử phiên bản / khôi phục / tìm-thay thế toàn cục; xuất EPUB/PDF/DOCX; sao lưu; tìm kiếm toàn văn.

`npm run test:ui` kiểm tra: thư viện, trang sách, trình đọc (ảnh, lightbox, đánh dấu, song ngữ, chuyển chương, lưu tiến độ), biên tập (sửa, lưu, so sánh, lịch sử, khôi phục), Theme Studio (chủ đề còn nguyên sau khi khởi động lại), Xưởng viết.

## 6. Kiến trúc (giải thích cho người không lập trình)

Hãy hình dung ứng dụng như một **nhà xuất bản thu nhỏ** nằm trong máy bạn:

- **Kho sách** (`server/db`, tệp `library.db`): một cuốn sổ cái SQLite ghi mọi thứ — sách, từng đoạn văn gốc và bản dịch, sổ tay thuật ngữ, ghi chú, lịch sử phiên bản. Ghi xuống đĩa ngay lập tức nên tắt máy đột ngột cũng không mất.
- **Phòng tiếp nhận bản thảo** (`server/parser`): đọc PDF/EPUB/DOCX/TXT, tách chữ theo đúng thứ tự đọc (kể cả trang 2 cột), bỏ header/footer/số trang lặp lại, cắt chương, giữ ảnh đúng chỗ, và dùng OCR (Tesseract, chạy offline) cho trang scan.
- **Ban dịch thuật** (`server/translator`): một hàng đợi bền vững chia sách thành từng phần theo đoạn văn. Mỗi phần đi qua 3 bước — *phân tích ngữ cảnh → dịch → tự rà soát* — có sổ tay thuật ngữ và bảng xưng hô đi kèm để giữ nhất quán từ chương đầu đến chương cuối. Gặp lỗi mạng thì chờ rồi thử lại mãi mãi; hết hạn mức thì tạm dừng và tự chạy lại.
- **Thư viện & phòng đọc** (`src/`): giao diện React — thư viện, trình đọc, biên tập, xưởng viết, thống kê, cài đặt.
- **Phòng in** (`server/export`): xuất EPUB/PDF/DOCX, sao lưu toàn bộ ra một tệp zip.
- **Vỏ ứng dụng** (`electron/`): đóng gói tất cả thành một ứng dụng desktop.

```
dich-trang/
├─ server/
│  ├─ parser/       nhập PDF (pdf.js + OCR), EPUB, DOCX, TXT
│  ├─ translator/   hàng đợi, quy trình 3 bước, sổ tay thuật ngữ, các nhà cung cấp AI
│  ├─ library/      API thư viện, chương, phiên bản, thống kê, trợ lý AI
│  ├─ export/       EPUB/PDF/DOCX, sao lưu & khôi phục
│  └─ db/           lược đồ SQLite
├─ prompts/         toàn bộ prompt (sửa trực tiếp được)
├─ src/             giao diện: pages/ (Library, Book, Reader, Editor, Studio, Queue, Stats, Settings)
│                   lib/ (theme, tts, quote…), components/
├─ electron/        vỏ desktop
└─ tests/           kiểm thử đầu-cuối + giao diện, AI giả, tệp mẫu
```

## 7. Giới hạn đã biết

- **Giọng đọc (TTS):** chế độ offline dùng giọng có sẵn của hệ điều hành; chất lượng giọng tiếng Việt tuỳ máy (macOS/Windows có sẵn, Linux có thể cần cài thêm). Giọng AI đám mây cần OpenAI key.
- **Hiệu ứng lật trang "giấy cuộn"** là mô phỏng bằng CSS 3D, không phải mô phỏng vật lý trang giấy.
- **EPUB** được phân tích phía máy chủ (không dùng epub.js) để dùng chung một định dạng nội bộ với PDF/DOCX.
- **OCR** đi kèm dữ liệu cho Anh, Trung giản thể, Nhật, Hàn; ngôn ngữ khác sẽ dùng bộ tiếng Anh.
- Gói cài đặt Electron cần được build trên đúng hệ điều hành đích (macOS cho `.dmg`, Windows cho `.exe`).
- Vỏ Electron (`electron/main.cjs`) **chưa được chạy thử** trong môi trường phát triển (không tải được bộ header Electron để biên dịch SQLite). Toàn bộ ứng dụng đã được kiểm thử qua trình duyệt Chromium thật với `npm run app`; nếu Electron gặp trục trặc, cách chạy bằng trình duyệt vẫn đầy đủ tính năng.
