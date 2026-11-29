# p1 | Phần 1 · Tổng quan & cấu trúc hệ điều hành

## p1-1 | Chức năng của HĐH qua ví dụ hai ứng dụng cùng in
> Hệ điều hành có những chức năng chính nào? Hai ứng dụng cùng yêu cầu in tài liệu trên một máy in. Qua ví dụ này, hãy giải thích vai trò cung cấp dịch vụ và vai trò quản lý tài nguyên của hệ điều hành.

:::y
- HĐH là phần mềm trung gian giữa người dùng/ứng dụng và phần cứng.
- Chức năng chính: quản lý tiến trình, bộ nhớ, file, vào/ra, bảo vệ; cung cấp giao diện.
- Vai trò "máy ảo" (cung cấp dịch vụ): ứng dụng chỉ gọi lệnh in, không cần biết máy in cụ thể.
- Vai trò "bộ cấp phát tài nguyên": điều phối để hai bản in không trộn lẫn (spooling, hàng đợi).
:::

**1. Khái niệm và các chức năng chính**

Hệ điều hành (HĐH) là chương trình đóng vai trò trung gian giữa người sử dụng (và các chương trình ứng dụng) với phần cứng máy tính. Mục tiêu: giúp người dùng sử dụng máy thuận tiện và giúp phần cứng được khai thác hiệu quả. Các chức năng chính:

- **Quản lý tiến trình:** tạo, hủy, tạm dừng, điều độ CPU, đồng bộ và liên lạc giữa các tiến trình.
- **Quản lý bộ nhớ chính:** theo dõi vùng nhớ trống/đã cấp, cấp phát và thu hồi bộ nhớ.
- **Quản lý file và bộ nhớ ngoài:** tạo, xóa, đọc, ghi file, thư mục; quản lý không gian đĩa.
- **Quản lý vào/ra:** che giấu sự khác biệt của thiết bị, cung cấp trình điều khiển, bộ đệm, spooling.
- **Bảo vệ và an ninh:** kiểm soát quyền truy cập tài nguyên.
- **Giao diện:** dòng lệnh, đồ họa, lời gọi hệ thống.

**2. Phân tích ví dụ hai ứng dụng cùng in**

*Vai trò cung cấp dịch vụ (HĐH như một máy tính mở rộng):* Word và trình duyệt chỉ cần gọi một hàm in chung của HĐH. HĐH dùng trình điều khiển máy in để chuyển dữ liệu thành lệnh phù hợp với loại máy in cụ thể. Ứng dụng không phải tự lập trình giao tiếp với cổng, thanh ghi điều khiển hay giao thức của máy in.

*Vai trò quản lý tài nguyên (HĐH như bộ cấp phát tài nguyên):* Máy in là tài nguyên dùng chung, không thể in xen kẽ hai tài liệu. HĐH dùng kỹ thuật **spooling**: mỗi yêu cầu in được ghi tạm thành file trên đĩa và đưa vào hàng đợi in; máy in lần lượt in hết tài liệu này rồi mới in tài liệu kia. Nhờ đó tránh tranh chấp, bảo đảm công bằng và các ứng dụng không phải chờ máy in mà có thể tiếp tục làm việc.

**Kết luận:** Cùng một tình huống in ấn thể hiện cả hai vai trò: HĐH vừa *che giấu chi tiết phần cứng* để phục vụ ứng dụng, vừa *điều phối tài nguyên dùng chung* để hệ thống hoạt động đúng và hiệu quả.

## p1-2 | Trình duyệt cài sẵn có thuộc nhân không?
> Một trình duyệt Web được cài sẵn cùng hệ điều hành. Chỉ dựa vào việc được cài sẵn, có thể kết luận trình duyệt thuộc nhân hệ điều hành hay không? Hãy phân biệt phần mềm đi kèm, ứng dụng và nhân. Khi trình duyệt tải rồi lưu một trang Web, nó cần những dịch vụ nào?

:::y
- Không: "cài sẵn" chỉ là cách phân phối, không quyết định vị trí trong kiến trúc.
- Nhân: chạy ở chế độ nhân, luôn thường trú. Chương trình hệ thống: đi kèm HĐH nhưng chạy ở chế độ người dùng. Ứng dụng: giải quyết nhu cầu cụ thể của người dùng.
- Dịch vụ cần: mạng (socket), bộ nhớ, file, giao diện/thiết bị, bảo vệ.
:::

**1. Kết luận về trình duyệt cài sẵn**

Không thể kết luận trình duyệt thuộc nhân chỉ vì được cài sẵn. Việc cài sẵn chỉ là cách nhà sản xuất *đóng gói, phân phối* phần mềm. Một thành phần thuộc nhân hay không phụ thuộc vào việc nó có **chạy trong không gian nhân, ở chế độ đặc quyền** và trực tiếp quản lý tài nguyên hay không. Trình duyệt chạy như một tiến trình bình thường ở chế độ người dùng, phải xin dịch vụ của nhân qua lời gọi hệ thống, nên nó **không thuộc nhân**.

**2. Phân biệt ba loại phần mềm**

| Loại | Đặc điểm | Ví dụ |
|---|---|---|
| Nhân (kernel) | Chương trình duy nhất luôn chạy khi máy hoạt động; chạy ở chế độ nhân; quản lý CPU, bộ nhớ, thiết bị | Nhân Linux, ntoskrnl.exe của Windows |
| Chương trình hệ thống / phần mềm đi kèm | Đóng gói cùng HĐH nhưng không thuộc nhân; hỗ trợ vận hành, sử dụng hệ thống | Shell, trình quản lý file, trình biên dịch, trình gỡ lỗi |
| Chương trình ứng dụng | Giải quyết nhu cầu cụ thể của người dùng, không liên quan trực tiếp tới vận hành hệ thống | Trình duyệt, Word, game |

**3. Các dịch vụ trình duyệt cần khi tải và lưu một trang Web**

- *Quản lý tiến trình/luồng:* tạo tiến trình, luồng tải trang song song với luồng giao diện.
- *Mạng/liên lạc:* mở socket, gửi yêu cầu HTTP và nhận dữ liệu qua card mạng (vào/ra thiết bị).
- *Quản lý bộ nhớ:* cấp phát bộ nhớ cho dữ liệu trang, bộ đệm.
- *Hệ thống file:* tạo file, ghi dữ liệu, đóng file khi lưu trang.
- *Giao diện, thiết bị:* hiển thị lên màn hình, nhận thao tác chuột, bàn phím.
- *Bảo vệ:* kiểm tra quyền ghi vào thư mục được chọn.

Tất cả các yêu cầu này được trình duyệt gửi tới nhân thông qua API và **lời gọi hệ thống**.

## p1-3 | Bộ điều khiển quạt có cần HĐH?
> Một bộ điều khiển có vi xử lý và bộ nhớ, chỉ làm nhiệm vụ đọc nhiệt độ rồi bật hoặc tắt quạt. Thiết bị này có bắt buộc phải có hệ điều hành không? Nếu bổ sung màn hình, kết nối mạng và ghi nhật ký đồng thời, lợi ích của việc dùng hệ điều hành thay đổi như thế nào?

:::y
- Không bắt buộc: một vòng lặp đơn giản (bare-metal) đủ làm một việc.
- Khi có nhiều việc đồng thời: cần đa nhiệm, ngắt, trình điều khiển, ngăn xếp mạng, hệ thống file → HĐH (thường là HĐH nhúng/thời gian thực) mang lại lợi ích lớn.
:::

**1. Trường hợp chỉ điều khiển quạt**

Thiết bị không bắt buộc phải có HĐH. Chương trình có thể viết trực tiếp trên phần cứng dạng một vòng lặp: đọc cảm biến → so sánh ngưỡng → bật/tắt quạt → lặp lại. Chỉ có một công việc, một người dùng, tài nguyên không bị tranh chấp, nên chi phí thêm HĐH (bộ nhớ, thời gian khởi động, độ phức tạp) là không cần thiết.

**2. Khi bổ sung màn hình, mạng và ghi nhật ký đồng thời**

