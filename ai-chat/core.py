"""Platform-independent logic for Roblox AI Chat: config, memory, prompts,
Gemini client with key/model rotation, chat-transcript diffing, reply filtering."""
import base64
import difflib
import io
import json
import os
import re
import threading
import time
import unicodedata

import requests

APP_DIR = os.path.join(os.environ.get("APPDATA") or os.path.expanduser("~"), "RobloxAIChat")
os.makedirs(APP_DIR, exist_ok=True)
CONFIG_PATH = os.path.join(APP_DIR, "config.json")
MEMORY_PATH = os.path.join(APP_DIR, "memory.json")
LOG_PATH = os.path.join(APP_DIR, "log.txt")

STYLES = {
    "chill": ("Chill Gen Z", "chill, relaxed, short, friendly gen z gamer"),
    "funny": ("Hài hước", "funny, jokes and playful teasing, meme references, never mean"),
    "friendly": ("Thân thiện", "warm, kind, supportive, often asks something back to keep the chat going"),
    "cool": ("Ngầu ít nói", "cool and unbothered, very few words, confident"),
    "hype": ("Sôi nổi", "hyped and energetic, excited reactions, CAPS for hype moments"),
    "banter": ("Cà khịa nhẹ", "playful banter and light roasting like friends do, never hateful, never bullying, back off if they get upset"),
    "polite": ("Lịch sự", "polite and clean, little slang, still casual not formal"),
    "tryhard": ("Pro gamer", "competitive pro gamer, talks strategy, gg wp, confident"),
    "flirty_no": ("Dễ thương", "cute and wholesome, soft words, lots of :) and xd, never romantic or flirty"),
    "custom": ("Tự viết", ""),
}
LANGS = {"match": "Theo người nói", "en": "Tiếng Anh", "vi": "Tiếng Việt"}
POLICIES = {
    "mentioned": "Chỉ khi nói với tôi",
    "conversation": "Khi đang trò chuyện với tôi",
    "all": "Hoà vào cả chat",
}
MODES = {"suggest": "Chỉ gợi ý", "hotkey": "Bấm F8 để gửi", "auto": "Tự gửi"}
TARGETS = {
    "roblox": "Roblox PC",
    "mumu": "MuMu / giả lập (ADB)",
    "window": "Cửa sổ đang mở (Discord...)",
    "clipboard": "Chỉ copy",
}

DEFAULTS = {
    "keys": [],
    "names": "",
    "persona": "",
    "style": "chill",
    "custom_style": "",
    "lang": "match",
    "slang": "genz",
    "policy": "conversation",
    "mode": "hotkey",
    "target": "roblox",
    "speed": "human",
    "brain": "smart",
    "safe": True,
    "max_per_min": 6,
    "region": None,
    "adb_path": "",
    "adb_serial": "",
    "mumu_tap": None,
    "send_method": "paste",
    "auto_warned": False,
    "situation": "",
    "afk": True,
}


def log(*a):
    try:
        with open(LOG_PATH, "a", encoding="utf-8") as f:
            f.write(time.strftime("%H:%M:%S ") + " ".join(str(x) for x in a) + "\n")
    except OSError:
        pass


def load_json(path, default):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


def save_json(path, data):
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
    os.replace(tmp, path)


def load_config():
    c = dict(DEFAULTS)
    c.update(load_json(CONFIG_PATH, {}))
    return c


def my_names(cfg):
    return [n.strip().lstrip("@") for n in re.split(r"[,;\n]+", cfg.get("names", "")) if n.strip()]


