# p3 | Phần 2B · Bài tập điều độ CPU, đồng bộ & lập trình

## p3-0 | Quy ước & cách trình bày bài Gantt
> Quy ước chung của ngân hàng: một CPU, đơn vị ms, bỏ qua chuyển ngữ cảnh (trừ Bài 3). Hòa tiêu chí → ưu tiên tiến trình đến trước, rồi theo thứ tự P1, P2… Thuật toán có phân phối lại: tiến trình đang chạy hòa với tiến trình mới đến thì giữ tiến trình đang chạy. RR: tiến trình mới đến đúng lúc hết lượng tử được xếp hàng **trước** tiến trình vừa hết lượt. Số ưu tiên nhỏ hơn = ưu tiên cao hơn.

**Công thức (theo slide chương 4):** với r = thời điểm đến, t₀ = thời điểm được chạy lần đầu, f = thời điểm kết thúc, E = CPU burst:

- Thời gian đáp ứng: **R = t₀ − r**
- Thời gian hoàn thành: **F = f − r**
- Thời gian chờ: **W = F − E**

**Khung trình bày một bài Gantt (đủ điểm):**
1. Ghi lại giả thiết/quy ước hòa.
2. Lập luận các thời điểm ra quyết định (ai đến, ai trong hàng đợi, vì sao chọn).
3. Vẽ giản đồ Gantt, ghi rõ mốc thời gian dưới mỗi ô, kể cả khoảng CPU rỗi.
4. Lập bảng R, F, W cho từng tiến trình, tính trung bình.
5. Kết luận/nhận xét ngắn.

## p3-1 | Bài 1 · Các tiến trình cùng xuất hiện
> Bốn tiến trình đến lúc 0 theo thứ tự P1, P2, P3, P4: P1 (burst 6, ưu tiên 3), P2 (3, 1), P3 (1, 2), P4 (4, 2). a. Vẽ Gantt theo FCFS, SJF, ưu tiên không phân phối lại và RR q=2. b. Tính thời gian chờ từng tiến trình và trung bình. c. Với RR, tính thêm thời gian đáp ứng; chọn một tiến trình có thời gian đáp ứng khác thời gian chờ và giải thích.

**a, b. FCFS** – chạy theo thứ tự đến P1, P2, P3, P4.
```sched
algo: FCFS
procs: P1 0 6 3; P2 0 3 1; P3 0 1 2; P4 0 4 2
```

**SJF** – tất cả cùng đến lúc 0, chọn burst ngắn nhất: P3 (1) → P2 (3) → P4 (4) → P1 (6).
```sched
algo: SJF
procs: P1 0 6 3; P2 0 3 1; P3 0 1 2; P4 0 4 2
```

**Ưu tiên không phân phối lại** – P2 (ưu tiên 1) → P3, P4 cùng ưu tiên 2, cùng đến lúc 0 → theo thứ tự chỉ số: P3 rồi P4 → P1 (ưu tiên 3).
```sched
algo: PRIO
procs: P1 0 6 3; P2 0 3 1; P3 0 1 2; P4 0 4 2
```

**RR q = 2** – hàng đợi ban đầu P1, P2, P3, P4. Lúc 2: P1 hết lượt, xuống cuối (P2, P3, P4, P1); lúc 4: P2 còn 1 xuống cuối; lúc 5: P3 xong; lúc 7: P4 còn 2; …
```sched
algo: RR
q: 2
procs: P1 0 6 3; P2 0 3 1; P3 0 1 2; P4 0 4 2
```

**So sánh thời gian chờ trung bình:** SJF 3,25 < ưu tiên 3,75 < FCFS 6,25 < RR 6,75. SJF nhỏ nhất (SJF tối ưu thời gian chờ trung bình); RR lớn nhất nhưng có thời gian đáp ứng trung bình tốt nhất (2,75).

**c. Đáp ứng khác thời gian chờ (RR):** xét **P1**: R = 0 (được chạy ngay lúc 0) nhưng W = 8. P1 chạy 0–2, sau đó phải chờ trong hàng đợi 2–7 (5 ms), chạy 7–9, lại chờ 9–12 (3 ms), chạy 12–14. Thời gian chờ là **tổng** các khoảng nằm trong hàng đợi sẵn sàng (5 + 3 = 8), còn thời gian đáp ứng chỉ đo đến lần **đầu tiên** được CPU. Với FCFS/SJF/ưu tiên không phân phối lại, mỗi tiến trình chạy một mạch nên R = W.

## p3-2 | Bài 2 · Tiến trình đến khi CPU đang bận
> P1 (đến 1, burst 9, ưu tiên 3), P2 (3, 5, 2), P3 (4, 2, 1), P4 (7, 3, 2), P5 (9, 1, 1). a. Gantt SJF không phân phối lại và SRTF (thể hiện cả CPU rỗi). b. Ưu tiên không phân phối lại và có phân phối lại. c. Tính thời gian chờ, đáp ứng, hoàn thành trung bình; chọn một thời điểm SJF và SRTF quyết định khác nhau, ghi rõ thời gian còn lại của tiến trình đang chạy.

**SJF không phân phối lại:** 0–1 CPU rỗi. Lúc 1 chỉ có P1 → P1 chạy hết đến 10. Lúc 10 hàng đợi có P2(5), P3(2), P4(3), P5(1) → P5, P3, P4, P2.
```sched
algo: SJF
procs: P1 1 9 3; P2 3 5 2; P3 4 2 1; P4 7 3 2; P5 9 1 1
```

