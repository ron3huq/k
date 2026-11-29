# p2 | Phần 2A · Điều độ & đồng bộ tiến trình — lý thuyết

## p2-1 | Điều độ dài hạn, trung hạn, ngắn hạn
> Phân biệt điều độ dài hạn, trung hạn và ngắn hạn. Với mỗi loại, hãy cho biết hệ điều hành phải đưa ra quyết định gì và quyết định ấy ảnh hưởng thế nào đến trạng thái tiến trình.

| Loại | Quyết định | Ảnh hưởng tới trạng thái | Tần suất |
|---|---|---|---|
| **Dài hạn** (job scheduler) | Chọn công việc nào từ hàng đợi công việc (trên đĩa) được **nạp vào bộ nhớ** để trở thành tiến trình; điều khiển **mức độ đa chương**, cân bằng tiến trình hướng CPU và hướng I/O | new → ready | Thấp (giây, phút) |
| **Trung hạn** (swapper) | Chọn tiến trình để **hoán đổi ra** đĩa (swap out) khi bộ nhớ thiếu hoặc quá nhiều tiến trình, và đưa **trở lại** (swap in) khi có điều kiện | ready/waiting ↔ suspended (ready-suspend, wait-suspend) | Trung bình |
| **Ngắn hạn** (CPU scheduler) | Chọn tiến trình nào trong hàng đợi sẵn sàng được **cấp CPU tiếp theo** | ready → running (và running → ready khi bị giành CPU) | Rất cao (mili giây), phải rất nhanh |

**Nhận xét:** điều độ dài hạn và trung hạn quyết định *bao nhiêu và những tiến trình nào* cạnh tranh CPU; điều độ ngắn hạn quyết định *ai chạy ngay bây giờ*. Bộ điều độ ngắn hạn được gọi khi: tiến trình chuyển running → waiting, running → ready (ngắt định thời), waiting → ready (I/O xong), hoặc tiến trình kết thúc.

## p2-2 | Chuyển ngữ cảnh và hiệu suất Round Robin
> Khi chuyển CPU từ P1 sang P2, hệ điều hành cần lưu, khôi phục những thông tin nào? Vì sao thời gian chuyển ngữ cảnh ảnh hưởng đến hiệu suất của Round Robin?

**1. Các bước chuyển ngữ cảnh P1 → P2**
1. Ngắt (định thời/I/O) hoặc lời gọi hệ thống đưa CPU vào chế độ nhân.
2. **Lưu ngữ cảnh P1 vào PCB1:** PC, các thanh ghi đa dụng, con trỏ ngăn xếp, thanh ghi trạng thái/cờ, thông tin quản lý bộ nhớ (con trỏ bảng trang), trạng thái tiến trình (running → ready/waiting).
3. Đưa P1 vào hàng đợi tương ứng; bộ điều độ chọn P2.
4. **Khôi phục ngữ cảnh P2 từ PCB2:** nạp lại các thanh ghi, PC, chuyển bảng trang (có thể phải xóa TLB), đổi trạng thái P2 → running.
5. Về chế độ người dùng, CPU tiếp tục tại lệnh mà P2 dừng lần trước.

**2. Ảnh hưởng tới Round Robin**

Thời gian chuyển ngữ cảnh là **chi phí thuần** – CPU không thực hiện công việc hữu ích nào của người dùng. Trong RR, cứ hết một lượng tử q lại có thể chuyển ngữ cảnh một lần (thời gian s). Tỷ lệ thời gian CPU hữu ích xấp xỉ:

$$\text{Hiệu suất} \approx \frac{q}{q+s}$$

Ví dụ s = 1 ms: q = 4 ms → 80%; q = 1 ms → chỉ 50%. Vì vậy q phải **lớn hơn nhiều** so với thời gian chuyển ngữ cảnh (thường q = 10–100 ms, s < 10 µs), nhưng không quá lớn để giữ thời gian đáp ứng tốt.

## p2-3 | Tạo luồng so với tạo tiến trình; thành phần dùng chung/riêng
> So sánh việc tạo một luồng mới trong tiến trình đang chạy với việc tạo một tiến trình mới. Hãy phân loại các thành phần sau thành dùng chung hoặc riêng cho mỗi luồng: mã chương trình, biến toàn cục, heap, ngăn xếp, con trỏ ngăn xếp, bộ đếm chương trình và giá trị các thanh ghi.

**1. So sánh**

| Tiêu chí | Tạo luồng mới | Tạo tiến trình mới |
|---|---|---|
| Không gian địa chỉ | Dùng chung của tiến trình | Tạo mới (bảng trang, sao chép hoặc copy-on-write) |
| Việc HĐH phải làm | Cấp TCB, ngăn xếp, thanh ghi | Cấp PCB, bộ nhớ, sao chép/khởi tạo tài nguyên, bảng file |
| Chi phí | Nhỏ, nhanh (nhanh hơn hàng chục lần) | Lớn |
| Liên lạc | Qua biến chung | Cần IPC |
| Độc lập, an toàn | Thấp | Cao |

