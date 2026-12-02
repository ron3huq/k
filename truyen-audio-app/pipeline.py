# -*- coding: utf-8 -*-
"""
pipeline.py - Truyen (van ban) -> video audio-story hoan chinh.
  giong doc (Edge TTS) -> phu de karaoke tieng Viet -> nen video (Pexels / thu muc cua ban)
  -> nhac nen tu ha am luong khi co giong -> render mp4 + mo ta + anh bia.

Dung nhu thu vien (app.py) hoac dong lenh:
    python pipeline.py stories/mau.txt --keywords "rain, forest" --hd
"""
import argparse, asyncio, json, math, os, random, re, shutil, subprocess, sys, time
import unicodedata, urllib.parse, urllib.request
from dataclasses import dataclass, field
from pathlib import Path

HERE = Path(__file__).resolve().parent
FPS = 30
VIDEO_EXT = {".mp4", ".mov", ".mkv", ".webm", ".m4v"}
IMAGE_EXT = {".jpg", ".jpeg", ".png", ".webp"}

VOICES = [
    ("vi-VN-HoaiMyNeural", "Hoài My (nữ, Việt)"),
    ("vi-VN-NamMinhNeural", "Nam Minh (nam, Việt)"),
    ("en-US-GuyNeural", "Guy (nam, Anh-Mỹ)"),
    ("en-US-JennyNeural", "Jenny (nữ, Anh-Mỹ)"),
    ("en-US-AriaNeural", "Aria (nữ, Anh-Mỹ)"),
]


@dataclass
class Config:
    title: str = ""
    voice: str = "vi-VN-HoaiMyNeural"
    rate: str = "-5%"
    pitch: str = "+0Hz"
    orientation: str = "landscape"      # landscape (16:9) | portrait (9:16)
    quality: str = "fast"               # fast (720p) | hd (1080p)
    keywords: list = field(default_factory=list)
    pexels_key: str = ""
    bg_dirs: list = field(default_factory=lambda: [str(HERE / "assets" / "backgrounds")])
    music_path: str = ""
    music_volume: float = 0.10
    sub_position: str = "bottom"        # bottom | middle
    bg_video: str = ""                  # VIDEO MAU CO SAN: lap lai suot video, giu nguyen bo cuc
    bg_audio_volume: float = 0.0        # am thanh goc cua video mau (0 = tat)
    subtitles: bool = False             # bat phu de + ten chuong tren man hinh
    karaoke: bool = True
    read_titles: bool = True            # doc to ten chuong truoc noi dung
    intro_text: str = ""                # cau chao dau video (vd: Chao mung cac ban den voi kenh...)
    outro_text: str = ""                # cau ket (vd: Hay like va dang ky kenh...)
    cover_image: str = ""               # 1 anh minh hoa lam nen ca video (kieu kenh truyen audio)
    waveform: bool = False              # song am nhay theo giong doc
    show_header: bool = False           # luon hien ten truyen + ten chuong o goc tren
    sub_font: str = "Arial"
    gap_sentence: float = 0.30
    gap_paragraph: float = 0.85
    chapter_lead: float = 1.6
    clip_len: float = 12.0
    out_root: str = str(HERE / "output")


# ---------------------------------------------------------------- tien ich
def sh(cmd, cwd=None):
    r = subprocess.run(cmd, capture_output=True, text=True, cwd=cwd)
    if r.returncode:
        raise RuntimeError("Loi lenh: " + " ".join(map(str, cmd[:4])) + "...\n" + r.stderr[-1800:])
    return r


def probe_dur(p):
    out = sh(["ffprobe", "-v", "error", "-show_entries", "format=duration",
              "-of", "default=nw=1:nk=1", str(p)]).stdout.strip()
    return float(out)


def slugify(s):
    s = s.replace("đ", "d").replace("Đ", "D")
    s = unicodedata.normalize("NFKD", s)
    s = "".join(c for c in s if not unicodedata.combining(c))
    s = re.sub(r"[^A-Za-z0-9]+", "_", s).strip("_")
    return (s or "truyen")[:40]


def fmt_ts(t):
    t = int(t)
    return (f"{t // 3600}:{t % 3600 // 60:02d}:{t % 60:02d}" if t >= 3600
            else f"{t // 60}:{t % 60:02d}")


def ass_time(t):
    t = max(0.0, t)
    return f"{int(t // 3600)}:{int(t % 3600 // 60):02d}:{t % 60:05.2f}"


def have_nvenc():
    try:
        r = subprocess.run(["ffmpeg", "-v", "error", "-f", "lavfi", "-i", "color=s=256x256:d=0.2",
                            "-frames:v", "1", "-c:v", "h264_nvenc", "-f", "null", "-"],
                           capture_output=True, timeout=20)
        return r.returncode == 0
    except Exception:
        return False


# ---------------------------------------------------------------- doc truyen
HEADING_RE = re.compile(r"^(chương|chuong|chapter|hồi|hoi|phần|phan|quyển|quyen|tập|tap)\s+"
                        r"([0-9]+|[ivxlcdm]+|một|hai|ba|bốn|năm|sáu|bảy|tám|chín|mười)\b", re.I)


