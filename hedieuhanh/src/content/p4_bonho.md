# p4 | Phần 3 · Quản lý bộ nhớ

## p4-1 | Địa chỉ logic, vật lý và MMU
> Phân biệt địa chỉ logic và địa chỉ vật lý. Trong cơ chế chuyển đổi địa chỉ lúc thực thi, CPU sinh ra loại địa chỉ nào? Bộ quản lý bộ nhớ MMU có vai trò gì?

- **Địa chỉ logic (địa chỉ ảo):** địa chỉ do **CPU sinh ra** khi thực thi chương trình, tính trong không gian địa chỉ riêng của tiến trình (bắt đầu từ 0).
- **Địa chỉ vật lý:** địa chỉ thật của ô nhớ trong RAM, được đưa lên bus địa chỉ của bộ nhớ.
- Với kết gán lúc biên dịch và lúc nạp: địa chỉ logic **trùng** địa chỉ vật lý. Với kết gán **lúc thực thi**: hai loại địa chỉ **khác nhau**; CPU chỉ sinh ra **địa chỉ logic**, chương trình người dùng không bao giờ nhìn thấy địa chỉ vật lý.
- **MMU (Memory Management Unit)** là thiết bị phần cứng **ánh xạ địa chỉ logic → địa chỉ vật lý** tại thời điểm thực thi, đồng thời **kiểm tra bảo vệ**. Mô hình đơn giản: thanh ghi tái định vị (relocation/base) và thanh ghi giới hạn (limit):
  - nếu địa chỉ logic < limit thì địa chỉ vật lý = base + địa chỉ logic; ngược lại sinh trap lỗi địa chỉ.
  - Ví dụ base = 14000, địa chỉ logic 346 → địa chỉ vật lý 14346.
- Với phân trang, MMU dùng bảng trang/TLB để đổi số trang thành số khung.

## p4-2 | Ba thời điểm kết gán địa chỉ
> Trình bày ba thời điểm có thể thực hiện kết gán địa chỉ: lúc biên dịch, lúc nạp và lúc thực thi. Trường hợp nào cho phép di chuyển tiến trình sang vị trí khác trong bộ nhớ khi tiến trình đang chạy? Giải thích.

| Thời điểm | Cách làm | Khi đổi vị trí nạp |
|---|---|---|
| **Biên dịch** (compile time) | Biết trước vị trí trong bộ nhớ → trình biên dịch sinh **mã tuyệt đối** | Phải **biên dịch lại** |
| **Nạp** (load time) | Trình biên dịch sinh **mã tái định vị được**; bộ nạp cộng địa chỉ nền vào khi nạp | Phải **nạp lại** chương trình |
| **Thực thi** (execution time) | Ánh xạ trì hoãn tới lúc chạy, mỗi lần truy cập MMU đổi địa chỉ logic → vật lý | Chỉ cần đổi giá trị thanh ghi nền/bảng trang |

**Chỉ kết gán lúc thực thi** cho phép di chuyển tiến trình đang chạy (khi kết khối, swap out rồi swap in vào chỗ khác). Lý do: chương trình chỉ chứa địa chỉ logic; mọi phép đổi sang địa chỉ vật lý do MMU thực hiện tại thời điểm truy cập. Khi HĐH chép tiến trình sang vùng mới và cập nhật thanh ghi nền (hoặc bảng trang), các lệnh tiếp theo tự động truy cập đúng vị trí mới. Hai cách kia đã "đóng cứng" địa chỉ vật lý vào mã nên di chuyển sẽ làm sai mọi tham chiếu. Điều kiện: cần phần cứng hỗ trợ (MMU).

## p4-3 | Nạp động và liên kết động
> Phân biệt nạp động (dynamic loading) và liên kết động (dynamic linking). Hai cơ chế này giúp sử dụng bộ nhớ hiệu quả như thế nào?

| | Nạp động (dynamic loading) | Liên kết động (dynamic linking) |
|---|---|---|
| Ý tưởng | Thủ tục chỉ được **nạp vào bộ nhớ khi được gọi lần đầu**; chương trình chính nạp trước, các thủ tục nằm trên đĩa ở dạng tái định vị | Việc **liên kết với thư viện** được trì hoãn tới lúc chạy; trong mã chỉ có một **stub** chỉ cách tìm thủ tục thư viện |
| Ai thực hiện | Do **chương trình** tự tổ chức (HĐH chỉ cung cấp thư viện hỗ trợ), không cần HĐH đặc biệt | Cần **HĐH hỗ trợ**: kiểm tra thủ tục đã có trong bộ nhớ chưa, ánh xạ thư viện dùng chung vào không gian địa chỉ tiến trình |
| Ví dụ | Chương trình soạn thảo chỉ nạp module xử lý lỗi khi có lỗi | DLL trên Windows, file `.so` trên Linux |
| Lợi ích bộ nhớ | Thủ tục **không dùng tới không bao giờ được nạp** (đoạn xử lý lỗi hiếm khi chạy) | **Một bản thư viện** trong RAM dùng chung cho nhiều tiến trình; file thực thi nhỏ hơn; cập nhật thư viện không cần liên kết lại |