**2. Phân loại thành phần**

| Dùng chung giữa các luồng | Riêng cho mỗi luồng |
|---|---|
| Mã chương trình | Ngăn xếp |
| Biến toàn cục | Con trỏ ngăn xếp |
| Heap | Bộ đếm chương trình |
| (file đang mở, tài nguyên tiến trình) | Giá trị các thanh ghi |

**Giải thích:** mỗi luồng là một dòng thực thi độc lập nên phải có PC, thanh ghi và ngăn xếp riêng để gọi hàm và lưu biến cục bộ của chính nó; mọi thứ còn lại thuộc tiến trình nên được chia sẻ.

## p2-4 | Luồng mức người dùng/nhân, PCS và SCS
> Phân biệt luồng mức người dùng và luồng mức nhân. Giải thích phạm vi cạnh tranh PCS và SCS. Trên máy chỉ có một lõi xử lý, hãy cho một ví dụ đa luồng giúp giảm thời gian hoàn thành nhờ chồng lấp tính toán với chờ I/O.

**1. Luồng mức người dùng và mức nhân**

| Tiêu chí | Luồng mức người dùng | Luồng mức nhân |
|---|---|---|
| Quản lý bởi | Thư viện luồng ở không gian người dùng; nhân không biết | Nhân HĐH trực tiếp tạo, điều độ |
| Tạo, chuyển luồng | Rất nhanh, không cần system call | Chậm hơn (cần chuyển chế độ) |
| Một luồng bị chặn (system call) | Có thể chặn **cả tiến trình** (mô hình nhiều–một) | Chỉ chặn luồng đó |
| Chạy song song đa lõi | Không (nếu ánh xạ nhiều–một) | Có |

Các mô hình ánh xạ: **nhiều–một**, **một–một** (Windows, Linux), **nhiều–nhiều**.

**2. Phạm vi cạnh tranh**
- **PCS (Process-Contention Scope):** các luồng mức người dùng của **cùng một tiến trình** cạnh tranh nhau để được thư viện luồng ánh xạ lên luồng nhân/LWP mà tiến trình có (dùng trong mô hình nhiều–một, nhiều–nhiều).
- **SCS (System-Contention Scope):** luồng nhân cạnh tranh với **mọi luồng trong toàn hệ thống** để được nhân cấp CPU (mô hình một–một dùng SCS).

**3. Ví dụ trên máy một lõi**

Chương trình chuyển đổi 100 ảnh: mỗi ảnh đọc từ đĩa 10 ms, xử lý 10 ms.
- *Một luồng:* đọc ảnh 1 → xử lý ảnh 1 → đọc ảnh 2 → … tổng ≈ 100 × 20 = 2000 ms; khi đọc đĩa CPU rỗi.
- *Hai luồng nhân:* luồng đọc tải ảnh k+1 trong lúc luồng xử lý tính toán ảnh k. Khi luồng đọc bị chặn chờ đĩa, CPU chạy luồng xử lý → thời gian ≈ 100 × 10 + 10 ≈ 1010 ms. Dù chỉ một lõi, **tính toán chồng lấp với chờ I/O** nên thời gian hoàn thành giảm gần một nửa.

## p2-5 | Có phân phối lại và không phân phối lại
> Phân biệt điều độ có phân phối lại và không phân phối lại. Giả sử P1 đang chạy thì P2 có độ ưu tiên cao hơn xuất hiện. Hãy mô tả điều xảy ra với P1, P2 và hàng đợi sẵn sàng theo từng chế độ.

**1. Khái niệm**
- **Không phân phối lại (non-preemptive, không trưng dụng):** khi đã được cấp CPU, tiến trình giữ CPU cho đến khi **tự giải phóng** (kết thúc hoặc chuyển sang chờ I/O). Đơn giản, ít chuyển ngữ cảnh, nhưng tiến trình quan trọng có thể phải chờ lâu.
- **Có phân phối lại (preemptive, trưng dụng):** HĐH có thể **thu hồi CPU** từ tiến trình đang chạy khi có tiến trình phù hợp hơn xuất hiện hoặc hết lượng tử. Đáp ứng tốt hơn nhưng tốn chi phí chuyển ngữ cảnh và phải đồng bộ dữ liệu dùng chung.

**2. Tình huống P2 (ưu tiên cao hơn) xuất hiện khi P1 đang chạy**

| | Không phân phối lại | Có phân phối lại |
|---|---|---|
| P1 | **Tiếp tục chạy** đến khi kết thúc hoặc bị chặn | **Bị dừng ngay**, lưu ngữ cảnh, chuyển running → ready |
| P2 | Vào hàng đợi sẵn sàng, đứng ở vị trí ưu tiên; được chạy **ngay khi P1 nhả CPU** | Được cấp CPU **ngay** (ready → running) |
| Hàng đợi sẵn sàng | Thêm P2 | P2 rời hàng đợi để chạy; **P1 được đưa vào** hàng đợi, sẽ chạy tiếp phần còn lại sau |