def clean_line(line):
    """Tu sua van ban dan vao: bo ky tu la, khoang trang thua, dau cau lap."""
    line = unicodedata.normalize("NFC", line)
    line = line.replace("\u200b", "").replace("\ufeff", "").replace("\t", " ")
    line = re.sub(r"\.{3,}", "…", line)
    line = re.sub(r"([!?])\1+", r"\1", line)
    line = re.sub(r"\s+([,.;:!?…])", r"\1", line)
    line = re.sub(r"\s{2,}", " ", line)
    return line.strip()


def parse_story(text):
    """Dong '# Ten chuong | tu khoa 1, tu khoa 2' bat dau 1 chuong. Moi dong = 1 doan.
    Dong ngan dang 'Chuong 12: ...' / 'Chapter 3' cung tu nhan la ten chuong (khong can #)."""
    chapters, cur = [], None
    for raw in text.replace("\r", "").split("\n"):
        line = clean_line(raw)
        if re.fullmatch(r"[-=*_~#.•\s]{3,}", line):  # dong phan cach ***, ---
            continue
        m = re.match(r"^#+\s*(.*?)\s*(?:\|\s*(.+))?$", line)
        auto = not line.startswith("#") and len(line) <= 120 and HEADING_RE.match(line)
        if (m and line.startswith("#")) or auto:
            if auto:
                ttl, kws = line, ""
                if "|" in line: ttl, kws = [x.strip() for x in line.split("|", 1)]
            else:
                ttl, kws = m.group(1), m.group(2) or ""
            cur = {"title": ttl, "keywords": [k.strip() for k in kws.split(",") if k.strip()], "paras": []}
            chapters.append(cur)
        elif line:
            if cur is None:
                cur = {"title": "", "keywords": [], "paras": []}; chapters.append(cur)
            cur["paras"].append(line.strip())
    return [c for c in chapters if c["paras"]]


def split_sentences(p):
    """Chia cau, giu nguyen dau ngoac dong sau dau cham (vd: thế?" con cáo hỏi)."""
    p, parts, last = p.strip(), [], 0
    for m in re.finditer(r"[.!?…]+[\"”’')\]]*(?=\s)", p):
        parts.append(p[last:m.end()]); last = m.end()
    parts.append(p[last:])
    return [s.strip() for s in parts if s.strip()]


def make_chunks(chapters, limit=420, read_titles=False, intro="", outro=""):
    """Moi chunk = 1 lan goi TTS. Co danh dau:
       first      - chunk dau cua chuong (chen khoang lang truoc no)
       title_mark - thoi diem hien ten chuong tren man hinh
       title      - chunk chi doc ten chuong (khong dua vao phu de)"""
    chunks = []
    intro_s = split_sentences(clean_line(intro)) if intro.strip() else []
    for k, s in enumerate(intro_s):
        chunks.append({"text": s, "ci": 0, "first": k == 0, "para_end": k == len(intro_s) - 1})
    for ci, ch in enumerate(chapters):
        first = not (ci == 0 and intro_s)
        mark = True
        if read_titles and ch["title"]:
            t = ch["title"].rstrip()
            chunks.append({"text": t if t[-1] in ".!?…" else t + ".", "ci": ci, "first": first,
                           "para_end": True, "title": True, "title_mark": True})
            first = mark = False
        for para in ch["paras"]:
            cur, group = "", []
            for s in split_sentences(para):
                if cur and len(cur) + len(s) + 1 > limit:
                    group.append(cur); cur = s
                else:
                    cur = (cur + " " + s).strip()
            if cur: group.append(cur)
            for gi, g in enumerate(group):
                chunks.append({"text": g, "ci": ci, "first": first, "para_end": gi == len(group) - 1,
                               "title_mark": mark})
                first = mark = False
    outro_s = split_sentences(clean_line(outro)) if outro.strip() else []
    for k, s in enumerate(outro_s):
        chunks.append({"text": s, "ci": len(chapters) - 1, "first": False, "pre_gap": k == 0,
                       "para_end": k == len(outro_s) - 1})
    return chunks


# ---------------------------------------------------------------- giong doc
async def _tts_one(text, cfg, out_mp3, sem):
    import edge_tts
    async with sem:
        last = None
        for attempt in range(4):
            try:
                try:
                    comm = edge_tts.Communicate(text, cfg.voice, rate=cfg.rate, pitch=cfg.pitch,
                                                boundary="WordBoundary")
                except TypeError:
                    comm = edge_tts.Communicate(text, cfg.voice, rate=cfg.rate, pitch=cfg.pitch)
                audio, ev = bytearray(), []
                async for c in comm.stream():
                    if c["type"] == "audio": audio += c["data"]
                    elif c["type"] in ("WordBoundary", "SentenceBoundary"): ev.append(c)
                if not audio: raise RuntimeError("khong nhan duoc audio")
                Path(out_mp3).write_bytes(bytes(audio))
                return ev
            except Exception as e:
                last = e; await asyncio.sleep(1.5 * (attempt + 1))
        raise RuntimeError(f"Edge TTS loi sau 4 lan thu: {last}")