## p4-4 | Phân mảnh nội và phân mảnh ngoại
> Phân biệt phân mảnh nội và phân mảnh ngoại. Cho ví dụ minh họa mỗi loại. Cơ chế kết khối (compaction) giải quyết được loại phân mảnh nào?

- **Phân mảnh ngoại (external):** tổng bộ nhớ trống đủ đáp ứng yêu cầu nhưng **không liên tục** – bị chia thành nhiều lỗ nhỏ rải rác giữa các vùng đã cấp. *Ví dụ:* còn hai lỗ 100 KB và 150 KB cách nhau; tiến trình cần 200 KB liên tục không được cấp dù tổng trống 250 KB. Xảy ra ở **phân chia động**, **phân đoạn**.
- **Phân mảnh nội (internal):** vùng nhớ cấp cho tiến trình **lớn hơn** nhu cầu; phần dư nằm **bên trong** vùng đã cấp, không ai khác dùng được. *Ví dụ:* phân trang với trang 4 KB, tiến trình 10 KB cần 3 trang = 12 KB → lãng phí 2 KB ở trang cuối; hoặc phân vùng cố định 8 MB chứa tiến trình 5 MB → lãng phí 3 MB.
- **Kết khối (compaction):** dồn các vùng đã cấp về một phía để gộp các lỗ trống thành **một lỗ lớn liên tục** → giải quyết **phân mảnh ngoại**. Điều kiện: kết gán địa chỉ lúc thực thi (tái định vị động). Nhược điểm: tốn thời gian sao chép. Kết khối không giải quyết phân mảnh nội.

## p4-5 | Phân chia cố định và phân chia động
> So sánh phân chia bộ nhớ cố định và phân chia bộ nhớ động về cách cấp phát, loại phân mảnh có thể xuất hiện và mức độ sử dụng bộ nhớ.

| Tiêu chí | Phân chia cố định (MFT) | Phân chia động (MVT) |
|---|---|---|
| Cách cấp phát | Bộ nhớ chia sẵn thành các phân vùng có kích thước **cố định** (bằng hoặc khác nhau); mỗi tiến trình vào một phân vùng đủ lớn; có thể dùng một hàng đợi chung hoặc hàng đợi riêng cho mỗi phân vùng | Vùng nhớ được tạo **đúng bằng** kích thước tiến trình khi nạp; HĐH giữ danh sách lỗ trống, chọn lỗ theo First-fit, Best-fit, Worst-fit, Next-fit |
| Phân mảnh | **Phân mảnh nội** (phần dư trong phân vùng); cũng có thể có phân vùng trống nhưng quá nhỏ | **Phân mảnh ngoại** (lỗ trống nhỏ rải rác); xử lý bằng kết khối |
| Mức độ đa chương | Bị giới hạn bởi **số phân vùng** | Linh hoạt, phụ thuộc kích thước tiến trình |
| Sử dụng bộ nhớ | Kém hơn, lãng phí trong phân vùng | Tốt hơn, nhưng tốn chi phí quản lý lỗ trống, kết khối |
| Cài đặt | Đơn giản | Phức tạp hơn |

## p4-6 | Nguyên tắc phân trang
> Trình bày nguyên tắc của cơ chế phân trang. Vì sao kích thước trang phải bằng kích thước khung trang? Việc chọn kích thước trang bằng lũy thừa của 2 có lợi ích gì khi chuyển đổi địa chỉ?

**Nguyên tắc:**
- Bộ nhớ vật lý chia thành các khối bằng nhau gọi là **khung trang (frame)**; không gian địa chỉ logic của tiến trình chia thành các khối **cùng kích thước** gọi là **trang (page)**.
- Khi nạp, mỗi trang được đặt vào **một khung trống bất kỳ** – các trang của tiến trình không cần liên tục trong RAM.
- Mỗi tiến trình có **bảng trang**: mục thứ p chứa số khung f chứa trang p.
- Địa chỉ logic chia thành **số trang p** và **độ dời d**. MMU tra bảng trang lấy f, địa chỉ vật lý = f × kích thước trang + d.
- Không có phân mảnh ngoại; phân mảnh nội trung bình nửa trang ở trang cuối.