## p2-6 | Thời điểm kết thúc, turnaround, đáp ứng, chờ
> Phân biệt thời điểm kết thúc, thời gian hoàn thành (turnaround), thời gian đáp ứng và thời gian chờ. Nếu một tiến trình có thời gian chờ I/O, vì sao lấy turnaround trừ tổng thời gian dùng CPU có thể cho kết quả khác thời gian chờ trong hàng đợi sẵn sàng?

Gọi **r** là thời điểm đến, **t₀** là thời điểm được cấp CPU lần đầu, **f** là thời điểm kết thúc, **E** là tổng thời gian dùng CPU (burst).

| Đại lượng | Định nghĩa | Công thức |
|---|---|---|
| Thời điểm kết thúc | Mốc thời gian tiến trình hoàn tất (đọc trên giản đồ Gantt) | f |
| Thời gian hoàn thành F (turnaround) | Khoảng thời gian từ lúc đến đến lúc kết thúc | F = f − r |
| Thời gian đáp ứng R | Từ lúc đến đến lúc được CPU **lần đầu** | R = t₀ − r |
| Thời gian chờ W | **Tổng** thời gian nằm trong hàng đợi sẵn sàng | W = F − E (khi không có I/O) |

**Vì sao F − E có thể khác thời gian chờ trong hàng đợi sẵn sàng khi có I/O:**

Thời gian hoàn thành gồm ba phần: thời gian chạy CPU + thời gian **chờ trong hàng đợi sẵn sàng** + thời gian **thực hiện/chờ I/O** (trạng thái waiting). Lấy F − E chỉ trừ đi phần CPU, nên kết quả còn **lẫn cả thời gian I/O**:

F − E = W(ready) + T(I/O)

Ví dụ: P đến lúc 0, chạy CPU 0–3, đọc đĩa 3–8, quay lại ready lúc 8 nhưng phải chờ tới 10 mới được chạy, chạy 10–12. F = 12, E = 5 → F − E = 7, trong khi thời gian chờ thực sự trong hàng đợi sẵn sàng chỉ là 2 (8 → 10); 5 đơn vị còn lại là thời gian I/O.

## p2-7 | So sánh FCFS, SJF, SRTF, ưu tiên
> So sánh FCFS, SJF, SRTF và điều độ theo mức ưu tiên. Với mỗi thuật toán, hãy nêu tiêu chí chọn tiến trình và cho biết khi nào một tiến trình mới đến có thể làm thay đổi tiến trình đang chạy.

| Thuật toán | Tiêu chí chọn | Phân phối lại? | Tiến trình mới đến có đổi tiến trình đang chạy? | Ưu / nhược |
|---|---|---|---|---|
| FCFS | Đến trước phục vụ trước | Không | **Không bao giờ** | Đơn giản; hiệu ứng đoàn xe (convoy) – tiến trình ngắn chờ sau tiến trình dài |
| SJF | CPU burst **ngắn nhất** | Không | Không; chỉ ảnh hưởng lựa chọn ở lần cấp CPU kế tiếp | Thời gian chờ trung bình tối ưu; khó biết burst, có thể đói tiến trình dài |
| SRTF (SJF có phân phối lại) | Thời gian **còn lại** ngắn nhất | Có | **Có**, nếu burst của tiến trình mới **nhỏ hơn thời gian còn lại** của tiến trình đang chạy | Chờ trung bình tốt nhất; nhiều chuyển ngữ cảnh, đói |
| Ưu tiên | Độ ưu tiên cao nhất | Có hoặc không | Bản không phân phối lại: không. Bản có phân phối lại: **có**, nếu tiến trình mới có ưu tiên **cao hơn** | Linh hoạt; đói tiến trình ưu tiên thấp → giải quyết bằng **aging** |

Ghi nhớ: SJF là trường hợp riêng của điều độ ưu tiên với độ ưu tiên = độ dài burst dự đoán.

## p2-8 | Lượng tử lớn/nhỏ trong Round Robin
> Khi lượng tử của Round Robin rất lớn, thứ tự chạy có thể giống thuật toán nào? Khi lượng tử rất nhỏ, thời gian đáp ứng và chi phí chuyển ngữ cảnh thay đổi ra sao? Hãy giải thích vì sao một lượng tử phù hợp cho hệ tương tác có thể chưa phù hợp cho hệ xử lý theo lô.

