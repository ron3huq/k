import json, os, tempfile
os.environ["APPDATA"] = tempfile.mkdtemp()
import core

def L(n, t): return {"name": n, "text": t}

def test_new_lines():
    known = [L("Tom", "yo"), L("Me", "hi"), L("Tom", "u there?")]
    assert core.new_lines(known, [L("Me", "hi"), L("Tom", "u there?"), L("Ken", "gg")]) == [L("Ken", "gg")]
    # OCR noise still matches
    assert core.new_lines(known, [L("Tom", "u there ?"), L("Tom", "hello??")]) == [L("Tom", "hello??")]
    # nothing new
    assert core.new_lines(known, [L("Me", "hi"), L("Tom", "u there?")]) == []
    assert core.new_lines([], [L("a", "b")]) == [L("a", "b")]

def test_me_system():
    assert core.is_me(L("TomPro123", "x"), ["TomPro123"])
    assert core.is_me(L("[TomPro123]", "x"), ["tompro123"])
    assert not core.is_me(L("Ken", "x"), ["TomPro123"])
    assert core.is_system(L("[Server]", "Tom joined the game"))
    assert core.is_system(L("", "Tom left the game"))

def test_clean():
    cfg = {"safe": True}
    assert core.clean_reply("me: check www.scam.com lol", cfg) == ""
    assert core.clean_reply("me: sup bro", cfg) == "sup bro"
    assert core.clean_reply("call 0912 345 678", cfg) == ""
    assert len(core.clean_reply("a" * 500, cfg)) == 200
    assert core.strip_vi("đi chơi không") == "di choi khong"
    import winapi
    assert winapi.adb_escape("hey bro what's up?") == "hey%sbro%swhat\\'s%sup\\?"

def test_prompt_and_memory():
    cfg = dict(core.DEFAULTS, names="TomPro, Tom", persona="lop 8", situation="farm blox fruits")
    p = core.chat_system_prompt(cfg)
    assert "TomPro" in p and "farm blox fruits" in p and "afk" in p
    m = core.Memory(os.path.join(os.environ["APPDATA"], "m.json"))
    m.add_note("Ken", "likes pets"); m.add_note("Ken", "likes pets!")
    assert m.people["Ken"] == ["likes pets"]
    m.add_lines([L("Ken", "trade?"), {"name": "TomPro", "text": "nah", "me": True}])
    assert "ME: nah" in m.transcript_text()
    assert "Ken: likes pets" in core.chat_user_text(cfg, m, ["nah"])

def test_gemini_rotation(monkeypatch=None):
    calls = []
    class R:
        def __init__(s, code, body): s.status_code, s.text, s._b, s.ok = code, json.dumps(body), body, code == 200
        def json(s): return s._b
    g = core.Gemini(lambda: ["K" * 30 + "1", "K" * 30 + "2"])
    g.models_cache = {k: ["gemini-3.0-flash", "gemini-3.0-flash-lite"] for k in g.get_keys()}
    def post(url, params, json, timeout):
        calls.append((params["key"][-1], url.split("/")[-1].split(":")[0], json["generationConfig"].get("thinkingConfig")))
        if params["key"].endswith("1"): return R(429, {"error": {"details": [{"retryDelay": "30s"}]}})
        return R(200, {"candidates": [{"content": {"parts": [{"text": '{"lines":[],"reply":["yo"],"why":"x"}'}]}}]})
    g.session.post = post
    out = g.generate("sys", [{"text": "hi"}], core.CHAT_SCHEMA)
    assert core.parse_json_loose(out)["reply"] == ["yo"]
    assert calls[0][0] == "1" and calls[-1][0] == "2"
    assert calls[-1][2] == {"thinkingLevel": "minimal"}

def test_parse_loose():
    assert core.parse_json_loose('```json\n{"a":1}\n```') == {"a": 1}
    assert core.parse_json_loose('blah {"a":2} blah') == {"a": 2}
    assert core.parse_json_loose("nope") is None

def test_frame_and_delay():
    from PIL import Image
    a = core.frame_signature(Image.new("RGB", (300, 200), "white"))
    b = core.frame_signature(Image.new("RGB", (300, 200), "black"))
    assert core.frame_diff(a, a) == 0 and core.frame_diff(a, b) > 200
    assert core.human_delay(["hi"], 10, "instant") == 0
    assert 1 < core.human_delay(["hello there"], 20, "human") <= 5
    p = core.image_part(Image.new("RGB", (200, 100)))
    assert p["inline_data"]["mime_type"] == "image/jpeg"

if __name__ == "__main__":
    for k, f in list(globals().items()):
        if k.startswith("test_"): f(); print("ok", k)