**Vì sao trang = khung:** một trang phải được chứa **trọn vẹn** trong một khung bất kỳ và **độ dời d được giữ nguyên** khi chuyển đổi. Nếu khung nhỏ hơn trang thì trang không vừa; nếu lớn hơn thì lãng phí và ánh xạ phức tạp. Kích thước bằng nhau giúp mọi khung trống đều dùng được cho mọi trang.

**Lợi ích của lũy thừa 2:** với trang 2ⁿ byte và địa chỉ m bit, **m − n bit cao là số trang, n bit thấp là độ dời** – không cần phép chia. Địa chỉ vật lý chỉ cần **ghép** số khung với độ dời (thay bit, không cần cộng/nhân) → phần cứng đơn giản, nhanh.

## p4-7 | TLB, TLB hit/miss và lỗi trang
> TLB lưu thông tin gì? Phân biệt TLB hit và TLB miss. Vì sao TLB miss chưa chắc gây ra lỗi trang (page fault)?

- **TLB (Translation Look-aside Buffer)** là bộ nhớ đệm kết hợp tốc độ cao trong MMU, lưu một số **cặp (số trang → số khung)** vừa dùng gần đây (kèm bit bảo vệ, có thể có ASID để phân biệt tiến trình). Tra song song mọi mục.
- **TLB hit:** số trang có trong TLB → lấy ngay số khung, chỉ cần **1 lần truy cập RAM** để lấy dữ liệu.
- **TLB miss:** số trang không có trong TLB → phải **tra bảng trang trong RAM** (thêm một lần truy cập bộ nhớ), sau đó nạp cặp ánh xạ vào TLB (thay một mục cũ nếu đầy).
- **TLB miss chưa chắc là lỗi trang:** TLB chỉ chứa *một phần nhỏ* các ánh xạ. Khi miss, ta tra bảng trang; nếu mục bảng trang có bit **valid = 1** (trang đang ở RAM) thì chỉ cần cập nhật TLB, **không có lỗi trang**. Lỗi trang chỉ xảy ra khi bảng trang cho biết trang **chưa có trong bộ nhớ chính** (bit valid/present = 0), khi đó HĐH phải nạp trang từ đĩa.

## p4-8 | Bảng trang nhiều cấp
> Vì sao cần tổ chức bảng trang nhiều cấp? Bảng trang hai cấp tiết kiệm bộ nhớ trong trường hợp nào? Nếu sử dụng toàn bộ không gian địa chỉ thì còn lợi thế tiết kiệm đó không? Giải thích.

- **Vì sao cần:** không gian địa chỉ lớn làm bảng trang một cấp rất lớn và phải **liên tục**. Ví dụ địa chỉ 32 bit, trang 4 KB → 2²⁰ mục × 4 byte = **4 MB cho mỗi tiến trình**, dù tiến trình chỉ dùng vài MB. Bảng nhiều cấp chia bảng trang thành các mảnh nhỏ cỡ một trang, **chỉ tạo các bảng con cần thiết**, và chính bảng trang cũng được phân trang (không cần liên tục).
- **Hai cấp tiết kiệm khi:** tiến trình chỉ dùng **một phần nhỏ, tập trung** của không gian địa chỉ (ví dụ mã ở đầu, ngăn xếp ở cuối). Các mục cấp 1 ứng với vùng không dùng được đánh dấu invalid, không cần bảng cấp 2. Ví dụ 10/10/12: dùng 3 bảng cấp 2 → (1 + 3) × 4 KB = 16 KB thay vì 4 MB.
- **Dùng toàn bộ không gian địa chỉ:** **không còn tiết kiệm**, thậm chí tốn hơn: cần đủ 1024 bảng cấp 2 (4 MB) **cộng thêm** bảng cấp 1 (4 KB) = 4 MB + 4 KB. Ngoài ra mỗi lần chuyển đổi khi TLB miss phải truy cập RAM nhiều hơn (2 lần tra bảng + 1 lần lấy dữ liệu).

## p4-9 | Chia sẻ trang mã giữa hai tiến trình
> Hai tiến trình có thể chia sẻ cùng một trang mã chương trình hay không? Nếu được, các mục bảng trang tương ứng của hai tiến trình cần ánh xạ như thế nào? Có nhất thiết phải dùng cùng số trang logic không?