Lúc này thiết bị phải làm nhiều việc *cùng lúc*: đo nhiệt độ theo chu kỳ, vẽ màn hình, xử lý gói tin mạng, ghi file nhật ký. Lợi ích của HĐH tăng rõ rệt:

- **Đa nhiệm, điều độ:** mỗi việc là một tác vụ/luồng; HĐH điều độ CPU, có thể ưu tiên tác vụ điều khiển quạt (yêu cầu thời gian thực).
- **Xử lý ngắt và vào/ra:** trình điều khiển cho màn hình, card mạng, bộ nhớ flash; không phải tự viết thăm dò.
- **Dịch vụ dựng sẵn:** ngăn xếp TCP/IP, hệ thống file để ghi nhật ký.
- **Đồng bộ và bảo vệ:** tránh xung đột khi nhiều tác vụ dùng chung dữ liệu nhiệt độ; một lỗi ở phần hiển thị không làm hỏng phần điều khiển.

**Kết luận:** Hệ đơn nhiệm đơn giản có thể bỏ HĐH; khi chức năng phức tạp và đồng thời, nên dùng một HĐH nhúng (ví dụ FreeRTOS, Linux nhúng).

## p1-4 | So sánh lô đơn chương, đa chương, chia sẻ thời gian
> So sánh ba mô hình: xử lý theo lô đơn chương trình, đa chương trình không chia sẻ thời gian và đa chương trình có chia sẻ thời gian. Với mỗi mô hình, hãy nêu khi nào CPU chuyển sang công việc khác, khả năng tương tác của người dùng và một ứng dụng phù hợp.

:::y
- Đơn chương: 1 job trong bộ nhớ; CPU chỉ chuyển khi job kết thúc; CPU rỗi khi chờ I/O.
- Đa chương: nhiều job; CPU chuyển khi job hiện tại chờ I/O hoặc kết thúc; tăng hiệu suất CPU.
- Chia sẻ thời gian (đa nhiệm): chuyển thêm khi hết lượng tử; thời gian đáp ứng ngắn, tương tác được.
:::

| Tiêu chí | Lô đơn chương trình | Đa chương trình (không chia sẻ thời gian) | Đa chương trình chia sẻ thời gian (đa nhiệm) |
|---|---|---|---|
| Số công việc trong bộ nhớ | Một | Nhiều | Nhiều |
| Khi nào CPU chuyển việc | Chỉ khi công việc hiện tại **kết thúc** | Khi công việc hiện tại **phải chờ** (I/O) hoặc kết thúc | Khi chờ I/O, kết thúc **và khi hết lượng tử thời gian** (ngắt định thời) |
| Hiệu suất CPU | Thấp: CPU rỗi trong lúc chờ I/O | Cao: lấp thời gian chờ bằng việc khác | Cao, nhưng tốn thêm chi phí chuyển ngữ cảnh |
| Tương tác người dùng | Không (nộp lô, nhận kết quả sau) | Rất hạn chế: một job tính toán dài có thể giữ CPU lâu | Tốt: thời gian đáp ứng ngắn, mỗi người như có máy riêng |
| Ứng dụng phù hợp | Tính lương, in hóa đơn cuối tháng trên máy đời cũ | Máy chủ xử lý nhiều job tính toán/nhập xuất theo lô | Máy tính cá nhân, máy chủ nhiều người đăng nhập |

**Giải thích vì sao đa chương tăng hiệu suất:** khi job A chờ đọc đĩa, CPU không ngồi không mà chuyển sang job B; CPU luôn có việc miễn là còn job sẵn sàng. Chia sẻ thời gian bổ sung ngắt định thời để không job nào giữ CPU quá lâu, nhờ đó tương tác được.

## p1-5 | Chọn phương thức xử lý: 500 hồ sơ và máy chủ tương tác
> Một trung tâm nhận 500 hồ sơ để xử lý cuối ngày. Một máy chủ khác phải phản hồi từng thao tác của nhiều người dùng đang làm việc. Hãy chọn phương thức xử lý cho từng hệ thống và giải thích tiêu chí đánh giá hiệu quả. Một máy có thể vừa phục vụ tương tác vừa chạy công việc theo lô không?

:::y
- 500 hồ sơ → xử lý theo lô (đa chương); tiêu chí: thông lượng, thời gian hoàn thành, hiệu suất CPU.
- Máy chủ nhiều người dùng → chia sẻ thời gian; tiêu chí: thời gian đáp ứng.
- Có thể kết hợp: hàng đợi nhiều mức, tương tác ưu tiên cao (RR), lô ưu tiên thấp (FCFS).
:::

**1. Trung tâm xử lý 500 hồ sơ cuối ngày:** chọn **xử lý theo lô (kết hợp đa chương)**. Các hồ sơ không cần người dùng ngồi chờ từng kết quả, chỉ cần xong trước thời hạn. Tiêu chí đánh giá: **thông lượng** (số hồ sơ xử lý/giờ) cao, **thời gian hoàn thành** toàn bộ lô ngắn, **hiệu suất sử dụng CPU** cao. Có thể dùng FCFS/SJF, lượng tử lớn để ít chuyển ngữ cảnh.

**2. Máy chủ phục vụ nhiều người dùng đang thao tác:** chọn **đa chương trình chia sẻ thời gian (đa nhiệm)**. Mỗi thao tác cần phản hồi nhanh. Tiêu chí: **thời gian đáp ứng** ngắn và ổn định, công bằng giữa người dùng. Dùng Round Robin với lượng tử nhỏ.

**3. Một máy có thể làm cả hai không?** Có. HĐH dùng **hàng đợi nhiều mức (multilevel queue)**: tiến trình tương tác ở hàng ưu tiên cao, điều độ RR lượng tử nhỏ; công việc theo lô ở hàng ưu tiên thấp, FCFS, chỉ chạy khi hàng tương tác rỗng (hoặc chia tỷ lệ thời gian CPU, ví dụ 80%/20%). Nhờ đó người dùng vẫn được phản hồi nhanh còn các job lô tận dụng thời gian CPU rảnh.

## p1-6 | Đa chương trên 1 lõi và song song trên nhiều lõi
> Phân biệt đa chương trình trên máy một lõi và xử lý song song trên máy nhiều lõi. Nếu hai chương trình đều đang chạy theo quan sát của người dùng, có thể kết luận hai chương trình đang thực thi lệnh tại cùng một thời điểm không? Giải thích cho từng loại máy.

:::y
- 1 lõi: đồng thời (concurrency) giả — CPU luân phiên rất nhanh, mỗi thời điểm chỉ 1 lệnh của 1 tiến trình.
- Nhiều lõi: song song thật (parallelism) — mỗi lõi chạy một tiến trình cùng lúc.
- Quan sát "đều đang chạy" không đủ kết luận.
:::

**1. Đa chương trình trên máy một lõi** – Nhiều tiến trình cùng nằm trong bộ nhớ, nhưng tại mỗi thời điểm lõi duy nhất chỉ thực thi lệnh của **một** tiến trình. HĐH chuyển CPU rất nhanh giữa các tiến trình (khi chờ I/O hoặc hết lượng tử) nên người dùng *cảm thấy* chúng chạy cùng lúc. Đây là **đồng thời giả (concurrency)**.

**2. Xử lý song song trên máy nhiều lõi** – Mỗi lõi là một đơn vị thực thi độc lập; hai tiến trình (hoặc hai luồng) có thể được đặt trên hai lõi khác nhau và **thực sự thực thi lệnh tại cùng một thời điểm**. Đây là **song song thật (parallelism)**.

**3. Trả lời câu hỏi**
- *Máy một lõi:* **Không thể** — hai chương trình chỉ xen kẽ nhau; tại một thời điểm bất kỳ chỉ một chương trình chạy, chương trình kia ở trạng thái sẵn sàng hoặc chờ.
- *Máy nhiều lõi:* **Có thể nhưng không chắc chắn** — nếu bộ điều độ đặt chúng trên hai lõi khác nhau thì chúng chạy song song; nếu các lõi đang bận việc khác, hai chương trình vẫn có thể phải xen kẽ trên cùng một lõi. Vì vậy chỉ quan sát "đều đang chạy" không đủ để kết luận.

