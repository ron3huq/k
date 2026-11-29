# p5 | Phần 4 · Hệ thống file

## p5-1 | Kiểu file: đổi GHICHU.TXT thành GHICHU.EXE
> Một file văn bản được đổi tên từ GHICHU.TXT thành GHICHU.EXE. Nội dung lưu trên đĩa có thay đổi không? Từ ví dụ này, hãy phân biệt tên mở rộng, định dạng nội dung và cách hệ điều hành lựa chọn chương trình để mở file. Phân tích lợi ích và hạn chế khi hệ điều hành hỗ trợ nhiều kiểu file.

**1. Nội dung không thay đổi.** Đổi tên chỉ sửa **khoản mục thư mục** (trường tên/mở rộng); các khối dữ liệu trên đĩa giữ nguyên từng byte.

**2. Phân biệt**
- **Tên mở rộng** (.TXT, .EXE): một phần của *tên file*, chỉ là **quy ước** gợi ý kiểu file cho người dùng và HĐH.
- **Định dạng nội dung:** cấu trúc thật của dữ liệu bên trong file (văn bản ASCII/UTF-8, hay file thực thi có header "MZ", bảng tái định vị…). Do chương trình tạo ra file quyết định.
- **Cách HĐH chọn chương trình mở:** Windows dựa vào **phần mở rộng** và bảng liên kết (.txt → Notepad, .exe → bộ nạp chương trình); UNIX dựa vào **quyền thực thi** và **số ma thuật (magic number)** ở đầu file. Do đó khi chạy GHICHU.EXE, Windows sẽ cố nạp nó như chương trình, nhưng nội dung không có header hợp lệ → báo lỗi "không phải ứng dụng hợp lệ". Đổi tên **không biến** văn bản thành chương trình.

**3. HĐH hỗ trợ nhiều kiểu file**
- *Lợi ích:* HĐH hiểu cấu trúc nên **kiểm soát thao tác** phù hợp (không cho in file nhị phân, không chạy file không phải chương trình), lập trình ứng dụng dễ hơn, tự chọn chương trình mở.
- *Hạn chế:* kích thước HĐH tăng, **giảm tính mềm dẻo** – kiểu file mới không được HĐH hỗ trợ sẽ khó dùng; ứng dụng phải theo các cấu trúc HĐH quy định. Vì vậy phần lớn HĐH (UNIX, Windows) coi file là **dãy byte không cấu trúc**, chỉ hỗ trợ tối thiểu (file thực thi), còn lại do ứng dụng tự quản lý.

## p5-2 | Mở và đóng file
> Vì sao chương trình thường mở file một lần rồi thực hiện nhiều lần đọc? Hệ điều hành cần lưu những thông tin gì để lần đọc sau tiếp tục đúng vị trí lần đọc trước? Khi đóng file, những tài nguyên nào có thể được thu hồi?

- **Mở một lần, đọc nhiều lần:** thao tác **mở** phải tìm file trong thư mục (có thể duyệt nhiều cấp, đọc đĩa), kiểm tra quyền, đọc các thuộc tính và vị trí các khối vào bộ nhớ, tạo mục trong **bảng file đang mở**. Nếu mỗi lần đọc đều làm lại các việc này thì rất chậm. Mở một lần rồi dùng **mô tả file (file descriptor/handle)** cho các lần đọc giúp mỗi lần đọc chỉ cần tra bảng trong RAM.
- **Thông tin HĐH lưu cho file đang mở:**
  - **Con trỏ vị trí hiện thời (file pointer/offset)** – riêng cho mỗi lần mở; lần đọc sau bắt đầu ngay sau byte cuối của lần trước.
  - Bản sao thuộc tính file, **vị trí các khối dữ liệu trên đĩa** (FCB/i-node).
  - Chế độ mở, quyền truy cập (đọc/ghi).
  - **Bộ đếm số lần mở** (open count) ở bảng file toàn hệ thống.
  - Bộ đệm dữ liệu, khóa file (nếu có).
- **Khi đóng file, thu hồi:** mục trong bảng file đang mở của tiến trình (mô tả file được dùng lại), giảm bộ đếm mở (về 0 thì xóa mục ở bảng toàn hệ thống), **ghi các bộ đệm chưa ghi ra đĩa**, cập nhật thuộc tính (kích thước, thời gian sửa), giải phóng bộ đệm, khóa file.

## p5-3 | Chọn phương pháp truy cập
> Xét ba công việc: đọc lần lượt toàn bộ nhật ký hệ thống, đọc bản ghi thứ 500 trong file có các bản ghi dài bằng nhau, và tìm sinh viên theo mã trong file có chỉ số theo mã sinh viên. Chọn phương pháp truy cập phù hợp và giải thích.