- **Có**, nếu đó là **mã tái nhập (reentrant / pure code)** – mã không tự sửa đổi chính nó, chỉ đọc. Ví dụ 40 người dùng cùng chạy trình soạn thảo: chỉ cần một bản mã trong RAM.
- **Cách ánh xạ:** các mục bảng trang tương ứng của hai tiến trình **trỏ tới cùng một số khung vật lý**; đặt bit bảo vệ **chỉ đọc + thực thi** để không tiến trình nào sửa được. Mỗi tiến trình vẫn có các trang **dữ liệu riêng** ánh xạ tới các khung khác nhau.
- **Không nhất thiết cùng số trang logic** về nguyên tắc: tiến trình A có thể đặt trang mã ở trang logic 0, tiến trình B ở trang logic 5, miễn là hai mục cùng trỏ tới một khung. Tuy nhiên, nếu trong mã có **địa chỉ tuyệt đối** tham chiếu tới chính nó (nhảy, gọi hàm theo địa chỉ logic), thì mã chung phải được đặt ở **cùng vị trí logic** trong mọi tiến trình mới chạy đúng; với mã độc lập vị trí (PIC – dùng địa chỉ tương đối) thì có thể khác.

## p4-10 | Phân trang đơn giản, theo yêu cầu và xử lý lỗi trang
> Phân biệt phân trang đơn giản và phân trang theo yêu cầu. Trình bày các bước xử lý khi tiến trình truy cập một trang hợp lệ nhưng trang đó chưa có trong bộ nhớ chính.

**Phân biệt:**
- **Phân trang đơn giản:** **toàn bộ** các trang của tiến trình phải được nạp vào RAM trước khi chạy.
- **Phân trang theo yêu cầu (demand paging):** trang chỉ được nạp **khi được truy cập lần đầu** (lazy swapper). Bảng trang có bit **valid/invalid**. Cho phép chạy tiến trình lớn hơn RAM, nạp nhanh hơn, tăng mức đa chương – là cơ sở của **bộ nhớ ảo**.

**Các bước xử lý lỗi trang (trang hợp lệ nhưng chưa ở RAM):**
1. Tiến trình truy cập trang; MMU thấy bit **invalid** → sinh **trap lỗi trang** vào HĐH (chế độ nhân).
2. HĐH kiểm tra bảng nội bộ (trong PCB): địa chỉ có hợp lệ không. Không hợp lệ → kết thúc tiến trình; hợp lệ nhưng chưa nạp → tiếp tục.
3. Tìm một **khung trống** (nếu không có → chạy thuật toán **thay trang**, ghi trang nạn nhân ra đĩa nếu bị sửa – bit dirty).
4. Gửi yêu cầu **đọc trang từ đĩa (backing store)** vào khung đó. Trong lúc chờ, tiến trình **bị chặn** (waiting), CPU được cấp cho tiến trình khác.
5. Đọc xong (ngắt đĩa): cập nhật **bảng trang** (số khung, bit valid = 1) và bảng nội bộ; tiến trình chuyển về **ready**.
6. Khi được cấp CPU lại, **thực hiện lại lệnh** đã gây lỗi trang – lần này truy cập thành công.

## p4-11 | FIFO, OPT, LRU và nghịch lý Belady
> So sánh nguyên tắc chọn trang thay thế của FIFO, OPT và LRU. Vì sao OPT thường được dùng để đối chiếu, đánh giá các thuật toán khác? Nghịch lý Belady là gì?

| Thuật toán | Nguyên tắc chọn trang nạn nhân | Cài đặt | Belady |
|---|---|---|---|
| FIFO | Trang **được nạp vào sớm nhất** (ở lâu nhất trong bộ nhớ) | Hàng đợi; trúng trang không thay đổi thứ tự | **Có thể** xảy ra |
| OPT (tối ưu) | Trang **lâu nhất sẽ không được dùng lại** trong tương lai | Không cài đặt được (cần biết trước chuỗi tham chiếu) | Không |
| LRU | Trang **lâu nhất chưa được dùng** trong quá khứ (dùng quá khứ gần để dự đoán tương lai) | Bộ đếm thời gian hoặc ngăn xếp; cập nhật mỗi lần tham chiếu → tốn chi phí, thường xấp xỉ bằng CLOCK (bit tham chiếu) | Không (thuật toán ngăn xếp) |

**Vì sao OPT dùng để đối chiếu:** OPT cho **số lỗi trang nhỏ nhất có thể** với mọi chuỗi tham chiếu và số khung cho trước. Dù không cài đặt được, nó là **cận dưới lý thuyết**: so sánh số lỗi của thuật toán thực tế với OPT cho biết thuật toán đó còn cách tối ưu bao xa.