## p1-7 | Thăm dò (polling) và ngắt
> Khi một thiết bị hoàn thành yêu cầu vào/ra, CPU có thể biết kết quả bằng cách thăm dò hoặc nhận ngắt. So sánh hai cơ chế về công việc CPU phải thực hiện trong thời gian chờ. Cho ví dụ minh họa.

:::y
- Thăm dò: CPU liên tục đọc thanh ghi trạng thái → bận chờ, lãng phí CPU.
- Ngắt: CPU làm việc khác; thiết bị phát ngắt khi xong → CPU lưu trạng thái, nhảy tới thủ tục phục vụ ngắt qua vector ngắt.
- Thăm dò hợp với thiết bị rất nhanh/hệ đơn giản; ngắt hợp với thiết bị chậm.
:::

| Tiêu chí | Thăm dò (polling) | Ngắt (interrupt) |
|---|---|---|
| Cách CPU biết thiết bị xong | CPU lặp đi lặp lại việc đọc thanh ghi trạng thái của bộ điều khiển | Bộ điều khiển chủ động gửi tín hiệu ngắt tới CPU |
| CPU làm gì khi chờ | **Bận chờ**: tiêu tốn chu kỳ CPU vào vòng kiểm tra, không làm được việc khác | **Làm việc khác** (chạy tiến trình khác); chỉ dừng lại khi có ngắt |
| Chi phí | Lãng phí CPU nếu thiết bị chậm | Chi phí lưu/khôi phục trạng thái mỗi lần ngắt |
| Phù hợp | Thiết bị rất nhanh, hệ đơn giản | Thiết bị chậm: bàn phím, đĩa, mạng |

**Cơ chế ngắt:** khi nhận ngắt, CPU lưu địa chỉ lệnh đang thực hiện và trạng thái, tra **bảng vector ngắt** để tìm địa chỉ **thủ tục phục vụ ngắt (ISR)**, thực hiện ISR, rồi khôi phục trạng thái và tiếp tục công việc bị gián đoạn.

**Ví dụ:** Người dùng gõ phím. Với thăm dò, CPU phải liên tục hỏi "đã có phím chưa?" hàng triệu lần trong khi người gõ chỉ vài phím/giây. Với ngắt, CPU chạy chương trình khác; mỗi lần có phím được nhấn, bộ điều khiển bàn phím phát ngắt, CPU đọc mã phím trong ISR rồi quay lại.

## p1-8 | Vai trò CPU, DMA và ngắt khi đọc khối đĩa
> Tiến trình A yêu cầu đọc một khối dữ liệu từ đĩa, còn B đã sẵn sàng tính toán. Mô tả vai trò của CPU, bộ điều khiển DMA và tín hiệu ngắt từ khi phát yêu cầu đến khi dữ liệu có trong RAM. Trong giai đoạn nào B có thể sử dụng CPU?

:::y
- A gọi hệ thống → nhân khởi tạo DMA (địa chỉ nguồn, đích RAM, số byte) → A bị chặn.
- DMA tự chuyển cả khối đĩa → RAM, không qua CPU.
- Xong cả khối, DMA phát 1 ngắt → nhân đưa A về ready.
- B dùng CPU trong suốt thời gian truyền.
:::

**Diễn biến từng bước:**

1. **A phát yêu cầu:** A gọi lời gọi hệ thống `read`; CPU chuyển sang chế độ nhân. Trình điều khiển đĩa (chạy trên CPU) **lập trình bộ điều khiển DMA**: địa chỉ khối trên đĩa, địa chỉ vùng đệm trong RAM, số byte cần chuyển, chiều chuyển.
2. **A bị chặn:** HĐH chuyển A sang trạng thái *chờ (waiting)*, đưa vào hàng đợi thiết bị, rồi **điều độ B** lên CPU (chuyển ngữ cảnh A → B).
3. **DMA truyền dữ liệu:** bộ điều khiển đĩa đọc dữ liệu vào bộ đệm cục bộ, DMA chuyển **cả khối** trực tiếp vào RAM, mượn bus bộ nhớ (cycle stealing). CPU **không** phải chép từng byte.
4. **Ngắt hoàn thành:** khi chuyển xong toàn bộ khối, DMA phát **một ngắt**. CPU tạm dừng B, thực hiện ISR: kiểm tra kết quả, chuyển A từ *waiting* sang *ready*. Sau ISR, B tiếp tục (hoặc bộ điều độ có thể chọn A nếu A ưu tiên hơn).
5. A được cấp CPU lại, lời gọi `read` trả về, dữ liệu đã nằm trong bộ đệm của A.

**B dùng CPU khi nào?** Trong suốt giai đoạn 3 – từ lúc A bị chặn đến lúc có ngắt hoàn thành. B chỉ bị gián đoạn ngắn khi CPU xử lý ngắt (và có thể chậm nhẹ khi DMA chiếm bus).

## p1-9 | "Đa chương chỉ hiệu quả khi có DMA"?
> Nhận xét phát biểu "Đa chương trình chỉ làm CPU được sử dụng hiệu quả hơn khi có DMA". Xét hệ thống có vào/ra dùng ngắt nhưng không có DMA. Hãy chỉ ra cơ hội chạy xen kẽ hai tiến trình và phần chi phí truyền dữ liệu mà DMA có thể giảm.

:::y
- Phát biểu sai: chỉ cần vào/ra bằng ngắt là đã xen kẽ được.
- Không DMA: CPU chạy tiến trình khác trong lúc thiết bị cơ học tìm/quay đĩa; nhưng mỗi byte/word sẵn sàng → 1 ngắt, CPU tự chép dữ liệu.
- DMA giảm: số lần ngắt (từ mỗi byte → mỗi khối) và thời gian CPU chép dữ liệu.
:::

**Nhận xét:** Phát biểu **chưa đúng**. Đa chương trình chỉ cần thiết bị hoạt động độc lập với CPU và có cơ chế báo hoàn thành (ngắt). Khi đó, trong lúc tiến trình A chờ thiết bị, CPU đã có thể chạy tiến trình B. DMA làm hiệu quả *cao hơn nữa* chứ không phải điều kiện bắt buộc.

**Hệ có ngắt nhưng không có DMA:**
- *Cơ hội chạy xen kẽ:* A yêu cầu đọc đĩa → bị chặn. Trong khoảng thời gian đầu đọc di chuyển, đĩa quay tới sector (hàng mili giây), thiết bị chưa có dữ liệu → CPU chạy B. Giữa hai lần thiết bị có dữ liệu mới, CPU cũng quay lại chạy B.
- *Chi phí còn lại:* mỗi khi bộ điều khiển có một byte/word sẵn sàng, nó phát **một ngắt**; CPU phải dừng B, lưu ngữ cảnh, chạy ISR để **tự chép từng byte** từ thanh ghi dữ liệu vào RAM, rồi khôi phục B. Với khối 4 KB có thể là hàng nghìn ngắt.

**Phần DMA giảm được:** DMA đảm nhận việc chép dữ liệu thiết bị ↔ RAM và chỉ phát **một ngắt cho cả khối**. Do đó giảm (1) số lần ngắt, (2) chi phí lưu/khôi phục ngữ cảnh, (3) thời gian CPU dùng để chép dữ liệu. CPU dành gần như toàn bộ thời gian cho B.

## p1-10 | Chế độ người dùng và chế độ nhân
> Vì sao hệ điều hành phân biệt chế độ người dùng và chế độ nhân? Giả sử ứng dụng được thực thi mã máy tùy ý. Nếu phần cứng cho phép mọi chương trình thay đổi cấu hình bảo vệ bộ nhớ, một ứng dụng có thể làm ảnh hưởng đến ứng dụng khác như thế nào?

:::y
- Mode bit (0 = nhân, 1 = người dùng); lệnh đặc quyền chỉ chạy ở chế độ nhân.
- Mục đích: bảo vệ HĐH và các tiến trình khỏi chương trình lỗi/độc hại.
- Nếu ứng dụng sửa được thanh ghi base/limit, bảng trang: đọc trộm, ghi đè dữ liệu/mã của ứng dụng khác và của nhân, làm sập hệ thống.
:::

