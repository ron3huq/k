import json, os, tempfile
os.environ["APPDATA"] = tempfile.mkdtemp()
import core, main
from PIL import Image

class UI:
    def __init__(s): s.toasts = []
    def toast(s, *a, **k): s.toasts.append(a[:2])
    def hide_toast(s): pass
    def show_frame(s, *a): pass
    def hide_frame(s): pass

def run():
    ui = UI(); states = []
    e = main.Engine(ui, states.append)
    e.cfg.update(keys=["K" * 40], names="TomPro", region=[0, 0, 100, 100], mode="hotkey", target="clipboard")
    replies = []
    e.ai.generate = lambda sys, parts, schema, **k: json.dumps(replies.pop(0))
    img = Image.new("RGB", (100, 100))
    # 1) first look, old chatter not for me -> skip
    replies.append({"lines": [{"name": "Ken", "text": "anyone selling fruits"}], "to_me": False, "reply": ["nah"], "why": "cũ"})
    e._process(img); assert e.draft is None, "first look should skip"
    # 2) Tom talks to me -> draft
    replies.append({"lines": [{"name": "Ken", "text": "anyone selling fruits"}, {"name": "Tom", "text": "tompro u there?"}], "to_me": True,
                    "reply": ["ya whats up", "call me at 0912345678"], "memory": [{"who": "Tom", "note": "bạn thân, hay rủ farm"}], "why": "Tom gọi bạn"})
    e._process(img)
    assert e.draft and e.draft["msgs"] == ["ya whats up"], e.draft
    assert e.mem.people["Tom"] == ["bạn thân, hay rủ farm"]
    # send (clipboard target, no windows) -> recorded as ME? clipboard is copy only
    # 3) only my own line appeared -> no new reply
    replies.append({"lines": [{"name": "Tom", "text": "tompro u there?"}, {"name": "TomPro", "text": "ya whats up"}], "to_me": False, "reply": ["lol"], "why": "x"})
    e.draft = None
    e._process(img); assert e.draft is None, "must not answer own message"
    # 4) bad JSON from AI doesn't crash
    replies.append("garbage {")
    e.ai.generate = lambda *a, **k: "garbage {"
    e._process(img); assert e.draft is None
    print("transcript:", e.mem.transcript_text())
    print("events:", [x["k"] + ":" + x["x"] for x in e.events])
    print("toasts:", ui.toasts)
    print("ENGINE OK")
run()