**SRTF:** lúc 3 P2 (5) đến, P1 còn 7 → P2 giành CPU; lúc 4 P3 (2) đến, P2 còn 4 → P3 chạy; lúc 6 P2 (còn 4) chạy; lúc 7 P4 (3) đến, P2 còn 3 → **hòa, giữ P2**; lúc 9 P5 (1) đến, P2 còn 1 → hòa, giữ P2; lúc 10: P5 (1), P4 (3), P1 (7).
```sched
algo: SRTF
procs: P1 1 9 3; P2 3 5 2; P3 4 2 1; P4 7 3 2; P5 9 1 1
```

**Ưu tiên không phân phối lại:** P1 chạy 1–10; lúc 10: P3 (1), P5 (1) cùng ưu tiên 1 → P3 đến trước; rồi P5; P2 và P4 cùng ưu tiên 2 → P2 đến trước.
```sched
algo: PRIO
procs: P1 1 9 3; P2 3 5 2; P3 4 2 1; P4 7 3 2; P5 9 1 1
```

**Ưu tiên có phân phối lại:** lúc 3 P2 (2) giành CPU của P1 (3); lúc 4 P3 (1) giành của P2; lúc 7 P4 (2) bằng P2 → giữ P2; lúc 9 P5 (1) giành của P2 (còn 1).
```sched
algo: PPRIO
procs: P1 1 9 3; P2 3 5 2; P3 4 2 1; P4 7 3 2; P5 9 1 1
```

**c. Thời điểm SJF và SRTF quyết định khác nhau:** **t = 3**, P2 (burst 5) đến khi P1 đang chạy với **thời gian còn lại 9 − 2 = 7**. SJF không phân phối lại → P1 tiếp tục chạy đến 10. SRTF so sánh 5 < 7 → **thu hồi CPU** của P1 và cấp cho P2.

**Nhận xét:** SRTF và ưu tiên có phân phối lại cho thời gian chờ trung bình nhỏ nhất (3,6), nhưng tiến trình dài P1 phải chờ 11 ms.

## p3-3 | Bài 3 · Round Robin và chi phí chuyển ngữ cảnh
> P1 (đến 0, burst 5), P2 (2, 4), P3 (3, 2). a. Bỏ qua chuyển ngữ cảnh, vẽ Gantt cho q=2 và q=4; với q=2 ghi thứ tự hàng đợi ngay sau thời điểm 2. b. So sánh thời gian đáp ứng trung bình và số lần CPU chuyển giữa hai tiến trình khác nhau. c. Làm lại q=2 khi mỗi lần chuyển giữa hai tiến trình khác nhau mất 1 ms (lần cấp đầu và sau khi tiến trình cuối kết thúc không tính); tiến trình đến trong lúc chuyển ngữ cảnh nối vào cuối hàng. Tính tỉ lệ thời gian CPU chạy mã tiến trình.

**a. q = 2**
```sched
algo: RR
q: 2
procs: P1 0 5; P2 2 4; P3 3 2
```
Ngay sau thời điểm 2: P2 vừa đến **được xếp trước** P1 vừa hết lượt → hàng đợi **[P2, P1]**. Lúc 3 P3 đến → [P1, P3] (P2 đang chạy). Lúc 4 → [P1, P3, P2].

**q = 4**
```sched
algo: RR
q: 4
procs: P1 0 5; P2 2 4; P3 3 2
```

**b. So sánh**

| | q = 2 | q = 4 |
|---|---|---|
| Đáp ứng trung bình | (0 + 0 + 3)/3 = **1,00** | (0 + 2 + 5)/3 = **2,33** |
| Số lần chuyển giữa hai tiến trình khác nhau | P1→P2→P1→P3→P2→P1: **5 lần** | P1→P2→P3→P1: **3 lần** |

q nhỏ → đáp ứng tốt hơn nhưng chuyển ngữ cảnh nhiều hơn.

**c. q = 2, chuyển ngữ cảnh 1 ms** (ô CS trên giản đồ)
```sched
algo: RR
q: 2
cs: 1
procs: P1 0 5; P2 2 4; P3 3 2
```
Có 5 lần chuyển ngữ cảnh = 5 ms. Tổng thời gian từ 0 đến 16 = 16 ms, trong đó CPU chạy mã tiến trình 5 + 4 + 2 = 11 ms.
$$\text{Tỉ lệ} = \frac{11}{16} = 68{,}75\%$$

## p3-4 | Bài 4 · HRRN và dự đoán CPU burst
> a. P1..P4 có (đến, burst) = (0,4), (1,6), (3,3), (4,2). HRRN không phân phối lại; tại mỗi lần CPU rảnh lập bảng H = (W + B)/B; vẽ Gantt. Có lần nào HRRN chọn tiến trình dài hơn dù tiến trình ngắn hơn đang chờ? b. τ₀ = 8, t₀ = 4, t₁ = 10, t₂ = 6, α = 0,5; tính ba dự đoán tiếp theo theo τₙ₊₁ = α·tₙ + (1 − α)·τₙ. Tăng α thì dự đoán nhạy hơn hay kém hơn?

**a.** Lúc 0 chỉ có P1 → P1 chạy 0–4.

*Lúc 4 (CPU rảnh):*