**1. Vì sao phân biệt hai chế độ**

Phần cứng cung cấp **bit chế độ (mode bit)**: 0 = chế độ nhân (kernel mode), 1 = chế độ người dùng (user mode). Các **lệnh đặc quyền** (điều khiển vào/ra, thay đổi thanh ghi bảo vệ bộ nhớ, lập trình bộ định thời, cấm ngắt, chuyển chế độ) chỉ được thực thi ở chế độ nhân; nếu ứng dụng cố thực hiện, phần cứng sinh **trap** và HĐH xử lý lỗi.

Mục đích: HĐH chạy nhiều chương trình của nhiều người dùng cùng lúc; một chương trình lỗi hoặc độc hại không được phép phá hoại HĐH hay chương trình khác. Ứng dụng muốn dùng tài nguyên phải **gọi hệ thống**: CPU chuyển sang chế độ nhân, HĐH kiểm tra quyền rồi mới thực hiện, xong trả về chế độ người dùng.

**2. Nếu ứng dụng được thay đổi cấu hình bảo vệ bộ nhớ**

Bảo vệ bộ nhớ (thanh ghi base/limit, bảng trang) bảo đảm mỗi tiến trình chỉ truy cập vùng nhớ của mình. Nếu ứng dụng tự sửa được cấu hình này, nó có thể:
- **Đọc trộm** dữ liệu của ứng dụng khác (mật khẩu, khóa phiên trình duyệt).
- **Ghi đè** dữ liệu hoặc mã lệnh của ứng dụng khác → ứng dụng đó tính sai hoặc bị chiếm quyền thực thi mã độc.
- Ghi đè **vector ngắt, mã nhân**, bảng tiến trình → làm sập toàn hệ thống hoặc chiếm toàn quyền.

**Kết luận:** Phân biệt chế độ là nền tảng của mọi cơ chế bảo vệ; thiếu nó thì cô lập giữa các tiến trình chỉ còn là "quy ước".

## p1-11 | Phân loại thao tác: trực tiếp hay qua cơ chế đặc quyền
> Giả sử hệ thống bảo vệ thanh ghi điều khiển thiết bị và bộ định thời. Phân loại: a) Ghi số 0 vào mảng của chính ứng dụng. b) Xóa toàn bộ bộ nhớ vật lý, kể cả vùng của nhân. c) Đọc giờ hiện tại qua API và thay đổi giờ hệ thống. d) Lập trình bộ định thời tạo ngắt và vô hiệu hóa ngắt phần cứng. e) Ghi trực tiếp vào thanh ghi điều khiển đĩa. f) Gọi dịch vụ của nhân qua điểm vào hợp lệ và tự ý đặt CPU sang chế độ nhân.

:::y
- Trực tiếp: a; đọc giờ qua API (thực chất có thể là system call nhưng được phép); gọi dịch vụ qua điểm vào hợp lệ (trap).
- Đặc quyền/bị cấm: b, đổi giờ hệ thống, lập trình timer, cấm ngắt, ghi thanh ghi đĩa, tự đặt chế độ nhân.
:::

| Thao tác | Phân loại | Giải thích |
|---|---|---|
| a) Ghi 0 vào mảng của chính ứng dụng | **Trực tiếp** | Truy cập bộ nhớ trong không gian địa chỉ của mình, lệnh thường ở chế độ người dùng |
| b) Xóa toàn bộ bộ nhớ vật lý, kể cả nhân | **Bị cấm** | Vượt ngoài vùng nhớ được cấp → MMU sinh trap; HĐH không bao giờ cho phép ứng dụng xóa vùng nhân |
| c1) Đọc giờ hiện tại qua API | **Được phép** (qua API/system call thường, không cần quyền đặc biệt) | Thông tin không nhạy cảm; HĐH cung cấp dịch vụ cho mọi tiến trình |
| c2) Thay đổi giờ hệ thống | **Qua cơ chế đặc quyền** | Phải gọi hệ thống; nhân kiểm tra quyền quản trị rồi mới ghi đồng hồ |
| d) Lập trình bộ định thời, vô hiệu hóa ngắt | **Lệnh đặc quyền** – ứng dụng không làm được | Bộ định thời là công cụ để HĐH lấy lại CPU; cấm ngắt sẽ làm tê liệt HĐH |
| e) Ghi trực tiếp thanh ghi điều khiển đĩa | **Lệnh đặc quyền** | Vào/ra phải đi qua trình điều khiển của nhân để kiểm tra quyền và tránh xung đột |
| f1) Gọi dịch vụ nhân qua điểm vào hợp lệ | **Được phép** | Lệnh trap/syscall chuyển sang chế độ nhân một cách *có kiểm soát*, nhảy tới địa chỉ do HĐH định trước |
| f2) Tự ý đặt CPU sang chế độ nhân | **Bị cấm** | Đổi mode bit là lệnh đặc quyền; nếu cho phép thì toàn bộ cơ chế bảo vệ vô nghĩa |

**Nhận xét:** Ứng dụng chỉ chạm tới tài nguyên dùng chung qua *điểm vào hợp lệ* (lời gọi hệ thống). Chuyển sang chế độ nhân luôn kèm theo việc nhảy vào mã của HĐH, không bao giờ để ứng dụng tiếp tục chạy mã của mình ở chế độ nhân.

## p1-12 | Vòng lặp vô hạn và bộ định thời
> Một ứng dụng chạy vòng lặp vô hạn trên máy một CPU và không chủ động nhường CPU. Bộ định thời giúp hệ điều hành lấy lại quyền điều khiển như thế nào? Điều gì có thể xảy ra nếu chính ứng dụng được phép cấm ngắt định thời?

:::y
- Trước khi trao CPU, HĐH đặt bộ định thời (lệnh đặc quyền); hết thời gian → ngắt → CPU nhảy vào ISR của HĐH (chế độ nhân).
- HĐH quyết định: tiếp tục, chuyển tiến trình khác (RR), hoặc kết thúc tiến trình quá hạn.
- Nếu ứng dụng cấm được ngắt định thời → độc chiếm CPU, hệ thống treo.
:::

**1. Cơ chế bộ định thời**

Trước khi trao CPU cho tiến trình, HĐH nạp vào **bộ định thời (timer)** một giá trị (ví dụ lượng tử 10 ms) – đây là lệnh đặc quyền. Bộ đếm giảm theo xung nhịp; khi về 0, phần cứng phát **ngắt định thời**. CPU tự động chuyển sang chế độ nhân và nhảy vào thủ tục xử lý ngắt của HĐH, *dù ứng dụng đang ở giữa vòng lặp vô hạn*. Lúc này HĐH:
- lưu ngữ cảnh của ứng dụng vào PCB;
- chuyển ứng dụng về hàng đợi sẵn sàng và điều độ tiến trình khác (Round Robin);
- hoặc nếu ứng dụng vượt giới hạn thời gian cho phép thì kết thúc nó.

Nhờ vậy, không tiến trình nào có thể giữ CPU mãi mãi.

**2. Nếu ứng dụng được phép cấm ngắt định thời**

Ứng dụng sẽ **độc chiếm CPU**: HĐH không bao giờ được chạy lại trên máy một CPU, các tiến trình khác không có cơ hội chạy, người dùng không thể kết thúc ứng dụng (kể cả Task Manager cũng không chạy được) – hệ thống **treo hoàn toàn**, chỉ có thể khởi động lại. Vì vậy thao tác cấm ngắt và lập trình timer phải là **lệnh đặc quyền**.

## p1-13 | Mười dịch vụ của HĐH kèm ví dụ
> Hãy nêu 10 dịch vụ hoặc thao tác cụ thể mà hệ điều hành cung cấp. Với mỗi mục, cho một ví dụ về yêu cầu của người dùng hoặc chương trình. Hãy lấy ví dụ từ nhiều nhóm như tiến trình, bộ nhớ, file, thiết bị, giao tiếp và bảo vệ.