**Nghịch lý Belady:** hiện tượng **tăng số khung trang cấp cho tiến trình nhưng số lỗi trang lại tăng** (với cùng chuỗi tham chiếu). Xảy ra với FIFO. Ví dụ chuỗi 1,2,3,4,1,2,5,1,2,3,4,5: FIFO 3 khung → **9 lỗi**, 4 khung → **10 lỗi**. LRU và OPT không bị nghịch lý này.

## p4-12 | Thrashing và tập làm việc
> Thrashing là gì? Giải thích mối liên hệ giữa số khung được cấp, tính cục bộ và tần suất lỗi trang. Tập làm việc (working set) giúp hệ điều hành hạn chế thrashing như thế nào?

- **Thrashing (trì trệ hệ thống):** tình trạng tiến trình **dành phần lớn thời gian để thay trang** (nạp/ghi trang) hơn là thực thi. Hiệu suất CPU giảm mạnh, đĩa phân trang luôn bận.
- **Mối liên hệ:** chương trình có **tính cục bộ** – trong một khoảng thời gian chỉ truy cập một tập trang (vùng cục bộ: vòng lặp, hàm đang chạy). Nếu số khung cấp cho tiến trình **≥ kích thước vùng cục bộ hiện tại**, lỗi trang chỉ xảy ra khi chuyển vùng → tần suất lỗi thấp. Nếu số khung **nhỏ hơn**, trang vừa bị thay lại sớm được dùng → lỗi trang liên tục → thrashing.
- **Vòng xoáy:** lỗi trang nhiều → tiến trình chờ I/O → CPU rỗi → bộ điều độ dài hạn tưởng CPU nhàn nên **tăng mức đa chương** → mỗi tiến trình càng ít khung → càng nhiều lỗi trang.
- **Mô hình tập làm việc:** WS(t, Δ) = tập các trang được tham chiếu trong Δ lần tham chiếu gần nhất (xấp xỉ vùng cục bộ). WSSᵢ là kích thước của nó. Tổng nhu cầu **D = Σ WSSᵢ**:
  - D ≤ m (số khung có): cấp cho mỗi tiến trình đủ WSSᵢ khung, có thể nhận thêm tiến trình mới;
  - D > m: **tạm dừng (swap out)** một số tiến trình, giải phóng khung cho tiến trình còn lại. Nhờ vậy giữ mức đa chương cao nhất có thể mà không thrashing.

## p4-13 | Bài 1 · Xác định độ dài địa chỉ
> Không gian logic 256 trang, mỗi trang 2048 byte; bộ nhớ vật lý 128 khung. a. Địa chỉ logic dài bao nhiêu bit, chia số trang/độ dời? b. Địa chỉ vật lý, số bit số khung? c. Dung lượng không gian logic và bộ nhớ vật lý. d. Mỗi mục bảng trang 4 byte, bảng trang một cấp chiếm bao nhiêu byte?

**a.** Kích thước trang 2048 = 2¹¹ byte → **độ dời 11 bit**. 256 = 2⁸ trang → **số trang 8 bit**. Địa chỉ logic = 8 + 11 = **19 bit**.

**b.** Khung = trang = 2¹¹ byte → độ dời 11 bit. 128 = 2⁷ khung → **số khung 7 bit**. Địa chỉ vật lý = 7 + 11 = **18 bit**.

**c.** Không gian logic = 2¹⁹ = 524 288 byte = **512 KB**. Bộ nhớ vật lý = 2¹⁸ = 262 144 byte = **256 KB**.

**d.** Bảng trang có 256 mục × 4 byte = **1024 byte (1 KB)**.

## p4-14 | Bài 2 · Chuyển đổi địa chỉ qua bảng trang
> Trang 1024 byte; bảng trang: trang 0 → khung 3, trang 1 → 6, trang 2 hợp lệ chưa ở RAM, trang 3 → 1, trang 4 → 7. a. Số trang, độ dời của 1000, 1500, 2500, 3200, 4500, 5200. b. Địa chỉ vật lý nếu chuyển được. c. Địa chỉ nào gây lỗi trang, địa chỉ nào ngoài không gian hợp lệ; khác nhau thế nào?

Công thức: p = ⌊A / 1024⌋, d = A mod 1024, địa chỉ vật lý = f × 1024 + d.