| Công việc | Phương pháp | Giải thích |
|---|---|---|
| Đọc lần lượt toàn bộ nhật ký | **Truy cập tuần tự** | Xử lý từ đầu đến cuối theo thứ tự; con trỏ vị trí tự tăng sau mỗi lần đọc, không cần định vị; đơn giản, phù hợp đọc trước (read-ahead) |
| Đọc bản ghi thứ 500, bản ghi dài bằng nhau L byte | **Truy cập trực tiếp** | Tính ngay vị trí = (500 − 1) × L (cộng phần đầu nếu có), dùng seek nhảy thẳng tới, không phải đọc 499 bản ghi trước |
| Tìm sinh viên theo mã | **Truy cập dựa trên chỉ số** | Tìm mã sinh viên trong file chỉ mục (đã sắp xếp, có thể tìm nhị phân), lấy con trỏ tới bản ghi, rồi truy cập trực tiếp bản ghi đó; không cần biết số thứ tự bản ghi |

## p5-4 | Tổ chức thư mục: hai sinh viên cùng đặt BAITAP.CPP
> Hai sinh viên cùng muốn đặt tên file là BAITAP.CPP. Giải thích cách thư mục một mức và thư mục dạng cây xử lý tình huống. Nếu chỉ có một thư mục nhưng tên file dài tùy ý, đề xuất quy tắc đặt tên mô phỏng đường dẫn nhiều mức. Quy tắc đó gây khó khăn gì khi đổi tên cả một thư mục?

- **Thư mục một mức:** mọi file của mọi người dùng nằm chung một thư mục, **tên phải duy nhất** → sinh viên thứ hai **không thể** tạo BAITAP.CPP (hoặc sẽ ghi đè file của người kia), buộc phải đổi tên khác.
- **Thư mục dạng cây:** mỗi sinh viên có thư mục riêng, tên chỉ cần duy nhất **trong một thư mục** → `\SV01\BAITAP.CPP` và `\SV02\BAITAP.CPP` cùng tồn tại; đường dẫn đầy đủ khác nhau.
- **Mô phỏng bằng tên dài:** dùng tên chứa ký tự phân cách, ví dụ `SV01_HDH_BAITAP.CPP`, `SV02_HDH_BAITAP.CPP` (tiền tố = "đường dẫn").
- **Khó khăn khi đổi tên "thư mục":** muốn đổi `SV01_HDH` thành `SV01_HeDieuHanh` phải **đổi tên từng file** có tiền tố đó (duyệt toàn bộ thư mục, sửa nhiều khoản mục, không nguyên tử – dễ dở dang khi lỗi); tìm kiếm các file "trong thư mục" phải quét toàn bộ danh sách; không có quyền truy cập theo nhóm. Với cây thư mục thật, chỉ cần sửa **một khoản mục** của thư mục.

## p5-5 | Khoản mục thư mục và i-node; hai khoản mục cùng trỏ một i-node
> Trong mô hình thư mục lưu tên file và số hiệu i-node, hệ điều hành tìm các khối dữ liệu của một file như thế nào? Nếu hai khoản mục cùng trỏ tới một i-node, việc đổi tên hoặc xóa một khoản mục ảnh hưởng thế nào đến khoản mục còn lại?

**Tìm khối dữ liệu:**
1. Phân tích đường dẫn, duyệt từng thư mục từ gốc (hoặc thư mục hiện thời): trong mỗi thư mục tìm khoản mục có **tên** cần tìm → lấy **số hiệu i-node**.
2. Đọc **i-node** từ bảng i-node: chứa thuộc tính (kích thước, quyền, chủ sở hữu, thời gian, **số liên kết**) và các **con trỏ khối**: con trỏ trực tiếp, gián tiếp một, hai, ba mức.
3. Với vị trí byte cần đọc, tính số thứ tự khối logic = vị trí / kích thước khối; nếu nhỏ hơn số con trỏ trực tiếp thì lấy trực tiếp, ngược lại đọc khối gián tiếp để lấy địa chỉ khối dữ liệu.

**Hai khoản mục cùng trỏ một i-node (liên kết cứng – hard link):**
- **Đổi tên một khoản mục:** chỉ sửa chuỗi tên trong khoản mục đó; i-node và dữ liệu không đổi → khoản mục kia **không bị ảnh hưởng**, vẫn truy cập cùng nội dung.
- **Xóa một khoản mục:** HĐH xóa khoản mục và **giảm bộ đếm liên kết** trong i-node (2 → 1). Vì bộ đếm còn > 0, **i-node và dữ liệu vẫn giữ nguyên**, khoản mục còn lại vẫn dùng bình thường. Chỉ khi xóa khoản mục cuối cùng (bộ đếm = 0, và không tiến trình nào đang mở) thì i-node và các khối mới được giải phóng.
- Mọi thay đổi nội dung qua tên này đều thấy được qua tên kia, vì cùng một file.

## p5-6 | Chọn phương pháp cấp phát cho 3 loại file
> File video kích thước biết trước, đọc tuần tự; file nhật ký tăng dần; file dữ liệu cần truy cập trực tiếp khối bất kỳ. Chọn phương pháp cấp phát và giải thích dựa trên cách truy cập, khả năng mở rộng và chi phí lưu thông tin quản lý.