| # | Nhóm | Dịch vụ/thao tác | Ví dụ yêu cầu |
|---|---|---|---|
| 1 | Tiến trình | Tạo tiến trình mới, nạp và thực thi chương trình | Người dùng nhấp đúp mở Word; shell gọi `fork()` + `exec()` |
| 2 | Tiến trình | Kết thúc tiến trình (bình thường hoặc bất thường) | Bấm "End task" trong Task Manager |
| 3 | Bộ nhớ | Cấp phát bộ nhớ động | Chương trình gọi `malloc`/`new` để chứa ảnh 20 MB |
| 4 | Bộ nhớ | Thu hồi bộ nhớ | Gọi `free`, hoặc HĐH thu hồi toàn bộ khi tiến trình kết thúc |
| 5 | File | Tạo, mở, đọc, ghi, đóng file | Trình soạn thảo lưu `baocao.docx` |
| 6 | File | Quản lý thư mục: tạo, xóa, đổi tên, liệt kê | Lệnh `mkdir HDH`, `dir` |
| 7 | Thiết bị | Yêu cầu/giải phóng thiết bị, đọc ghi thiết bị | Ứng dụng in tài liệu; trình phát nhạc ghi ra loa |
| 8 | Giao tiếp | Liên lạc giữa tiến trình: bộ nhớ chia sẻ, thông điệp, socket | Trình duyệt gửi yêu cầu HTTP; hai tiến trình trao đổi qua pipe |
| 9 | Bảo vệ | Kiểm soát quyền truy cập, đặt quyền file | `chmod 640 diem.dat`; Windows hỏi quyền Administrator |
| 10 | Thông tin hệ thống / phát hiện lỗi | Lấy giờ, thông tin hệ thống; phát hiện lỗi | Hiển thị giờ trên thanh tác vụ; báo lỗi chia cho 0, truy cập vùng nhớ cấm |
| (+) | Cấp phát tài nguyên, thống kê | Phân chia CPU, ghi nhận mức sử dụng | Thống kê thời gian CPU mỗi người dùng để tính phí |

**Ghi chú khi làm bài:** mỗi dịch vụ đều được ứng dụng sử dụng qua API → lời gọi hệ thống; nên nêu đủ các nhóm, mỗi nhóm ít nhất một ví dụ cụ thể.

## p1-14 | Giao diện người dùng và giao diện lập trình
> Phân biệt giao diện người dùng và giao diện lập trình của hệ điều hành. So sánh ba cách liệt kê file trong một thư mục: gõ DIR, mở cửa sổ quản lý file, và viết chương trình gọi API liệt kê file. Ai sử dụng giao diện nào trong từng trường hợp?

:::y
- Giao diện người dùng (UI): CLI, GUI, cảm ứng — con người dùng.
- Giao diện lập trình (API → system call) — chương trình dùng.
- Cả ba cách cuối cùng đều dẫn tới cùng system call đọc thư mục.
:::

**1. Phân biệt**
- **Giao diện người dùng (User Interface):** cách *con người* ra lệnh cho HĐH: dòng lệnh (CLI – shell, cmd), đồ họa (GUI – cửa sổ, biểu tượng, chuột), cảm ứng (chạm, vuốt).
- **Giao diện lập trình (API – Application Programming Interface):** tập hàm mà *chương trình* gọi để yêu cầu dịch vụ (Win32 API, POSIX API, Java API). API được thư viện cài đặt bằng các **lời gọi hệ thống** vào nhân.

**2. Ba cách liệt kê file**

| Cách | Ai dùng | Giao diện | Diễn biến |
|---|---|---|---|
| Gõ `DIR` | Người dùng | CLI (trình thông dịch lệnh cmd) | cmd đọc lệnh, gọi API liệt kê thư mục, in tên file dạng văn bản |
| Mở cửa sổ quản lý file (Explorer) | Người dùng | GUI | Explorer (chương trình hệ thống) gọi API, hiển thị thành biểu tượng |
| Viết chương trình gọi API (`FindFirstFile`/`opendir`) | Lập trình viên (qua chương trình của mình) | API | Chương trình gọi trực tiếp hàm thư viện → system call đọc thư mục |

**Nhận xét:** Hai cách đầu là giao diện người dùng, nhưng bản thân `cmd` và Explorer cũng là **chương trình** sử dụng giao diện lập trình. Cả ba cách cuối cùng đều dẫn tới **cùng một dịch vụ của nhân** đọc nội dung thư mục; khác nhau ở *người sử dụng* và *hình thức trình bày* kết quả.

## p1-15 | Lời gọi hệ thống và đường đi của lệnh đọc file
> Lời gọi hệ thống dùng để làm gì? Khi chương trình gọi hàm thư viện để đọc file, hãy mô tả đường đi của yêu cầu trong trường hợp dữ liệu phải được đọc từ thiết bị. Một lần gọi hàm API có luôn tương ứng với đúng một lần gọi hệ thống không? Giải thích bằng ví dụ có bộ đệm.

:::y
- System call: giao diện giữa tiến trình và nhân, cách duy nhất để ứng dụng xin dịch vụ đặc quyền.
- Đường đi: hàm thư viện → trap (chế độ nhân) → bảng system call → hệ thống file → trình điều khiển → thiết bị/DMA → ngắt → trả kết quả.
- Không 1–1: `fgetc` dùng bộ đệm thư viện, nhiều lần gọi chỉ 1 lần `read`; ngược lại 1 API có thể gồm nhiều system call.
:::

**1. Vai trò của lời gọi hệ thống:** là **giao diện giữa tiến trình và nhân HĐH**, cho phép chương trình ở chế độ người dùng yêu cầu các dịch vụ cần đặc quyền (vào/ra, file, tạo tiến trình, cấp phát bộ nhớ, liên lạc). Tham số được truyền qua thanh ghi, qua một bảng/khối nhớ (địa chỉ khối đặt trong thanh ghi) hoặc qua ngăn xếp.

**2. Đường đi của yêu cầu đọc file**
1. Chương trình gọi hàm thư viện, ví dụ `fread(buf, 1, 100, f)`.
2. Thư viện chuẩn chuẩn bị tham số, đặt **số hiệu system call** (`read`) vào thanh ghi và thực hiện lệnh **trap/syscall** → CPU chuyển sang **chế độ nhân**.
3. Nhân tra **bảng lời gọi hệ thống**, gọi hàm xử lý `read`; kiểm tra file descriptor, quyền đọc.
4. Hệ thống file xác định khối đĩa chứa dữ liệu; tra **bộ đệm (cache) của nhân** – giả sử không có.
5. Trình điều khiển đĩa gửi lệnh tới bộ điều khiển (thường dùng DMA); **tiến trình bị chặn**, CPU chạy tiến trình khác.
6. Đĩa đọc xong → **ngắt** → nhân chép dữ liệu vào bộ đệm của tiến trình, chuyển tiến trình về *ready*.
7. Khi được cấp CPU, nhân trả kết quả (số byte đọc được), CPU về **chế độ người dùng**, hàm thư viện trả về chương trình.

**3. Một lần gọi API có luôn là một system call?** – **Không.**
- *Ví dụ có bộ đệm:* đọc file bằng `fgetc()` 1000 lần. Lần đầu thư viện gọi **một** system call `read` lấy cả khối 4096 byte vào bộ đệm của thư viện; 999 lần sau chỉ lấy ký tự từ bộ đệm trong không gian người dùng, **không** gọi hệ thống. Ngược lại `printf` ghi vào bộ đệm, chỉ khi đầy hoặc gặp `\n`/`fflush` mới gọi `write`.
- Ngược lại, một hàm API có thể gồm **nhiều** system call (ví dụ `CreateProcess` cần cấp bộ nhớ, mở file chương trình, tạo luồng…), và có API **không** cần system call (ví dụ `abs()`, `strlen()`).