- **q rất lớn** (lớn hơn mọi CPU burst): mỗi tiến trình chạy hết burst trong một lượt rồi mới tới tiến trình kế → RR **suy biến thành FCFS**.
- **q rất nhỏ:** tiến trình mới được phục vụ nhanh → **thời gian đáp ứng giảm** (giống "chia sẻ bộ xử lý", mỗi tiến trình như có CPU chậm riêng), nhưng **số lần chuyển ngữ cảnh tăng mạnh**, chi phí chiếm phần lớn thời gian CPU, hiệu suất giảm, thời gian hoàn thành tăng.
- **Hệ tương tác** cần đáp ứng nhanh → chọn q nhỏ (vài chục ms) để người dùng không chờ lâu. **Hệ xử lý theo lô** không cần đáp ứng mà cần **thông lượng** và thời gian hoàn thành ngắn → q nhỏ gây chuyển ngữ cảnh vô ích, làm các job dài bị cắt vụn và kết thúc muộn hơn. Với hệ lô nên dùng q lớn hoặc FCFS/SJF.
- Quy tắc kinh nghiệm: khoảng 80% CPU burst nên ngắn hơn q.

## p2-9 | Tiến trình dài chờ lâu: SJF, HRRN, aging
> Một tiến trình dài đã chờ lâu, trong khi các tiến trình ngắn liên tục xuất hiện. Hãy phân tích tình huống này theo SJF, HRRN và điều độ ưu tiên có aging. Đặc điểm nào của từng thuật toán quyết định cơ hội được chạy của tiến trình dài?

- **SJF:** chỉ xét **độ dài burst**, không xét thời gian đã chờ. Chừng nào còn tiến trình ngắn hơn đến, tiến trình dài luôn bị xếp sau → có thể **đói (starvation)** vô hạn.
- **HRRN (Highest Response Ratio Next):** chọn tiến trình có tỷ số phản hồi lớn nhất:
$$H = \frac{W + B}{B} = 1 + \frac{W}{B}$$
Tiến trình ngắn có H tăng nhanh, nhưng **H của tiến trình dài tăng tuyến tính theo thời gian chờ W**; sau đủ lâu H của nó vượt mọi tiến trình mới đến (tiến trình mới có W ≈ 0 nên H ≈ 1) → **chắc chắn được chạy**, không đói.
- **Ưu tiên có aging:** độ ưu tiên của tiến trình **tăng dần theo thời gian chờ** (ví dụ mỗi 15 phút tăng 1 mức). Tiến trình dài dù ban đầu ưu tiên thấp, cuối cùng sẽ đạt mức cao nhất và được chạy.

**Đặc điểm quyết định:** SJF – chỉ phụ thuộc độ dài công việc (không có yếu tố thời gian chờ) → đói; HRRN và aging – **đưa thời gian chờ vào tiêu chí chọn** → loại bỏ đói.

## p2-10 | Multilevel Queue và Multilevel Feedback Queue
> So sánh hàng đợi nhiều mức (Multilevel Queue) với hàng đợi phản hồi nhiều mức (Multilevel Feedback Queue). Nếu một tiến trình lúc đầu thường xuyên chờ I/O, sau đó chuyển sang tính toán dài, hai cơ chế có thể đối xử với nó khác nhau như thế nào?

| Tiêu chí | Multilevel Queue (MLQ) | Multilevel Feedback Queue (MLFQ) |
|---|---|---|
| Phân loại tiến trình | Theo loại cố định ngay từ đầu (hệ thống, tương tác, lô…) | Theo **hành vi sử dụng CPU** quan sát được |
| Di chuyển giữa các hàng | **Không**: tiến trình ở cố định một hàng | **Có**: dùng hết lượng tử → hạ xuống hàng thấp; chờ quá lâu → được nâng lên (aging) |
| Điều độ giữa các hàng | Ưu tiên tuyệt đối hoặc chia tỷ lệ thời gian | Hàng cao ưu tiên hơn, mỗi hàng có lượng tử riêng (hàng thấp lượng tử lớn hơn) |
| Ưu / nhược | Đơn giản, chi phí thấp; cứng nhắc, có thể đói hàng thấp | Linh hoạt, tự thích nghi; phức tạp, nhiều tham số |

**Tiến trình lúc đầu hướng I/O, sau đó tính toán dài:**
- *MLQ:* nếu được xếp là tiến trình tương tác, nó **ở mãi** trong hàng ưu tiên cao kể cả khi đã chuyển sang tính toán dài → chiếm CPU, làm chậm các tiến trình tương tác khác. Nếu được xếp vào hàng lô thì lúc đầu phản hồi I/O lại chậm.
- *MLFQ:* lúc đầu burst ngắn, nhả CPU trước khi hết lượng tử → **giữ ở hàng cao**, được phục vụ nhanh. Khi chuyển sang tính toán dài, nó dùng hết lượng tử → **bị hạ dần** xuống các hàng thấp với lượng tử lớn hơn; hệ thống tự điều chỉnh theo hành vi thực tế.