| File | Phương pháp | Lý do |
|---|---|---|
| Video, kích thước biết trước, đọc tuần tự | **Cấp phát liên tiếp** | Biết trước kích thước nên tìm được một vùng đủ lớn ngay khi tạo; đọc tuần tự nhanh nhất (ít di chuyển đầu đọc); thông tin quản lý chỉ gồm (khối đầu, số khối); không cần mở rộng |
| Nhật ký tăng dần | **Danh sách liên kết / FAT** | Thêm khối ở cuối bất kỳ đâu trên đĩa, không cần biết trước kích thước, không phân mảnh ngoại; nhật ký chủ yếu ghi nối đuôi và đọc tuần tự nên nhược điểm truy cập ngẫu nhiên không quan trọng; chi phí quản lý nhỏ (một con trỏ/khối hoặc một ô FAT) |
| Dữ liệu cần truy cập trực tiếp | **Cấp phát chỉ mục (i-node)** | Khối chỉ mục chứa địa chỉ mọi khối → đến khối thứ k chỉ cần tra mục k, không lần chuỗi; mở rộng dễ (thêm địa chỉ vào chỉ mục, dùng gián tiếp cho file lớn); chi phí: tốn khối chỉ mục, lãng phí với file nhỏ |

## p5-7 | FAT so với khối chỉ mục: tìm khối thứ 10
> So sánh danh sách liên kết trên bảng FAT với phương pháp dùng khối chỉ mục riêng cho từng file. Muốn tìm khối dữ liệu thứ 10 thì phải tra thông tin nào? Giả sử bảng FAT hoặc khối chỉ mục đã ở RAM.

| Tiêu chí | Danh sách liên kết trên FAT | Khối chỉ mục riêng |
|---|---|---|
| Tổ chức | Một bảng FAT **chung cho cả đĩa**, mỗi ô ứng với một cluster, chứa số hiệu cluster **kế tiếp** của file (hoặc dấu kết thúc) | Mỗi file có **một khối chỉ mục riêng** chứa danh sách địa chỉ tất cả các khối dữ liệu |
| Thông tin trong thư mục | Số hiệu cluster đầu tiên | Địa chỉ khối chỉ mục (hoặc i-node) |
| Tìm khối thứ 10 | Lấy cluster đầu c₀ từ thư mục rồi lần **9 bước** trong FAT: c₁ = FAT[c₀], c₂ = FAT[c₁], …, c₉ = FAT[c₈] (đánh số khối từ 0, "khối thứ 10" là c₉) | Đọc **trực tiếp mục thứ 10** trong khối chỉ mục → 1 phép tra |
| Độ phức tạp | Tỉ lệ với vị trí khối (O(k)), nhưng chỉ thao tác trên RAM | O(1) |
| Chi phí | FAT chung lớn, phải nạp vào RAM; một bảng cho mọi file | Mỗi file tốn ít nhất một khối chỉ mục, lãng phí cho file nhỏ; file lớn cần gián tiếp nhiều mức |

## p5-8 | Bản đồ bit và danh sách khối trống
> So sánh quản lý khối trống bằng bản đồ bit và danh sách khối trống. Nếu cần tìm tám khối trống liên tiếp, phương pháp nào thuận lợi hơn? Minh họa bằng trạng thái đĩa cụ thể.

- **Bản đồ bit (bitmap):** mỗi khối một bit (ví dụ 1 = trống, 0 = đã dùng). Kích thước cố định = số khối/8 byte; tìm nhanh bằng thao tác trên từ máy; dễ tìm **dãy liên tiếp** vì các bit được xếp theo thứ tự khối.
- **Danh sách khối trống (linked list):** các khối trống liên kết với nhau, con trỏ lưu ngay trong khối trống; không tốn chỗ thêm nhưng muốn duyệt phải **đọc từng khối** trên đĩa; thứ tự danh sách không phản ánh vị trí → **rất khó** tìm khối liên tiếp.

**Tìm 8 khối liên tiếp → bitmap thuận lợi hơn.** Ví dụ đĩa 24 khối, bitmap (1 = trống):

`khối 0–23: 0 0 1 1 0 0 0 1 1 1 1 1 1 1 1 1 0 0 1 1 0 0 0 0`

Quét bitmap thấy dãy bit 1 liên tiếp ở **khối 7–15** (9 khối) chỉ bằng một lần duyệt trong RAM → cấp **khối 7–14**. Với danh sách khối trống (có thể theo thứ tự 2, 18, 3, 7, 12, 9, 19, 8, …), phải đọc toàn bộ danh sách, sắp xếp lại mới biết đâu là dãy liên tiếp. (Danh sách **vùng trống** dạng (khối đầu, số khối) như (2,2), (7,9), (18,2) cũng tìm được nhanh.)

## p5-9 | Tính nhất quán: khối 25 vừa thuộc file vừa được đánh dấu trống
> Sau sự cố mất điện, chương trình kiểm tra đĩa phát hiện khối 25 vừa thuộc một file vừa được đánh dấu trống. Nếu HĐH tiếp tục cấp khối 25 cho file khác thì điều gì có thể xảy ra? Cần đối chiếu những thông tin nào để phát hiện tình trạng này?