## p1-16 | Nhân khác trình thông dịch lệnh và tiện ích
> Nhân khác với trình thông dịch lệnh và các chương trình tiện ích như thế nào? Nếu trình thông dịch lệnh gặp lỗi và kết thúc, trong điều kiện nào các chương trình khác vẫn có thể tiếp tục chạy?

:::y
- Nhân: chế độ nhân, luôn thường trú, quản lý tài nguyên.
- Shell và tiện ích: chương trình hệ thống, chạy ở chế độ người dùng như tiến trình bình thường.
- Shell lỗi: các chương trình khác vẫn chạy nếu chúng là tiến trình độc lập (không bị kết thúc theo cha), không phụ thuộc vào shell để nhận dữ liệu; nhân vẫn hoạt động.
:::

**1. Phân biệt**
- **Nhân (kernel):** phần lõi của HĐH, luôn thường trú trong bộ nhớ, chạy ở **chế độ nhân**, trực tiếp quản lý CPU, bộ nhớ, thiết bị, cung cấp lời gọi hệ thống.
- **Trình thông dịch lệnh (shell, cmd):** chương trình hệ thống ở **chế độ người dùng**, đọc lệnh người dùng gõ vào, phân tích rồi gọi hệ thống để tạo tiến trình thực thi lệnh. Nó là *giao diện*, không phải nơi quản lý tài nguyên.
- **Chương trình tiện ích:** chương trình hệ thống khác (quản lý file, trình biên dịch, sao lưu, nén) – cũng là tiến trình người dùng bình thường.

**2. Khi trình thông dịch lệnh bị lỗi và kết thúc**

Vì shell chỉ là một tiến trình người dùng, việc nó kết thúc **không làm hỏng nhân**. Các chương trình khác vẫn tiếp tục chạy nếu:
- chúng là các **tiến trình riêng** đã được tạo (ví dụ chạy nền, hoặc được khởi động từ GUI chứ không phải từ shell đó);
- HĐH **không tự động kết thúc tiến trình con** khi cha kết thúc (cascading termination) – hoặc chúng đã được tách khỏi shell (ví dụ `nohup`, dịch vụ nền); trên Linux, tiến trình mồ côi được `init`/`systemd` nhận làm con;
- chúng **không phụ thuộc** vào shell để nhận dữ liệu vào/ra (không đọc từ terminal của shell đó).

Người dùng có thể mở lại một shell mới để tiếp tục làm việc.

## p1-17 | So sánh nguyên khối, phân lớp và vi nhân
> So sánh cấu trúc nguyên khối, phân lớp và vi nhân theo ba tiêu chí: nơi đặt dịch vụ, cách các thành phần liên lạc và phạm vi ảnh hưởng khi một thành phần gặp lỗi. Vì sao chuyển một dịch vụ ra khỏi nhân có thể cải thiện khả năng cô lập lỗi nhưng làm tăng chi phí của một yêu cầu?

| Tiêu chí | Nguyên khối (Monolithic) | Phân lớp (Layered) | Vi nhân (Microkernel) |
|---|---|---|---|
| Nơi đặt dịch vụ | Mọi dịch vụ (file, driver, bộ nhớ, điều độ) trong **một khối nhân**, cùng không gian địa chỉ | Trong nhân nhưng chia thành **các lớp** 0 (phần cứng) → N (giao diện); lớp trên chỉ dùng dịch vụ lớp ngay dưới | Nhân **tối thiểu** (quản lý tiến trình, bộ nhớ cơ bản, IPC); file, driver, mạng chạy thành **tiến trình ở không gian người dùng** |
| Cách liên lạc | **Gọi hàm trực tiếp** trong nhân → nhanh | Gọi hàm từ lớp trên xuống lớp dưới, đi qua nhiều lớp | **Truyền thông điệp (IPC)** qua vi nhân |
| Ảnh hưởng khi lỗi | Một driver lỗi có thể làm **sập toàn bộ** hệ thống | Lỗi dễ khoanh vùng theo lớp, dễ kiểm thử; nhưng vẫn chung không gian nhân | Dịch vụ lỗi chỉ làm **chết tiến trình đó**, có thể khởi động lại; nhân vẫn chạy |
| Ví dụ | MS-DOS, UNIX truyền thống, Linux (có module) | THE, ý tưởng trong nhiều hệ | Mach, QNX, MINIX 3 |

**Vì sao chuyển dịch vụ ra khỏi nhân cải thiện cô lập lỗi:** dịch vụ chạy trong tiến trình riêng ở chế độ người dùng, có không gian địa chỉ riêng được MMU bảo vệ; nếu nó lỗi (truy cập sai địa chỉ), chỉ tiến trình đó bị kết thúc, không ghi đè được dữ liệu của nhân.

**Vì sao tăng chi phí:** một yêu cầu (ví dụ đọc file) không còn là một lời gọi hàm mà thành nhiều **thông điệp**: ứng dụng → vi nhân → tiến trình hệ thống file → vi nhân → driver → … mỗi bước cần chuyển chế độ người dùng/nhân, **chuyển ngữ cảnh**, sao chép thông điệp. Số lần chuyển đổi tăng làm hiệu năng giảm.

## p1-18 | Đặt driver máy in trong nhân hay ở tiến trình dịch vụ?
> Một nhóm thiết kế đang cân nhắc đặt trình điều khiển máy in trong nhân hoặc trong một tiến trình dịch vụ ở chế độ người dùng. Hãy phân tích đường đi của yêu cầu in, khả năng phục hồi nếu trình điều khiển lỗi và chi phí trao đổi dữ liệu. Em chọn phương án nào nếu mục tiêu chính là hệ thống tiếp tục hoạt động sau lỗi?

| Tiêu chí | Driver trong nhân | Driver trong tiến trình dịch vụ (user mode) |
|---|---|---|
| Đường đi yêu cầu in | Ứng dụng → system call → nhân gọi trực tiếp hàm driver → máy in | Ứng dụng → system call/IPC → nhân → **thông điệp** tới tiến trình driver → driver xin nhân thực hiện vào/ra → máy in |
| Khi driver lỗi | Lỗi chạy ở chế độ nhân có thể ghi đè bộ nhớ nhân → **treo/sập cả hệ thống** | Chỉ tiến trình driver bị kết thúc; nhân phát hiện và **khởi động lại** dịch vụ; các ứng dụng khác vẫn chạy, có thể gửi lại lệnh in |
| Chi phí trao đổi dữ liệu | Thấp: gọi hàm, dùng chung không gian địa chỉ nhân | Cao hơn: chuyển ngữ cảnh, sao chép dữ liệu cần in giữa các không gian địa chỉ, nhiều lần chuyển chế độ |

**Lựa chọn:** nếu mục tiêu chính là *hệ thống tiếp tục hoạt động sau lỗi*, chọn **đặt driver trong tiến trình dịch vụ ở chế độ người dùng**. Máy in là thiết bị chậm (vài trang/giây), nên chi phí IPC thêm vào là không đáng kể so với thời gian in, trong khi lợi ích về độ tin cậy là rất lớn.

## p1-19 | Chương trình và tiến trình — mở chương trình hai lần
> Một tệp chương trình đang nằm trên đĩa. Người dùng mở chương trình đó hai lần, tạo hai tiến trình. Phân biệt chương trình và tiến trình. Hai lần chạy có thể dùng chung mã nhưng có bộ đếm chương trình, ngăn xếp và dữ liệu thực thi khác nhau như thế nào?

:::y
- Chương trình: thực thể **bị động** (file trên đĩa). Tiến trình: chương trình **đang thực thi** (chủ động), có PC, thanh ghi, ngăn xếp, dữ liệu, tài nguyên.
- Chương trình trở thành tiến trình khi được nạp vào bộ nhớ.
- Hai tiến trình: dùng chung đoạn text (chỉ đọc), mỗi tiến trình có PC, thanh ghi, stack, data, heap, PCB riêng.
:::