| Địa chỉ logic | p | d | Bảng trang | Địa chỉ vật lý / kết quả |
|---|---|---|---|---|
| 1000 | 0 | 1000 | khung 3 | 3 × 1024 + 1000 = **4072** |
| 1500 | 1 | 476 | khung 6 | 6 × 1024 + 476 = **6620** |
| 2500 | 2 | 452 | hợp lệ, chưa ở RAM | **Lỗi trang** |
| 3200 | 3 | 128 | khung 1 | 1 × 1024 + 128 = **1152** |
| 4500 | 4 | 404 | khung 7 | 7 × 1024 + 404 = **7572** |
| 5200 | 5 | 80 | không có trang 5 | **Ngoài không gian địa chỉ** |

**c. Khác nhau:**
- **2500 – lỗi trang:** địa chỉ **hợp lệ** (trang 2 thuộc tiến trình) nhưng trang chưa nạp. HĐH nạp trang 2 từ đĩa vào một khung, cập nhật bảng trang rồi **thực hiện lại lệnh** – tiến trình tiếp tục bình thường.
- **5200 – ngoài không gian địa chỉ:** tiến trình chỉ có 5 trang (0–4); p = 5 vượt PTLR → **lỗi truy cập bộ nhớ không hợp lệ** (trap bảo vệ). HĐH thường **kết thúc tiến trình** (segmentation fault), không nạp gì cả.

## p4-15 | Bài 3 · Thời gian truy cập hiệu dụng với TLB
> Tra TLB 10 ns, truy cập RAM 100 ns, tỉ lệ hit 90%; tra TLB trước rồi mới truy cập RAM; không lỗi trang. a. Thời gian khi TLB hit. b. Khi TLB miss. c. EAT. d. Muốn EAT ≤ 115 ns, tỉ lệ hit tối thiểu?

**a. TLB hit:** tra TLB + 1 lần đọc dữ liệu = 10 + 100 = **110 ns**.

**b. TLB miss:** tra TLB + 1 lần đọc bảng trang + 1 lần đọc dữ liệu = 10 + 100 + 100 = **210 ns**.

**c.**
$$EAT = 0{,}9 \times 110 + 0{,}1 \times 210 = 99 + 21 = 120 \text{ ns}$$

**d.** Gọi h là tỉ lệ hit:
$$110h + 210(1-h) \le 115 \Leftrightarrow 210 - 100h \le 115 \Leftrightarrow h \ge 0{,}95$$
→ Tỉ lệ TLB hit tối thiểu **95%**.

## p4-16 | Bài 4 · Bảng trang hai cấp 32 bit
> Địa chỉ ảo 32 bit, trang 4 KB, bảng hai cấp, mỗi bảng cấp 2 vừa một trang, mỗi mục 4 byte. a. Số mục bảng cấp 2. b. Số bit p1, p2, d. c. Một bảng cấp 2 quản lý bao nhiêu byte. d. Chỉ cần 3 bảng cấp 2, tổng dung lượng bảng. e. p1 = 2, p2 = 5, d = 120, số khung 9: mô tả tra bảng, tính địa chỉ vật lý.

**a.** 4 KB / 4 byte = 4096 / 4 = **1024 mục**.

**b.** Trang 4 KB = 2¹² → **d = 12 bit**. Bảng cấp 2 có 1024 = 2¹⁰ mục → **p2 = 10 bit**. **p1** = 32 − 12 − 10 = **10 bit**.

**c.** Một bảng cấp 2 quản lý 1024 trang × 4 KB = **4 MB** không gian địa chỉ ảo.

**d.** Bảng cấp 1: 2¹⁰ mục × 4 byte = 4 KB. Ba bảng cấp 2: 3 × 4 KB = 12 KB. **Tổng = 16 KB** (so với 4 MB nếu dùng bảng một cấp).

**e.** Quá trình tra:
1. Dùng **p1 = 2** làm chỉ số vào bảng cấp 1 (địa chỉ bảng cấp 1 lấy từ thanh ghi PTBR) → mục số 2 cho địa chỉ khung chứa **bảng cấp 2** tương ứng.
2. Dùng **p2 = 5** làm chỉ số vào bảng cấp 2 đó → nhận được **số khung 9**.
3. Ghép số khung với độ dời:
$$\text{Địa chỉ vật lý} = 9 \times 4096 + 120 = 36864 + 120 = 36984$$

## p4-17 | Bài 5 · Cấp phát bộ nhớ liên tục (First/Best/Worst/Next-fit)
> Năm vùng trống V1..V5 = 100, 500, 200, 300, 600 KB; P1..P4 yêu cầu 212, 417, 112, 426 KB. Lấy từ đầu vùng, phần dư dùng tiếp. Next-fit: lần đầu tìm từ V1, lần sau bắt đầu ngay sau phần vừa cấp (xét phần dư trước), hết thì quay về V1. a. Ghi vùng được chọn và số KB dư. b. Dung lượng còn trống từng vùng và tổng; giải thích tiến trình phải chờ. c. Thuật toán nào cấp được nhiều nhất, lựa chọn nào giúp đáp ứng P4?