| Tiến trình | W | B | H = (W+B)/B |
|---|---|---|---|
| P2 | 4 − 1 = 3 | 6 | 9/6 = **1,50** |
| P3 | 4 − 3 = 1 | 3 | 4/3 = 1,33 |
| P4 | 4 − 4 = 0 | 2 | 2/2 = 1,00 |

→ chọn **P2**, chạy 4–10.

*Lúc 10:*

| Tiến trình | W | B | H |
|---|---|---|---|
| P3 | 7 | 3 | 10/3 = 3,33 |
| P4 | 6 | 2 | 8/2 = **4,00** |

→ chọn **P4** (10–12), cuối cùng P3 (12–15).
```gantt
P1 0 4; P2 4 10; P4 10 12; P3 12 15
```

**Có.** Tại thời điểm 4, HRRN chọn **P2 (burst 6)** dù P3 (3) và P4 (2) ngắn hơn đang chờ, vì P2 đã chờ lâu hơn nên tỉ số phản hồi lớn hơn. Đây chính là cơ chế giúp HRRN tránh đói tiến trình dài.

**b. Dự đoán burst (trung bình mũ)**
- τ₁ = 0,5·4 + 0,5·8 = **6**
- τ₂ = 0,5·10 + 0,5·6 = **8**
- τ₃ = 0,5·6 + 0,5·8 = **7**

Tăng α → trọng số của burst vừa đo lớn hơn → dự đoán **nhạy hơn** với burst gần nhất (α = 1: chỉ dùng burst vừa đo; α = 0: không bao giờ cập nhật).

## p3-5 | Bài 5 · Multilevel Queue và Multilevel Feedback Queue
> P1 (đến 0, burst 8, lô), P2 (1, 3, tương tác), P3 (2, 5, lô), P4 (4, 2, tương tác). a. MLQ: tương tác ở Q0 (RR q=2), lô ở Q1 (FCFS); Q0 ưu tiên tuyệt đối và ngắt Q1; tiến trình Q1 bị ngắt giữ đầu hàng. Vẽ Gantt, tính thời gian chờ P1, P4. b. MLFQ: mọi tiến trình mới vào Q0 (RR q=2), Q1 (RR q=4), Q2 (FCFS); dùng hết lượng tử chưa xong thì xuống cuối hàng thấp hơn; hàng cao ngắt hàng thấp; bị ngắt thì giữ đầu hàng và lượng tử còn lại. c. So sánh thời điểm P2 được CPU lần đầu.

**a. Multilevel Queue**
- 0–1: chỉ P1 (Q1) → P1 chạy.
- 1: P2 (Q0) đến → **ngắt P1** (P1 còn 7, giữ đầu Q1). P2 chạy 1–3 (hết lượng tử, còn 1, quay lại Q0).
- 3–4: Q0 chỉ có P2 → chạy nốt, xong lúc 4.
- 4: P4 (Q0) đến → chạy 4–6, xong.
- 6: Q0 rỗng → Q1: P1 (còn 7) chạy 6–13, rồi P3 chạy 13–18.
```gantt
P1 0 1; P2 1 4; P4 4 6; P1 6 13; P3 13 18
```
- Thời gian chờ P1 = (13 − 0) − 8 = **5**; P4 = (6 − 4) − 2 = **0**.

**b. Multilevel Feedback Queue**
- 0–2: P1 ở Q0 dùng hết q = 2 (còn 6) → xuống Q1. (P2 đến lúc 1 cùng hàng Q0 nên không ngắt được.)
- 2–4: Q0 có P2, P3 (P3 đến lúc 2) → P2 chạy 2–4 (còn 1) → xuống Q1.
- 4–6: Q0: P3, P4 (P4 đến lúc 4) → P3 chạy 4–6 (còn 3) → Q1.
- 6–8: P4 chạy 6–8, **xong** (vừa đủ 2).
- 8–12: Q0 rỗng, Q1 = [P1, P2, P3] → P1 chạy q = 4 (còn 2) → xuống Q2.
- 12–13: P2 (còn 1) xong. 13–16: P3 (còn 3) xong.
- 16–18: Q2: P1 chạy nốt 2, xong.
```gantt
P1/Q0 0 2; P2/Q0 2 4; P3/Q0 4 6; P4/Q0 6 8; P1/Q1 8 12; P2/Q1 12 13; P3/Q1 13 16; P1/Q2 16 18
```

**c. P2 được CPU lần đầu:** MLQ lúc **1**; MLFQ lúc **2**.
- Trong MLQ, P2 thuộc hàng tương tác Q0 còn P1 thuộc hàng lô Q1; Q0 có ưu tiên tuyệt đối nên P2 **ngắt ngay** P1.
- Trong MLFQ, khi P2 đến lúc 1, P1 **vẫn đang ở Q0** (mọi tiến trình mới đều vào Q0) – hai tiến trình cùng mức, điều độ RR trong cùng hàng không ngắt nhau, nên P2 phải chờ P1 dùng hết lượng tử (lúc 2).

## p3-6 | Bài 6 · Định thời thời gian thực RM, EDF, TBS
> A: C = 2, T = 5; B: C = 4, T = 7; cùng phát sinh lúc 0, hạn chót = đầu chu kỳ kế tiếp, cho phép phân phối lại. a. Tính U. b. Vẽ lịch [0,14) theo RM và EDF, đánh dấu hạn chót, kiểm tra lượt trễ. c. TBS với Uₐ = 0,25, yêu cầu đến r = 8, C = 2: tính hạn chót d = r + C/Uₐ; dùng trong EDF thế nào?

