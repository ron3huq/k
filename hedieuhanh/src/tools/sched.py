"""CPU scheduling simulator following the bank's tie-break conventions.
Ties: earlier arrival first, then lower index. Preemptive: running process kept on tie.
RR: arrivals at the same instant a quantum expires are queued before the expiring process.
"""
import json, sys

def simulate(procs, algo, q=None, prio_low_is_high=True, cs=0):
    # procs: list of dict(name, at, bt, pr)
    n = len(procs)
    rem = {p['name']: p['bt'] for p in procs}
    first = {}
    finish = {}
    t = 0
    segs = []  # (name, start, end)
    order = {p['name']: i for i, p in enumerate(procs)}
    P = {p['name']: p for p in procs}

    def prio(name):
        v = P[name]['pr']
        return v if prio_low_is_high else -v

    def key(name):
        a = P[name]['at']
        if algo in ('SJF', 'SRTF'): return (rem[name], a, order[name])
        if algo in ('PRIO', 'PPRIO'): return (prio(name), a, order[name])
        return (a, order[name])

    def add(name, s, e):
        if segs and segs[-1][0] == name and segs[-1][2] == s: segs[-1] = (name, segs[-1][1], e)
        else: segs.append((name, s, e))

    if algo == 'RR':
        arrived = set(); queue = []
        def admit(upto):
            for p in sorted(procs, key=lambda p: (p['at'], order[p['name']])):
                if p['name'] not in arrived and p['at'] <= upto:
                    arrived.add(p['name']); queue.append(p['name'])
        admit(t)
        last = None
        qtrace = []
        while len(finish) < n:
            if not queue:
                nxt = min(p['at'] for p in procs if p['name'] not in arrived)
                add('idle', t, nxt); t = nxt; admit(t); continue
            name = queue.pop(0)
            if cs and last is not None and last != name:
                add('CS', t, t + cs); t += cs; admit(t)
            first.setdefault(name, t)
            run = min(q, rem[name])
            add(name, t, t + run); t += run; rem[name] -= run
            admit(t)
            if rem[name] == 0: finish[name] = t
            else: queue.append(name)
            qtrace.append((t, list(queue)))
            last = name
        return segs, first, finish, qtrace

    preemptive = algo in ('SRTF', 'PPRIO')
    cur = None
    while len(finish) < n:
        ready = [p['name'] for p in procs if p['at'] <= t and p['name'] not in finish]
        if not ready:
            nxt = min(p['at'] for p in procs if p['name'] not in finish)
            add('idle', t, nxt); t = nxt; continue
        if cur is not None and cur in ready and preemptive:
            best = min(ready, key=key)
            # keep running on tie
            kc = key(cur)[0]; kb = key(best)[0]
            pick = cur if kc <= kb else best
        elif cur is not None and cur not in finish and not preemptive:
            pick = cur
        else:
            pick = min(ready, key=key)
        cur = pick
        first.setdefault(pick, t)
        if preemptive:
            future = [p['at'] for p in procs if p['at'] > t]
            step = min([rem[pick]] + [a - t for a in future])
        else:
            step = rem[pick]
        add(pick, t, t + step); t += step; rem[pick] -= step
        if rem[pick] == 0: finish[pick] = t; cur = None
    return segs, first, finish, None

def report(procs, segs, first, finish, title):
    print('##', title)
    print('Gantt:', ' | '.join(f'{n} {s}-{e}' for n, s, e in segs))
    tw = tr = tt = 0
    for p in procs:
        n = p['name']; ta = finish[n] - p['at']; w = ta - p['bt']; r = first[n] - p['at']
        tw += w; tr += r; tt += ta
        print(f"  {n}: start1={first[n]} end={finish[n]} TAT={ta} W={w} R={r}")
    k = len(procs)
    print(f"  avg W={tw}/{k}={tw/k:.2f}  avg R={tr}/{k}={tr/k:.2f}  avg TAT={tt}/{k}={tt/k:.2f}")

def P(rows, pr=False):
    out = []
    for r in rows:
        d = dict(name=r[0], at=r[1], bt=r[2], pr=r[3] if pr else 0)
        out.append(d)
    return out

if __name__ == '__main__':
    # Bank Bai 1
    b1 = P([('P1',0,6,3),('P2',0,3,1),('P3',0,1,2),('P4',0,4,2)], True)
    for a in ['FCFS','SJF','PRIO']:
        report(b1, *simulate(b1, a)[:3], 'B1 '+a)
    s = simulate(b1, 'RR', q=2); report(b1, *s[:3], 'B1 RR q=2')
    # Bai 2
    b2 = P([('P1',1,9,3),('P2',3,5,2),('P3',4,2,1),('P4',7,3,2),('P5',9,1,1)], True)
    for a in ['SJF','SRTF','PRIO','PPRIO']:
        report(b2, *simulate(b2, a)[:3], 'B2 '+a)
    # Bai 3
    b3 = P([('P1',0,5),('P2',2,4),('P3',3,2)])
    for qq in (2,4):
        s = simulate(b3,'RR',q=qq); report(b3,*s[:3],f'B3 RR q={qq}'); print('  queue trace', s[3])
    s = simulate(b3,'RR',q=2,cs=1); report(b3,*s[:3],'B3 RR q=2 cs=1')
    # Chapter 4 exercises
    c = {
     'C4B1': (P([('P1',0,6),('P2',1,4),('P3',2,8),('P4',3,3),('P5',5,2)]), ['FCFS','SJF'], True, None),
     'C4B2': (P([('P1',0,7),('P2',2,4),('P3',4,1),('P4',5,4),('P5',7,2)]), ['SRTF'], True, None),
     'C4B3': (P([('P1',0,5,3),('P2',1,3,1),('P3',2,3,4),('P4',3,1,2),('P5',4,5,5)],True), ['PRIO'], True, None),
     'C4B4': (P([('P1',0,8,4),('P2',1,4,2),('P3',2,9,3),('P4',3,5,1),('P5',6,2,5)],True), ['PPRIO'], True, None),
     'C4B5': (P([('P1',0,10),('P2',1,5),('P3',3,7),('P4',6,3),('P5',8,4)]), ['RR'], True, 3),
     'C4B6': (P([('P1',0,5),('P2',2,3),('P3',4,1),('P4',5,7),('P5',6,4),('P6',8,2)]), ['FCFS','SJF'], True, None),
     'C4B7': (P([('P1',0,8),('P2',1,4),('P3',2,2),('P4',3,1),('P5',4,3),('P6',5,6)]), ['SRTF'], True, None),
     'C4B8': (P([('P1',0,6,2),('P2',1,4,4),('P3',2,2,1),('P4',3,8,5),('P5',5,3,3),('P6',7,5,2)],True), ['PRIO'], False, None),
     'C4B9': (P([('P1',0,9,3),('P2',2,5,1),('P3',4,2,4),('P4',5,4,2),('P5',7,6,5),('P6',9,3,1)],True), ['PPRIO'], True, None),
     'C4B10': (P([('P1',0,8),('P2',1,5),('P3',3,10),('P4',6,2),('P5',9,6),('P6',11,4)]), ['RR'], True, 4),
    }
    for k,(pp,algs,low,qq) in c.items():
        for a in algs:
            s = simulate(pp,a,q=qq,prio_low_is_high=low); report(pp,*s[:3],k+' '+a)