- **Hậu quả:** khối 25 trở thành **dùng chung cho hai file**. Ghi vào file mới sẽ **ghi đè dữ liệu** của file cũ; nếu sau đó xóa một trong hai file, khối 25 bị trả về danh sách trống trong khi file kia vẫn dùng → tiếp tục bị cấp cho file thứ ba… Dữ liệu cả hai file **hỏng âm thầm**, lỗi lan rộng.
- **Cách phát hiện (kiểm tra tính nhất quán – như chkdsk, fsck):** lập hai bảng bộ đếm cho mọi khối:
  1. **Bảng sử dụng:** duyệt tất cả i-node/khoản mục thư mục và chuỗi FAT/khối chỉ mục của mọi file, mỗi khối thuộc file thì tăng đếm.
  2. **Bảng khối trống:** duyệt bitmap/danh sách khối trống, mỗi khối có mặt thì tăng đếm.
  - Trạng thái nhất quán: mỗi khối có đúng **một** "1" ở một trong hai bảng.
  - Khối 25: (dùng = 1, trống = 1) → mâu thuẫn → **xóa khối 25 khỏi danh sách trống**.
  - Các lỗi khác: (0, 0) khối bị mất → thêm vào danh sách trống; trống ≥ 2 → xây lại danh sách trống; dùng ≥ 2 → cấp khối mới, sao chép nội dung cho một file và báo lỗi.

## p5-10 | Sao lưu toàn bộ và tăng dần
> Sao lưu toàn bộ tối Chủ nhật, sao lưu tăng dần mỗi tối thứ Hai đến thứ Sáu (mỗi bản chứa thay đổi kể từ lần sao lưu gần nhất). Đĩa hỏng sáng thứ Bảy: cần bản nào, phục hồi theo thứ tự nào? Mất bản tối thứ Tư thì sao?

- **Cần:** bản **toàn bộ Chủ nhật** và **cả 5 bản tăng dần** Thứ Hai, Ba, Tư, Năm, Sáu.
- **Thứ tự:** phục hồi bản toàn bộ Chủ nhật trước → lần lượt áp dụng các bản tăng dần theo **thứ tự thời gian** Thứ Hai → Ba → Tư → Năm → Sáu (bản sau ghi đè thay đổi của bản trước). Kết quả là trạng thái lúc sao lưu tối thứ Sáu; các thay đổi sau đó (nếu có) bị mất.
- **Mất bản tối thứ Tư:** những file **chỉ thay đổi trong ngày thứ Tư** (và không thay đổi lại vào Năm, Sáu) **không thể phục hồi** về phiên bản đúng – chúng sẽ ở trạng thái của thứ Ba (hoặc file mới tạo thứ Tư bị mất hẳn); file bị xóa ngày thứ Tư có thể "sống lại". Các file thay đổi lại vào thứ Năm/Sáu vẫn được phục hồi đúng vì bản Năm/Sáu chứa toàn bộ file đó. Như vậy **không bảo đảm** phục hồi đầy đủ; nên có bản toàn bộ định kỳ và nhiều bản sao.

## p5-11 | ACL và danh sách quyền của người dùng
> So sánh ACL gắn với từng file và UCL gắn với từng người dùng. Với mỗi yêu cầu sau, cách tổ chức nào thuận tiện hơn: liệt kê tất cả người được ghi vào DIEM.DAT, hoặc thu hồi toàn bộ quyền của một sinh viên đã thôi học?

| | ACL (Access Control List) – theo file | UCL (User Capability List) – theo người dùng |
|---|---|---|
| Tổ chức | Mỗi **file** có danh sách (người dùng/nhóm, quyền) | Mỗi **người dùng** có danh sách (file, quyền) |
| Kiểm tra truy cập | Tra danh sách của file được truy cập | Tra danh sách của người truy cập |
| Ưu điểm | Biết ngay **ai** có quyền gì với một file | Biết ngay một người có quyền với **những file nào** |

- **Liệt kê người được ghi DIEM.DAT → ACL** thuận tiện: chỉ cần đọc ACL của DIEM.DAT, lọc những mục có quyền ghi. Với UCL phải duyệt danh sách quyền của **mọi** người dùng.
- **Thu hồi toàn bộ quyền của sinh viên thôi học → UCL** thuận tiện: xóa/vô hiệu một danh sách của sinh viên đó. Với ACL phải duyệt ACL của **mọi file** trên hệ thống để xóa mục của sinh viên (hoặc khóa tài khoản).

## p5-12 | Cấu trúc FAT16 và các vùng cần tra để đọc BAOCAO.TXT
> Nêu vai trò của vùng dành riêng, bảng FAT, thư mục gốc ROOT và vùng dữ liệu. Khi biết tên BAOCAO.TXT, hệ điều hành phải tra những vùng nào để xác định kích thước file, cluster đầu tiên và toàn bộ chuỗi cluster?

**Các vùng của đĩa logic FAT16 (theo thứ tự):**

| Vùng | Vai trò |
|---|---|
| **Vùng dành riêng** (gồm boot sector) | Chứa **boot sector**: chương trình mồi và bảng tham số (BPB): byte/sector, sector/cluster, số sector dành riêng, số bản FAT, số sector/FAT, số khoản mục ROOT, tổng số sector… dùng để tính vị trí các vùng khác |
| **Bảng FAT** (thường 2 bản giống nhau) | Mỗi ô 2 byte ứng với một cluster: 0000h = trống, FFF7h = hỏng, FFF8h–FFFFh = cuối file, giá trị khác = số cluster kế tiếp. Lưu **chuỗi cluster** của các file và trạng thái cluster |
| **Thư mục gốc ROOT** | Vùng cố định gồm các khoản mục 32 byte: tên 8.3, thuộc tính, ngày giờ, **cluster đầu tiên**, **kích thước file** |
| **Vùng dữ liệu** | Chứa nội dung file và thư mục con, chia thành cluster đánh số từ 2 |

