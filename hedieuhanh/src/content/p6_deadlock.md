# p6 | Phần 5 · Deadlock (ôn tập chương 6)

## p6-1 | Bốn điều kiện cần của deadlock
> TL1. Giải thích bốn điều kiện cần của deadlock. Minh họa bằng hai tiến trình dùng hai semaphore nhị phân S và Q.

Deadlock chỉ có thể xảy ra khi **đồng thời** có đủ bốn điều kiện:
1. **Loại trừ tương hỗ (mutual exclusion):** ít nhất một tài nguyên không thể chia sẻ – mỗi lúc chỉ một tiến trình dùng.
2. **Giữ và chờ (hold and wait):** tiến trình đang giữ ít nhất một tài nguyên và chờ thêm tài nguyên do tiến trình khác giữ.
3. **Không trưng dụng (no preemption):** tài nguyên không bị thu hồi cưỡng bức, chỉ được tiến trình giữ nó tự nguyện trả.
4. **Chờ vòng tròn (circular wait):** tồn tại tập {P0, …, Pn} mà P0 chờ P1, P1 chờ P2, …, Pn chờ P0.

**Minh họa** – S = Q = 1:
```
P0: wait(S);  wait(Q);  ...  signal(S); signal(Q);
P1: wait(Q);  wait(S);  ...  signal(Q); signal(S);
```
P0 thực hiện wait(S), bị ngắt; P1 thực hiện wait(Q). Tiếp theo P0 wait(Q) bị chặn, P1 wait(S) bị chặn.
- Loại trừ: S, Q là semaphore nhị phân, mỗi lúc chỉ một tiến trình giữ.
- Giữ và chờ: P0 giữ S chờ Q; P1 giữ Q chờ S.
- Không trưng dụng: không ai lấy được S từ P0 hay Q từ P1.
- Chờ vòng: P0 → P1 → P0.

## p6-2 | Deadlock, starvation và chờ tạm thời
> TL2. Phân biệt deadlock, starvation và chờ tài nguyên tạm thời.

| | Deadlock | Starvation | Chờ tạm thời |
|---|---|---|---|
| Bản chất | Nhóm tiến trình chờ lẫn nhau theo vòng; sự kiện chỉ do tiến trình trong nhóm tạo ra | Một tiến trình chờ **vô hạn** vì luôn bị tiến trình khác vượt | Tiến trình chờ vì tài nguyên đang bận nhưng sẽ được trả |
| Hệ thống còn tiến triển? | Các tiến trình trong nhóm **dừng vĩnh viễn** | Có, các tiến trình khác vẫn chạy và hoàn thành | Có |
| Tự hết? | Không, cần can thiệp | Có thể hết nếu tải giảm, không bảo đảm | Có, sau thời gian hữu hạn |
| Ví dụ | P0 giữ S chờ Q, P1 giữ Q chờ S | Writer chờ mãi trong ưu tiên Reader; tiến trình ưu tiên thấp | Chờ máy in đang in tài liệu khác |
| Xử lý | Ngăn ngừa, tránh, phát hiện–phục hồi | Aging, FIFO | Không cần |

## p6-3 | Ngăn ngừa, tránh, phát hiện–phục hồi, bỏ qua
> TL3. So sánh ngăn ngừa, tránh, phát hiện và phục hồi, bỏ qua deadlock.

| Phương pháp | Ý tưởng | Ưu điểm | Nhược điểm |
|---|---|---|---|
| **Ngăn ngừa** (prevention) | Thiết kế để **một trong bốn điều kiện không bao giờ xảy ra**: xin mọi tài nguyên một lần (phá giữ & chờ), cho phép thu hồi, đánh số tài nguyên và xin theo thứ tự tăng (phá chờ vòng) | Chắc chắn không deadlock, không cần thông tin trước | Sử dụng tài nguyên thấp, có thể gây đói |
| **Tránh** (avoidance) | Biết trước nhu cầu tối đa (Max); mỗi lần cấp kiểm tra hệ thống còn **trạng thái an toàn** không (thuật toán Banker) | Tận dụng tài nguyên tốt hơn ngăn ngừa | Cần biết Max, số tiến trình cố định; chi phí kiểm tra mỗi yêu cầu |
| **Phát hiện và phục hồi** | Cho phép deadlock xảy ra; định kỳ chạy thuật toán phát hiện (đồ thị chờ / ma trận Request), rồi kết thúc tiến trình hoặc thu hồi tài nguyên | Không hạn chế khi cấp phát | Chi phí phát hiện, mất công việc khi phục hồi |
| **Bỏ qua** (ostrich) | Coi như deadlock không xảy ra; nếu xảy ra thì người dùng khởi động lại | Không tốn chi phí; dùng ở hầu hết HĐH (Windows, Linux) | Hệ thống có thể treo |