## p2-11 | Đa bộ xử lý: hàng đợi chung/riêng, push/pull migration
> Trong hệ đa bộ xử lý, so sánh một hàng đợi sẵn sàng dùng chung với việc mỗi CPU có hàng đợi riêng. Giải thích push migration, pull migration và lý do chuyển một luồng sang CPU đang rỗi đôi khi vẫn gây chi phí.

**1. Hàng đợi chung và hàng đợi riêng**

| | Một hàng đợi chung | Mỗi CPU một hàng đợi |
|---|---|---|
| Cân bằng tải | Tự nhiên: CPU nào rảnh lấy tiến trình kế tiếp | Có thể mất cân bằng, cần cơ chế cân bằng tải |
| Đồng bộ | Phải khóa hàng đợi chung → tranh chấp, nghẽn khi nhiều CPU | Mỗi CPU tự quản hàng của mình, ít tranh chấp |
| Tính gắn kết (affinity) | Tiến trình dễ bị chạy trên CPU khác mỗi lần | Tiến trình thường ở lại một CPU → tận dụng cache tốt |

Hầu hết HĐH hiện đại (Linux, Windows) dùng hàng đợi riêng cho mỗi CPU kèm **cân bằng tải**.

**2. Cơ chế cân bằng tải**
- **Push migration:** một tác vụ định kỳ kiểm tra tải các CPU; nếu thấy mất cân bằng thì **đẩy** tiến trình từ CPU quá tải sang CPU ít tải.
- **Pull migration:** CPU đang **rỗi tự kéo** một tiến trình đang chờ từ hàng đợi của CPU bận.

**3. Vì sao chuyển luồng sang CPU rỗi vẫn có chi phí:** luồng đã chạy trên CPU cũ nên dữ liệu của nó nằm trong **cache** (và TLB) của CPU đó. Chuyển sang CPU mới → cache CPU cũ bị vô hiệu, cache CPU mới phải nạp lại từ đầu (nhiều cache miss) → chậm. Trên kiến trúc **NUMA**, bộ nhớ của luồng có thể nằm ở nút xa CPU mới → truy cập chậm hơn. Vì vậy HĐH cân nhắc **processor affinity** (gắn kết mềm/cứng) khi di chuyển.

## p2-12 | Linux CFS, Windows, Solaris
> Dựa trên các mô hình trong bài giảng, hãy so sánh cách Linux CFS, Windows và Solaris chọn tác vụ chạy tiếp. Làm rõ vai trò của vruntime trong CFS, lớp ưu tiên của tiến trình và mức ưu tiên tương đối của luồng trong Windows, lớp định thời và lượng tử trong Solaris.

**Linux CFS (Completely Fair Scheduler, từ nhân 2.6.23)**
- Định thời theo **lớp** (default, real-time); chọn tác vụ ưu tiên cao nhất trong lớp ưu tiên cao nhất.
- Không dùng lượng tử cố định mà chia **tỷ lệ thời gian CPU** theo giá trị **nice** (−20 … +19, nice nhỏ = ưu tiên cao) trong khoảng *target latency*.
- Mỗi tác vụ có **vruntime** (thời gian chạy ảo) = thời gian chạy thực nhân hệ số theo độ ưu tiên (tác vụ ưu tiên thường: vruntime ≈ thời gian thực; ưu tiên cao: vruntime tăng chậm hơn). **CFS luôn chọn tác vụ có vruntime nhỏ nhất** (tác vụ "bị thiệt" nhất) – lưu trong cây đỏ–đen. Tác vụ hướng I/O ít chạy nên vruntime nhỏ → được chạy ngay khi sẵn sàng.
- Real-time: ưu tiên tĩnh 0–99; normal 100–139 (nice −20 ↔ 100, +19 ↔ 139).

**Windows**
- Điều độ theo **độ ưu tiên có phân phối lại**, 32 mức: 1–15 lớp biến đổi (variable), 16–31 thời gian thực; 0 cho luồng quản lý bộ nhớ. Luồng ưu tiên cao nhất đang sẵn sàng luôn được chạy; mỗi mức một hàng đợi.
- **Lớp ưu tiên của tiến trình** (REALTIME, HIGH, ABOVE_NORMAL, NORMAL, BELOW_NORMAL, IDLE) + **mức ưu tiên tương đối của luồng** (TIME_CRITICAL, HIGHEST, ABOVE_NORMAL, NORMAL, BELOW_NORMAL, LOWEST, IDLE) → tra bảng ra **độ ưu tiên số** của luồng. Ví dụ HIGH + NORMAL = 13; NORMAL + NORMAL = 8.
- Ưu tiên động: hết lượng tử thì bị giảm (không thấp hơn mức cơ sở), hoàn thành I/O/cửa sổ tiền cảnh thì được tăng.

