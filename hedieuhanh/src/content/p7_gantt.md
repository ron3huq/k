# p7 | Phần 6 · Luyện Gantt chương 4 & bài fork()

## p7-1 | Bài 1 · FCFS và SJF không trưng dụng
> P1 (0, 6), P2 (1, 4), P3 (2, 8), P4 (3, 3), P5 (5, 2). Vẽ Gantt, tính R, W, F trung bình cho FCFS và SJF không trưng dụng.

**FCFS:** chạy theo thứ tự đến.
```sched
algo: FCFS
procs: P1 0 6; P2 1 4; P3 2 8; P4 3 3; P5 5 2
```
**SJF không trưng dụng:** lúc 0 chỉ có P1 → chạy hết 0–6. Lúc 6 có P2(4), P3(8), P4(3), P5(2) → P5, P4, P2, P3.
```sched
algo: SJF
procs: P1 0 6; P2 1 4; P3 2 8; P4 3 3; P5 5 2
```

## p7-2 | Bài 2 · SRTF
> P1 (0, 7), P2 (2, 4), P3 (4, 1), P4 (5, 4), P5 (7, 2). SJF có trưng dụng.

Lúc 2: P2 (4) < P1 còn 5 → P2. Lúc 4: P3 (1) < P2 còn 2 → P3. Lúc 5: P2 còn 2, P4 (4), P1 (5) → P2. Lúc 7: P5 (2) → chạy P5. Sau đó P4 (4), P1 (5).
```sched
algo: SRTF
procs: P1 0 7; P2 2 4; P3 4 1; P4 5 4; P5 7 2
```

## p7-3 | Bài 3 · Priority không trưng dụng (số nhỏ = ưu tiên cao)
> P1 (0, 5, 3), P2 (1, 3, 1), P3 (2, 3, 4), P4 (3, 1, 2), P5 (4, 5, 5).

P1 chạy 0–5 (lúc 0 chỉ có P1). Lúc 5: P2 (1), P4 (2), P3 (4), P5 (5).
```sched
algo: PRIO
procs: P1 0 5 3; P2 1 3 1; P3 2 3 4; P4 3 1 2; P5 4 5 5
```

## p7-4 | Bài 4 · Priority có trưng dụng
> P1 (0, 8, 4), P2 (1, 4, 2), P3 (2, 9, 3), P4 (3, 5, 1), P5 (6, 2, 5).

Lúc 1 P2 (2) giành CPU của P1 (4); lúc 3 P4 (1) giành của P2; P4 xong lúc 8 → P2 chạy nốt → P3 → P1 → P5.
```sched
algo: PPRIO
procs: P1 0 8 4; P2 1 4 2; P3 2 9 3; P4 3 5 1; P5 6 2 5
```

## p7-5 | Bài 5 · Round Robin q = 3
> P1 (0, 10), P2 (1, 5), P3 (3, 7), P4 (6, 3), P5 (8, 4).

Lưu ý quy ước: tiến trình đến đúng lúc hết lượng tử được xếp trước tiến trình vừa hết lượt (P3 đến lúc 3 đứng trước P1).
```sched
algo: RR
q: 3
procs: P1 0 10; P2 1 5; P3 3 7; P4 6 3; P5 8 4
```

## p7-6 | Bài 6 · FCFS và SJF (6 tiến trình)
> P1 (0, 5), P2 (2, 3), P3 (4, 1), P4 (5, 7), P5 (6, 4), P6 (8, 2).

```sched
algo: FCFS
procs: P1 0 5; P2 2 3; P3 4 1; P4 5 7; P5 6 4; P6 8 2
```
SJF: P1 0–5; lúc 5: P2(3), P3(1), P4(7) → P3; lúc 6: P2(3), P4, P5(4) → P2; lúc 9: P6(2) → P6; rồi P5, P4.
```sched
algo: SJF
procs: P1 0 5; P2 2 3; P3 4 1; P4 5 7; P5 6 4; P6 8 2
```

## p7-7 | Bài 7 · SRTF (6 tiến trình)
> P1 (0, 8), P2 (1, 4), P3 (2, 2), P4 (3, 1), P5 (4, 3), P6 (5, 6).

```sched
algo: SRTF
procs: P1 0 8; P2 1 4; P3 2 2; P4 3 1; P5 4 3; P6 5 6
```

## p7-8 | Bài 8 · Priority không trưng dụng (số **lớn** = ưu tiên cao)
> P1 (0, 6, 2), P2 (1, 4, 4), P3 (2, 2, 1), P4 (3, 8, 5), P5 (5, 3, 3), P6 (7, 5, 2). Quy ước ngược: 5 cao hơn 1.

P1 chạy 0–6. Lúc 6: P4 (5) cao nhất → 6–14; rồi P2 (4), P5 (3), P6 (2), P3 (1).
```sched
algo: PRIO
high: big
procs: P1 0 6 2; P2 1 4 4; P3 2 2 1; P4 3 8 5; P5 5 3 3; P6 7 5 2
```

## p7-9 | Bài 9 · Priority có trưng dụng (6 tiến trình)
> P1 (0, 9, 3), P2 (2, 5, 1), P3 (4, 2, 4), P4 (5, 4, 2), P5 (7, 6, 5), P6 (9, 3, 1).

Lúc 9 P6 (1) giành CPU của P4 (2); P2 đã xong lúc 7.
```sched
algo: PPRIO
procs: P1 0 9 3; P2 2 5 1; P3 4 2 4; P4 5 4 2; P5 7 6 5; P6 9 3 1
```

## p7-10 | Bài 10 · Round Robin q = 4 tổng hợp
> P1 (0, 8), P2 (1, 5), P3 (3, 10), P4 (6, 2), P5 (9, 6), P6 (11, 4).

```sched
algo: RR
q: 4
procs: P1 0 8; P2 1 5; P3 3 10; P4 6 2; P5 9 6; P6 11 4
```

## p7-11 | fork() – đếm tiến trình và số lần in
> Giả sử mọi fork() thành công: (1) printf("X"); (2) fork(); (3) fork(); (4) printf("Y"); Đếm số tiến trình sau mỗi fork và số lần in X, Y. Giải thích.

| Dòng | Lệnh | Số tiến trình sau dòng | Giải thích |
|---|---|---|---|
| 1 | printf("X") | 1 | Chỉ tiến trình gốc chạy → in **X một lần** |
| 2 | fork() | **2** | Mỗi tiến trình đang chạy (1) tạo thêm 1 con; cả cha và con tiếp tục từ lệnh sau fork |
| 3 | fork() | **4** | Cả 2 tiến trình đều thực hiện fork → mỗi cái nhân đôi |
| 4 | printf("Y") | 4 | 4 tiến trình cùng in → **Y bốn lần** |

Kết luận: **X: 1 lần, Y: 4 lần**, tổng 4 tiến trình. Quy luật: n lệnh fork liên tiếp tạo ra 2ⁿ tiến trình, vì fork() **sao chép** tiến trình gọi và **cả cha lẫn con** tiếp tục thực hiện các lệnh phía sau (fork trả về 0 ở con, PID con ở cha). Lệnh X nằm **trước** các fork nên không bị lặp (bỏ qua việc bộ đệm stdout bị nhân bản như đề cho).