**a. Kết quả từng thuật toán**

| Tiến trình | First-fit | Best-fit | Worst-fit | Next-fit |
|---|---|---|---|---|
| P1 = 212 | V2 (dư 288) | V4 (dư 88) | V5 (dư 388) | V2 (dư 288) |
| P2 = 417 | V5 (dư 183) | V2 (dư 83) | V2 (dư 83) | V5 (dư 183) |
| P3 = 112 | V2 (dư 176) | V3 (dư 88) | V5 (dư 276) | V5 (dư 71) |
| P4 = 426 | **chờ** | V5 (dư 174) | **chờ** | **chờ** |

*Giải thích nhanh:* First-fit chọn vùng **đầu tiên đủ lớn** theo địa chỉ; Best-fit chọn vùng **nhỏ nhất đủ lớn**; Worst-fit chọn vùng **lớn nhất**; Next-fit như First-fit nhưng tìm tiếp từ vị trí vừa cấp (P2: bắt đầu ở phần dư 288 của V2 → không đủ → V3, V4 không đủ → V5; P3: bắt đầu ở phần dư 183 của V5 → đủ).

**b. Bộ nhớ còn trống sau 4 yêu cầu (KB)**

| | V1 | V2 | V3 | V4 | V5 | Tổng |
|---|---|---|---|---|---|---|
| First-fit | 100 | 176 | 200 | 300 | 183 | **959** |
| Best-fit | 100 | 83 | 88 | 88 | 174 | **533** |
| Worst-fit | 100 | 83 | 200 | 300 | 276 | **959** |
| Next-fit | 100 | 288 | 200 | 300 | 71 | **959** |

Với First-fit, Worst-fit, Next-fit: P4 cần **426 KB** < tổng trống **959 KB**, nhưng vùng trống **lớn nhất** chỉ có 300 KB (First/Next) hoặc 300 KB (Worst) < 426 → không cấp được vì phải liên tục: đây là **phân mảnh ngoại**.

**c.** **Best-fit** cấp được cả 4 tiến trình. Lựa chọn quyết định: đặt **P1 (212) vào V4 (300)** và **P3 (112) vào V3 (200)** – những vùng vừa khít – nhờ đó **giữ nguyên vùng lớn V5 (600 KB)** cho P4 (426). Các thuật toán khác đã "cắt nhỏ" V5 hoặc V2 sớm.

## p4-18 | Bài 6 · Mô phỏng thay trang FIFO, OPT, LRU, CLOCK
> 4 khung trống, chuỗi tham chiếu 0, 1, 2, 3, 0, 1, 4, 0, 1, 2, 3, 4. Lập bảng trạng thái khung sau mỗi tham chiếu cho FIFO, OPT, LRU, CLOCK; đánh dấu lỗi trang, tính tổng và tỉ lệ. Quy ước: điền khung trống từ 0 đến 3; OPT hòa thì chọn khung chỉ số nhỏ nhất; CLOCK: kim bắt đầu ở khung 0, truy cập/nạp đặt bit = 1, cần nạp thì từ kim: khung trống hoặc bit 0 thì dùng, bit 1 thì đặt 0 và đi tiếp; nạp xong kim sang khung kế; hit kim giữ nguyên.

Ký hiệu: **L** = lỗi trang, **T** = trúng; dòng "Thay ra" là trang nạn nhân.

**FIFO**
```pages
refs: 0 1 2 3 0 1 4 0 1 2 3 4
frames: 4
algo: FIFO
```

**OPT**
```pages
refs: 0 1 2 3 0 1 4 0 1 2 3 4
frames: 4
algo: OPT
```

**LRU**
```pages
refs: 0 1 2 3 0 1 4 0 1 2 3 4
frames: 4
algo: LRU
```

**CLOCK** (số mũ * là bit tham chiếu = 1; ▸ là vị trí kim sau bước)
```pages
refs: 0 1 2 3 0 1 4 0 1 2 3 4
frames: 4
algo: CLOCK
```

**Tổng kết:**

| Thuật toán | Số lỗi trang | Tỉ lệ lỗi |
|---|---|---|
| FIFO | 10 | 10/12 = 83,3% |
| OPT | 6 | 6/12 = 50,0% |
| LRU | 8 | 8/12 = 66,7% |
| CLOCK | 10 | 10/12 = 83,3% |