**Solaris**
- Điều độ theo độ ưu tiên với **6 lớp**: Time sharing (TS – mặc định), Interactive (IA), Real time (RT), System (SYS), Fair share (FSS), Fixed priority (FP). Mỗi lớp có thuật toán riêng; độ ưu tiên lớp được ánh xạ về độ ưu tiên toàn cục, chọn luồng ưu tiên cao nhất.
- Lớp TS/IA dùng **hàng đợi phản hồi nhiều mức** với bảng điều độ: **ưu tiên càng cao thì lượng tử càng nhỏ** (ưu tiên 0 → 200 ms, ưu tiên 59 → 20 ms). Dùng hết lượng tử → bị giảm ưu tiên; trở về từ trạng thái ngủ (I/O) → được tăng ưu tiên.

**Tóm lại:** CFS chọn theo *công bằng* (vruntime nhỏ nhất); Windows và Solaris chọn theo *độ ưu tiên* (Windows ghép lớp tiến trình + mức tương đối luồng; Solaris ghép lớp định thời + bảng ưu tiên/lượng tử động).

## p2-13 | Race condition và vùng tới hạn
> Phân biệt race condition và vùng tới hạn. Cho ví dụ hai tiến trình cùng cập nhật một biến làm mất một lần cập nhật. Giải thích vì sao tình huống này vẫn có thể xảy ra trên máy chỉ có một CPU.

**1. Phân biệt**
- **Race condition (tình trạng tranh đua):** *hiện tượng* nhiều tiến trình cùng truy cập, thao tác dữ liệu dùng chung một cách đồng thời mà kết quả cuối **phụ thuộc vào thứ tự thực hiện xen kẽ** của chúng.
- **Vùng tới hạn (critical section):** *đoạn mã* trong mỗi tiến trình có truy cập tài nguyên/dữ liệu dùng chung. Muốn tránh race condition thì phải bảo đảm không có hai tiến trình cùng ở trong vùng tới hạn của cùng một tài nguyên.

**2. Ví dụ mất cập nhật:** `count = 5`; P0 thực hiện `count++`, P1 thực hiện `count--`. Ở mức máy mỗi lệnh gồm 3 bước: `reg = count; reg = reg ± 1; count = reg`.

| Bước | Thao tác | reg0 | reg1 | count |
|---|---|---|---|---|
| 1 | P0: reg0 = count | 5 | | 5 |
| 2 | P0: reg0 = reg0 + 1 | 6 | | 5 |
| 3 | P1: reg1 = count | 6 | 5 | 5 |
| 4 | P1: reg1 = reg1 − 1 | 6 | 4 | 5 |
| 5 | P0: count = reg0 | | | 6 |
| 6 | P1: count = reg1 | | | **4** |

Kết quả đúng phải là 5; ở đây lần cộng của P0 bị mất.

**3. Vì sao xảy ra cả trên máy một CPU:** hai tiến trình không chạy cùng lúc, nhưng **ngắt định thời** có thể xảy ra giữa bất kỳ hai lệnh máy nào. P0 bị ngắt sau bước 2 (giá trị 6 còn nằm trong thanh ghi, đã lưu vào PCB), P1 được chạy và đọc giá trị cũ 5. Do `count++` **không nguyên tử**, xen kẽ ở mức lệnh máy vẫn sinh lỗi.

## p2-14 | Ba yêu cầu của bài toán vùng tới hạn
> Trình bày ba yêu cầu của lời giải bài toán vùng tới hạn: loại trừ tương hỗ, tiến triển và chờ đợi có giới hạn. Dùng ví dụ hai tiến trình phải luân phiên theo biến turn để giải thích vì sao bảo đảm loại trừ tương hỗ vẫn chưa đủ.

**1. Ba yêu cầu**
- **Loại trừ tương hỗ (mutual exclusion):** tại mỗi thời điểm tối đa một tiến trình ở trong vùng tới hạn.
- **Tiến triển (progress):** nếu vùng tới hạn trống và có tiến trình muốn vào, thì việc chọn ai vào chỉ do các tiến trình **đang muốn vào** quyết định và quyết định không bị trì hoãn vô hạn; tiến trình đang ở phần còn lại (remainder) không được ngăn cản người khác.
- **Chờ đợi có giới hạn (bounded waiting):** từ lúc một tiến trình xin vào đến lúc được vào, số lần các tiến trình khác được vào trước nó phải **có giới hạn** (không bị bỏ đói).

**2. Ví dụ biến turn (luân phiên nghiêm ngặt)**
```
// Pi (i = 0 hoặc 1, j = 1 - i)
while (true) {
    while (turn != i) ;   // chờ đến lượt
    vùng tới hạn;
    turn = j;             // nhường lượt
    phần còn lại;
}
```
- *Loại trừ tương hỗ:* thỏa – turn chỉ có một giá trị nên chỉ một tiến trình qua được vòng chờ.
- *Tiến triển:* **vi phạm** – giả sử P0 vào CS xong đặt turn = 1, rồi P0 muốn vào lại trong khi P1 đang ở phần còn lại rất lâu (không muốn vào). CS trống nhưng P0 vẫn bị chặn vì phải đợi P1 vào và trả lượt. Một tiến trình *không muốn vào* lại ngăn tiến trình khác.
- Hai tiến trình bị ép chạy xen kẽ nghiêm ngặt P0, P1, P0, P1…; tiến trình nhanh bị kìm theo tiến trình chậm.