**Tìm BAOCAO.TXT:**
1. Đọc **boot sector** để tính vị trí ROOT và FAT.
2. Đọc **ROOT**, tìm khoản mục có tên "BAOCAO  TXT" → lấy **kích thước file** (offset 28, 4 byte) và **cluster đầu tiên** (offset 26, 2 byte).
3. Đọc **bảng FAT**: bắt đầu từ cluster đầu, lần theo FAT[c] để lấy cluster tiếp theo cho đến khi gặp giá trị ≥ FFF8h → được **toàn bộ chuỗi cluster**.
4. Muốn đọc nội dung thì tính sector của từng cluster trong **vùng dữ liệu**.

## p5-13 | Bài 1 · Truy cập trực tiếp bản ghi trong SINHVIEN.DAT
> Phần đầu 128 byte, 1000 bản ghi mỗi bản ghi 80 byte, bản ghi đánh số từ 1, byte đánh số từ 0. a. Byte đầu, byte cuối của bản ghi 250. b. Biểu thức vị trí bản ghi thứ k, điều kiện k. c. Đoạn C/C++ đọc bản ghi 250; nếu độ dài bản ghi thay đổi cần thêm thông tin gì?

**a.** Byte đầu = 128 + (250 − 1) × 80 = 128 + 19 920 = **20 048**. Byte cuối = 20 048 + 80 − 1 = **20 127**.

**b.** **pos(k) = 128 + (k − 1) × 80**, với k nguyên và **1 ≤ k ≤ 1000** (file dài 128 + 80 000 = 80 128 byte).

**c.**
```cpp
#include <cstdio>
const long HEADER = 128, REC = 80;

// f đã mở bằng fopen("SINHVIEN.DAT", "rb")
bool docBanGhi(FILE *f, long k, unsigned char buf[REC]) {
    if (k < 1 || k > 1000) return false;
    long pos = HEADER + (k - 1) * REC;
    if (fseek(f, pos, SEEK_SET) != 0) return false;     // nhảy thẳng tới bản ghi
    return fread(buf, 1, REC, f) == REC;                // đọc đúng 80 byte
}
// Gọi: unsigned char rec[80]; if (!docBanGhi(f, 250, rec)) printf("Loi doc\n");
```
**Bản ghi độ dài thay đổi:** không tính được vị trí bằng công thức; cần thêm **bảng chỉ mục (index)** lưu vị trí byte bắt đầu (và độ dài) của từng bản ghi, hoặc lưu độ dài ở đầu mỗi bản ghi (nhưng khi đó phải đọc tuần tự). Với bảng chỉ mục: tra mục k → seek tới vị trí → đọc.

## p5-14 | Bài 2 · Cấp phát liên tiếp và mở rộng file
> Khối 0–31; dải trống 4–8, 12–15, 20–27. File A cần 5 khối, B cần 4 khối, chọn dải trống đầu tiên đủ lớn. a. Khối đầu, cuối của mỗi file. b. A cần thêm 2 khối: mở rộng tại chỗ được không? c. Được di chuyển A: chọn vị trí mới, liệt kê dải trống còn lại (B giữ nguyên).

Dải trống: 4–8 (5 khối), 12–15 (4 khối), 20–27 (8 khối).

**a.** A (5 khối) → dải đầu tiên đủ lớn là 4–8 → **A: khối 4 đến 8**. B (4 khối) → 4–8 đã hết, dải 12–15 đủ → **B: khối 12 đến 15**.

**b. Không.** Muốn liên tiếp, A phải dùng thêm **khối 9 và 10** ngay sau khối 8 – nhưng 9, 10 (cùng 11) **không thuộc danh sách trống** (đang bị file khác dùng). Phía trước, khối 3 cũng không trống. Vì vậy không mở rộng tại chỗ được.

**c.** A mới cần 5 + 2 = **7 khối** liên tiếp. Dải trống hiện tại: 4–8 (5 khối, sẽ được giải phóng nhưng vẫn không đủ 7 vì 9 bận), 20–27 (8 khối) → chuyển A tới **khối 20–26**, giải phóng 4–8.

Dải trống sau khi di chuyển: **4–8** và **27**. (B vẫn ở 12–15.)

## p5-15 | Bài 3 · Khối chỉ mục và dung lượng file tối đa
> Khối 1024 byte, địa chỉ khối 4 byte; i-node có 6 con trỏ trực tiếp và 1 gián tiếp đơn. a. Số địa chỉ trong một khối gián tiếp; dung lượng file tối đa. b. File 7000 byte: số khối dữ liệu, số khối gián tiếp, byte bỏ trống khối cuối. c. i-node đã ở RAM: số lần đọc đĩa để lấy byte 100 và byte 6500.

**a.** Một khối gián tiếp chứa 1024 / 4 = **256 địa chỉ**.
Số khối dữ liệu tối đa = 6 + 256 = 262 → dung lượng tối đa = 262 × 1024 = **268 288 byte (262 KB)**.