def _fake_tts(text, out_mp3):
    """Chi de kiem thu khi khong co mang."""
    sents = split_sentences(text) or [text]
    total = max(1.5, len(text) / 14)
    sh(["ffmpeg", "-y", "-loglevel", "error", "-f", "lavfi", "-i", f"sine=frequency=210:duration={total}",
        "-c:a", "libmp3lame", str(out_mp3)])
    if os.environ.get("FAKE_TTS") == "2": return []
    ev, t, tot = [], 0.0, sum(len(s) for s in sents)
    for s in sents:
        d = total * len(s) / tot
        ev.append({"type": "SentenceBoundary", "offset": int(t * 1e7), "duration": int(d * 1e7), "text": s}); t += d
    return ev


async def _tts_all(chunks, cfg, workdir, cb):
    sem = asyncio.Semaphore(4)
    done = [0]

    async def run(i, ch):
        mp3 = workdir / f"c{i:05d}.mp3"
        if os.environ.get("FAKE_TTS"): ev = _fake_tts(ch["text"], mp3)
        else: ev = await _tts_one(ch["text"], cfg, mp3, sem)
        done[0] += 1
        cb(0.05 + 0.50 * done[0] / len(chunks), f"Đọc đoạn {done[0]}/{len(chunks)}")
        return ev
    return await asyncio.gather(*[run(i, c) for i, c in enumerate(chunks)])


def tts_sample(text, voice, rate="-5%", pitch="+0Hz"):
    """Tra ve bytes mp3 de nghe thu."""
    import edge_tts
    async def go():
        audio = bytearray()
        async for c in edge_tts.Communicate(text, voice, rate=rate, pitch=pitch).stream():
            if c["type"] == "audio": audio += c["data"]
        return bytes(audio)
    return asyncio.run(go())


# ---------------------------------------------------------------- moc thoi gian tu
def _prop_words(text, t0, dur):
    toks = text.split()
    if not toks: return []
    wts = [len(t) + (3 if t[-1] in ",;:" else 0) + (7 if t[-1] in ".!?…" else 0) for t in toks]
    tot, out, t = sum(wts), [], t0
    for tok, w in zip(toks, wts):
        d = dur * w / tot
        out.append((tok, t, t + d)); t += d
    return out


def _norm(s):
    return re.sub(r"[\W_]+", "", unicodedata.normalize("NFC", s).lower())


def align_words(text, events, base):
    """Ghep moc thoi gian tung tu cua TTS vao dung tu goc trong truyen (giu dau cau, ngoac kep).
    Tra ve None neu khong khop duoc de dung cach uoc luong."""
    toks = text.split()
    ev = [(_norm(e["text"]), e["offset"] / 1e7, (e["offset"] + e["duration"]) / 1e7)
          for e in events if _norm(e.get("text", ""))]
    if not toks or not ev: return None
    out, j, matched = [], 0, 0
    for tok in toks:
        key = _norm(tok)
        if not key:                      # tu toan dau cau: "—", "..."
            out.append([tok, None, None]); continue
        start = end = None; acc = ""; k = j
        while k < len(ev) and len(acc) < len(key) and key.startswith(acc + ev[k][0]):
            acc += ev[k][0]
            start = ev[k][1] if start is None else start; end = ev[k][2]; k += 1
        if acc == key:
            j = k; matched += 1
        elif k < len(ev) and ev[k][0].startswith(key):   # TTS gop nhieu tu thanh 1
            start, end = ev[k][1], ev[k][2]; matched += 1
        else:
            start = end = None
        out.append([tok, start, end])
    if matched < 0.7 * sum(1 for t in toks if _norm(t)): return None
    # dien tu thieu moc bang noi suy giua 2 tu lan can
    known = [i for i, w in enumerate(out) if w[1] is not None]
    for i, w in enumerate(out):
        if w[1] is None:
            prv = max((k for k in known if k < i), default=None)
            nxt = min((k for k in known if k > i), default=None)
            a = out[prv][2] if prv is not None else (out[nxt][1] if nxt is not None else 0.0)
            b = out[nxt][1] if nxt is not None else a + 0.3
            w[1], w[2] = a, max(a + 0.05, b)
    return [(w[0], base + w[1], base + max(w[2], w[1] + 0.05)) for w in out]


def words_from_events(text, events, base, voice_dur):
    ev = [e for e in events if e.get("text")]
    if ev and all(e["offset"] / 1e7 <= voice_dur + 0.5 for e in ev):
        words = []
        if all(e["type"] == "WordBoundary" for e in ev):
            words = align_words(text, ev, base) or []
        else:
            for e in ev:
                s = base + e["offset"] / 1e7
                words += _prop_words(e["text"], s, max(0.2, e["duration"] / 1e7))
        if words: return words
    return _prop_words(text, base, voice_dur)