OPT tốt nhất (cận dưới); LRU gần OPT nhất; CLOCK trong chuỗi này cho kết quả giống FIFO.

## p4-19 | Bài 7 · Thứ tự duyệt mảng và tính cục bộ
> char a[64][64], lưu theo hàng, a[0][0] ở đầu trang; trang 64 byte; 4 khung, LRU. Đoạn 1 duyệt a[i][j], đoạn 2 duyệt a[j][i]. a. Mảng chiếm bao nhiêu trang, mỗi hàng bao nhiêu trang? b. Thứ tự tham chiếu trang trong một lượt vòng lặp trong. c. Số lỗi trang mỗi đoạn. d. Giải thích theo tính cục bộ.

**a.** Mảng 64 × 64 × 1 byte = 4096 byte → 4096/64 = **64 trang**. Mỗi hàng 64 byte = **đúng 1 trang**; hàng i nằm ở trang i.

**b.**
- *Đoạn 1* (`a[i][j]`, i cố định trong vòng trong): 64 lần truy cập liên tiếp **cùng trang i**: i, i, i, …, i.
- *Đoạn 2* (`a[j][i]`, j thay đổi trong vòng trong): truy cập hàng 0, 1, 2, …, 63 → trang **0, 1, 2, …, 63** – mỗi lần một trang khác.

**c.**
- *Đoạn 1:* mỗi trang chỉ lỗi ở lần truy cập đầu tiên, 63 lần sau trúng → **64 lỗi trang**.
- *Đoạn 2:* mỗi lượt vòng trong tham chiếu 64 trang khác nhau, chỉ có 4 khung, LRU luôn loại trang vừa dùng cách đây 4 bước; khi trở lại trang 0 ở lượt sau thì trang 0 đã bị thay từ lâu → **mọi truy cập đều lỗi**: 64 × 64 = **4096 lỗi trang**.

**d.** Đoạn 1 có **tính cục bộ không gian** tốt: duyệt theo đúng thứ tự lưu trữ (theo hàng), các phần tử liền nhau nằm cùng trang. Đoạn 2 nhảy qua 64 byte mỗi lần → mỗi truy cập rơi vào một trang mới; tập trang cần dùng trong một lượt (64 trang) lớn hơn nhiều số khung (4) → gần như thrashing. Bài học: duyệt mảng theo thứ tự lưu trữ trong bộ nhớ.

## p4-20 | Bài 8 · Tập làm việc và thrashing
> Chuỗi 1, 2, 3, 2, 4, 1, 2, 5, 2, 4, 5, 3; cửa sổ 5 tham chiếu gần nhất (tính cả tham chiếu đang xét). a. WS và WSS sau tham chiếu thứ 5, 8, 12. b. Ba tiến trình WSS = 5, 4, 6; 12 khung: tính D, nhận xét. c. HĐH xử lý thế nào; vì sao tăng số tiến trình làm hiệu suất CPU giảm?

**a.**

| Thời điểm | Cửa sổ (5 tham chiếu) | WS | WSS |
|---|---|---|---|
| t = 5 | 1, 2, 3, 2, 4 | {1, 2, 3, 4} | **4** |
| t = 8 | 2, 4, 1, 2, 5 | {1, 2, 4, 5} | **4** |
| t = 12 | 5, 2, 4, 5, 3 | {2, 3, 4, 5} | **4** |

**b.**
$$D = \sum WSS_i = 5 + 4 + 6 = 15 > m = 12$$
Tổng nhu cầu vượt số khung có sẵn 3 khung → **không đáp ứng đồng thời** được; nếu cứ chạy cả ba, ít nhất một tiến trình thiếu khung → lỗi trang liên tục → nguy cơ **thrashing**.

**c.** Theo mô hình tập làm việc, HĐH **tạm dừng (swap out) một tiến trình** để giải phóng khung, ví dụ dừng tiến trình có WSS = 4 → D = 11 ≤ 12 (hoặc dừng tiến trình WSS = 5 → D = 10; hoặc WSS = 6 → D = 9). Hai tiến trình còn lại có đủ khung cho tập làm việc, tiến trình bị dừng sẽ được nạp lại khi có khung trống.

**Vì sao tăng số tiến trình làm CPU giảm hiệu suất:** mỗi tiến trình mới lấy bớt khung của tiến trình khác → số khung của mỗi tiến trình nhỏ hơn tập làm việc → lỗi trang tăng vọt → các tiến trình chủ yếu **chờ I/O phân trang**, đĩa quá tải, CPU rỗi. Hiệu suất CPU tăng theo mức đa chương đến một ngưỡng rồi **giảm đột ngột** (thrashing).