**b.** Số khối dữ liệu = ⌈7000 / 1024⌉ = **7 khối** (6 khối đầy = 6144 byte, khối thứ 7 chứa 856 byte). 7 > 6 con trỏ trực tiếp → cần **1 khối gián tiếp** (chỉ dùng 1 mục). Byte bỏ trống trong khối cuối = 1024 − 856 = **168 byte**.

**c.**
- Byte 100: khối logic ⌊100/1024⌋ = 0 → con trỏ trực tiếp số 0 → **1 lần đọc** (khối dữ liệu).
- Byte 6500: khối logic ⌊6500/1024⌋ = 6 (khối thứ 7) → vượt 6 con trỏ trực tiếp (0–5) → đọc **khối gián tiếp** lấy mục 0, rồi đọc khối dữ liệu → **2 lần đọc**.

## p5-16 | Bài 4 · Vị trí các vùng trên FAT16
> 512 byte/sector, 4 sector/cluster, 1 sector dành riêng, 2 bản FAT, 32 sector/FAT, ROOT 512 khoản mục, tổng 32 768 sector. a. Kích thước cluster. b. Sector đầu, cuối của FAT1, FAT2, ROOT. c. Sector đầu vùng dữ liệu; cluster 2 và 9 bắt đầu ở đâu? d. Đọc toàn bộ ROOT bằng một lần absread: sector bắt đầu, số sector, bộ đệm tối thiểu.

**a.** Cluster = 4 × 512 = **2048 byte**.

**b.**
- Vùng dành riêng: sector **0** (boot sector).
- **FAT1:** sector 1 → 1 + 32 − 1 = **1 – 32**.
- **FAT2:** **33 – 64**.
- **ROOT:** kích thước = 512 × 32 = 16 384 byte = 16 384/512 = **32 sector** → **65 – 96**.

**c.** Vùng dữ liệu bắt đầu ở sector **97**. Sector đầu của cluster n = 97 + (n − 2) × 4.
- Cluster 2 → **97**.
- Cluster 9 → 97 + 7 × 4 = **125**.

**d.** `absread(drive, 32, 65, buf)`: bắt đầu sector **65**, đọc **32 sector**, bộ đệm tối thiểu **16 384 byte**.

## p5-17 | Bài 5 · Lần theo chuỗi cluster của BAOCAO.TXT
> Cluster 2048 byte; BAOCAO.TXT bắt đầu cluster 5, dài 7000 byte. FAT: [2]=0000h, [3]=FFFFh, [4]=0000h, [5]=0009h, [6]=0000h, [7]=FFFFh, [8]=FFF7h, [9]=000Ch, [10]=0000h, [11]=0000h, [12]=0007h. a. Chuỗi cluster. b. Dung lượng cấp, số byte chưa dùng ở cluster cuối. c. Cluster chứa byte 4500 và độ dời. d. Cluster trống, hỏng; cluster 3 có thuộc BAOCAO.TXT chỉ vì FAT[3] là dấu cuối?

**a.**

| Bước | Cluster hiện tại | Ô FAT tra | Giá trị | Kết luận |
|---|---|---|---|---|
| 1 | 5 (từ ROOT) | FAT[5] | 0009h | tiếp là 9 |
| 2 | 9 | FAT[9] | 000Ch | tiếp là 12 |
| 3 | 12 | FAT[12] | 0007h | tiếp là 7 |
| 4 | 7 | FAT[7] | FFFFh | **cuối file** |

Chuỗi: **5 → 9 → 12 → 7**. (Kiểm tra: ⌈7000/2048⌉ = 4 cluster – khớp.)

**b.** Dung lượng cấp = 4 × 2048 = **8192 byte**. Cluster cuối chứa 7000 − 3 × 2048 = 856 byte → chưa dùng 2048 − 856 = **1192 byte**.

**c.** Chỉ số cluster trong file = ⌊4500 / 2048⌋ = 2 (đếm từ 0) → cluster thứ ba của chuỗi = **cluster 12**; độ dời = 4500 − 2 × 2048 = **404**.

**d.** Trống (0000h): **2, 4, 6, 10, 11**. Hỏng (FFF7h): **8**.
Cluster 3 có FAT[3] = FFFFh nhưng **không thể** kết luận nó thuộc BAOCAO.TXT: dấu cuối chuỗi chỉ cho biết cluster 3 là **cluster cuối của một chuỗi nào đó** (có thể là một file chỉ có một cluster, hoặc cuối của file khác). Cluster thuộc file chỉ khi nằm trên chuỗi lần từ cluster đầu của file (5 → 9 → 12 → 7) – và chuỗi này không đi qua 3.

## p5-18 | Bài 6 · Đọc BOOT và bảng FAT bằng absread
> a. Trình bày cấp phát bằng danh sách liên kết trên FAT; khi file tăng một cluster cần cập nhật ô nào? b. Các bước đọc bản FAT thứ nhất của đĩa FAT16, các trường lấy từ boot sector. c. Viết C/C++ dùng absread(drive, nsects, lsect, buffer) đọc boot sector, in thông số Bài 4, đọc FAT1, in 100 ô FAT đầu (chỉ số và giá trị hex), xử lý lỗi.