**a.**
$$U = \frac{2}{5} + \frac{4}{7} = 0{,}4 + 0{,}571 = 0{,}971$$
U ≤ 1 → EDF chắc chắn lập lịch được. Cận Liu–Layland của RM với 2 tác vụ: 2(√2 − 1) ≈ 0,828 < 0,971 → RM **không được bảo đảm**.

Hạn chót: A ở 5, 10, 15; B ở 7, 14.

**b. Rate Monotonic** (chu kỳ ngắn hơn → ưu tiên cao hơn: A > B)
- 0–2: A₁ (xong, hạn 5 ✔). 2–5: B₁ chạy 3 đơn vị.
- 5: A₂ phát sinh, ưu tiên cao → ngắt B₁. 5–7: A₂ (xong, hạn 10 ✔).
- 7: **B₁ mới chạy được 3/4 → trễ hạn chót 7 ✘**. (Giả sử phần còn lại vẫn chạy tiếp) 7–8: B₁ xong; B₂ phát sinh lúc 7.
- 8–10: B₂. 10: A₃ ngắt B₂ → 10–12: A₃ (✔ hạn 15). 12–14: B₂ chạy đủ 4, xong đúng hạn 14 ✔.
```gantt
A 0 2; B 2 5; A 5 7; B 7 8; B 8 10; A 10 12; B 12 14
```
→ RM **có lượt trễ**: B₁ (hạn 7).

**Earliest Deadline First** (hạn chót gần nhất chạy trước)
- 0: A₁ (hạn 5) < B₁ (7) → A₁ 0–2. 2–5: B₁.
- 5: A₂ phát sinh, hạn 10 > hạn B₁ = 7 → **B₁ tiếp tục** 5–6, xong (✔ 7).
- 6–8: A₂ (hạn 10; lúc 7 B₂ phát sinh hạn 14 > 10 nên A₂ tiếp tục) xong ✔.
- 8–10: B₂. 10: A₃ hạn 15 > 14 → B₂ tiếp tục 10–12, xong ✔. 12–14: A₃ ✔.
```gantt
A 0 2; B 2 6; A 6 8; B 8 12; A 12 14
```
→ EDF **không có lượt nào trễ**.

**c. Total Bandwidth Server**
$$d = r + \frac{C}{U_a} = 8 + \frac{2}{0{,}25} = 16$$
Yêu cầu phi chu kỳ được gán hạn chót tuyệt đối 16 rồi **đưa vào hàng đợi EDF như một tác vụ bình thường**: tại mỗi thời điểm, EDF so hạn chót 16 với hạn chót của các lượt A, B đang chờ và chạy công việc có hạn chót sớm nhất. Nhờ giới hạn băng thông Uₐ, tổng U của hệ vẫn được kiểm soát.

## p3-7 | Bài 7 · Mức ưu tiên luồng Windows
> A: HIGH_PRIORITY_CLASS, NORMAL; B: BELOW_NORMAL_PRIORITY_CLASS, HIGHEST; C: NORMAL_PRIORITY_CLASS, ABOVE_NORMAL. a. Tra mức ưu tiên cơ sở; cả ba cùng sẵn sàng thì luồng nào chạy trước? b. A đang chờ I/O, B và C sẵn sàng thì ai chạy? Khi A trở lại sẵn sàng, quyết định thay đổi thế nào?

**Bảng ưu tiên Windows (slide T06):**

| Mức tương đối \ Lớp | REALTIME | HIGH | ABOVE_NORMAL | NORMAL | BELOW_NORMAL | IDLE |
|---|---|---|---|---|---|---|
| TIME_CRITICAL | 31 | 15 | 15 | 15 | 15 | 15 |
| HIGHEST | 26 | 15 | 12 | 10 | **8** | 6 |
| ABOVE_NORMAL | 25 | 14 | 11 | **9** | 7 | 5 |
| NORMAL | 24 | **13** | 10 | 8 | 6 | 4 |
| BELOW_NORMAL | 23 | 12 | 9 | 7 | 5 | 3 |
| LOWEST | 22 | 11 | 8 | 6 | 4 | 2 |
| IDLE | 16 | 1 | 1 | 1 | 1 | 1 |

**a.** A = **13**, B = **8**, C = **9**. Windows luôn chạy luồng sẵn sàng có ưu tiên cao nhất → **A** được chọn trước (rồi C, rồi B).

**b.** A chờ I/O → trong hàng sẵn sàng có B (8) và C (9) → **C chạy**. Khi A hoàn tất I/O và trở lại sẵn sàng với ưu tiên 13 > 9, do Windows điều độ **có phân phối lại**, A **giành CPU ngay** từ C; C quay về hàng đợi mức 9. (Trên thực tế Windows còn tăng tạm thời ưu tiên của A sau I/O, càng củng cố quyết định này.)

## p3-8 | Bài 8 · Sắp xếp mảng một luồng và nhiều luồng
> Mảng 67, 33, 21, 84, 49, 50, 75, 65, 78, 81, 89, 97, 15, 38. a. Bản một luồng sắp hai nửa rồi trộn. b. Bản nhiều luồng: T1 sắp 7 phần tử trái, T2 sắp 7 phần tử phải, T3 trộn; T3 chỉ bắt đầu khi T1 và T2 xong. c. Vì sao T1, T2 ghi đồng thời được; tình huống sai nếu T3 chỉ chờ T1; điều kiện so sánh công bằng.