**Kết luận:** loại trừ tương hỗ chỉ bảo đảm *an toàn dữ liệu*; một lời giải đúng còn phải bảo đảm *tiến triển* và *chờ có giới hạn*. Giải pháp Peterson (kết hợp `flag[]` và `turn`) thỏa cả ba.

## p2-15 | Chờ đợi tích cực, block/wakeup, TAS và CAS
> So sánh chờ đợi tích cực với cơ chế chặn và đánh thức. Test_and_Set và Compare_and_Swap cung cấp tính chất gì khi xây dựng khóa? Một khóa bảo đảm loại trừ tương hỗ có đương nhiên bảo đảm mọi tiến trình đều đến lượt không?

**1. Chờ đợi tích cực và chặn/đánh thức**

| | Chờ đợi tích cực (busy waiting, spinlock) | Chặn và đánh thức (block/wakeup) |
|---|---|---|
| Cách chờ | Lặp liên tục kiểm tra điều kiện | `block()`: tiến trình chuyển sang waiting, vào hàng đợi của khóa/semaphore; `wakeup(P)` đưa P về ready |
| Tốn CPU khi chờ | Có, lãng phí CPU | Không |
| Chi phí | Không cần chuyển ngữ cảnh | Tốn chi phí chuyển ngữ cảnh |
| Phù hợp | Thời gian giữ khóa **rất ngắn**, hệ đa lõi | Thời gian chờ dài, hệ một CPU |

**2. Test_and_Set và Compare_and_Swap:** là lệnh phần cứng **nguyên tử** – đọc và sửa một ô nhớ trong một thao tác không thể bị chen ngang (kể cả bởi CPU khác).
```
boolean test_and_set(boolean *target) { boolean rv = *target; *target = true; return rv; }
// Khóa:  while (test_and_set(&lock)) ;  CS;  lock = false;

int compare_and_swap(int *value, int expected, int new_value) {
    int temp = *value; if (*value == expected) *value = new_value; return temp; }
// Khóa:  while (compare_and_swap(&lock, 0, 1) != 0) ;  CS;  lock = 0;
```
Tính chất: bước "kiểm tra khóa rảnh" và "chiếm khóa" là **một thao tác không thể tách rời** → không có hai tiến trình cùng thấy khóa rảnh và cùng vào → bảo đảm **loại trừ tương hỗ**.

**3. Có bảo đảm mọi tiến trình đến lượt không?** **Không.** Khóa đơn giản bằng TAS/CAS không quy định thứ tự: khi khóa được nhả, tiến trình nào chạy lệnh TAS trước sẽ giành khóa. Một tiến trình "kém may" có thể bị vượt mãi → vi phạm **chờ có giới hạn**. Muốn bảo đảm phải bổ sung cơ chế xếp hàng (mảng `waiting[]` duyệt vòng tròn, ticket lock, hàng đợi FIFO).

## p2-16 | Mutex, semaphore đếm, biến điều kiện; signal trước wait
> Phân biệt mutex, semaphore đếm và biến điều kiện của monitor. Giả sử P1 phát tín hiệu trước khi P2 bắt đầu chờ. Hãy so sánh kết quả giữa signal(S) trên semaphore khởi tạo bằng 0 và x.signal() trên biến điều kiện khi chưa có tiến trình nào đợi.

| Công cụ | Bản chất | Thao tác | Dùng cho |
|---|---|---|---|
| Mutex | Khóa nhị phân có chủ sở hữu (luồng khóa phải là luồng mở) | `acquire()`, `release()` | Bảo vệ một vùng tới hạn |
| Semaphore đếm | Biến nguyên S + hàng đợi; S biểu diễn **số tài nguyên/quyền còn lại** | `wait(S)`: giảm, chặn nếu thiếu; `signal(S)`: tăng, đánh thức một tiến trình | Quản lý N tài nguyên giống nhau, đồng bộ thứ tự |
| Biến điều kiện (monitor) | Chỉ là **một hàng đợi**, không có giá trị đếm; dùng bên trong monitor | `x.wait()`: luôn chặn và nhả monitor; `x.signal()`: đánh thức một tiến trình đang đợi trên x | Chờ một điều kiện về dữ liệu của monitor |