**a.** Khoản mục thư mục lưu **cluster đầu**; ô FAT[c] lưu **số cluster kế tiếp** của file, cluster cuối có dấu kết thúc (FFFFh). Các cluster của file có thể nằm rải rác; bảng FAT đóng vai trò "danh sách liên kết" tách khỏi dữ liệu.
**Khi file tăng một cluster:** tìm cluster trống k (FAT[k] = 0000h); đặt **FAT[cluster cuối cũ] = k** và **FAT[k] = FFFFh**; cập nhật **trên tất cả các bản FAT**; cập nhật kích thước file trong khoản mục thư mục (nếu file đang rỗng thì ghi k vào trường cluster đầu).

**b. Các bước đọc FAT1:**
1. Đọc sector 0 (boot sector, 512 byte) vào bộ đệm.
2. Lấy các trường BPB: **số byte/sector** (offset 11, 2 byte), **số sector dành riêng** (offset 14, 2 byte), **số bản FAT** (offset 16), **số sector/FAT** (offset 22, 2 byte).
3. FAT1 bắt đầu tại sector = số sector dành riêng; số sector cần đọc = số sector/FAT.
4. Cấp bộ đệm = số sector/FAT × byte/sector, gọi `absread` đọc vào.

**c. Chương trình**
```cpp
#include <stdio.h>
#include <stdlib.h>
#include <dos.h>        // absread trong môi trường thực hành (Turbo/Borland C)

unsigned short w16(unsigned char *b, int o) { return b[o] | (b[o + 1] << 8); }   // little-endian
unsigned long  w32(unsigned char *b, int o) { return w16(b, o) | ((unsigned long)w16(b, o + 2) << 16); }

int main() {
    int drive = 0;                       // 0 = A:, 1 = B:, 2 = C: ...
    unsigned char boot[512];
    if (absread(drive, 1, 0, boot) != 0) { printf("Loi doc boot sector\n"); return 1; }

    unsigned short bps   = w16(boot, 11);   // byte/sector
    unsigned char  spc   = boot[13];        // sector/cluster
    unsigned short rsv   = w16(boot, 14);   // so sector danh rieng
    unsigned char  nfat  = boot[16];        // so ban FAT
    unsigned short nroot = w16(boot, 17);   // so khoan muc ROOT
    unsigned long  total = w16(boot, 19);   // tong so sector (16 bit)
    if (total == 0) total = w32(boot, 32);  //   neu = 0 thi doc truong 32 bit
    unsigned short spf   = w16(boot, 22);   // sector/FAT

    printf("Byte/sector: %u\nSector/cluster: %u\nSector danh rieng: %u\n", bps, spc, rsv);
    printf("So ban FAT: %u\nSector/FAT: %u\nKhoan muc ROOT: %u\nTong sector: %lu\n",
           nfat, spf, nroot, total);

    unsigned long size = (unsigned long)spf * bps;
    unsigned char *fat = (unsigned char *)malloc(size);
    if (!fat) { printf("Khong du bo nho\n"); return 1; }
    if (absread(drive, spf, rsv, fat) != 0) {         // FAT1 bat dau ngay sau vung danh rieng
        printf("Loi doc FAT\n"); free(fat); return 1;
    }
    for (int i = 0; i < 100; i++)
        printf("FAT[%3d] = %04Xh\n", i, w16(fat, 2 * i));
    free(fat);
    return 0;
}
```
(Lưu ý: absread với số sector lớn có thể cần đọc nhiều lần; khi chỉ cần 100 ô đầu = 200 byte thì có thể chỉ đọc 1 sector.)

## p5-19 | Bài 7 · Đếm cluster trống và liệt kê chuỗi cluster
> a. Khác nhau giữa 100 ô FAT đầu và 100 cluster dữ liệu đầu; phạm vi chỉ số. b. FAT16 đã đọc vào void *fat: viết hàm liệt kê, đếm cluster trống trong 100 cluster dữ liệu đầu. c. Hàm in chuỗi cluster từ n, nhận số cluster lớn nhất hợp lệ; xử lý dấu cuối, cluster hỏng, ngoài phạm vi, chuỗi lặp.

**a.** Ô FAT 0 và 1 là **ô dành riêng** (chứa mã media, cờ), không ứng với cluster dữ liệu; cluster dữ liệu đánh số **từ 2**.
- 100 ô FAT đầu: chỉ số **0 – 99** (gồm 2 ô dành riêng + 98 cluster).
- 100 cluster dữ liệu đầu: cluster **2 – 101** → ô FAT 2 – 101.

**b.**
```cpp
#include <stdio.h>
#include <stdint.h>

int demClusterTrong(void *fat) {
    uint16_t *F = (uint16_t *)fat;      // moi o 2 byte (little-endian, may x86)
    int dem = 0;
    for (int c = 2; c <= 101; c++)       // 100 cluster du lieu dau tien
        if (F[c] == 0x0000) { printf("%d ", c); dem++; }
    printf("\nSo cluster trong: %d\n", dem);
    return dem;
}
```

