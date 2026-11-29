# p0 | Cách trình bày bài tự luận Hệ điều hành

## p0-1 | Khung 4 bước cho câu hỏi lý thuyết
> Áp dụng cho các câu "Trình bày…", "Phân biệt…", "So sánh…", "Giải thích…, cho ví dụ".

**Bước 1 – Mở bằng định nghĩa (1–2 câu).** Định nghĩa đúng thuật ngữ trong slide, ví dụ: "Tiến trình là chương trình đang thực thi…". Giám khảo chấm ý, câu mở đúng định nghĩa thường đã có điểm.

**Bước 2 – Trình bày các ý chính có đánh số.** Mỗi ý một dòng, in đậm từ khóa: *loại trừ tương hỗ*, *tiến triển*, *chờ có giới hạn*… Không viết thành đoạn văn dài khó chấm.

**Bước 3 – Ví dụ hoặc tình huống cụ thể.** Đề PTIT gần như câu nào cũng có tình huống (hai ứng dụng cùng in, P1 bị ngắt giữa vòng lặp…). Phải **quay lại tình huống của đề** và chỉ ra ý lý thuyết áp dụng vào đâu. Đây là phần phân loại điểm cao.

**Bước 4 – Kết luận/trả lời thẳng câu hỏi phụ.** Đề hay có câu hỏi cuối kiểu "Có… không? Vì sao?". Trả lời **Có/Không** ngay đầu câu rồi mới giải thích.

**Mẹo:** câu "So sánh/Phân biệt" → **kẻ bảng** với cột tiêu chí (bảng giúp không sót ý và rất dễ chấm). Câu có quá trình (xử lý lỗi trang, chuyển ngữ cảnh, đọc đĩa bằng DMA) → **liệt kê từng bước đánh số**.

## p0-2 | Khung trình bày bài tập tính toán
> Áp dụng cho Gantt, thay trang, địa chỉ/bảng trang, cấp phát bộ nhớ, FAT, Banker.

1. **Ghi giả thiết, quy ước** (đơn vị, cách xử lý hòa, 1 KB = 1024 byte, đánh số từ 0 hay 1).
2. **Viết công thức trước khi thay số:** R = t₀ − r; F = f − r; W = F − E; EAT = h·(t_TLB + t_RAM) + (1 − h)·(t_TLB + 2t_RAM); p = ⌊A/kích thước trang⌋, d = A mod kích thước trang; Need = Max − Allocation; sector cluster n = sector đầu vùng dữ liệu + (n − 2) × sector/cluster…
3. **Trình bày quá trình** dạng bảng: Gantt có đủ mốc thời gian (kể cả CPU rỗi); bảng khung trang sau từng tham chiếu có đánh dấu L/T; bảng Work từng bước cho Banker; bảng tra FAT từng bước.
4. **Bảng kết quả + trung bình**, ghi rõ đơn vị.
5. **Kết luận và nhận xét ngắn** (thuật toán nào tốt hơn, vì sao; an toàn hay không; có lỗi trang hay vi phạm).

Không bao giờ chỉ ghi đáp số: các đề ôn tập của thầy ghi rõ "trình bày Need, Work ban đầu, tiến trình được chọn, Work sau từng bước… Không chỉ ghi tên chuỗi".

## p0-3 | Lịch học 7 ngày cho môn HĐH
> Gợi ý phân bổ dựa trên 4 phần của ngân hàng câu hỏi và các file ôn tập chương.

| Ngày | Nội dung | Mục tiêu |
|---|---|---|
| 1 | Phần 1 – Tổng quan, cấu trúc HĐH (24 câu) | Thuộc định nghĩa, các bảng so sánh: đơn chương/đa chương/đa nhiệm, polling/ngắt, user/kernel, monolithic/layered/microkernel |
| 2 | Phần 2A – Lý thuyết điều độ, đồng bộ (18 câu) | Thuộc bảng R/F/W, FCFS–SJF–SRTF–RR, ba yêu cầu vùng tới hạn, semaphore/monitor |
| 3 | Phần 2B + Phần 6 – Bài tập Gantt | Tự vẽ lại ít nhất 8 giản đồ, đối chiếu đáp án; luyện bài Peterson, semaphore, producer–consumer |
| 4 | Phần 5 – Deadlock | Banker, phát hiện deadlock: tự làm lại BT3, BT4, BT5, BT6 |
| 5 | Phần 3 – Bộ nhớ | Bài đổi địa chỉ, EAT, bảng 2 cấp, First/Best/Worst/Next-fit, thay trang FIFO/OPT/LRU/CLOCK |
| 6 | Phần 4 – Hệ thống file | FAT16: tính vị trí vùng, lần chuỗi cluster; i-node; các câu lý thuyết |
| 7 | Bật "Chế độ tự kiểm tra", làm lại các câu đánh dấu chưa thuộc | Viết dàn ý ra giấy trong 5 phút/câu rồi so với ý chính |