**P1 phát tín hiệu trước khi P2 chờ:**
- **Semaphore S = 0:** P1 `signal(S)` → S = 1, tín hiệu được **ghi nhớ**. Sau đó P2 `wait(S)` → S = 0 và P2 **đi qua ngay**, không bị chặn.
- **Biến điều kiện x:** P1 `x.signal()` khi không ai đợi → **không có tác dụng gì**, tín hiệu bị **mất**. Sau đó P2 gọi `x.wait()` → P2 **bị chặn**, có thể mãi mãi nếu không ai signal nữa.

**Hệ quả:** khi dùng biến điều kiện phải kết hợp một biến trạng thái (ví dụ `done`) và kiểm tra `if (!done) x.wait();` để không bỏ lỡ tín hiệu.

## p2-17 | Deadlock, starvation, nghịch đảo ưu tiên
> Phân biệt bế tắc (deadlock), đói tài nguyên (starvation) và nghịch đảo ưu tiên. Với mỗi hiện tượng, hãy cho một kịch bản ngắn và chỉ rõ tiến trình nào đang chờ, chờ điều gì, tiến trình nào vẫn có thể chạy.

| Hiện tượng | Định nghĩa | Kịch bản | Ai chờ – chờ gì | Ai vẫn chạy |
|---|---|---|---|---|
| **Deadlock** | Một nhóm tiến trình chờ những sự kiện mà chỉ tiến trình **trong nhóm** mới tạo ra được → tất cả chờ vĩnh viễn | S = Q = 1. P1: `wait(S); wait(Q)`; P2: `wait(Q); wait(S)`. P1 lấy S, P2 lấy Q | P1 giữ S, chờ Q; P2 giữ Q, chờ S | **Không ai trong nhóm** chạy tiếp được; tiến trình ngoài nhóm vẫn chạy |
| **Starvation** | Một tiến trình **chờ vô hạn** trong khi hệ thống vẫn tiến triển | Ưu tiên người đọc: các Reader liên tục đến và đọc, Writer W chờ rw_mutex mãi | W chờ quyền ghi | Các Reader vẫn đọc, hoàn thành công việc |
| **Nghịch đảo ưu tiên** | Tiến trình ưu tiên cao phải chờ tiến trình ưu tiên **thấp** giữ khóa, và gián tiếp bị tiến trình ưu tiên **trung bình** vượt mặt | L (thấp) giữ khóa R; H (cao) xin R → chờ; M (trung bình) sẵn sàng, giành CPU của L | H chờ khóa R; L chờ CPU | M chạy; H bị chậm vô thời hạn |

**Cách xử lý:** deadlock – phá một trong bốn điều kiện (thứ tự lấy khóa…); starvation – aging, hàng đợi FIFO; nghịch đảo ưu tiên – **kế thừa ưu tiên (priority inheritance)**: tạm nâng L lên mức của H đến khi L nhả khóa.

## p2-18 | So sánh 3 bài toán đồng bộ kinh điển
> So sánh yêu cầu đồng bộ trong ba bài toán: bộ đệm hữu hạn, người đọc – người ghi và triết gia ăn tối. Với mỗi bài toán, hãy nêu một trường hợp cho phép nhiều tiến trình hoạt động đồng thời và một trường hợp buộc tiến trình phải chờ.

| Bài toán | Yêu cầu đồng bộ | Được hoạt động đồng thời khi | Buộc phải chờ khi |
|---|---|---|---|
| **Bộ đệm hữu hạn** (producer–consumer) | Không ghi vào bộ đệm đầy, không lấy từ bộ đệm rỗng, không cùng sửa cấu trúc bộ đệm. Semaphore: `empty = N`, `full = 0`, `mutex = 1` | Producer đang **sản xuất** sản phẩm mới (ngoài vùng khóa) trong lúc Consumer đang **tiêu thụ** sản phẩm đã lấy | Bộ đệm **đầy** → Producer chờ ở `wait(empty)`; bộ đệm **rỗng** → Consumer chờ ở `wait(full)` |
| **Người đọc – người ghi** | Nhiều người đọc được đọc cùng lúc; người ghi phải độc quyền. `rw_mutex = 1`, `mutex = 1`, `read_count = 0` | **Nhiều Reader cùng đọc** dữ liệu | Có Writer đang ghi → mọi Reader và Writer khác chờ; có Reader đang đọc → Writer chờ |
| **Triết gia ăn tối** | Mỗi triết gia cần đồng thời hai đũa (hai tài nguyên); tránh deadlock và đói | **Hai triết gia không ngồi cạnh nhau** (ví dụ P0 và P2) cùng ăn | Triết gia muốn ăn khi **hàng xóm đang ăn** (đũa chung đang bận) → chờ |

**Điểm khác biệt chính:** bộ đệm hữu hạn đồng bộ theo *số lượng* tài nguyên; người đọc–người ghi phân biệt *loại truy cập* (chia sẻ/độc quyền); triết gia minh họa việc *cần nhiều tài nguyên cùng lúc* dễ dẫn tới deadlock.