**c.**
```cpp
#include <stdlib.h>
#include <string.h>

void inChuoiCluster(void *fat, uint16_t n, uint16_t maxCluster) {
    uint16_t *F = (uint16_t *)fat;
    char *daTham = (char *)calloc(maxCluster + 1, 1);   // phat hien vong lap
    uint16_t c = n;
    while (1) {
        if (c < 2 || c > maxCluster) { printf("\nLoi: cluster %u ngoai pham vi\n", c); break; }
        if (daTham[c]) { printf("\nLoi: chuoi bi lap tai cluster %u\n", c); break; }
        daTham[c] = 1;
        printf("%u ", c);
        uint16_t next = F[c];
        if (next >= 0xFFF8) { printf("(EOF)\n"); break; }          // dau cuoi chuoi
        if (next == 0xFFF7) { printf("\nLoi: cluster tiep theo bi hong\n"); break; }
        if (next == 0x0000) { printf("\nLoi: chuoi tro toi cluster trong\n"); break; }
        c = next;
    }
    free(daTham);
}
```

## p5-20 | Bài 8 · Đọc ROOT và tìm file theo tên
> a. Các bước xác định vị trí và đọc ROOT; vì sao phải tính kích thước tất cả bản FAT? b. Liệt kê file thường trong ROOT: tên TEN.EXT, ngày tạo, kích thước, cluster đầu; bỏ qua mục xóa, nhãn đĩa, thư mục con, tên dài; dừng ở dấu kết thúc. c. Tìm DIEMTHI.DAT, in kích thước và chuỗi cluster; xử lý file 0 byte hoặc không tìm thấy.

**a.**
1. Đọc boot sector, lấy: byte/sector, số sector dành riêng, số bản FAT, sector/FAT, số khoản mục ROOT.
2. Sector đầu ROOT = số sector dành riêng + **số bản FAT × sector/FAT**.
3. Số sector ROOT = ⌈số khoản mục × 32 / byte/sector⌉.
4. absread(drive, số sector ROOT, sector đầu ROOT, buf).

Phải cộng **mọi bản FAT** vì trên đĩa các bản FAT nằm **liên tiếp** ngay sau vùng dành riêng, rồi mới tới ROOT. Chương trình chỉ đọc FAT1 nhưng FAT2 vẫn chiếm chỗ; bỏ qua sẽ tính sai vị trí ROOT (rơi vào giữa FAT2).

**b, c.**
```cpp
#include <stdio.h>
#include <string.h>
#include <stdint.h>

struct Entry {               // khoan muc thu muc FAT 32 byte
    char     name[8], ext[3];
    uint8_t  attr, reserved[2];
    uint16_t ctime, cdate, adate, hiCluster, mtime, mdate, firstCluster;
    uint32_t size;
};                           // can #pragma pack(1) neu trinh bien dich chen dem

void tenFile(const Entry *e, char *out) {          // "BAOCAO  " + "TXT" -> "BAOCAO.TXT"
    int k = 0;
    for (int i = 0; i < 8 && e->name[i] != ' '; i++) out[k++] = e->name[i];
    if (e->ext[0] != ' ') { out[k++] = '.'; for (int i = 0; i < 3 && e->ext[i] != ' '; i++) out[k++] = e->ext[i]; }
    out[k] = 0;
}

void lietKeRoot(void *root, int soMuc) {
    Entry *E = (Entry *)root;
    for (int i = 0; i < soMuc; i++) {
        uint8_t b0 = (uint8_t)E[i].name[0];
        if (b0 == 0x00) break;                       // dau ket thuc danh sach
        if (b0 == 0xE5) continue;                    // muc da xoa
        if (E[i].attr == 0x0F) continue;             // muc ten dai (LFN)
        if (E[i].attr & 0x08) continue;              // nhan dia
        if (E[i].attr & 0x10) continue;              // thu muc con
        char ten[13]; tenFile(&E[i], ten);
        uint16_t d = E[i].cdate;                     // bit 15-9: nam-1980, 8-5: thang, 4-0: ngay
        printf("%-12s  %02d/%02d/%04d  %10lu byte  cluster dau %u\n", ten,
               d & 0x1F, (d >> 5) & 0x0F, 1980 + (d >> 9),
               (unsigned long)E[i].size, E[i].firstCluster);
    }
}

void timFile(void *root, int soMuc, void *fat, uint16_t maxCluster, const char *canTim) {
    Entry *E = (Entry *)root;
    for (int i = 0; i < soMuc; i++) {
        uint8_t b0 = (uint8_t)E[i].name[0];
        if (b0 == 0x00) break;
        if (b0 == 0xE5 || E[i].attr == 0x0F || (E[i].attr & 0x18)) continue;
        char ten[13]; tenFile(&E[i], ten);
        if (strcmp(ten, canTim) != 0) continue;
        printf("Tim thay %s, kich thuoc %lu byte\n", ten, (unsigned long)E[i].size);
        if (E[i].size == 0 || E[i].firstCluster == 0)
            printf("File rong, khong duoc cap cluster nao\n");
        else
            inChuoiCluster(fat, E[i].firstCluster, maxCluster);   // ham o Bai 7
        return;
    }
    printf("Khong tim thay file %s\n", canTim);
}
// Goi: timFile(root, 512, fat, maxCluster, "DIEMTHI.DAT");
```