## p6-4 | Chu trình trong RAG: một instance và nhiều instance
> TL4. Giải thích vai trò của chu trình trong RAG với một instance và nhiều instance. Tạo ví dụ có chu trình nhưng không deadlock.

- Đồ thị cấp phát tài nguyên (RAG): đỉnh tiến trình Pi, đỉnh tài nguyên Rj (mỗi chấm là một instance); cạnh yêu cầu Pi → Rj, cạnh cấp phát Rj → Pi.
- **Không có chu trình** → chắc chắn **không** deadlock.
- **Mỗi loại tài nguyên một instance:** có chu trình ⇔ **có deadlock** (điều kiện cần và đủ).
- **Nhiều instance:** chu trình chỉ là điều kiện **cần**, chưa đủ – có thể có chu trình mà không deadlock.

**Ví dụ có chu trình nhưng không deadlock:** R1 có 2 instance cấp cho P1 và P3; R2 có 2 instance cấp cho P2 và P4. P1 yêu cầu R2, P2 yêu cầu R1. Chu trình P1 → R2 → P2 → R1 → P1. Nhưng P4 (giữ R2) **không yêu cầu thêm**, chạy xong trả R2 → cấp cho P1 → P1 xong trả R1 → P2 chạy được. Không có deadlock.

## p6-5 | Max, Allocation, Need, Request, Available
> TL5. Phân biệt Max, Allocation, Need, Request và Available. Request có được suy ra duy nhất từ Need không?

| Ma trận/vector | Ý nghĩa |
|---|---|
| **Available[m]** | Số instance mỗi loại tài nguyên hiện **còn rảnh** |
| **Max[n][m]** | Nhu cầu **tối đa** tiến trình khai báo trước |
| **Allocation[n][m]** | Số tài nguyên **đang được cấp** cho mỗi tiến trình |
| **Need[n][m]** | Số tài nguyên tiến trình **có thể còn cần**: Need = Max − Allocation |
| **Request[i]** | Yêu cầu **thực tế tại thời điểm hiện tại** của Pi |

**Request không suy ra duy nhất từ Need.** Need là *giới hạn trên* của những gì Pi còn có thể xin; Pi có thể xin bất kỳ vector nào thỏa 0 ≤ Request ≤ Need, theo nhiều lần. Ví dụ Need = (1,2,2) thì Request có thể là (1,0,2), (0,1,0) hay đúng (1,2,2). Trong thuật toán phát hiện, Request là yêu cầu đang chờ thực sự, khác Need.

## p6-6 | Vì sao P1 có thể chỉ xin (1,0,2)?
> TL6. P1 có Need = (1,2,2), Available = (3,3,2). Vì sao P1 có thể chỉ xin (1,0,2)? Có thể xin cả Need không?

- Tiến trình xin tài nguyên **dần dần theo nhu cầu thực tế** của từng giai đoạn xử lý; Need chỉ là phần còn lại tối đa. Hiện tại P1 cần 1 A và 2 C nên xin (1,0,2) ≤ Need hợp lệ. Thuật toán Banker kiểm tra: (1,0,2) ≤ Need (1,2,2) ✔, ≤ Available (3,3,2) ✔, cấp thử → kiểm tra an toàn (trạng thái vẫn an toàn) → được cấp.
- **Có thể xin cả Need** (1,2,2): ≤ Need ✔, ≤ Available (3,3,2) ✔; cấp thử → Available = (2,1,0), P1 có Need = 0 nên hoàn thành ngay, trả (3,2,2) → Work = (5,3,2) → tiếp tục P3, P0, P2, P4 → an toàn → **được cấp**.