**a, b. Mã C++ (C++11, chạy được trên Windows/Dev-C++ với -std=c++11)**
```cpp
#include <iostream>
#include <thread>
#include <vector>
#include <algorithm>
using namespace std;

vector<int> a = {67,33,21,84,49,50,75,65,78,81,89,97,15,38};
vector<int> kq(a.size());
const int MID = 7;

void sapXep(int l, int r) { sort(a.begin() + l, a.begin() + r); }   // sắp [l, r)

void tron() {
    int i = 0, j = MID, k = 0;
    while (i < MID && j < (int)a.size()) kq[k++] = (a[i] <= a[j]) ? a[i++] : a[j++];
    while (i < MID) kq[k++] = a[i++];
    while (j < (int)a.size()) kq[k++] = a[j++];
}

int main() {
    // (a) Phiên bản một luồng
    // sapXep(0, MID); sapXep(MID, a.size()); tron();

    // (b) Phiên bản nhiều luồng
    thread t1(sapXep, 0, MID);
    thread t2(sapXep, MID, (int)a.size());
    thread t3([&] {
        t1.join();          // T3 chỉ trộn khi T1 ...
        t2.join();          // ... và T2 đều đã hoàn thành
        tron();
    });
    t3.join();
    for (int x : kq) cout << x << ' ';
    // 15 21 33 38 49 50 65 67 75 78 81 84 89 97
}
```
(Có thể thay `join` bằng hai semaphore/sự kiện: T1, T2 `signal` khi xong; T3 `wait` hai lần. Trong Java dùng `t1.join(); t2.join();` bên trong T3.)

Kết quả: nửa trái sau sắp: 21 33 49 50 67 75 84; nửa phải: 15 38 65 78 81 89 97; sau trộn: **15 21 33 38 49 50 65 67 75 78 81 84 89 97**.

**c.**
- **T1, T2 ghi đồng thời được** vì hai luồng thao tác trên **hai vùng chỉ số rời nhau** [0,7) và [7,14) – không có phần tử nào được cả hai luồng đọc/ghi → không có race condition, không cần khóa.
- **Nếu T3 chỉ chờ T1:** T1 xong sớm, T2 còn đang sắp nửa phải → T3 trộn với nửa phải **chưa được sắp xong** (hoặc đang bị T2 sửa dở) → kết quả sai, ví dụ trộn 21 33 49 50 67 75 84 với 78 81 89 97 15 38 65 (chưa sắp) → mảng không tăng dần.
- **So sánh công bằng khi đo thời gian:** cùng dữ liệu đầu vào (cùng mảng, cùng kích thước, cùng phân bố), cùng thuật toán sắp xếp, cùng máy/số lõi/tải hệ thống, cùng cấu hình biên dịch (tối ưu hóa), chỉ đo phần sắp xếp (không tính in ra, nhập liệu), lặp nhiều lần lấy trung bình; mảng phải đủ lớn để chi phí tạo luồng không lấn át.

## p3-9 | Bài 9 · Race condition và thuật toán Peterson
> a. count = 5; P0 thực hiện count++, P1 thực hiện count--, mỗi thao tác 3 bước (đọc vào thanh ghi riêng, tính, ghi lại). Lập hai lịch xen kẽ cho hai kết quả khác nhau, ghi thanh ghi và count. b. Peterson với flag[0] = flag[1] = false; cả hai cùng muốn vào; P1 ghi turn sau cùng thì ai vào trước? Truy vết đến khi tiến trình còn lại cũng vào. c. Nếu một tiến trình không muốn vào, tiến trình kia có phải đợi không? Đối chiếu với giải pháp chỉ dùng turn.

**a. Hai lịch xen kẽ**

*Lịch 1 – kết quả 4:*

| Bước | Thao tác | r0 | r1 | count |
|---|---|---|---|---|
| 1 | P0: r0 = count | 5 | | 5 |
| 2 | P0: r0 = r0 + 1 | 6 | | 5 |
| 3 | P1: r1 = count | 6 | 5 | 5 |
| 4 | P1: r1 = r1 − 1 | 6 | 4 | 5 |
| 5 | P0: count = r0 | 6 | 4 | **6** |
| 6 | P1: count = r1 | 6 | 4 | **4** |

*Lịch 2 – kết quả 6:* giống bước 1–4, nhưng P1 ghi trước: bước 5 `count = r1` → 4; bước 6 `count = r0` → **6**.

(Lịch tuần tự P0 xong rồi P1 cho kết quả đúng 5.) Kết quả phụ thuộc thứ tự xen kẽ → race condition.

**b. Peterson**
```
// Pi, j = 1 - i
flag[i] = true;
turn = j;                          // nhường lượt cho người kia
while (flag[j] && turn == j) ;     // chờ
    vùng tới hạn
flag[i] = false;
```
Truy vết (P1 ghi turn sau cùng):

| Bước | Sự kiện | flag[0] | flag[1] | turn | Kết quả |
|---|---|---|---|---|---|
| 1 | P0: flag[0] = true | T | F | – | |
| 2 | P1: flag[1] = true | T | T | – | |
| 3 | P0: turn = 1 | T | T | 1 | |
| 4 | P1: turn = 0 (ghi sau cùng) | T | T | **0** | |
| 5 | P0 kiểm tra flag[1] && turn == 1 → false | | | 0 | **P0 vào CS** |
| 6 | P1 kiểm tra flag[0] && turn == 0 → true | | | 0 | P1 chờ |
| 7 | P0 ra: flag[0] = false | F | T | 0 | |
| 8 | P1 kiểm tra lại flag[0] = false → thoát vòng chờ | | | | **P1 vào CS** |

