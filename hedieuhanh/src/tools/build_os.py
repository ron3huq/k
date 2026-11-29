import os, re, sys, json, html, glob
sys.path.insert(0, os.path.dirname(__file__))
import markdown
from sched import simulate
from mem import replace

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CONTENT = os.path.join(ROOT, 'content')
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'out.html')
esc = html.escape

COLORS = ['#2563eb', '#d97706', '#059669', '#db2777', '#7c3aed', '#0891b2', '#65a30d', '#dc2626']
def color_of(name):
    m = re.match(r'P(\d+)', name)
    if m: return COLORS[(int(m.group(1)) - 1) % len(COLORS)]
    return {'A': COLORS[0], 'B': COLORS[1]}.get(name, COLORS[4])

# ---------- Gantt ----------
def gantt_html(segs):
    total = segs[-1][2] - segs[0][1]
    t0 = segs[0][1]
    cells = []
    for n, s, e in segs:
        w = 100 * (e - s) / total
        if n == 'idle':
            cls, style, label = 'g-idle', '', 'rỗi'
        elif n == 'CS':
            cls, style, label = 'g-cs', '', 'CS'
        else:
            cls, style, label = 'g-p', f'background:{color_of(n.split("/")[0])}', n
        cells.append(f'<div class="g-seg {cls}" style="flex:{e - s} 0 0;{style}" title="{esc(n)}: {s}–{e}"><span>{esc(label)}</span></div>')
    ticks = []
    for n, s, e in segs:
        ticks.append(f'<span class="g-tick" style="left:{100 * (s - t0) / total:.4f}%">{s}</span>')
    ticks.append(f'<span class="g-tick g-last" style="left:100%">{segs[-1][2]}</span>')
    return f'<div class="gantt-wrap"><div class="gantt">{"".join(cells)}</div><div class="g-ticks">{"".join(ticks)}</div></div>'

def fmt(x):
    s = f'{x:.2f}'.rstrip('0').rstrip('.')
    return s.replace('.', ',')

def sched_block(text):
    opts = {}
    for line in text.strip().splitlines():
        k, v = line.split(':', 1); opts[k.strip()] = v.strip()
    procs = []
    for p in opts['procs'].split(';'):
        parts = p.split()
        procs.append(dict(name=parts[0], at=int(parts[1]), bt=int(parts[2]), pr=int(parts[3]) if len(parts) > 3 else 0))
    algo = opts['algo']
    res = simulate(procs, algo, q=int(opts['q']) if 'q' in opts else None,
                   prio_low_is_high=opts.get('high', 'small') != 'big', cs=int(opts.get('cs', 0)))
    segs, first, finish = res[0], res[1], res[2]
    has_pr = algo in ('PRIO', 'PPRIO')
    rows = []
    sw = sr = sf = 0
    for p in procs:
        n = p['name']; F = finish[n] - p['at']; W = F - p['bt']; R = first[n] - p['at']
        sw += W; sr += R; sf += F
        rows.append(f'<tr><td><b style="color:{color_of(n)}">{n}</b></td><td>{p["at"]}</td><td>{p["bt"]}</td>'
                    + (f'<td>{p["pr"]}</td>' if has_pr else '')
                    + f'<td>{first[n]}</td><td>{finish[n]}</td><td>{R}</td><td>{F}</td><td>{W}</td></tr>')
    k = len(procs)
    head = '<tr><th>TT</th><th>Đến r</th><th>Burst E</th>' + ('<th>Ưu tiên</th>' if has_pr else '') + \
           '<th>Chạy lần đầu t₀</th><th>Kết thúc f</th><th>R = t₀ − r</th><th>F = f − r</th><th>W = F − E</th></tr>'
    span = 6 if has_pr else 5
    avg = (f'<tr class="avg"><td colspan="{span}">Trung bình</td><td>{sr}/{k} = <b>{fmt(sr / k)}</b></td>'
           f'<td>{sf}/{k} = <b>{fmt(sf / k)}</b></td><td>{sw}/{k} = <b>{fmt(sw / k)}</b></td></tr>')
    names = {'FCFS': 'FCFS', 'SJF': 'SJF không phân phối lại', 'SRTF': 'SRTF (SJF có phân phối lại)',
             'PRIO': 'Ưu tiên không phân phối lại', 'PPRIO': 'Ưu tiên có phân phối lại', 'RR': 'Round Robin'}
    cap = names[algo] + (f', q = {opts["q"]}' if 'q' in opts else '') + (f', chuyển ngữ cảnh {opts["cs"]} ms' if 'cs' in opts else '')
    return (f'<figure class="sched"><figcaption>Giản đồ Gantt – {cap}</figcaption>{gantt_html(segs)}'
            f'<div class="tbl"><table class="num">{head}{"".join(rows)}{avg}</table></div></figure>')