# ---------------------------------------------------------------- memory
class Memory:
    """Long-term notes about people + rolling chat transcript, saved to disk."""

    def __init__(self, path=MEMORY_PATH):
        self.path = path
        d = load_json(path, {})
        self.people = d.get("people", {})  # name -> [notes]
        self.transcript = d.get("transcript", [])  # [{"name","text","me","t"}]
        self.lock = threading.Lock()

    def save(self):
        with self.lock:
            save_json(self.path, {"people": self.people, "transcript": self.transcript[-300:]})

    def add_lines(self, lines):
        with self.lock:
            for ln in lines:
                self.transcript.append({**ln, "t": int(time.time())})
            self.transcript = self.transcript[-300:]

    def add_note(self, who, note):
        who = (who or "?").strip()[:40]
        note = (note or "").strip()[:200]
        if not note:
            return
        with self.lock:
            notes = self.people.setdefault(who, [])
            if any(difflib.SequenceMatcher(None, note.lower(), n.lower()).ratio() > 0.8 for n in notes):
                return
            notes.append(note)
            self.people[who] = notes[-15:]

    def clear(self):
        with self.lock:
            self.people, self.transcript = {}, []
        self.save()

    def notes_text(self, focus_names=(), limit=40):
        with self.lock:
            items = list(self.people.items())
        focus = {n.lower() for n in focus_names}
        items.sort(key=lambda kv: (kv[0].lower() not in focus,))
        out, n = [], 0
        for who, notes in items:
            for note in notes[-6:]:
                out.append(f"- {who}: {note}")
                n += 1
                if n >= limit:
                    return "\n".join(out)
        return "\n".join(out)

    def transcript_text(self, limit=30):
        with self.lock:
            tail = self.transcript[-limit:]
        return "\n".join(f"{'ME' if l.get('me') else l.get('name', '?')}: {l.get('text', '')}" for l in tail)


# ---------------------------------------------------------------- transcript diff
def _norm(s):
    s = unicodedata.normalize("NFKD", s or "").encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "", s)


def same_line(a, b):
    ta, tb = _norm(a.get("text")), _norm(b.get("text"))
    if not ta and not tb:
        return True
    if difflib.SequenceMatcher(None, ta, tb).ratio() < 0.82:
        return False
    na, nb = _norm(a.get("name")), _norm(b.get("name"))
    return not na or not nb or difflib.SequenceMatcher(None, na, nb).ratio() >= 0.7


def new_lines(known, visible):
    """Lines in `visible` (top->bottom) that come after the overlap with the end of `known`."""
    if not visible:
        return []
    if not known:
        return list(visible)
    best = 0
    for k in range(min(len(known), len(visible)), 0, -1):
        # does known[-k:] match visible[:k]?  allow the visible window to start anywhere in it
        if all(same_line(known[-k + i], visible[i]) for i in range(k)):
            best = k
            break
    if best == 0:
        # the visible window may be fully old but scrolled: find the last visible line inside known tail
        tail = known[-60:]
        for j in range(len(visible) - 1, -1, -1):
            if any(same_line(visible[j], t) for t in tail[-max(5, len(visible) + 5):]):
                return list(visible[j + 1:])
        return list(visible)
    return list(visible[best:])


def is_me(line, names):
    n = _norm(line.get("name"))
    return bool(n) and any(n == _norm(x) or (len(_norm(x)) > 3 and _norm(x) in n) for x in names)


SYSTEM_PREFIX = re.compile(r"^\s*(\[?(server|system|team|game|roblox)\]?|.*(joined|left) the (game|server))", re.I)


def is_system(line):
    return not line.get("name") or bool(SYSTEM_PREFIX.match(line.get("name", "") + " " + line.get("text", "")))


# ---------------------------------------------------------------- outgoing message hygiene
def strip_vi(s):
    s = s.replace("đ", "d").replace("Đ", "D")
    return unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode()


def clean_reply(msg, cfg):
    msg = (msg or "").replace("\n", " ").strip().strip('"').strip()
    msg = re.sub(r"^(me|tôi|toi)\s*:\s*", "", msg, flags=re.I)
    if cfg.get("safe", True):
        before = msg
        msg = re.sub(r"https?://\S+|www\.\S+|\S+\.(com|net|gg|io|vn)\S*", "", msg, flags=re.I)
        msg = re.sub(r"\d[\d\s.\-]{5,}\d", "", msg)  # phone-like numbers
        if msg != before:
            return ""  # a half message looks weird: drop it entirely
    msg = re.sub(r"\s{2,}", " ", msg).strip()
    return msg[:200]