## p6-7 | Kết luận safe dù chưa ai nhận đủ Max
> TL7. Vì sao có thể kết luận safe dù chưa tiến trình nào nhận đủ Max? Có bắt buộc hệ điều hành chạy đúng chuỗi tìm được không?

- Trạng thái **an toàn** nghĩa là **tồn tại** một chuỗi P_a, P_b, … sao cho mỗi tiến trình, *nếu* yêu cầu toàn bộ Need, vẫn được đáp ứng bằng tài nguyên rảnh cộng tài nguyên do các tiến trình đứng trước trả lại. Kiểm tra an toàn là phép **mô phỏng giả định trường hợp xấu nhất**, không cấp thật; nó chỉ cần chứng minh *có cách* để mọi tiến trình về đích. Vì vậy không cần tiến trình nào đã nhận đủ Max.
- **Không bắt buộc** chạy đúng chuỗi đó. Chuỗi an toàn chỉ là bằng chứng tồn tại; thực tế tiến trình chạy theo bộ điều độ, có thể xin ít hơn Need hoặc kết thúc sớm. HĐH chỉ cần bảo đảm **mỗi lần cấp đều giữ trạng thái an toàn**.

## p6-8 | Work += Allocation trong kiểm tra an toàn
> TL8. Giải thích Work += Allocation trong kiểm tra an toàn. Vì sao không cộng thêm Need nữa?

- Khi tìm được Pi có Need_i ≤ Work, ta **giả định** Pi được cấp thêm Need_i, chạy xong rồi **trả lại toàn bộ** những gì nó giữ, tức Allocation_i + Need_i = Max_i.
- Work sau: Work − Need_i (cấp thêm) + (Allocation_i + Need_i) (trả lại) = **Work + Allocation_i**.
- Vì vậy chỉ cộng Allocation: phần Need_i được "mượn" từ Work rồi trả lại nên **triệt tiêu**. Cộng thêm Need sẽ tính trùng – tạo ra tài nguyên không tồn tại.

## p6-9 | Unsafe khác deadlock; kiểm tra an toàn khác phát hiện
> TL9. Phân biệt unsafe với deadlock. Kiểm tra an toàn khác phát hiện deadlock ở đâu?

- **Unsafe:** không tìm được chuỗi an toàn → **có khả năng** dẫn tới deadlock *nếu* các tiến trình yêu cầu tối đa. Chưa chắc đã deadlock (tiến trình có thể xin ít hơn hoặc trả sớm). Quan hệ: deadlock ⊂ unsafe; safe ⇒ không deadlock.
- **Deadlock:** các tiến trình **đang thực sự** chờ lẫn nhau.

| | Kiểm tra an toàn (Banker) | Phát hiện deadlock |
|---|---|---|
| Dùng dữ liệu | **Need** (= Max − Allocation): nhu cầu tối đa tương lai | **Request**: yêu cầu đang chờ hiện tại |
| Mục đích | Phòng trước: quyết định có cấp hay không | Kiểm tra hiện trạng: đã có deadlock chưa |
| Khởi tạo Finish | Tất cả false | Finish[i] = true nếu Allocation_i = 0 |
| Kết quả | Safe / unsafe | Danh sách tiến trình bị deadlock |

## p6-10 | Finish = true khi Allocation = 0; Request = 0
> TL10. Vì sao thuật toán phát hiện đặt Finish = true với Allocation = 0? Request = 0 có nghĩa tiến trình đã hoàn tất thật không?

- Tiến trình **không giữ tài nguyên nào** (Allocation = 0) thì không thể là một mắt xích trong vòng chờ deadlock (không ai chờ nó), và nó cũng **không có gì để trả** → coi như đã xét xong (Finish = true) để thuật toán không cộng sai.
- **Request = 0 không có nghĩa đã hoàn tất thật.** Nó chỉ nói hiện tại tiến trình **không bị chặn** chờ tài nguyên; thuật toán giả định *lạc quan* rằng nó sẽ chạy xong và trả Allocation. Nếu sau đó nó xin thêm tài nguyên, deadlock vẫn có thể xảy ra ở lần kiểm tra sau.