# ---------------------------------------------------------------- phu de ASS
def build_ass(words, titles, W, H, cfg, path, header=()):
    portrait = H > W
    fs = int(W * 0.070) if portrait else int(H * 0.058)
    max_chars = 20 if portrait else 36
    limit = int(max_chars * 2 * 0.9)
    align, marg = (5, 0) if cfg.sub_position == "middle" else (2, int(H * (0.14 if portrait else 0.08)))
    head = (f"[Script Info]\nScriptType: v4.00+\nPlayResX: {W}\nPlayResY: {H}\nWrapStyle: 0\n\n"
            "[V4+ Styles]\nFormat: Name,Fontname,Fontsize,PrimaryColour,SecondaryColour,OutlineColour,BackColour,"
            "Bold,Italic,Underline,StrikeOut,ScaleX,ScaleY,Spacing,Angle,BorderStyle,Outline,Shadow,Alignment,"
            "MarginL,MarginR,MarginV,Encoding\n"
            f"Style: Sub,{cfg.sub_font},{fs},&H0000E6FF,&H00FFFFFF,&H00000000,&H80000000,-1,0,0,0,100,100,0,0,1,"
            f"{max(3, fs // 14)},2,{align},{int(W * 0.08)},{int(W * 0.08)},{marg},1\n"
            f"Style: Title,{cfg.sub_font},{int(fs * 1.5)},&H00FFFFFF,&H00FFFFFF,&H00000000,&H80000000,-1,0,0,0,100,100,2,0,1,"
            f"{max(4, fs // 10)},3,5,{int(W * 0.1)},{int(W * 0.1)},0,1\n\n"
            f"Style: Head,{cfg.sub_font},{int(fs * 0.62)},&H00F0F0F0,&H00FFFFFF,&H00000000,&H64000000,-1,0,0,0,100,100,1,0,3,"
            f"{max(2, fs // 6)},0,7,{int(W * 0.03)},{int(W * 0.03)},{int(H * 0.03)},1\n\n"
            "[Events]\nFormat: Layer,Start,End,Style,Name,MarginL,MarginR,MarginV,Effect,Text\n")
    lines = [f"Dialogue: 2,{ass_time(a)},{ass_time(b)},Head,,0,0,0,,{_esc(h)}" for a, b, h in header]
    tpos = "{\\an8\\pos(%d,%d)}" % (W // 2, int(H * 0.18)) if cfg.sub_position == "middle" else ""
    for (t, title) in titles:
        if title:
            lines.append(f"Dialogue: 1,{ass_time(t + 0.2)},{ass_time(t + 4.6)},Title,,0,0,0,,"
                         f"{tpos}{{\\fad(600,600)}}{_esc(title)}")
    # chia trang: khong bao gio vat qua doan/chuong; uu tien ngat o cuoi cau, roi dau phay
    pages, cur, n = [], [], 0
    def flush():
        nonlocal cur, n
        if cur: pages.append(cur)
        cur, n = [], 0
    for w in words:
        add = len(w[0]) + 1
        if cur and n + add > limit:
            cut = None
            for ends in (".!?…\"”", ",;:—"):
                for k in range(len(cur) - 1, 0, -1):
                    if sum(len(x[0]) + 1 for x in cur[:k + 1]) < limit * 0.4: break
                    if cur[k][0].rstrip("\"”’')")[-1:] in ends or cur[k][0][-1:] in ends:
                        cut = k + 1; break
                if cut: break
            if cut and cut < len(cur):
                rest = cur[cut:]; cur = cur[:cut]; flush()
                cur = rest; n = sum(len(x[0]) + 1 for x in rest)
            else:
                flush()
        elif cur and n >= limit * 0.55 and cur[-1][0].rstrip("\"”’')")[-1:] in ".!?…":
            flush()
        cur.append(w); n += add
        if len(w) > 3 and w[3]: flush()
    flush()
    for i, pg in enumerate(pages):
        st = pg[0][1]
        en = pg[-1][2] + 0.12
        if i + 1 < len(pages) and pages[i + 1][0][1] - en < 0.35: en = pages[i + 1][0][1]
        if cfg.karaoke:
            parts = []
            for j, w in enumerate(pg):
                tok, s, e = w[:3]
                nxt = pg[j + 1][1] if j + 1 < len(pg) else e
                parts.append(f"{{\\kf{max(1, round((nxt - s) * 100))}}}{_esc(tok)} ")
            text = "".join(parts).rstrip()
        else:
            text = _esc(" ".join(w[0] for w in pg))
        lines.append(f"Dialogue: 0,{ass_time(st)},{ass_time(en)},Sub,,0,0,0,,{text}")
    Path(path).write_text(head + "\n".join(lines) + "\n", encoding="utf-8")


def _esc(s): return s.replace("{", "(").replace("}", ")").replace("\\", "/")


# ---------------------------------------------------------------- nen video
def pexels_clips(key, query, orientation, n, cache):
    q = urllib.parse.urlencode({"query": query, "orientation": orientation, "size": "medium", "per_page": n})
    req = urllib.request.Request("https://api.pexels.com/videos/search?" + q,
                                 headers={"Authorization": key, "User-Agent": "truyen-audio-app"})
    data = json.load(urllib.request.urlopen(req, timeout=30))
    out = []
    for v in data.get("videos", []):
        files = [f for f in v.get("video_files", []) if f.get("file_type") == "video/mp4" and f.get("width")]
        if not files: continue
        tgt = 1280
        f = min(files, key=lambda f: abs((f["height"] if orientation == "portrait" else f["width"]) - tgt))
        dst = cache / f"pexels_{v['id']}.mp4"
        if not dst.exists():
            urllib.request.urlretrieve(f["link"], dst)
        out.append(dst)
    return out


def norm_clip(src, dst, W, H, clip_len, rng):
    src = Path(src)
    fade = 0.6
    if src.suffix.lower() in IMAGE_EXT:
        L = clip_len
        sw, sh_ = int(W * 1.4) // 2 * 2, int(H * 1.4) // 2 * 2
        vf = (f"scale={sw}:{sh_}:force_original_aspect_ratio=increase,crop={sw}:{sh_},"
              f"zoompan=z='min(zoom+0.0007,1.25)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s={W}x{H}:fps={FPS},"
              f"eq=brightness=-0.08,fade=t=in:st=0:d={fade},fade=t=out:st={L - fade}:d={fade},format=yuv420p")
        cmd = ["ffmpeg", "-y", "-loglevel", "error", "-loop", "1", "-framerate", str(FPS), "-t", str(L), "-i", str(src)]
    else:
        d = probe_dur(src); L = min(clip_len, d)
        ss = rng.uniform(0, max(0.0, d - L - 0.2)) if d > L + 0.5 else 0
        vf = (f"scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},fps={FPS},"
              f"eq=brightness=-0.08:saturation=0.95,vignette=PI/6,"
              f"fade=t=in:st=0:d={fade},fade=t=out:st={max(0, L - fade)}:d={fade},format=yuv420p")
        cmd = ["ffmpeg", "-y", "-loglevel", "error", "-ss", f"{ss:.2f}", "-t", f"{L:.2f}", "-i", str(src)]
    cmd += ["-vf", vf, "-an", "-c:v", "libx264", "-preset", "veryfast", "-crf", "21", "-r", str(FPS),
            "-pix_fmt", "yuv420p", str(dst)]
    sh(cmd)
    return L


def cover_background(img, W, H, job, period=60.0):
    """1 anh, troi cham va lien mach (vong lap 60s) - re hon zoompan cho video dai hang gio."""
    out = job / "bg.mp4"
    sw, sh_ = int(W * 1.18) // 2 * 2, int(H * 1.18) // 2 * 2
    vf = (f"scale={sw}:{sh_}:force_original_aspect_ratio=increase,crop={sw}:{sh_},"
          f"crop={W}:{H}:x='(iw-{W})/2*(1+sin(2*PI*t/{period}))':y='(ih-{H})/2*(1+cos(2*PI*t/{period}))',"
          f"eq=brightness=-0.06,format=yuv420p")
    sh(["ffmpeg", "-y", "-loglevel", "error", "-loop", "1", "-framerate", str(FPS), "-t", str(period),
        "-i", str(img), "-vf", vf, "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-r", str(FPS), str(out)])
    return out


def build_background(chapters, ch_spans, cfg, W, H, job, cb):
    if cfg.cover_image and Path(cfg.cover_image).exists():
        return cover_background(cfg.cover_image, W, H, job)
    cache = HERE / "assets" / "bg_cache"; cache.mkdir(parents=True, exist_ok=True)
    nd = job / "bgclips"; nd.mkdir(exist_ok=True)
    rng = random.Random(42)
    orient = "portrait" if H > W else "landscape"
    local = []
    for d in cfg.bg_dirs:
        p = Path(d)
        if p.exists():
            local += [f for f in sorted(p.iterdir()) if f.suffix.lower() in VIDEO_EXT | IMAGE_EXT]
    seq, bg_cache_norm = [], {}
    total = ch_spans[-1][1]
    for ci, (t0, t1) in enumerate(ch_spans):
        kws = chapters[ci]["keywords"] or cfg.keywords
        srcs = []
        if cfg.pexels_key and kws:
            for k in kws[:4]:
                try: srcs += pexels_clips(cfg.pexels_key, k, orient, 5, cache)
                except Exception as e: print(f"  (Pexels loi voi '{k}': {e})")
        if not srcs: srcs = list(local)
        need = (t1 - t0) + 1
        got = 0.0
        if not srcs:
            L = 20.0; f = nd / f"solid{ci}.mp4"
            if not f.exists():
                sh(["ffmpeg", "-y", "-loglevel", "error", "-f", "lavfi", "-i",
                    f"color=c=0x141a30:s={W}x{H}:r={FPS}:d={L}", "-vf", "vignette=PI/4,format=yuv420p",
                    "-c:v", "libx264", "-preset", "veryfast", "-crf", "22", str(f)])
            while got < need: seq.append(f); got += L
            continue
        rng.shuffle(srcs)
        i = 0
        while got < need:
            s = srcs[i % len(srcs)]; i += 1
            key = (str(s), cfg.clip_len, W, H)
            if key not in bg_cache_norm:
                f = nd / f"n{len(bg_cache_norm):04d}.mp4"
                L = norm_clip(s, f, W, H, cfg.clip_len, rng); bg_cache_norm[key] = (f, L)
            f, L = bg_cache_norm[key]
            seq.append(f); got += L
        cb(0.62 + 0.18 * (ci + 1) / len(ch_spans), f"Chuẩn bị nền chương {ci + 1}")
    lst = job / "bg_list.txt"
    lst.write_text("".join(f"file '{Path(f).resolve().as_posix()}'\n" for f in seq), encoding="utf-8")
    out = job / "bg.mp4"
    sh(["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", str(lst), "-c", "copy", str(out)])
    return out


# ---------------------------------------------------------------- render
def run_render(cmd, total, cwd, cb):
    p = subprocess.Popen(cmd + ["-progress", "pipe:1", "-nostats"], cwd=cwd, stdout=subprocess.PIPE,
                         stderr=subprocess.PIPE, text=True)
    for line in p.stdout:
        if line.startswith("out_time_ms="):
            try:
                t = int(line.split("=")[1]) / 1e6
                cb(0.80 + 0.18 * min(1, t / total), f"Render {fmt_ts(t)}/{fmt_ts(total)}")
            except ValueError: pass
    err = p.stderr.read(); p.wait()
    if p.returncode: raise RuntimeError("Render loi:\n" + err[-1800:])


def make_thumbnail(job, title, W, H, src=None):
    try:
        from PIL import Image, ImageDraw, ImageFont
        sh(["ffmpeg", "-y", "-loglevel", "error", "-ss", "3", "-i", str(src or job / "bg.mp4"), "-frames:v", "1", str(job / "_f.png")])
        im = Image.open(job / "_f.png").convert("RGB").resize((1280, 720) if W >= H else (720, 1280))
        ov = Image.new("RGBA", im.size, (0, 0, 0, 0)); d = ImageDraw.Draw(ov)
        for y in range(im.height):
            a = int(200 * (y / im.height) ** 1.5); d.line([(0, y), (im.width, y)], fill=(0, 0, 0, a))
        im = Image.alpha_composite(im.convert("RGBA"), ov); d = ImageDraw.Draw(im)
        fp = next((p for p in ["C:/Windows/Fonts/arialbd.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"] if os.path.exists(p)), None)
        f = ImageFont.truetype(fp, int(im.width * 0.075)) if fp else ImageFont.load_default()
        words, lines, cur = title.split(), [], ""
        for w in words:
            if d.textlength((cur + " " + w).strip(), font=f) > im.width * 0.88 and cur: lines.append(cur); cur = w
            else: cur = (cur + " " + w).strip()
        lines.append(cur)
        y = im.height - 60 - len(lines) * int(f.size * 1.2)
        for ln in lines:
            for dx, dy in ((-3, -3), (3, 3), (-3, 3), (3, -3)): d.text((im.width * 0.06 + dx, y + dy), ln, font=f, fill=(0, 0, 0))
            d.text((im.width * 0.06, y), ln, font=f, fill=(255, 230, 0)); y += int(f.size * 1.2)
        im.convert("RGB").save(job / "anh_bia.jpg", quality=92)
        (job / "_f.png").unlink(missing_ok=True)
    except Exception as e:
        print("  (khong tao duoc anh bia:", e, ")")


def make_video(story_text, cfg, progress=None):
    _last = [-1]
    def _default_cb(p, m):
        if int(p * 20) != _last[0]:
            _last[0] = int(p * 20); print(f"[{int(p * 100):3d}%] {m}", flush=True)
    cb = progress or _default_cb
    if not shutil.which("ffmpeg"): raise RuntimeError("Chua cai ffmpeg. Chay: winget install Gyan.FFmpeg")
    chapters = parse_story(story_text)
    if not chapters: raise RuntimeError("Truyen trong. Hay dan noi dung truyen.")
    title = cfg.title or (chapters[0]["title"] or "Truyen audio")
    job = Path(cfg.out_root) / f"{slugify(title)}_{time.strftime('%Y%m%d_%H%M%S')}"
    job.mkdir(parents=True, exist_ok=True); work = job / "voice"; work.mkdir()
    bgv = Path(cfg.bg_video) if cfg.bg_video and Path(cfg.bg_video).exists() else None
    if bgv:   # khung hinh theo video mau
        vw, vh = map(int, sh(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
                              "stream=width,height", "-of", "csv=p=0:s=x", str(bgv)]).stdout.strip().split("x")[:2])
        cfg.orientation = "portrait" if vh > vw else "landscape"
    if cfg.orientation == "portrait": W, H = (720, 1280) if cfg.quality == "fast" else (1080, 1920)
    else: W, H = (1280, 720) if cfg.quality == "fast" else (1920, 1080)

    cb(0.02, "Đọc và chia truyện")
    chunks = make_chunks(chapters, read_titles=cfg.read_titles, intro=cfg.intro_text, outro=cfg.outro_text)
    events = asyncio.run(_tts_all(chunks, cfg, work, cb))

    cb(0.56, "Ghép giọng đọc")
    sil_lead = work / "lead.wav"
    sh(["ffmpeg", "-y", "-loglevel", "error", "-f", "lavfi", "-i", "anullsrc=r=44100:cl=mono",
        "-t", str(cfg.chapter_lead), "-c:a", "pcm_s16le", str(sil_lead)])
    files, words, t = [], [], 0.0
    ch_starts, title_t = {}, {}
    for i, (ch, ev) in enumerate(zip(chunks, events)):
        if ch["first"]:
            ch_starts[ch["ci"]] = t
        if ch["first"] or ch.get("pre_gap"):
            files.append(sil_lead); t += cfg.chapter_lead
        if ch.get("title_mark"):
            title_t[ch["ci"]] = t
        mp3 = work / f"c{i:05d}.mp3"; wav = work / f"c{i:05d}.wav"
        vd = probe_dur(mp3)
        gap = cfg.gap_paragraph if ch["para_end"] else cfg.gap_sentence
        sh(["ffmpeg", "-y", "-loglevel", "error", "-i", str(mp3), "-af", f"apad=pad_dur={gap}",
            "-ar", "44100", "-ac", "1", "-c:a", "pcm_s16le", str(wav)])
        if not ch.get("title"):
            ws = words_from_events(ch["text"], ev, t, vd)
            if ws: ws[-1] = (*ws[-1][:3], True)   # het doan -> sang trang phu de moi
            words += ws
        t += probe_dur(wav); files.append(wav)
    total = t + 1.0
    lst = work / "list.txt"
    lst.write_text("".join(f"file '{Path(f).resolve().as_posix()}'\n" for f in files), encoding="utf-8")
    sh(["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", str(lst), "-af",
        "highpass=f=70,lowpass=f=13000,acompressor=threshold=0.12:ratio=3:attack=5:release=150,loudnorm=I=-16:TP=-1.5:LRA=11",
        "-c:a", "aac", "-b:a", "192k", str(job / "voice.m4a")])

    titles = [(title_t[i] - (0.0 if cfg.read_titles else cfg.chapter_lead * 0.8), chapters[i]["title"])
              for i in sorted(title_t)]
    starts = [ch_starts[i] for i in sorted(ch_starts)]
    spans = [(starts[i], starts[i + 1] if i + 1 < len(starts) else total) for i in range(len(starts))]
    use_ass = cfg.subtitles or cfg.show_header
    if use_ass:
        cb(0.60, "Tạo phụ đề")
        header = [(a, b, f"{title} • {chapters[i]['title']}" if chapters[i]["title"] and chapters[i]["title"] != title else title)
                  for i, (a, b) in enumerate(spans)] if cfg.show_header else []
        build_ass(words if cfg.subtitles else [], titles if cfg.subtitles else [], W, H, cfg,
                  job / "captions.ass", header)

    cmd = ["ffmpeg", "-y", "-loglevel", "error"]
    bg_has_audio = False
    if bgv:
        bg_in = str(bgv.resolve())
        bg_has_audio = bool(sh(["ffprobe", "-v", "error", "-select_streams", "a", "-show_entries",
                                "stream=index", "-of", "csv=p=0", bg_in]).stdout.strip())
        vchain = f"[0:v]scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},fps={FPS},setsar=1"
    else:
        cb(0.62, "Chuẩn bị nền video")
        build_background(chapters, spans, cfg, W, H, job, cb); bg_in = "bg.mp4"
        vchain = "[0:v]null"
    cb(0.80, "Render video")
    cmd += ["-stream_loop", "-1", "-i", bg_in, "-i", "voice.m4a"]
    use_music = bool(cfg.music_path) and Path(cfg.music_path).exists()
    if use_music: cmd += ["-stream_loop", "-1", "-i", str(Path(cfg.music_path).resolve())]
    flt = []
    if cfg.waveform:
        wh = int(H * (0.10 if H > W else 0.14)) // 2 * 2
        wy = int(H * 0.30) if (H > W or cfg.sub_position == "middle") else int(H * 0.62)
        flt.append(f"[1:a]asplit=2[va][vw];[vw]showwaves=s={W}x{wh}:mode=cline:rate={FPS}:scale=sqrt:"
                   f"colors=0xFFE66E@0.85,format=rgba[wv];{vchain}[bg0];[bg0][wv]overlay=0:{wy - wh // 2}:shortest=0[bgw]")
        vin = "[va]"
    else:
        flt.append(f"{vchain}[bgw]"); vin = "[1:a]"
    flt.append("[bgw]ass=captions.ass[v]" if use_ass else "[bgw]null[v]")
    beds = []   # am nen: nhac + tieng goc video mau, tu nho lai khi co giong
    if use_music: flt.append(f"[2:a]volume={cfg.music_volume}[m]"); beds.append("[m]")
    if bg_has_audio and cfg.bg_audio_volume > 0:
        flt.append(f"[0:a]volume={cfg.bg_audio_volume}[ba]"); beds.append("[ba]")
    if beds:
        bed = beds[0]
        if len(beds) == 2: flt.append("[m][ba]amix=inputs=2:normalize=0[bed]"); bed = "[bed]"
        flt.append(f"{vin}asplit=2[a1][a2];"
                   f"{bed}[a2]sidechaincompress=threshold=0.02:ratio=10:attack=30:release=700[d];"
                   "[a1][d]amix=inputs=2:duration=first:normalize=0[aout]")
    else:
        flt.append(f"{vin}anull[aout]")
    amap = "[aout]"
    base, vflt = cmd, flt

    def render(copy):
        if copy:   # khong co chu de len video -> giu nguyen hinh video mau, khong render lai (rat nhanh)
            f = [x for x in vflt if not x.startswith(("[0:v]", "[bgw]"))]
            c = base + ["-filter_complex", ";".join(f), "-map", "0:v:0", "-map", amap, "-c:v", "copy"]
        else:
            if have_nvenc():
                venc = ["-c:v", "h264_nvenc", "-preset", "p4", "-cq", "24" if cfg.quality == "fast" else "20"]
            else:
                venc = ["-c:v", "libx264", "-preset", "veryfast" if cfg.quality == "fast" else "medium",
                        "-crf", "25" if cfg.quality == "fast" else "21"]
            c = base + ["-filter_complex", ";".join(vflt), "-map", "[v]", "-map", amap, *venc, "-pix_fmt", "yuv420p"]
        run_render(c + ["-t", f"{total:.2f}", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart",
                        "video.mp4"], total, str(job), cb)

    if bgv and not use_ass and not cfg.waveform:
        try:
            render(copy=True)
        except RuntimeError:
            cb(0.80, "Video mẫu không ghép nhanh được, đang render lại...")
            render(copy=False)
    else:
        render(copy=False)

    cb(0.99, "Tạo mô tả và ảnh bìa")
    desc = [title, "", "Mục lục:"]
    for i in sorted(ch_starts):
        desc.append(f"{fmt_ts(ch_starts[i])} {chapters[i]['title'] or 'Mở đầu'}")
    (job / "mo_ta.txt").write_text("\n".join(desc) + "\n", encoding="utf-8")
    make_thumbnail(job, title, W, H, cfg.cover_image if cfg.cover_image and Path(cfg.cover_image).exists()
                   else (str(bgv) if bgv else None))
    for junk in ("bgclips", "voice"): shutil.rmtree(job / junk, ignore_errors=True)
    for junk in ("bg.mp4", "bg_list.txt"): (job / junk).unlink(missing_ok=True)
    cb(1.0, "Xong")
    return {"dir": str(job), "video": str(job / "video.mp4"), "description": str(job / "mo_ta.txt"),
            "thumbnail": str(job / "anh_bia.jpg"), "duration": total}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("story"); ap.add_argument("--title", default="")
    ap.add_argument("--voice", default="vi-VN-HoaiMyNeural"); ap.add_argument("--rate", default="-5%")
    ap.add_argument("--keywords", default=""); ap.add_argument("--pexels-key", default=os.environ.get("PEXELS_API_KEY", ""))
    ap.add_argument("--portrait", action="store_true"); ap.add_argument("--hd", action="store_true")
    ap.add_argument("--music", default=""); ap.add_argument("--no-karaoke", action="store_true")
    ap.add_argument("--middle", action="store_true")
    ap.add_argument("--cover", default="", help="anh minh hoa lam nen ca video")
    ap.add_argument("--video", default="", help="video mau co san, lap lai suot video")
    ap.add_argument("--bg-volume", type=float, default=0.0, help="am luong tieng goc video mau (0-1)")
    ap.add_argument("--subs", action="store_true", help="bat phu de")
    ap.add_argument("--wave", action="store_true", help="bat song am")
    ap.add_argument("--intro", default=""); ap.add_argument("--outro", default="")
    ap.add_argument("--no-wave", action="store_true"); ap.add_argument("--no-titles", action="store_true")
    a = ap.parse_args()
    cfg = Config(title=a.title, voice=a.voice, rate=a.rate, pexels_key=a.pexels_key,
                 keywords=[k.strip() for k in a.keywords.split(",") if k.strip()],
                 orientation="portrait" if a.portrait else "landscape", quality="hd" if a.hd else "fast",
                 music_path=a.music, karaoke=not a.no_karaoke, sub_position="middle" if a.middle else "bottom",
                 cover_image=a.cover, intro_text=a.intro, outro_text=a.outro, waveform=a.wave and not a.no_wave,
                 bg_video=a.video, bg_audio_volume=a.bg_volume, subtitles=a.subs,
                 read_titles=not a.no_titles)
    r = make_video(Path(a.story).read_text(encoding="utf-8"), cfg)
    print("\nXONG:", r["video"])


if __name__ == "__main__":
    main()