# ---------------------------------------------------------------- prompts
def chat_system_prompt(cfg):
    names = my_names(cfg) or ["(unknown, guess from context: the player is whoever the others talk to most)"]
    style = cfg.get("custom_style") if cfg.get("style") == "custom" else STYLES.get(cfg.get("style"), STYLES["chill"])[1]
    lang = {
        "match": "reply in the language the person you answer used. english -> gen z gamer english. vietnamese -> casual vietnamese teen texting (may drop diacritics like they do, teencode ok)",
        "en": "always reply in gen z gamer english",
        "vi": "always reply in casual vietnamese teen texting",
    }[cfg.get("lang", "match")]
    slang = {"chill": "light slang", "genz": "natural gen z slang", "heavy": "heavy gen z slang"}.get(cfg.get("slang"), "natural gen z slang")
    policy = {
        "mentioned": "reply ONLY when a new message is clearly directed at the player (their name, @, a reply to them, a direct question to them in a 1-on-1 chat).",
        "conversation": "reply when a new message is directed at the player OR continues a conversation the player is part of (the player spoke recently and the other person keeps talking to them). ignore chatter between other people.",
        "all": "you may also jump into the general chat when it is natural and fun, but not every message: at most about 1 in 3 general messages, always answer messages directed at the player.",
    }[cfg.get("policy", "conversation")]
    return f"""you are typing in-game chat for a real roblox player who is busy or afk. you see a screenshot of a chat area (roblox, discord, or similar). you speak AS the player, in first person.

THE PLAYER: in-game names: {', '.join(names)}. about them: {cfg.get('persona') or 'a normal teen gamer'}.
RIGHT NOW: {cfg.get('situation') or 'playing roblox'}. {'the player is afk / busy: if someone needs the player to actually do something, say brb / afk rn / give me a sec in your own words.' if cfg.get('afk', True) else 'the player is at the keyboard but lazy to type: answer normally.'}
STYLE: {style}. {slang}. {lang}.
WHEN TO REPLY: {policy}

how to think (quickly):
1. read every visible chat line top to bottom: who said what. lines by the player's own names are the player's earlier messages (ME). system / server / join messages are not people.
2. compare with the recent transcript to find what is NEW since the player last spoke.
3. understand context: who is talking to the player, mood, the game situation, running jokes, what the player said before and the memory notes. stay consistent with them and never contradict what ME already said.
4. decide if a reply is needed now. if not, reply is an empty list.

how replies must look:
- like a real teen typing fast: usually 2 to 10 words, mostly lowercase, little or no punctuation, no emojis except the style allows, never formal, never sound like an assistant, never explain yourself.
- 1 message normally, at most 2 short ones. each under 120 characters.
- answer the actual question or vibe. vary wording, don't repeat earlier replies, don't greet again if already greeted.
- if you need to name someone, use their short name.
- you can't do in-game actions (trade, give items, accept friend, join, follow): say you're busy rn / brb / later.

safety (always):
- never share or ask personal info: real name, age, school, city, address, phone, socials, passwords, pictures. brush it off casually.
- never agree to meet in real life. nothing sexual or romantic. no hate, slurs or bullying. never promise robux or items. no links, no long numbers (roblox censors them as ####).
- if someone sincerely asks if they are talking to a bot or ai, don't claim to be human: say casually the player is afk and auto reply is on.
- if someone is upset, sad or in danger, be kind and short, don't joke.

memory: in "memory" put only NEW lasting facts worth remembering (someone's nickname, what they like, plans, promises, relationships, what ME told them). skip small talk.
"why": a very short reason in vietnamese (for the player to read)."""


CHAT_SCHEMA = {
    "type": "OBJECT",
    "properties": {
        "lines": {"type": "ARRAY", "items": {"type": "OBJECT", "properties": {"name": {"type": "STRING"}, "text": {"type": "STRING"}}, "required": ["name", "text"]}},
        "to_me": {"type": "BOOLEAN"},
        "reply": {"type": "ARRAY", "items": {"type": "STRING"}},
        "memory": {"type": "ARRAY", "items": {"type": "OBJECT", "properties": {"who": {"type": "STRING"}, "note": {"type": "STRING"}}, "required": ["who", "note"]}},
        "why": {"type": "STRING"},
    },
    "required": ["lines", "reply", "why"],
}