## p6-11 | Chấm dứt tiến trình và thu hồi tài nguyên
> TL11. So sánh chấm dứt tiến trình và thu hồi tài nguyên. Nêu các tiêu chí chọn nạn nhân.

- **Chấm dứt tiến trình:** (a) kết thúc **tất cả** tiến trình bị deadlock – chắc chắn phá được nhưng mất nhiều công việc; (b) kết thúc **từng tiến trình một** cho đến khi hết deadlock – tốn chi phí chạy lại thuật toán phát hiện sau mỗi lần.
- **Thu hồi tài nguyên:** lấy dần tài nguyên từ một số tiến trình trao cho tiến trình khác cho đến khi phá vòng chờ; tiến trình bị thu hồi phải **quay lui (rollback)** về trạng thái an toàn trước đó (hoặc khởi động lại). Ít mất công việc hơn nhưng phức tạp.
- **Tiêu chí chọn nạn nhân:** độ ưu tiên tiến trình; thời gian đã chạy và còn lại; số lượng/loại tài nguyên đang giữ; số tài nguyên còn cần; số tiến trình cần kết thúc; tiến trình tương tác hay xử lý theo lô; số lần đã bị chọn làm nạn nhân.

## p6-12 | Rollback và hạn chế starvation khi phục hồi
> TL12. Rollback cần lưu thông tin gì? Làm sao hạn chế starvation khi phục hồi?

- **Rollback** cần định kỳ lưu **điểm kiểm tra (checkpoint)**: trạng thái tiến trình (PC, thanh ghi, bộ nhớ), tài nguyên đang giữ, vị trí trong file, nhật ký các thao tác đã thực hiện – đủ để đưa tiến trình về trạng thái nhất quán trước khi nhận tài nguyên bị thu hồi. Nếu không có checkpoint thì phải rollback toàn bộ (chạy lại từ đầu).
- **Hạn chế starvation:** một tiến trình có thể luôn bị chọn làm nạn nhân. Giải pháp: đưa **số lần đã bị rollback** vào hệ số chi phí khi chọn nạn nhân, giới hạn số lần một tiến trình bị chọn, hoặc tăng ưu tiên (aging) cho tiến trình đã bị phục hồi nhiều lần.

## p6-13 | BT1 · RAG và đồ thị chờ
> A, B mỗi loại 1 instance; P0 giữ A yêu cầu B; P1 giữ B yêu cầu A. Vẽ RAG, wait-for graph, kết luận. Sau đó A có 2 instance, instance thứ hai do P2 giữ, P2 không yêu cầu thêm: phân tích.

**Trường hợp 1:** RAG có các cạnh A → P0 (cấp), P0 → B (yêu cầu), B → P1 (cấp), P1 → A (yêu cầu). Chu trình **P0 → B → P1 → A → P0**.
Đồ thị chờ (bỏ đỉnh tài nguyên): **P0 → P1 → P0**. Mỗi loại một instance nên chu trình ⇔ deadlock → **P0, P1 bị deadlock**.

**Trường hợp 2:** A có 2 instance: một cho P0, một cho P2; P2 không yêu cầu thêm. Chu trình P0 → B → P1 → A → P0 vẫn còn trong RAG, nhưng **không deadlock**: P2 chạy xong, trả instance A → cấp cho P1 → P1 có A và B, chạy xong trả B (và A) → P0 nhận B, hoàn thành.
Không thể dùng máy móc quy tắc "có chu trình là deadlock" vì với nhiều instance, một tiến trình chờ tài nguyên loại A **không nhất thiết** phải chờ đúng tiến trình P0; nó có thể được đáp ứng bởi instance khác (của P2) – chu trình chỉ là điều kiện cần. Cũng không thể chuyển sang đồ thị chờ đơn giản vì không xác định P1 chờ ai.