**1. Phân biệt**
- **Chương trình** là tập lệnh lưu trên đĩa (file thực thi) – thực thể **bị động**, không thay đổi, không sử dụng tài nguyên.
- **Tiến trình** là **chương trình đang thực thi** – thực thể **chủ động**: có bộ đếm chương trình (PC) chỉ lệnh kế tiếp, các thanh ghi, ngăn xếp, vùng dữ liệu, heap, và được HĐH cấp tài nguyên (CPU, bộ nhớ, file đang mở). Mỗi tiến trình được quản lý bằng một **PCB**.
- Chương trình trở thành tiến trình khi file thực thi được **nạp vào bộ nhớ** (nhấp đúp, gõ tên lệnh).

**2. Mở cùng chương trình hai lần**

Cấu trúc bộ nhớ của mỗi tiến trình: text (mã) – data (biến toàn cục) – heap (cấp phát động) – stack (tham số, biến cục bộ, địa chỉ trả về).

| Thành phần | Hai tiến trình | Giải thích |
|---|---|---|
| Đoạn mã (text) | **Có thể dùng chung** | Mã chỉ đọc, giống nhau; HĐH ánh xạ cùng các khung trang vật lý vào cả hai tiến trình (mã tái nhập) |
| Bộ đếm chương trình, thanh ghi | **Riêng** | Hai tiến trình có thể đang ở các dòng lệnh khác nhau (một đang chờ người dùng, một đang lưu file) |
| Ngăn xếp | **Riêng** | Chuỗi lời gọi hàm, biến cục bộ khác nhau |
| Dữ liệu, heap | **Riêng** | Ví dụ hai cửa sổ Notepad mở hai file khác nhau; sửa biến toàn cục ở tiến trình này không ảnh hưởng tiến trình kia |
| PCB, PID | **Riêng** | HĐH quản lý chúng như hai thực thể độc lập |

## p1-20 | Sơ đồ trạng thái của P
> Tiến trình P được tạo, nhận CPU, yêu cầu đọc đĩa, nhận thông báo hoàn thành I/O, được cấp CPU lần nữa rồi kết thúc. Hãy vẽ sơ đồ trạng thái cho P và ghi sự kiện trên từng mũi tên. Khi đọc đĩa xong, P có nhất thiết chạy ngay không? Vì sao?

:::y
- new → ready (được nhận vào) → running (dispatch) → waiting (yêu cầu đọc đĩa) → ready (I/O xong) → running (dispatch) → terminated (exit).
- Đọc xong chỉ về **ready**, chưa chạy ngay: CPU có thể đang chạy tiến trình khác, phụ thuộc bộ điều độ.
:::

:::states
:::

**Chuỗi trạng thái của P:**

| Bước | Chuyển trạng thái | Sự kiện |
|---|---|---|
| 1 | new → ready | HĐH tạo xong PCB, cấp bộ nhớ, đưa P vào hàng đợi sẵn sàng (*admitted*) |
| 2 | ready → running | Bộ điều độ ngắn hạn chọn P (*dispatch*) |
| 3 | running → waiting | P gọi hệ thống đọc đĩa (*I/O request*) |
| 4 | waiting → ready | Đĩa phát ngắt báo hoàn thành (*I/O completion*) |
| 5 | ready → running | P được điều độ lại (*dispatch*) |
| 6 | running → terminated | P thực hiện xong lệnh cuối, gọi `exit` |

**Đọc đĩa xong, P có chạy ngay không?** **Không nhất thiết.** Sự kiện hoàn thành I/O chỉ chuyển P từ *waiting* sang *ready* (vào cuối hàng đợi sẵn sàng). Lúc đó CPU có thể đang chạy tiến trình khác, và trong hàng đợi có thể có nhiều tiến trình đứng trước P. P chỉ chạy khi **bộ điều độ ngắn hạn chọn nó** (tùy thuật toán: FCFS, RR, ưu tiên…). Chỉ khi thuật toán có phân phối lại và P có ưu tiên cao hơn tiến trình đang chạy thì P mới được chạy gần như ngay.

## p1-21 | PCB và thông tin cần lưu khi P1 bị ngắt
> Khối điều khiển tiến trình (PCB) dùng để làm gì? Giả sử P1 bị ngắt giữa vòng lặp để P2 chạy. Hệ điều hành phải giữ lại những thông tin nào để P1 có thể tiếp tục đúng vị trí và với đúng dữ liệu khi được cấp CPU trở lại?

:::y
- PCB: cấu trúc dữ liệu đại diện cho tiến trình trong HĐH.
- Nội dung: trạng thái, PC, thanh ghi, thông tin điều độ, quản lý bộ nhớ, I/O, thống kê.
- Khi P1 bị ngắt: lưu PC (vị trí trong vòng lặp), thanh ghi (biến đếm i đang ở thanh ghi), con trỏ stack, cờ trạng thái; dữ liệu trong RAM được giữ nhờ thông tin quản lý bộ nhớ.
:::

**1. Vai trò của PCB:** Mỗi tiến trình được HĐH biểu diễn bằng một **khối điều khiển tiến trình (Process Control Block)** chứa mọi thông tin cần để quản lý tiến trình đó. PCB dùng để: lưu ngữ cảnh khi chuyển CPU, xếp tiến trình vào các hàng đợi (ready, thiết bị), điều độ, quản lý tài nguyên.

Các nhóm thông tin trong PCB:
- **Trạng thái tiến trình:** new, ready, running, waiting, terminated.
- **Bộ đếm chương trình (PC):** địa chỉ lệnh kế tiếp.
- **Các thanh ghi CPU:** thanh ghi tích lũy, chỉ số, con trỏ ngăn xếp, thanh ghi cờ.
- **Thông tin điều độ:** độ ưu tiên, con trỏ tới hàng đợi.
- **Thông tin quản lý bộ nhớ:** thanh ghi base/limit, bảng trang/bảng đoạn.
- **Thông tin thống kê:** thời gian CPU đã dùng, giới hạn thời gian.
- **Thông tin vào/ra:** danh sách thiết bị được cấp, file đang mở.

**2. Khi P1 bị ngắt giữa vòng lặp** (ví dụ `for (i=0; i<1000; i++) sum += a[i];` đang ở i = 500):
- **PC**: để quay lại đúng lệnh đang dở trong vòng lặp.
- **Toàn bộ thanh ghi**: biến `i`, `sum` có thể đang nằm trong thanh ghi; cờ so sánh của lệnh vừa thực hiện.
- **Con trỏ ngăn xếp/khung ngăn xếp**: để tiếp tục đúng hàm đang gọi.
- **Thông tin quản lý bộ nhớ** (bảng trang, base/limit): để khi chạy lại, P1 nhìn thấy đúng mảng `a`, đúng biến của mình.
- **Trạng thái**: chuyển running → ready; vị trí trong hàng đợi.

Dữ liệu trong RAM của P1 không cần chép đi (vẫn nằm trong không gian nhớ của P1, được bảo vệ khỏi P2). Khi P1 được cấp CPU lại, HĐH nạp lại các giá trị từ PCB vào CPU – P1 tiếp tục như chưa từng bị ngắt.

## p1-22 | Giao tiếp: bộ nhớ chia sẻ và truyền thông điệp
> Hai tiến trình cùng xử lý một bộ dữ liệu, một tiến trình tạo kết quả trung gian và một tiến trình sử dụng kết quả đó. Hãy đề xuất hai cách giao tiếp: dùng bộ nhớ chia sẻ và truyền thông điệp. Ở mỗi cách, làm thế nào để bên nhận biết khi nào dữ liệu đã sẵn sàng?

:::y
- Bộ nhớ chia sẻ: HĐH chỉ thiết lập vùng nhớ chung; tiến trình tự đồng bộ (semaphore full/empty, mutex, cờ + biến điều kiện).
- Truyền thông điệp: send/receive qua nhân; receive chặn (blocking) → nhận được là đã sẵn sàng.
:::