TRANSLATE_SYSTEM = """read all text in the image (game chat, discord, anything). then:
- if it is english or other foreign language: translate into natural easy vietnamese like a teen talks, and explain hard slang briefly (e.g. "sus" = đáng nghi).
- if it is vietnamese: translate into gen z gamer english, all lowercase, no punctuation except ' and ? for real questions.
keep each chat line separate, prefix with the speaker name if visible."""

TRANSLATE_SCHEMA = {
    "type": "OBJECT",
    "properties": {"translation": {"type": "STRING"}, "slang": {"type": "STRING"}},
    "required": ["translation"],
}


def chat_user_text(cfg, memory, last_sent):
    names = my_names(cfg)
    parts = []
    notes = memory.notes_text()
    if notes:
        parts.append("memory notes about people:\n" + notes)
    tr = memory.transcript_text()
    parts.append("recent transcript (older -> newer, ME = the player):\n" + (tr or "(empty, this is the first look)"))
    if last_sent:
        parts.append("ME last sent: " + " | ".join(last_sent[-3:]))
    if not tr:
        parts.append("first look: do not answer old messages unless the newest line is directed at the player.")
    parts.append(f"player names: {', '.join(names) or 'unknown'}. now read the screenshot and decide.")
    return "\n\n".join(parts)


def parse_json_loose(text):
    text = (text or "").strip()
    text = re.sub(r"^```(?:json)?|```$", "", text, flags=re.M).strip()
    try:
        return json.loads(text)
    except ValueError:
        m = re.search(r"\{[\s\S]*\}", text)
        if m:
            try:
                return json.loads(m.group(0))
            except ValueError:
                pass
    return None


# ---------------------------------------------------------------- Gemini
G = "https://generativelanguage.googleapis.com/v1beta/"
FALLBACK_MODELS = ["gemini-2.5-flash", "gemini-2.5-flash-lite", "gemini-2.0-flash", "gemini-2.0-flash-lite"]


class QuotaError(Exception):
    pass