## p6-14 | BT2 · Một loại tài nguyên
> Tổng 12; Allocation P0, P1, P2 = 5, 2, 2; Max = 10, 4, 9. Tính Available, Need, chuỗi an toàn. Cấp thêm 1 cho P2 từ trạng thái gốc thì còn safe? Có kết luận đang deadlock không?

Available = 12 − (5 + 2 + 2) = **3**. Need: P0 = 5, P1 = 2, P2 = 7.

| Bước | Chọn | Need ≤ Work? | Work sau |
|---|---|---|---|
| 0 | | | 3 |
| 1 | P1 | 2 ≤ 3 | 3 + 2 = 5 |
| 2 | P0 | 5 ≤ 5 | 5 + 5 = 10 |
| 3 | P2 | 7 ≤ 10 | 10 + 2 = 12 |

→ **An toàn**, chuỗi ⟨P1, P0, P2⟩.

**Cấp thêm 1 cho P2:** Available = 2, Allocation P2 = 3, Need P2 = 6. Work = 2: P1 (2 ≤ 2) → Work = 4; P0 cần 5 > 4, P2 cần 6 > 4 → **không an toàn (unsafe)**. Banker sẽ không cấp.

**Không thể kết luận đang deadlock** chỉ từ Max và Allocation: unsafe chỉ là *khả năng*; hiện chưa tiến trình nào bị chặn (không có thông tin Request). Nếu P0, P2 không xin đến tối đa thì hệ thống vẫn có thể chạy xong.

## p6-15 | BT3 · Kiểm tra an toàn Banker
> Tổng (A,B,C) = (10,5,7), Available = (3,3,2). Allocation/Max: P0 (0,1,0)/(7,5,3); P1 (2,0,0)/(3,2,2); P2 (3,0,2)/(9,0,2); P3 (2,1,1)/(2,2,2); P4 (0,0,2)/(4,3,3). Tính Need, tìm hai chuỗi an toàn.

**Need = Max − Allocation:**

| | Allocation | Max | Need |
|---|---|---|---|
| P0 | 0 1 0 | 7 5 3 | **7 4 3** |
| P1 | 2 0 0 | 3 2 2 | **1 2 2** |
| P2 | 3 0 2 | 9 0 2 | **6 0 0** |
| P3 | 2 1 1 | 2 2 2 | **0 1 1** |
| P4 | 0 0 2 | 4 3 3 | **4 3 1** |

**Chuỗi 1:**

| Chọn | Need ≤ Work | Work sau = Work + Allocation |
|---|---|---|
| (bắt đầu) | | (3,3,2) |
| P1 | (1,2,2) ≤ (3,3,2) | (5,3,2) |
| P3 | (0,1,1) ≤ (5,3,2) | (7,4,3) |
| P4 | (4,3,1) ≤ (7,4,3) | (7,4,5) |
| P0 | (7,4,3) ≤ (7,4,5) | (7,5,5) |
| P2 | (6,0,0) ≤ (7,5,5) | (10,5,7) |

**Chuỗi 2:** sau P1, P3 (Work = (7,4,3)): P0 (7,4,3) ≤ (7,4,3) → (7,5,3); P2 → (10,5,5); P4 → (10,5,7).

→ Hệ thống **an toàn**, ví dụ ⟨P1, P3, P4, P0, P2⟩ hoặc ⟨P1, P3, P0, P2, P4⟩. Không cần cấp đủ Max cho mọi tiến trình vì chỉ cần lần lượt từng tiến trình có thể chạy xong và trả tài nguyên.

## p6-16 | BT4 · Xử lý yêu cầu Banker
> Từ trạng thái BT3, xét độc lập: a) P1 xin (1,0,2); b) P4 xin (3,3,0); c) P0 xin (0,4,0); d) P1 xin (2,0,0); e) P1 xin (1,2,2). Phân loại; với a, b, e lập trạng thái giả định và kiểm tra. Xét b nối tiếp sau a.

Quy trình: (1) Request ≤ Need? (không → lỗi vượt khai báo); (2) Request ≤ Available? (không → chờ); (3) cấp thử, kiểm tra an toàn (an toàn → cấp; không → khôi phục, chờ).