def gantt_block(text):
    segs = []
    for p in text.strip().split(';'):
        n, s, e = p.split(); segs.append((n, int(s), int(e)))
    return f'<figure class="sched"><figcaption>Giản đồ</figcaption>{gantt_html(segs)}</figure>'

def pages_block(text):
    opts = {}
    for line in text.strip().splitlines():
        k, v = line.split(':', 1); opts[k.strip()] = v.strip()
    refs = [int(x) for x in opts['refs'].split()]
    nf = int(opts['frames']); algo = opts['algo']
    rows, faults = replace(refs, nf, algo)
    head = '<tr><th>Tham chiếu</th>' + ''.join(f'<th>{r}</th>' for r in refs) + '</tr>'
    body = ''
    for f in range(nf):
        tds = ''
        for i, row in enumerate(rows):
            v = row[1][f]
            cell = '' if v is None else str(v)
            if algo == 'CLOCK' and v is not None and row[4][f]: cell += '<sup>*</sup>'
            if algo == 'CLOCK' and row[5] == f: cell = '▸' + cell
            changed = row[2] == 'L' and (i == 0 or rows[i - 1][1][f] != v)
            tds += f'<td class="{"new" if changed else ""}">{cell}</td>'
        body += f'<tr><th>Khung {f}</th>{tds}</tr>'
    lt = ''.join(f'<td class="{"lf" if r[2] == "L" else "hit"}">{r[2]}</td>' for r in rows)
    vic = ''.join(f'<td>{"" if r[3] is None else r[3]}</td>' for r in rows)
    body += f'<tr class="lt"><th>Lỗi/Trúng</th>{lt}</tr><tr><th>Thay ra</th>{vic}</tr>'
    n = len(refs)
    return (f'<figure class="pages"><figcaption>{algo} · {nf} khung · <b>{faults} lỗi trang</b> / {n} tham chiếu = {fmt(100 * faults / n)}%</figcaption>'
            f'<div class="tbl"><table class="num pg">{head}{body}</table></div></figure>')

STATES_SVG = '''<figure class="states"><svg viewBox="0 0 640 230" role="img" aria-label="Sơ đồ 5 trạng thái tiến trình">
<defs><marker id="ar" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" class="ar"/></marker></defs>
<g class="st"><rect x="10" y="20" width="100" height="40" rx="20"/><text x="60" y="45">new</text></g>
<g class="st"><rect x="190" y="20" width="100" height="40" rx="20"/><text x="240" y="45">ready</text></g>
<g class="st"><rect x="370" y="20" width="100" height="40" rx="20"/><text x="420" y="45">running</text></g>
<g class="st"><rect x="530" y="20" width="100" height="40" rx="20"/><text x="580" y="45">terminated</text></g>
<g class="st"><rect x="280" y="160" width="100" height="40" rx="20"/><text x="330" y="185">waiting</text></g>
<g class="ed">
<line x1="110" y1="40" x2="188" y2="40" marker-end="url(#ar)"/><text x="149" y="32">admitted</text>
<path d="M290,32 C320,5 340,5 368,32" fill="none" marker-end="url(#ar)"/><text x="330" y="12">dispatch</text>
<path d="M370,50 C340,75 320,75 292,50" fill="none" marker-end="url(#ar)"/><text x="330" y="86">ngắt / hết lượng tử</text>
<line x1="470" y1="40" x2="528" y2="40" marker-end="url(#ar)"/><text x="499" y="32">exit</text>
<line x1="420" y1="60" x2="360" y2="158" marker-end="url(#ar)"/><text x="430" y="120">chờ I/O, sự kiện</text>
<line x1="300" y1="158" x2="240" y2="62" marker-end="url(#ar)"/><text x="200" y="120">I/O xong</text>
</g></svg></figure>'''