→ **P0 vào trước** (tiến trình ghi turn sau cùng là người nhường, nên phải chờ).

**c.** **Không.** Nếu Pj không muốn vào thì flag[j] = false → điều kiện chờ của Pi sai ngay → Pi vào luôn, dù turn đang bằng j. Ngược lại, giải pháp **chỉ dùng turn** buộc luân phiên nghiêm ngặt: nếu turn = j mà Pj không muốn vào, Pi vẫn phải đợi Pj vào và trả lượt → vi phạm **tiến triển**. Peterson dùng `flag` để biết ai *muốn* vào và `turn` để phân xử khi *cả hai cùng muốn* → thỏa cả loại trừ tương hỗ, tiến triển, chờ có giới hạn.

## p3-10 | Bài 10 · Tính nguyên tử và hàng đợi semaphore
> a. Semaphore nhị phân giá trị 1, nếu tách kiểm tra S > 0 và giảm S thành hai bước có thể bị ngắt, lập lịch để cả hai tiến trình cùng vào CS. b. S = 2, hàng đợi FIFO; wait giảm S trước, chặn nếu âm; signal tăng S trước, đánh thức nếu không dương. Chuỗi: P1 wait → P2 wait → P3 wait → P4 wait → P2 signal → P1 signal. Ghi S, danh sách bị chặn, tiến trình được đánh thức; giải thích vì sao signal đầu vẫn đánh thức dù S còn âm.

**a. Lịch gây lỗi** (wait cài sai: `while (S <= 0); /* có thể bị ngắt ở đây */ S--;`)

| Bước | Sự kiện | S |
|---|---|---|
| 1 | P1 kiểm tra S > 0 → đúng | 1 |
| 2 | *Ngắt*, chuyển sang P2 | 1 |
| 3 | P2 kiểm tra S > 0 → đúng | 1 |
| 4 | P2: S-- ; **P2 vào CS** | 0 |
| 5 | Chuyển lại P1, P1 đã qua bước kiểm tra: S-- ; **P1 vào CS** | −1 |

→ Cả hai cùng ở trong vùng tới hạn: vi phạm loại trừ tương hỗ. Vì vậy `wait` và `signal` phải là thao tác **nguyên tử**.

**b. Semaphore có hàng đợi**

| Thao tác | S sau thao tác | Bị chặn (FIFO) | Được đánh thức |
|---|---|---|---|
| Ban đầu | 2 | – | |
| P1: wait | 1 | – | (P1 đi qua) |
| P2: wait | 0 | – | (P2 đi qua) |
| P3: wait | −1 | P3 | |
| P4: wait | −2 | P3, P4 | |
| P2: signal | −1 | P4 | **P3** |
| P1: signal | 0 | – | **P4** |

**Giải thích:** trong cài đặt này, giá trị âm của S cho biết **số tiến trình đang bị chặn** (|S|). Khi P2 signal, S tăng từ −2 lên −1 ≤ 0 nghĩa là trước đó còn người chờ → phải đánh thức một người (P3) và **trao quyền trực tiếp** cho P3. S = −1 sau đó chỉ nói rằng **vẫn còn 1 tiến trình chờ** (P4), không có nghĩa là không có tài nguyên để trao.

## p3-11 | Bài 11 · Producer–Consumer bộ đệm 4 ô, đang có 2 sản phẩm
> a. Xác định giá trị khởi tạo empty, full, mutex; viết mã giả. b. Bộ đệm đầy; Producer làm wait(mutex) rồi wait(empty), Consumer làm wait(full) rồi wait(mutex): lập lịch dẫn tới deadlock, ghi rõ ai giữ gì chờ gì. c. Sửa thứ tự và giải thích.

**a.** Bộ đệm 4 ô, đang có 2 sản phẩm: **empty = 2** (số ô trống), **full = 2** (số ô có hàng), **mutex = 1**.
```
Producer:                         Consumer:
while (true) {                    while (true) {
    item = sản_xuất();                wait(full);      // chờ có hàng
    wait(empty);   // chờ ô trống     wait(mutex);
    wait(mutex);                      item = buffer[out];
    buffer[in] = item;                out = (out + 1) % 4;
    in = (in + 1) % 4;                signal(mutex);
    signal(mutex);                    signal(empty);   // thêm 1 ô trống
    signal(full);  // thêm 1 hàng     tiêu_thụ(item);
}                                 }
```

**b. Lịch gây deadlock** (bộ đệm đầy: empty = 0, full = 4, mutex = 1; Producer đổi thứ tự):

| Bước | Sự kiện | empty | full | mutex |
|---|---|---|---|---|
| 1 | Producer: wait(mutex) → **giữ mutex** | 0 | 4 | 0 |
| 2 | Producer: wait(empty) → empty = −1 → **bị chặn** | −1 | 4 | 0 |
| 3 | Consumer: wait(full) → qua | −1 | 3 | 0 |
| 4 | Consumer: wait(mutex) → mutex = −1 → **bị chặn** | −1 | 3 | −1 |

