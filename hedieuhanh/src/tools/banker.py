def sub(a, b): return [x - y for x, y in zip(a, b)]
def add(a, b): return [x + y for x, y in zip(a, b)]
def le(a, b): return all(x <= y for x, y in zip(a, b))

def safety(alloc, need, avail, order=None):
    n = len(alloc); work = list(avail); fin = [False] * n; seq = []; steps = []
    progress = True
    while progress:
        progress = False
        for i in (order or range(n)):
            if not fin[i] and le(need[i], work):
                w0 = work; work = add(work, alloc[i]); fin[i] = True; seq.append(i)
                steps.append((i, w0, work)); progress = True
                break
    return all(fin), seq, steps, work, [i for i in range(n) if not fin[i]]

def show(name, alloc, mx, avail):
    need = [sub(m, a) for m, a in zip(mx, alloc)]
    print('##', name, 'need', need)
    ok, seq, steps, work, left = safety(alloc, need, avail)
    for i, w0, w1 in steps: print(f'  P{i}: Need{need[i]} <= Work{w0} -> Work{w1}')
    print('  SAFE' if ok else f'  UNSAFE stuck Work={work} left={left}', ['P%d' % i for i in seq])
    return need

def request(name, alloc, mx, avail, p, req):
    need = [sub(m, a) for m, a in zip(mx, alloc)]
    print('##', name, f'P{p} req {req}')
    if not le(req, need[p]): print('  vượt Need'); return
    if not le(req, avail): print('  thiếu Available'); return
    al = [list(r) for r in alloc]; al[p] = add(al[p], req)
    nd = [list(r) for r in need]; nd[p] = sub(nd[p], req)
    av = sub(avail, req)
    print('  thử: Avail', av, 'Alloc', al[p], 'Need', nd[p])
    ok, seq, steps, work, left = safety(al, nd, av)
    for i, w0, w1 in steps: print(f'  P{i}: Need{nd[i]} <= Work{w0} -> Work{w1}')
    print('  cấp' if ok else f'  UNSAFE -> chờ; stuck Work={work} left={left}', ['P%d' % i for i in seq])

def detect(name, alloc, reqm, avail, order):
    print('##', name)
    work = list(avail); fin = [all(x == 0 for x in a) for a in alloc]
    changed = True
    while changed:
        changed = False
        for i in order:
            if not fin[i] and le(reqm[i], work):
                w0 = work; work = add(work, alloc[i]); fin[i] = True; changed = True
                print(f'  P{i}: Req{reqm[i]} <= {w0} -> {work}')
    print('  deadlock:', ['P%d' % i for i in range(len(alloc)) if not fin[i]])

A3 = [[0,1,0],[2,0,0],[3,0,2],[2,1,1],[0,0,2]]
M3 = [[7,5,3],[3,2,2],[9,0,2],[2,2,2],[4,3,3]]
show('BT3', A3, M3, [3,3,2])
for p, r in [(1,[1,0,2]),(4,[3,3,0]),(0,[0,4,0]),(1,[2,0,0]),(1,[1,2,2])]:
    request('BT4', A3, M3, [3,3,2], p, r)
A3b = [r[:] for r in A3]; A3b[1] = [3,0,2]
request('BT4 b after a', A3b, M3, [2,3,0], 4, [3,3,0])
D = [[0,1,0],[2,0,0],[3,0,3],[2,1,1],[0,0,2]]
detect('BT5', D, [[0,0,0],[2,0,2],[0,0,0],[1,0,0],[0,0,2]], [0,0,0], [0,2,3,1,4])
detect('BT6', D, [[0,0,0],[2,0,2],[0,0,1],[1,0,0],[0,0,2]], [0,0,0], [0,2,3,1,4])
# BT6 victims (P0 finished and released): avail (0,1,0)
detect('BT6 kill P1', [[0,0,0],[0,0,0],[3,0,3],[2,1,1],[0,0,2]], [[0,0,0],[0,0,0],[0,0,1],[1,0,0],[0,0,2]], [2,1,0], [2,3,4])
detect('BT6 kill P2', [[0,0,0],[2,0,0],[0,0,0],[2,1,1],[0,0,2]], [[0,0,0],[2,0,2],[0,0,0],[1,0,0],[0,0,2]], [3,1,3], [1,3,4])
A7 = [[0,0,1,2],[1,0,0,0],[1,3,5,4],[0,6,3,2],[0,0,1,4]]
M7 = [[0,0,1,2],[1,7,5,0],[2,3,5,6],[0,6,5,2],[0,6,5,6]]
show('BT7', A7, M7, [1,5,2,0])
request('BT7', A7, M7, [1,5,2,0], 1, [0,4,2,0])
A8 = [[3,0,1,4],[2,2,1,0],[3,1,2,1],[0,5,1,0],[4,2,1,2]]
M8 = [[5,1,1,7],[3,2,1,1],[3,3,2,1],[4,6,1,2],[6,3,2,5]]
show('BT8a', A8, M8, [0,3,0,1]); show('BT8b', A8, M8, [1,0,0,2])