| Yêu cầu | ≤ Need? | ≤ Available (3,3,2)? | Kiểm tra an toàn | Kết luận |
|---|---|---|---|---|
| a) P1 (1,0,2) | ≤ (1,2,2) ✔ | ✔ | Avail (2,3,0), Need P1 (0,2,0): P1 → (5,3,2), P3 → (7,4,3), P0 → (7,5,3), P2 → (10,5,5), P4 → (10,5,7) **safe** | **Được cấp** |
| b) P4 (3,3,0) | ≤ (4,3,1) ✔ | ✔ | Avail (0,0,2), Need P4 (1,0,1): không tiến trình nào có Need ≤ (0,0,2) **unsafe** | **Chờ vì unsafe** |
| c) P0 (0,4,0) | ≤ (7,4,3) ✔ | 4 > 3 ✘ | | **Chờ vì thiếu Available** |
| d) P1 (2,0,0) | 2 > 1 ✘ | | | **Lỗi: vượt khai báo** |
| e) P1 (1,2,2) | ✔ | ✔ | Avail (2,1,0), Need P1 = 0: P1 → (5,3,2), P3 → (7,4,3), P0 → (7,5,3), P2 → (10,5,5), P4 → (10,5,7) **safe** | **Được cấp** |

**b nối tiếp sau a:** sau khi cấp a, Available = (2,3,0). P4 xin (3,3,0): 3 > 2 → **chờ vì thiếu Available** (chưa cần kiểm tra an toàn).

## p6-17 | BT5 · Phát hiện deadlock nhiều instance
> Tổng (7,2,6), Available = (0,0,0). Allocation/Request: P0 (0,1,0)/(0,0,0); P1 (2,0,0)/(2,0,2); P2 (3,0,3)/(0,0,0); P3 (2,1,1)/(1,0,0); P4 (0,0,2)/(0,0,2). Chạy phát hiện theo thứ tự P0, P2, P3, P1, P4.

Khởi tạo: Work = (0,0,0); Finish[i] = false với mọi i (không tiến trình nào có Allocation = 0).

| Chọn | Request ≤ Work | Work sau |
|---|---|---|
| P0 | (0,0,0) ≤ (0,0,0) | (0,1,0) |
| P2 | (0,0,0) ≤ (0,1,0) | (3,1,3) |
| P3 | (1,0,0) ≤ (3,1,3) | (5,2,4) |
| P1 | (2,0,2) ≤ (5,2,4) | (7,2,4) |
| P4 | (0,0,2) ≤ (7,2,4) | (7,2,6) |

Mọi Finish = true → **không có deadlock**. Available = 0 nhưng P0, P2 **không chờ gì** (Request = 0) nên sẽ chạy xong và trả tài nguyên, kéo theo các tiến trình còn lại – Available = 0 không đồng nghĩa deadlock.

## p6-18 | BT6 · Yêu cầu mới và phục hồi
> Như BT5 nhưng Request[P2] = (0,0,1). Xác định tập deadlock. Giả sử P0 đã hoàn tất và trả tài nguyên: khảo sát chấm dứt P1 hoặc P2. Nêu một lựa chọn thu hồi tài nguyên cho P2 tiếp tục.

P0 (Request 0) → Work = (0,1,0). Xét P1 (2,0,2), P2 (0,0,1), P3 (1,0,0), P4 (0,0,2): **không ai** thỏa Request ≤ (0,1,0) → dừng. **Deadlock: P1, P2, P3, P4.**

Sau khi P0 trả: Available = (0,1,0).
- **Chấm dứt P1** (trả (2,0,0)) → Available = (2,1,0): P3 (1,0,0) ✔ → (4,2,1); P2 (0,0,1) ✔ → (7,2,4); P4 (0,0,2) ✔ → (7,2,6). **Phá được deadlock.**
- **Chấm dứt P2** (trả (3,0,3)) → Available = (3,1,3): P1 (2,0,2) ✔ → (5,1,3); P3 ✔ → (7,2,4); P4 ✔ → (7,2,6). **Phá được deadlock.**
→ Kết thúc riêng P1 hoặc riêng P2 đều đủ (P1 giữ ít tài nguyên hơn, chi phí có thể thấp hơn).