Tại điểm bế tắc: **Producer giữ mutex, chờ empty**; **Consumer giữ một quyền full, chờ mutex**. Chỉ Consumer mới có thể tăng empty, nhưng Consumer lại cần mutex mà Producer đang giữ → chờ vòng tròn → deadlock.

**c. Sửa:** Producer phải `wait(empty)` **trước** rồi mới `wait(mutex)` (như mã ở câu a). Khi bộ đệm đầy, Producer bị chặn ở `wait(empty)` mà **không giữ mutex**; Consumer vẫn lấy được mutex, lấy một sản phẩm, `signal(empty)` để giải phóng một ô → đánh thức Producer. Quy tắc: **luôn chờ semaphore đếm (điều kiện) trước, khóa mutex sau**, không bao giờ giữ mutex trong khi chờ một điều kiện mà người khác cần mutex mới tạo ra được.

## p3-12 | Bài 12 · Readers–Writers và đói tài nguyên
> R1 đang đọc; sau đó W1 yêu cầu ghi, rồi R2 yêu cầu đọc trong lúc R1 vẫn đọc. a. Lập thứ tự theo ưu tiên người đọc và ưu tiên người ghi; R2 có đọc cùng R1 không, khi nào W1 ghi? b. Viết mã giả semaphore ưu tiên người đọc; giải thích Reader đầu khóa, Reader cuối mở. c. Chuỗi yêu cầu khiến W1 chờ vô hạn; có deadlock không?

**a.**

| | Ưu tiên người đọc | Ưu tiên người ghi |
|---|---|---|
| R2 có đọc cùng R1? | **Có** – nhóm đọc đang mở, R2 nhập ngay dù W1 đang chờ | **Không** – đã có Writer chờ nên R2 phải chờ sau W1 |
| Thứ tự | R1 (đang đọc) → R2 đọc cùng R1 → khi **cả R1 và R2** đọc xong → W1 ghi | R1 (đang đọc) → R1 xong → **W1 ghi** → W1 xong → R2 đọc |
| W1 bắt đầu ghi khi | Reader cuối cùng (R1, R2) rời nhóm | R1 đọc xong |

**b. Mã giả ưu tiên người đọc**
```
semaphore rw_mutex = 1, mutex = 1;  int read_count = 0;

Writer:                         Reader:
wait(rw_mutex);                 wait(mutex);
  ghi dữ liệu;                    read_count++;
signal(rw_mutex);                 if (read_count == 1) wait(rw_mutex);   // Reader đầu
                                signal(mutex);
                                  đọc dữ liệu;
                                wait(mutex);
                                  read_count--;
                                  if (read_count == 0) signal(rw_mutex); // Reader cuối
                                signal(mutex);
```
- `mutex` bảo vệ biến `read_count`; `rw_mutex` là quyền truy cập dữ liệu (một Writer **hoặc** cả nhóm Reader).
- **Reader đầu** khóa `rw_mutex` thay cho **cả nhóm**: chặn Writer, đồng thời nếu Writer đang ghi thì Reader đầu chờ ở đây (Reader sau chờ ở `mutex`). Các Reader sau thấy nhóm đã có quyền nên vào luôn – cho phép đọc đồng thời.
- **Reader cuối** mới được mở khóa vì chỉ khi không còn ai đọc thì Writer mới được ghi; nếu Reader bất kỳ mở khóa sẽ để Writer ghi trong lúc Reader khác còn đọc.

**c. Chuỗi gây W1 chờ vô hạn:** R1 đọc → W1 đến, chờ `rw_mutex` → R2 đến, đọc cùng → R1 xong (read_count = 1, chưa trả) → R3 đến, đọc → R2 xong → R4 đến … Nếu luôn có Reader mới đến trước khi Reader cuối rời nhóm, `read_count` không bao giờ về 0 → W1 **đói**.

**Không phải deadlock:** các Reader R1, R2, R3, … vẫn liên tục **hoàn thành** việc đọc và rời đi; hệ thống vẫn tiến triển, chỉ riêng W1 bị bỏ qua. Deadlock đòi hỏi mọi tiến trình trong nhóm đều không chạy được.

## p3-13 | Bài 13 · Năm triết gia — Test_and_Set và monitor
> a. Mỗi đũa một khóa TAS; mọi triết gia lấy đũa i trước. Viết mã giả, lịch khiến cả năm cùng chờ; vì sao lấy từng khóa nguyên tử mà vẫn deadlock? b. Lấy đũa số nhỏ hơn trước: vì sao hết vòng chờ? Có kết luận mọi người đều được ăn? c. Monitor THINKING/HUNGRY/EATING, self[i], pickup, putdown: khi đặt đũa cần kiểm tra ai? Trường hợp hai người không kề nhau cùng ăn.

**a.**
```
boolean lock[5] = {false};
void triet_gia(int i) {
    while (true) {
        suy_nghĩ();
        while (test_and_set(&lock[i])) ;          // lấy đũa i
        while (test_and_set(&lock[(i+1)%5])) ;    // lấy đũa i+1
        ăn();
        lock[(i+1)%5] = false; lock[i] = false;
    }
}
```
*Lịch gây bế tắc:* P0 lấy đũa 0 → bị ngắt; P1 lấy đũa 1; P2 lấy đũa 2; P3 lấy đũa 3; P4 lấy đũa 4. Sau đó P0 chờ đũa 1 (P1 giữ), P1 chờ đũa 2, …, P4 chờ đũa 0 (P0 giữ) → **vòng chờ**, cả năm quay vòng mãi.