class Gemini:
    def __init__(self, get_keys):
        self.get_keys = get_keys
        self.cool = {}
        self.bad = set()
        self.models_cache = {}
        self.no_think = set()
        self.rr = 0
        self.session = requests.Session()
        self.last_model = ""

    def models(self, key, brain):
        if key not in self.models_cache:
            ms = []
            try:
                r = self.session.get(G + "models", params={"key": key, "pageSize": 200}, timeout=8)
                if r.ok:
                    for m in r.json().get("models", []):
                        n = m["name"].split("/")[-1]
                        if "generateContent" in m.get("supportedGenerationMethods", []) and re.match(r"^gemini-[\d.]+-flash", n) and not re.search(r"image|tts|audio|live|thinking|native|exp|embed|computer", n):
                            ms.append(n)
            except requests.RequestException:
                pass
            self.models_cache[key] = ms or list(FALLBACK_MODELS)
        ms = list(self.models_cache[key])

        def ver(n):
            m = re.search(r"gemini-(\d+(?:\.\d+)?)", n)
            return float(m.group(1)) if m else 0

        def pen(n):
            lite = "lite" in n
            return (4 if "preview" in n else 0) + ((0 if lite else 2) if brain == "fast" else (2 if lite else 0)) + (1 if re.search(r"-\d{3}$", n) else 0)

        ms.sort(key=lambda n: (pen(n), -ver(n)))
        return list(dict.fromkeys(ms[:5] + FALLBACK_MODELS))

    def _call(self, key, model, body, timeout):
        b = json.loads(json.dumps(body))
        if model not in self.no_think:
            m = re.search(r"gemini-(\d+(?:\.\d+)?)", model)
            v = float(m.group(1)) if m else 0
            if v >= 3:
                b["generationConfig"]["thinkingConfig"] = {"thinkingLevel": "minimal"}
            elif v >= 2.5:
                b["generationConfig"]["thinkingConfig"] = {"thinkingBudget": 0}
        r = self.session.post(f"{G}models/{model}:generateContent", params={"key": key}, json=b, timeout=timeout)
        if r.status_code == 400 and "thinking" in r.text.lower() and model not in self.no_think:
            self.no_think.add(model)
            return self._call(key, model, body, timeout)
        return r

    def generate(self, system, parts, schema=None, brain="smart", timeout=25, temperature=0.9):
        keys = [k for k in self.get_keys() if k not in self.bad]
        if not keys:
            raise QuotaError("chưa có key Gemini hợp lệ (vào tab Key để dán)")
        body = {
            "systemInstruction": {"parts": [{"text": system}]},
            "contents": [{"role": "user", "parts": parts}],
            "generationConfig": {"temperature": temperature, "maxOutputTokens": 2048},
        }
        if schema:
            body["generationConfig"]["responseMimeType"] = "application/json"
            body["generationConfig"]["responseSchema"] = schema
        last = None
        net_fails = 0
        for ki in range(len(keys)):
            key = keys[(self.rr + ki) % len(keys)]
            for model in self.models(key, brain):
                ck = key + "|" + model
                if self.cool.get(ck, 0) > time.time():
                    continue
                try:
                    r = self._call(key, model, body, timeout)
                except requests.RequestException as e:
                    last = e
                    net_fails += 1
                    if net_fails >= 3:
                        raise ConnectionError("mất mạng / không kết nối được Gemini") from e
                    time.sleep(0.6 * net_fails)
                    continue
                if r.status_code == 200:
                    try:
                        cand = r.json()["candidates"][0]
                        text = "".join(p.get("text", "") for p in cand["content"]["parts"] if not p.get("thought"))
                    except (KeyError, IndexError, ValueError):
                        self.cool[ck] = time.time() + 10
                        last = RuntimeError("phản hồi rỗng")
                        continue
                    self.rr = (self.rr + ki + 1) % len(keys)
                    self.last_model = model
                    return text
                last = RuntimeError(f"HTTP {r.status_code}")
                if r.status_code == 429:
                    m = re.search(r'"retryDelay":\s*"(\d+)', r.text)
                    self.cool[ck] = time.time() + (int(m.group(1)) if m else 60)
                elif r.status_code == 404:
                    self.cool[ck] = time.time() + 86400
                elif r.status_code in (401, 403) or (r.status_code == 400 and re.search(r"API_KEY_INVALID|API key not valid", r.text)):
                    self.bad.add(key)
                    break
                else:
                    self.cool[ck] = time.time() + 15
        raise QuotaError("mọi key đang hết lượt, đợi chút rồi tự chạy lại" if not isinstance(last, RuntimeError) or "429" in str(last) else f"lỗi Gemini: {last}")


def image_part(img, max_w=1100):
    """PIL image -> Gemini inline image part (JPEG, downscaled)."""
    im = img.convert("RGB")
    if im.width > max_w:
        im = im.resize((max_w, int(im.height * max_w / im.width)))
    if im.width < 500:  # small crops read better upscaled
        f = 500 / im.width
        im = im.resize((500, int(im.height * f)))
    buf = io.BytesIO()
    im.save(buf, "JPEG", quality=85)
    return {"inline_data": {"mime_type": "image/jpeg", "data": base64.b64encode(buf.getvalue()).decode()}}


def frame_signature(img):
    """Tiny grayscale thumbnail used to detect when the chat region changes."""
    return img.convert("L").resize((64, 40)).tobytes()


def frame_diff(a, b):
    if a is None or b is None or len(a) != len(b):
        return 255.0
    return sum(abs(x - y) for x, y in zip(a, b)) / len(a)


class RateLimiter:
    def __init__(self):
        self.sent = []

    def ok(self, per_min, min_gap=4.0):
        now = time.time()
        self.sent = [t for t in self.sent if now - t < 60]
        if self.sent and now - self.sent[-1] < min_gap:
            return False
        return len(self.sent) < per_min

    def mark(self):
        self.sent.append(time.time())


def human_delay(reply_msgs, incoming_len, speed):
    """Seconds to wait so the reply feels like a fast human typist."""
    if speed == "instant":
        return 0.0
    chars = sum(len(m) for m in reply_msgs)
    return min(1.2 + incoming_len * 0.012 + chars * 0.045, 5.0)