**Thu hồi tài nguyên:** P2 chỉ thiếu 1 đơn vị C. Thu hồi 1 instance C từ **P4** (P4 giữ (0,0,2)), rollback P4 về điểm trước khi nhận C → cấp cho P2 → P2 chạy xong trả (3,0,4) → Available đủ cho P3, P1, rồi P4 xin lại C.

## p6-19 | BT7 · Banker bốn loại tài nguyên
> Available = (1,5,2,0). Allocation/Max: P0 (0,0,1,2)/(0,0,1,2); P1 (1,0,0,0)/(1,7,5,0); P2 (1,3,5,4)/(2,3,5,6); P3 (0,6,3,2)/(0,6,5,2); P4 (0,0,1,4)/(0,6,5,6). Tính Need, chuỗi an toàn; xét P1 xin (0,4,2,0).

**Need:** P0 (0,0,0,0); P1 (0,7,5,0); P2 (1,0,0,2); P3 (0,0,2,0); P4 (0,6,4,2).

| Chọn | Need ≤ Work | Work sau |
|---|---|---|
| | | (1,5,2,0) |
| P0 | (0,0,0,0) ✔ | (1,5,3,2) |
| P2 | (1,0,0,2) ✔ | (2,8,8,6) |
| P1 | (0,7,5,0) ✔ | (3,8,8,6) |
| P3 | (0,0,2,0) ✔ | (3,14,11,8) |
| P4 | (0,6,4,2) ✔ | (3,14,12,12) |

→ **An toàn**, chuỗi ⟨P0, P2, P1, P3, P4⟩.

**P1 xin (0,4,2,0):** ≤ Need (0,7,5,0) ✔; ≤ Available (1,5,2,0) ✔. Cấp thử: Available = (1,1,0,0), Allocation P1 = (1,4,2,0), Need P1 = (0,3,3,0).
Kiểm tra: P0 → (1,1,1,2); P2 (1,0,0,2) → (2,4,6,6); P1 (0,3,3,0) → (3,8,8,6); P3 → (3,14,11,8); P4 → (3,14,12,12). **An toàn → cấp.**

## p6-20 | BT8 · So sánh hai trạng thái Available
> Allocation/Max: P0 (3,0,1,4)/(5,1,1,7); P1 (2,2,1,0)/(3,2,1,1); P2 (3,1,2,1)/(3,3,2,1); P3 (0,5,1,0)/(4,6,1,2); P4 (4,2,1,2)/(6,3,2,5). Xét a) Available = (0,3,0,1); b) Available = (1,0,0,2).

**Need:** P0 (2,1,0,3); P1 (1,0,0,1); P2 (0,2,0,0); P3 (4,1,0,2); P4 (2,1,1,3).

**a) Available = (0,3,0,1)**

| Chọn | Need ≤ Work | Work sau |
|---|---|---|
| | | (0,3,0,1) |
| P2 | (0,2,0,0) ✔ | (3,4,2,2) |
| P1 | (1,0,0,1) ✔ | (5,6,3,2) |
| P3 | (4,1,0,2) ✔ | (5,11,4,2) |

Dừng tại Work = **(5,11,4,2)**: P0 cần D = 3 > 2, P4 cần D = 3 > 2 → **không an toàn (unsafe)**; P0, P4 chưa thỏa.

**b) Available = (1,0,0,2)**

| Chọn | Need ≤ Work | Work sau |
|---|---|---|
| | | (1,0,0,2) |
| P1 | (1,0,0,1) ✔ | (3,2,1,2) |
| P2 | (0,2,0,0) ✔ | (6,3,3,3) |
| P0 | (2,1,0,3) ✔ | (9,3,4,7) |
| P3 | (4,1,0,2) ✔ | (9,8,5,7) |
| P4 | (2,1,1,3) ✔ | (13,10,6,9) |

→ **An toàn**, chuỗi ⟨P1, P2, P0, P3, P4⟩.