# ---------- mini LaTeX for the few display formulas ----------
def latex_lite(t):
    t = t.replace('{,}', ',')
    def frac(s):
        while True:
            i = s.find('\\frac')
            if i < 0: return s
            def grab(j):
                assert s[j] == '{'; d = 0
                for k in range(j, len(s)):
                    if s[k] == '{': d += 1
                    elif s[k] == '}':
                        d -= 1
                        if d == 0: return s[j + 1:k], k + 1
            a, j = grab(i + 5); b, j2 = grab(j)
            s = s[:i] + f'<span class="frac"><span>{frac(a)}</span><span>{frac(b)}</span></span>' + s[j2:]
    t = re.sub(r'\\text\{([^}]*)\}', r'\1', t)
    t = frac(t)
    rep = {'\\times': '×', '\\approx': '≈', '\\le': '≤', '\\Leftrightarrow': '⇔', '\\sum': 'Σ', '\\%': '%'}
    for k, v in rep.items(): t = t.replace(k, v)
    t = re.sub(r'([A-Za-z])_\{?([a-z0-9])\}?', r'\1<sub>\2</sub>', t)
    t = t.replace('\\ ', ' ')
    return f'<div class="formula">{t}</div>'

# ---------- parse ----------
def render_body(md):
    blocks = {}
    def stash(h):
        k = f'XBLOCK{len(blocks)}X'; blocks[k] = h; return f'\n\n{k}\n\n'
    md = re.sub(r'```sched\n(.*?)```', lambda m: stash(sched_block(m.group(1))), md, flags=re.S)
    md = re.sub(r'```gantt\n(.*?)```', lambda m: stash(gantt_block(m.group(1))), md, flags=re.S)
    md = re.sub(r'```pages\n(.*?)```', lambda m: stash(pages_block(m.group(1))), md, flags=re.S)
    md = re.sub(r':::states\n:::', lambda m: stash(STATES_SVG), md)
    md = re.sub(r'\$\$(.+?)\$\$', lambda m: stash(latex_lite(m.group(1))), md)
    h = markdown.markdown(md, extensions=['tables', 'fenced_code', 'sane_lists'])
    for k, v in blocks.items():
        h = h.replace(f'<p>{k}</p>', v).replace(k, v)
    h = re.sub(r'<table>', '<div class="tbl"><table>', h).replace('</table>', '</table></div>')
    h = h.replace('<div class="tbl"><div class="tbl">', '<div class="tbl">').replace('</table></div></div>', '</table></div>')
    return h

parts = []
for f in sorted(glob.glob(os.path.join(CONTENT, 'p*.md'))):
    raw = open(f, encoding='utf8').read()
    head, *qs = re.split(r'^## ', raw, flags=re.M)
    pid, ptitle = [x.strip() for x in head.strip().lstrip('# ').split('|', 1)]
    items = []
    for q in qs:
        first, rest = q.split('\n', 1)
        qid, title = [x.strip() for x in first.split('|', 1)]
        m = re.match(r'\s*((?:>.*\n?)+)', rest)
        de = ''
        if m:
            de = ' '.join(l.lstrip('>').strip() for l in m.group(1).splitlines())
            rest = rest[m.end():]
        y = ''
        ym = re.search(r':::y\n(.*?)\n:::', rest, flags=re.S)
        if ym:
            y = render_body(ym.group(1)); rest = rest[:ym.start()] + rest[ym.end():]
        items.append(dict(id=qid, title=title, de=render_body(de) if de else '', y=y, body=render_body(rest)))
    parts.append(dict(id=pid, title=ptitle, items=items))

tpl = open(os.path.join(os.path.dirname(__file__), 'os_template.html'), encoding='utf8').read()
out = tpl.replace('/*DATA*/', 'const PARTS = ' + json.dumps(parts, ensure_ascii=False).replace('</', '<\\/') + ';')
open(OUT, 'w', encoding='utf8').write(out)
print('parts', [(p['id'], len(p['items'])) for p in parts], 'size', len(out) // 1024, 'KB')