**Cách 1 – Bộ nhớ chia sẻ (shared memory)**
- Tiến trình sản xuất (A) tạo một vùng nhớ chung (ví dụ `shm_open` + `mmap`, hoặc `CreateFileMapping`); tiến trình tiêu thụ (B) gắn vùng đó vào không gian địa chỉ của mình. Sau khi thiết lập, hai bên đọc/ghi trực tiếp, **không cần nhân can thiệp** → nhanh.
- *Biết dữ liệu sẵn sàng:* hai bên phải **tự đồng bộ**. Cách chuẩn là bài toán producer–consumer với bộ đệm vòng và ba semaphore: `empty` (số ô trống), `full` (số ô có dữ liệu), `mutex`. A: `wait(empty); wait(mutex); ghi; signal(mutex); signal(full)`. B: `wait(full)` – nếu chưa có dữ liệu thì B **bị chặn**, khi A `signal(full)` B được đánh thức → chắc chắn dữ liệu đã ghi xong.

**Cách 2 – Truyền thông điệp (message passing)**
- A gọi `send(B, kết_quả)`, B gọi `receive(A, &kết_quả)` (hoặc qua hộp thư/pipe/hàng đợi thông điệp). Nhân lo việc sao chép và lưu thông điệp.
- *Biết dữ liệu sẵn sàng:* dùng `receive` **có chặn (blocking)**: B bị chặn đến khi thông điệp tới; khi `receive` trả về thì dữ liệu đã đầy đủ. Nếu dùng `receive` không chặn, B phải kiểm tra giá trị trả về (có/không có thông điệp).

**So sánh nhanh:** bộ nhớ chia sẻ nhanh với dữ liệu lớn nhưng lập trình viên phải đồng bộ; truyền thông điệp đơn giản, an toàn, phù hợp dữ liệu nhỏ hoặc các máy khác nhau, nhưng tốn chi phí gọi hệ thống và sao chép.

## p1-23 | Hai luồng trong một tiến trình so với hai tiến trình
> Một ứng dụng vừa tải dữ liệu, vừa cập nhật giao diện. Nếu tổ chức thành hai luồng trong cùng tiến trình, những tài nguyên nào được chia sẻ và những thông tin thực thi nào cần giữ riêng? So sánh với phương án tạo hai tiến trình cho cùng công việc.

:::y
- Chia sẻ: mã, dữ liệu toàn cục, heap, file đang mở, tài nguyên của tiến trình.
- Riêng: thread ID, PC, thanh ghi, ngăn xếp (và con trỏ ngăn xếp), trạng thái.
- Hai tiến trình: không gian địa chỉ riêng → cần IPC, tạo/chuyển ngữ cảnh tốn kém hơn, nhưng cô lập lỗi tốt hơn.
:::

**1. Hai luồng trong cùng tiến trình** (luồng T1 tải dữ liệu, luồng T2 cập nhật giao diện)
- *Dùng chung:* đoạn mã, dữ liệu toàn cục, **heap** (bộ đệm dữ liệu tải về), file và socket đang mở, các tài nguyên khác của tiến trình. Vì vậy T1 ghi dữ liệu vào heap, T2 đọc ngay để hiển thị.
- *Giữ riêng cho mỗi luồng:* mã định danh luồng, **bộ đếm chương trình**, **tập thanh ghi**, **ngăn xếp** (và con trỏ ngăn xếp), trạng thái luồng. Nhờ đó T1 có thể đang bị chặn chờ mạng trong khi T2 vẫn chạy, giao diện không bị "đơ".
- Cần đồng bộ (mutex) khi hai luồng cùng truy cập bộ đệm chung.

**2. So sánh với hai tiến trình**

| Tiêu chí | Hai luồng | Hai tiến trình |
|---|---|---|
| Không gian địa chỉ | Chung | Riêng biệt |
| Trao đổi dữ liệu | Trực tiếp qua biến chung (cần đồng bộ) | Phải dùng IPC (bộ nhớ chia sẻ, thông điệp) |
| Chi phí tạo, chuyển ngữ cảnh | Thấp (không phải đổi bảng trang) | Cao |
| Cô lập lỗi | Kém: một luồng lỗi có thể làm chết cả tiến trình | Tốt: tiến trình này lỗi không ảnh hưởng tiến trình kia |

**Kết luận:** với ứng dụng vừa tải vừa hiển thị, dùng **đa luồng** là hợp lý vì hai công việc chia sẻ nhiều dữ liệu và cần phản hồi nhanh.

## p1-24 | Lần theo thao tác "Mở file" từ giao diện tới đĩa
> Người dùng bấm "Mở file" trong một ứng dụng. File chưa có trong bộ đệm và tiến trình phải chờ đĩa. Hãy lần theo toàn bộ tình huống từ thao tác trên giao diện, qua API và lời gọi hệ thống, đến yêu cầu I/O rồi quay lại ứng dụng. Đánh dấu lúc chuyển chế độ CPU, lúc tiến trình bị chặn và lúc nó trở về trạng thái sẵn sàng. Chuyển chế độ và chuyển ngữ cảnh có luôn xảy ra cùng nhau không?

:::y
- Click → ngắt chuột → ứng dụng nhận sự kiện → gọi API → trap (user → kernel).
- Nhân: kiểm tra quyền, tìm file, không có trong cache → gửi yêu cầu cho driver/DMA → **tiến trình bị chặn** → chuyển ngữ cảnh sang tiến trình khác.
- Ngắt đĩa → **ready** → được điều độ → kernel → user, hàm trả về.
- Chuyển chế độ ≠ chuyển ngữ cảnh: system call được phục vụ ngay không cần đổi tiến trình.
:::

**Lần theo từng bước:**

1. Người dùng bấm nút "Mở file": chuột phát **ngắt** → CPU vào chế độ nhân xử lý ngắt, chuyển sự kiện cho ứng dụng → về chế độ người dùng.
2. Ứng dụng (chế độ người dùng) gọi API, ví dụ `fopen()`/`CreateFile()` rồi `fread()`.
3. Thư viện thực hiện lệnh trap → **[Chuyển chế độ: người dùng → nhân]**.
4. Nhân xử lý lời gọi `open`: tra thư mục, kiểm tra quyền, tạo mục trong bảng file đang mở, trả về mô tả file. (Có thể không cần chờ nếu thông tin thư mục đã trong bộ đệm.)
5. Lời gọi `read`: hệ thống file tính khối đĩa cần đọc, kiểm tra **bộ đệm (cache) đĩa** của nhân → không có. Driver gửi lệnh đọc cho bộ điều khiển đĩa (thiết lập DMA).
6. **[Tiến trình bị chặn]**: HĐH chuyển tiến trình sang *waiting*, đưa vào hàng đợi của thiết bị đĩa.
7. **[Chuyển ngữ cảnh]**: bộ điều độ chọn tiến trình khác, lưu ngữ cảnh ứng dụng vào PCB, nạp ngữ cảnh tiến trình mới (rồi về chế độ người dùng để tiến trình mới chạy).
8. Đĩa đọc xong, DMA chép dữ liệu vào RAM, phát **ngắt** → CPU vào chế độ nhân, ISR xác định yêu cầu đã hoàn thành → **[Tiến trình trở về trạng thái sẵn sàng (ready)]**.
9. Khi bộ điều độ chọn lại ứng dụng → **[chuyển ngữ cảnh]** về ứng dụng; nhân chép dữ liệu vào bộ đệm của ứng dụng, trả kết quả → **[Chuyển chế độ: nhân → người dùng]**.
10. Hàm API trả về; ứng dụng hiển thị nội dung file.

**Chuyển chế độ và chuyển ngữ cảnh có luôn đi cùng nhau?** **Không.**
- *Chuyển chế độ* là đổi bit chế độ của CPU (user ↔ kernel) – xảy ra ở **mọi** lời gọi hệ thống và ngắt.
- *Chuyển ngữ cảnh* là đổi tiến trình đang chạy (lưu PCB tiến trình cũ, nạp PCB tiến trình mới) – chỉ xảy ra khi tiến trình bị chặn, hết lượng tử hoặc bị tiến trình ưu tiên hơn giành CPU.
- Ví dụ: gọi `getpid()` hoặc đọc dữ liệu đã có trong cache → chuyển chế độ sang nhân rồi quay lại **cùng tiến trình**, không có chuyển ngữ cảnh. Ngược lại, mỗi lần chuyển ngữ cảnh đều diễn ra trong chế độ nhân.