*Vì sao nguyên tử vẫn deadlock:* TAS chỉ bảo đảm **từng đũa** không bị hai người cùng lấy (loại trừ tương hỗ). Nhưng việc lấy **hai đũa** không nguyên tử: mỗi người **giữ một đũa trong khi chờ đũa kia** (giữ và chờ), đũa không bị thu hồi, và hình thành **chờ vòng tròn** → đủ 4 điều kiện deadlock.

**b. Lấy đũa số nhỏ hơn trước:** P0..P3 lấy đũa i trước (i < i+1), riêng **P4 lấy đũa 0 trước đũa 4**. Mọi tiến trình xin tài nguyên theo **thứ tự tăng dần** của số đũa → không thể có chu trình (một chu trình phải có ít nhất một người giữ đũa lớn và chờ đũa nhỏ hơn, điều bị cấm). Ví dụ nếu P0..P3 lấy đũa 0..3, P4 chờ đũa 0 mà không giữ gì → đũa 4 rảnh → P3 ăn được.

Tuy nhiên **chưa kết luận được mọi triết gia đều được ăn sau hữu hạn lượt**: quy tắc chỉ loại deadlock, không quy định thứ tự phục vụ. Spinlock TAS không công bằng; một triết gia có thể luôn chậm chân khi hàng xóm liên tục lấy lại đũa → **đói** vẫn có thể xảy ra.

**c. Monitor**
```
monitor DiningPhilosophers {
    enum {THINKING, HUNGRY, EATING} state[5];
    condition self[5];

    void pickup(int i) {
        state[i] = HUNGRY;
        test(i);
        if (state[i] != EATING) self[i].wait();
    }
    void putdown(int i) {
        state[i] = THINKING;
        test((i + 4) % 5);     // hàng xóm trái
        test((i + 1) % 5);     // hàng xóm phải
    }
    void test(int i) {
        if (state[(i+4)%5] != EATING && state[i] == HUNGRY && state[(i+1)%5] != EATING) {
            state[i] = EATING;
            self[i].signal();
        }
    }
    initialization() { for (i = 0; i < 5; i++) state[i] = THINKING; }
}
```
- Khi triết gia i đặt đũa xuống, monitor kiểm tra lại **hai hàng xóm** (i+4)%5 và (i+1)%5 – chỉ họ dùng chung đũa với i nên chỉ họ có thể vừa đủ điều kiện ăn.
- *Hai người không kề nhau cùng ăn:* tất cả đang nghĩ; P0 gọi `pickup(0)` → hai hàng xóm P4, P1 không ăn → P0 ăn. P2 gọi `pickup(2)` → P1, P3 không ăn → P2 ăn. **P0 và P2 cùng ăn** (dùng đũa 0,1 và 2,3).

## p3-14 | Bài 14 · Truy vết monitor S1 trước S2
> P1 làm S1, P2 làm S2; S1 phải xong trước S2 dù P2 có thể đến trước. Monitor có done = false và biến điều kiện x; x.signal() đánh thức thì tiến trình được đánh thức chạy ngay, tiến trình phát tín hiệu vào urgent queue. a. Viết mã giả. b. Truy vết P2 vào trước. c. Truy vết P1 xong trước khi P2 đến.

**a.**
```
monitor ThuTu {
    boolean done;
    condition x;

    void F1() {            // P1 gọi
        S1;
        done = true;
        x.signal();
    }
    void F2() {            // P2 gọi
        if (!done) x.wait();
        S2;
    }
    initialization() { done = false; }
}
```

**b. P2 vào trước, P1 vào sau**

| Bước | Sự kiện | Đang chạy trong monitor | Chờ ở x | Urgent queue |
|---|---|---|---|---|
| 1 | P2 vào F2, thấy done = false | P2 | – | – |
| 2 | P2 gọi x.wait() → **nhả monitor** | (trống) | P2 | – |
| 3 | P1 vào F1 (monitor trống nên vào được), thực hiện **S1**, done = true | P1 | P2 | – |
| 4 | P1 gọi x.signal() → P2 được đánh thức chạy ngay, P1 sang urgent queue | P2 | – | P1 |
| 5 | P2 thực hiện **S2**, rời monitor | (trống) | – | P1 |
| 6 | P1 được ưu tiên quay lại monitor, kết thúc F1 | P1 → rời | – | – |

*Vì sao P1 vào được monitor sau khi P2 gọi x.wait():* thao tác `wait` trên biến điều kiện luôn **giải phóng quyền vào monitor** của tiến trình gọi. Nếu không, P2 sẽ vừa giữ monitor vừa chờ → P1 không bao giờ vào được để thực hiện S1 → bế tắc.

**c. P1 hoàn thành trước khi P2 đến**
- P1 vào F1, làm S1, done = true, x.signal() – **không có ai chờ x** nên tín hiệu không có tác dụng (bị mất), P1 rời monitor.
- P2 vào F2, kiểm tra `if (!done)` → done = true nên **không gọi x.wait()**, thực hiện S2 ngay.

*Chi tiết giúp đúng thứ tự:* biến trạng thái **done** (khởi tạo false trong phần khởi tạo monitor) **ghi nhớ** việc S1 đã xảy ra. Biến điều kiện không lưu tín hiệu, nên nếu bỏ done và gọi x.wait() vô điều kiện, P2 sẽ chờ mãi.
