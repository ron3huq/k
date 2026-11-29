def replace(refs, nf, algo):
    frames = [None] * nf
    fifo = []           # FIFO order of frame indices
    last = {}           # LRU: page -> last use time
    bits = [0] * nf
    hand = 0
    rows = []
    faults = 0
    for t, pg in enumerate(refs):
        hit = pg in frames
        victim = None
        if hit:
            last[pg] = t
            if algo == 'CLOCK': bits[frames.index(pg)] = 1
        else:
            faults += 1
            if None in frames and algo != 'CLOCK':
                idx = frames.index(None)
            elif algo == 'FIFO':
                idx = fifo.pop(0)
            elif algo == 'LRU':
                idx = min(range(nf), key=lambda i: last[frames[i]])
            elif algo == 'OPT':
                def nxt(i):
                    p = frames[i]
                    try: return refs.index(p, t + 1)
                    except ValueError: return 10**9
                far = max(nxt(i) for i in range(nf))
                idx = min(i for i in range(nf) if nxt(i) == far)
            elif algo == 'CLOCK':
                while True:
                    if frames[hand] is None or bits[hand] == 0:
                        idx = hand; break
                    bits[hand] = 0; hand = (hand + 1) % nf
            if frames[idx] is not None: victim = frames[idx]
            frames[idx] = pg
            last[pg] = t
            if algo == 'FIFO': fifo.append(idx)
            if algo == 'CLOCK':
                bits[idx] = 1; hand = (idx + 1) % nf
        st = ''.join('' for _ in [])
        rows.append((pg, list(frames), 'T' if hit else 'L', victim, list(bits) if algo == 'CLOCK' else None, hand if algo == 'CLOCK' else None))
    return rows, faults

def show(refs, nf, algo):
    rows, f = replace(refs, nf, algo)
    print(f'--- {algo} {nf} frames: faults={f}/{len(refs)} = {f/len(refs):.2%}, replacements={sum(1 for r in rows if r[3] is not None)}')
    for r in rows:
        fr = ' '.join('-' if x is None else str(x) for x in r[1])
        extra = f' bits={r[4]} hand={r[5]}' if r[4] is not None else ''
        print(f'  ref {r[0]}: [{fr}] {r[2]}' + (f' out={r[3]}' if r[3] is not None else '') + extra)
    return f

def fit(holes, reqs, algo):
    holes = [list(h) for h in holes]  # [name, size]
    out = []
    pos = 0  # next-fit position: index of hole to start
    for rq in reqs:
        cand = [i for i, h in enumerate(holes) if h[1] >= rq]
        if algo == 'next':
            n = len(holes); idx = None
            for k in range(n):
                i = (pos + k) % n
                if holes[i][1] >= rq: idx = i; break
        elif not cand: idx = None
        elif algo == 'first': idx = cand[0]
        elif algo == 'best': idx = min(cand, key=lambda i: (holes[i][1], i))
        elif algo == 'worst': idx = max(cand, key=lambda i: (holes[i][1], -i))
        if idx is None:
            out.append((rq, 'chờ', None)); continue
        holes[idx][1] -= rq
        out.append((rq, holes[idx][0], holes[idx][1]))
        pos = idx  # remainder of chosen hole considered first
    return out, holes

def ws(refs, delta, ts):
    for t in ts:
        win = refs[max(0, t - delta):t]
        s = sorted(set(win))
        print(f'  t={t} window={win} WS={s} WSS={len(s)}')

if __name__ == '__main__':
    print('=== BANK Bai 6')
    r = [0,1,2,3,0,1,4,0,1,2,3,4]
    for a in ['FIFO','OPT','LRU','CLOCK']: show(r, 4, a)
    print('=== BANK Bai 5')
    H = [('V1',100),('V2',500),('V3',200),('V4',300),('V5',600)]
    for a in ['first','best','worst','next']:
        o, h = fit(H, [212,417,112,426], a); print(a, o, h, 'total free', sum(x[1] for x in h))
    print('=== C7 TL06')
    H = [('H1',600),('H2',500),('H3',200),('H4',300)]
    for a in ['first','best','worst','next']:
        o, h = fit(H, [212,417,112,426], a); print(a, o, h, 'total free', sum(x[1] for x in h))
    print('=== BANK Bai 8 WS')
    ws([1,2,3,2,4,1,2,5,2,4,5,3], 5, [5,8,12])
    print('=== C7p2 Bai 2')
    r = [7,0,1,2,0,3,0,4,2,3,0,3,2,1,2,0,1,7,0,1]
    for a in ['FIFO','OPT','LRU','CLOCK']: show(r, 3, a)
    print('=== C7p2 Bai 3')
    r = [1,2,3,4,2,1,5,6,2,1,2,3,7,6,3,2,1]
    for a in ['LRU','FIFO','OPT','CLOCK']: show(r, 4, a)
    print('=== C7p2 Bai 4 Belady')
    r = [1,2,3,4,1,2,5,1,2,3,4,5]
    for nf in (3,4):
        for a in ['FIFO','LRU','OPT']:
            rows, f = replace(r, nf, a); print(a, nf, f)
    print('=== C7p2 Bai 6 WS')
    r = [2,4,5,6,9,1,3,2,6,3,9,2,1,4]
    ws(r, 4, [6,10,14]); ws(r, 8, [10])
    print('=== Bank Bai 7 array')
    # page = row (64 bytes), 4 frames LRU
    seq1 = [i for i in range(64) for j in range(64)]
    seq2 = [j for i in range(64) for j in range(64)]
    print('doan1', replace(seq1, 4, 'LRU')[1], 'doan2', replace(seq2, 4, 'LRU')[1])
