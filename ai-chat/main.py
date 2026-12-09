"""Roblox Translate desktop: the same translator page + AI Chat (snip a chat area,
AI reads it, replies as you, sends to Roblox PC / MuMu / Discord). One app."""
import json
import os
import shutil
import sys
import threading
import time
import traceback

import core
import winapi
from core import Memory, Gemini, RateLimiter, log

VERSION = "1.0.0"
BASE = getattr(sys, "_MEIPASS", os.path.dirname(os.path.abspath(__file__)))


class Engine:
    """Capture -> change detection -> Gemini (read + decide + reply) -> send."""

    def __init__(self, ui, push):
        self.ui = ui
        self.push = push  # push(state_dict) to the page
        self.cfg = core.load_config()
        self.mem = Memory()
        self.ai = Gemini(lambda: self.cfg.get("keys", []))
        self.rl = RateLimiter()
        self.running = False
        self.busy = False
        self.draft = None  # {"msgs": [...], "why": str, "t": time}
        self.status = "Chưa bật"
        self.events = []  # recent activity for the page
        self.last_sent = []
        self.first_look = True
        self.lock = threading.Lock()
        self.pending = None
        self.stop_evt = threading.Event()
        self.worker = None

    # ---------------- state
    def save_cfg(self):
        core.save_json(core.CONFIG_PATH, self.cfg)

    def note(self, kind, text):
        self.events.append({"t": time.strftime("%H:%M:%S"), "k": kind, "x": text})
        self.events = self.events[-60:]
        log(kind, text)

    def set_status(self, s):
        self.status = s
        self.emit()

    def state(self):
        c = {k: v for k, v in self.cfg.items() if k != "keys"}
        return {
            "version": VERSION, "cfg": c, "running": self.running, "status": self.status,
            "draft": self.draft, "events": self.events[-40:], "people": self.mem.people,
            "transcript": self.mem.transcript[-25:], "model": self.ai.last_model,
            "hasKeys": bool(self.cfg.get("keys")),
        }

    def emit(self):
        try:
            self.push(self.state())
        except Exception:
            pass

    # ---------------- control
    def start(self):
        if not self.cfg.get("keys"):
            self.note("err", "Chưa có key Gemini. Dán key trong ⚙ của tab Dịch.")
            return self.set_status("Thiếu key")
        if not self.cfg.get("region"):
            self.note("info", "Chưa chọn vùng chat, khoanh vùng trước nhé.")
            return self.pick_region(then_start=True)
        if self.cfg["target"] == "mumu" and not self._adb_ready():
            return
        self.running = True
        self.first_look = True
        self.stop_evt.clear()
        self._frame()
        if not self.worker or not self.worker.is_alive():
            self.worker = threading.Thread(target=self._loop, daemon=True)
            self.worker.start()
        self.set_status("Đang đọc chat…")
        self.ui.toast("AI Chat đã bật", "", "F6 tắt · F8 gửi nháp · Ctrl+F8 bỏ · F7 dịch vùng", timeout=3)

    def stop(self):
        self.running = False
        self.stop_evt.set()
        self.ui.hide_frame()
        self.draft = None
        self.ui.hide_toast()
        self.set_status("Đã tắt")

    def toggle(self):
        self.stop() if self.running else self.start()

    def _frame(self):
        r = self.cfg.get("region")
        if r and self.cfg.get("source", "screen") == "screen":
            self.ui.show_frame(r, "#ff6b6b" if self.running else "#a0a4ad", "AI đang đọc" if self.running else "vùng chat (đang tắt)")

    def pick_region(self, then_start=False):
        was = self.running
        self.ui.hide_frame()

        def done(rect):
            if rect:
                self.cfg["region"] = list(rect)
                self.cfg["source"] = "screen"
                self.save_cfg()
                self.note("info", f"Đã chọn vùng {rect[2]}×{rect[3]}")
                self.first_look = True
            self._frame()
            self.emit()
            if rect and (then_start or was) and not self.running:
                self.start()

        # give the app window a moment to get out of the way
        threading.Timer(0.25, lambda: self.ui.snip(done)).start()

    # ---------------- capture
    def capture(self):
        r = self.cfg["region"]
        if self.cfg.get("source") == "adb":
            img = winapi.adb_screencap(self.cfg["adb_path"], self.cfg["adb_serial"])
            return img.crop((r[0], r[1], r[0] + r[2], r[1] + r[3]))
        from overlay import grab
        return grab(tuple(r))[0]

    def _loop(self):
        stable_sig, last_sig, changed_at = None, None, 0
        poll = 0.35
        while not self.stop_evt.is_set():
            try:
                if not self.running:
                    time.sleep(0.3)
                    continue
                img = self.capture()
                sig = core.frame_signature(img)
                now = time.time()
                if core.frame_diff(sig, last_sig) > 1.5:
                    changed_at = now  # still moving (new line sliding in, chat fading...)
                last_sig = sig
                settled = now - changed_at > 0.3
                if settled and core.frame_diff(sig, stable_sig) > 2.5 and not self.busy:
                    stable_sig = sig
                    self.busy = True
                    threading.Thread(target=self._process, args=(img,), daemon=True).start()
                time.sleep(poll if self.cfg.get("source") != "adb" else 0.9)
            except Exception as e:
                self.note("err", f"Lỗi chụp màn hình: {e}")
                time.sleep(2)

    # ---------------- think
    def _process(self, img, reroll=False):
        t0 = time.time()
        try:
            self.set_status("AI đang đọc…")
            parts = [core.image_part(img), {"text": core.chat_user_text(self.cfg, self.mem, self.last_sent) + ("\n\nwrite a DIFFERENT reply than before." if reroll else "")}]
            raw = self.ai.generate(core.chat_system_prompt(self.cfg), parts, core.CHAT_SCHEMA, brain=self.cfg.get("brain", "smart"), temperature=1.0 if reroll else 0.85)
            data = core.parse_json_loose(raw) or {}
            names = core.my_names(self.cfg)
            visible = [{"name": (l.get("name") or "").strip(), "text": (l.get("text") or "").strip()} for l in data.get("lines", []) if l.get("text")]
            fresh = core.new_lines([{"name": l.get("name"), "text": l.get("text")} for l in self.mem.transcript], visible) if not reroll else []
            for l in fresh:
                l["me"] = core.is_me(l, names)
            if fresh:
                self.mem.add_lines(fresh)
            for m in data.get("memory") or []:
                self.mem.add_note(m.get("who"), m.get("note"))
            self.mem.save()
            first = self.first_look
            self.first_look = False
            others = [l for l in fresh if not l["me"] and not core.is_system(l)]
            msgs = [core.clean_reply(x, self.cfg) for x in (data.get("reply") or [])]
            msgs = [m for m in msgs if m][:2]
            why = (data.get("why") or "").strip()
            ms = int((time.time() - t0) * 1000)
            if others:
                self.note("read", " · ".join(f"{l['name']}: {l['text']}" for l in others[-3:]))
            if not reroll and not others:
                self.set_status("Đang đọc chat…" if self.running else "Đã tắt")
                return
            if not msgs:
                self.note("skip", f"Không cần trả lời — {why}" if why else "Không cần trả lời")
                self.set_status("Đang đọc chat…")
                return
            if first and not data.get("to_me") and self.cfg.get("policy") != "all":
                self.note("skip", "Lần đầu nhìn: bỏ qua tin cũ")
                self.set_status("Đang đọc chat…")
                return
            self.draft = {"msgs": msgs, "why": why, "t": time.time(), "ms": ms, "incoming": sum(len(l["text"]) for l in others)}
            self.note("draft", " / ".join(msgs) + f"  ({ms}ms)")
            self._handle_draft()
        except core.QuotaError as e:
            self.note("err", str(e))
            self.set_status("Hết lượt AI, đang đợi…")
        except ConnectionError as e:
            self.note("err", str(e))
            self.set_status("Mất mạng, đang thử lại…")
        except Exception as e:
            self.note("err", f"Lỗi: {e}")
            log(traceback.format_exc())
        finally:
            self.busy = False
            self.emit()

    def reroll(self):
        if self.busy or not self.cfg.get("region"):
            return
        self.busy = True
        threading.Thread(target=lambda: self._process(self.capture(), reroll=True), daemon=True).start()

    # ---------------- act
    def _handle_draft(self):
        d = self.draft
        mode = self.cfg.get("mode", "hotkey")
        text = "\n".join(d["msgs"])
        if mode == "auto":
            if not self.rl.ok(int(self.cfg.get("max_per_min", 6))):
                self.note("skip", "Đang chờ để không gửi dồn dập (chống spam)")
                self.ui.toast("AI muốn trả lời (chờ chống spam)", text, "F8 gửi ngay · Ctrl+F8 bỏ", timeout=20)
                return
            delay = core.human_delay(d["msgs"], d["incoming"], self.cfg.get("speed", "human"))
            self.ui.toast("Sẽ tự gửi", text, f"sau {delay:.1f}s · Ctrl+F8 để huỷ", color="#18a058", timeout=delay + 3)
            threading.Thread(target=self._auto_send, args=(d, delay), daemon=True).start()
        elif mode == "hotkey":
            self.ui.toast("AI đã viết xong", text, (d["why"] + " · " if d["why"] else "") + "F8 gửi · Ctrl+F8 bỏ",
                          timeout=30, actions=[("Gửi (F8)", self.send_draft), ("Viết lại", self.reroll), ("Bỏ", self.skip_draft)])
        else:
            self.ui.toast("Gợi ý trả lời", text, "F8 copy · Ctrl+F8 bỏ", timeout=30, actions=[("Copy (F8)", self.send_draft), ("Viết lại", self.reroll)])
        self.set_status("Có câu nháp")

    def _auto_send(self, d, delay):
        time.sleep(delay)
        if self.draft is d and self.running:
            self.send_draft(auto=True)

    def skip_draft(self):
        if self.draft:
            self.note("skip", "Đã bỏ câu nháp")
        self.draft = None
        self.ui.hide_toast()
        self.set_status("Đang đọc chat…" if self.running else "Đã tắt")

    def send_draft(self, auto=False):
        d = self.draft
        if not d:
            return
        target = self.cfg.get("target", "roblox")
        if self.cfg.get("mode") == "suggest" and not auto:
            target = "clipboard"
        threading.Thread(target=self._send, args=(d, target, auto), daemon=True).start()

    def _wait_idle(self, need_ms, max_s):
        end = time.time() + max_s
        while time.time() < end:
            if winapi.idle_ms() >= need_ms:
                return True
            time.sleep(0.1)
        return False

    def _send(self, d, target, auto):
        msgs = d["msgs"]
        try:
            if target == "clipboard":
                winapi.clip_set(" ".join(msgs))
                self.note("sent", "Đã copy: " + " ".join(msgs))
            elif target == "mumu":
                for m in msgs:
                    winapi.adb_send(self.cfg["adb_path"], self.cfg["adb_serial"], self.cfg.get("mumu_tap"), core.strip_vi(m))
                    time.sleep(0.6)
            elif target == "roblox":
                # only type into Roblox, and only when you are not pressing keys (so your game is not interrupted)
                waited = 0
                while not winapi.roblox_focused():
                    if waited == 0:
                        self.ui.toast("Đợi Roblox", " / ".join(msgs), "Mở cửa sổ Roblox lên là gửi", color="#e0a100", timeout=0)
                    time.sleep(0.3)
                    waited += 0.3
                    if waited > (60 if auto else 20) or self.draft is not d:
                        self.note("skip", "Không thấy cửa sổ Roblox, đã huỷ gửi")
                        self.ui.hide_toast()
                        return
                if not self._wait_idle(650, 15 if auto else 3):
                    self.note("skip", "Bạn đang bấm phím liên tục, gửi luôn")
                for i, m in enumerate(msgs):
                    winapi.send_to_roblox(m, self.cfg.get("send_method", "paste"))
                    if i < len(msgs) - 1:
                        time.sleep(0.9 + len(msgs[i + 1]) * 0.03)
            else:  # active window (Discord, web chat...)
                if "roblox translate" in winapi.foreground_title().lower():
                    self.note("skip", "Đang mở chính app này, chuyển sang cửa sổ chat rồi bấm F8")
                    return
                self._wait_idle(500, 10 if auto else 2)
                for m in msgs:
                    winapi.send_to_window(m, self.cfg.get("send_method", "paste"))
                    time.sleep(0.7)
            if target != "clipboard":
                self.rl.mark()
                me = (core.my_names(self.cfg) or ["ME"])[0]
                self.mem.add_lines([{"name": me, "text": m, "me": True} for m in msgs])
                self.mem.save()
                self.last_sent = (self.last_sent + msgs)[-6:]
                self.note("sent", " / ".join(msgs))
            self.ui.toast("Đã gửi ✓" if target != "clipboard" else "Đã copy ✓", " / ".join(msgs), "", color="#18a058", timeout=2.5)
        except Exception as e:
            self.note("err", f"Gửi lỗi: {e}")
            log(traceback.format_exc())
        finally:
            if self.draft is d:
                self.draft = None
            self.set_status("Đang đọc chat…" if self.running else "Đã tắt")

    # ---------------- snip translate (F7)
    def snip_translate(self):
        def done(rect):
            if not rect:
                return
            self.ui.toast("Đang dịch…", "", "", timeout=10)

            def work():
                try:
                    from overlay import grab
                    img = grab(rect)[0]
                    raw = self.ai.generate(core.TRANSLATE_SYSTEM, [core.image_part(img), {"text": "translate this"}], core.TRANSLATE_SCHEMA, brain="fast", temperature=0.4)
                    d = core.parse_json_loose(raw) or {"translation": raw}
                    body = d.get("translation", "").strip()
                    self.note("tr", body.replace("\n", " / "))
                    self.ui.toast("Dịch vùng", body, d.get("slang", ""), timeout=25,
                                  actions=[("Copy", lambda: winapi.clip_set(body)), ("Đóng", lambda: None)])
                except Exception as e:
                    self.ui.toast("Dịch lỗi", str(e), "", color="#e5382e", timeout=6)
                self.emit()

            threading.Thread(target=work, daemon=True).start()

        threading.Timer(0.15, lambda: self.ui.snip(done, "Khoanh vùng chữ cần dịch · Esc để huỷ")).start()

    # ---------------- MuMu / ADB
    def _adb_ready(self):
        p = winapi.find_adb(self.cfg.get("adb_path", ""))
        if not p:
            self.note("err", "Không tìm thấy adb của MuMu. Bấm 'Chọn adb.exe' (thường ở thư mục MuMu\\shell).")
            self.set_status("Thiếu adb")
            return False
        self.cfg["adb_path"] = p
        serial = winapi.adb_connect(p)
        if not serial:
            self.note("err", "Không kết nối được MuMu. Mở MuMu trước, bật ADB trong cài đặt MuMu nếu cần.")
            self.set_status("Chưa nối MuMu")
            return False
        self.cfg["adb_serial"] = serial
        self.save_cfg()
        self.note("info", f"Đã nối MuMu ({serial})")
        return True

    def mumu_setup(self, what):
        def work():
            if not self._adb_ready():
                return self.emit()
            img = winapi.adb_screencap(self.cfg["adb_path"], self.cfg["adb_serial"])
            if what == "region":
                def done(r):
                    if r:
                        self.cfg["region"], self.cfg["source"] = list(r), "adb"
                        self.ui.hide_frame()
                        self.save_cfg()
                        self.note("info", "Đã chọn vùng chat trong MuMu (đọc ngầm, MuMu bị che cũng được)")
                    self.emit()
                self.ui.pick_on_image(img, "rect", "Kéo khoanh khung chat Roblox trong MuMu · Esc huỷ", done)
            else:
                def done(pt):
                    if pt:
                        self.cfg["mumu_tap"] = list(pt)
                        self.save_cfg()
                        self.note("info", f"Đã lưu vị trí ô nhập chat {pt}")
                    self.emit()
                self.ui.pick_on_image(img, "point", "Bấm vào Ô NHẬP CHAT của Roblox trong MuMu · Esc huỷ", done)
        threading.Thread(target=work, daemon=True).start()


class Bridge:
    """Methods callable from the page: await pywebview.api.<name>(...)."""

    def __init__(self):
        self.engine = None
        self.window = None

    def state(self):
        return self.engine.state()

    def set_cfg(self, patch):
        e = self.engine
        allowed = set(core.DEFAULTS) | {"source"}
        for k, v in (patch or {}).items():
            if k in allowed:
                e.cfg[k] = v
        e.save_cfg()
        e._frame() if e.cfg.get("region") else None
        return e.state()

    def set_keys(self, keys):
        self.engine.cfg["keys"] = [k for k in keys if isinstance(k, str) and len(k) > 20]
        self.engine.ai.bad.clear()
        self.engine.save_cfg()
        return True

    def start(self):
        self.engine.start()
        return self.engine.state()

    def stop(self):
        self.engine.stop()
        return self.engine.state()

    def pick_region(self):
        self.engine.pick_region()

    def send_draft(self):
        self.engine.send_draft()

    def skip_draft(self):
        self.engine.skip_draft()

    def reroll(self):
        self.engine.reroll()

    def snip_translate(self):
        self.engine.snip_translate()

    def mumu(self, what):
        self.engine.mumu_setup(what)

    def pick_adb(self):
        r = self.window.create_file_dialog(0, file_types=("adb (*.exe)", "All files (*.*)"))
        if r:
            self.engine.cfg["adb_path"] = r[0]
            self.engine.save_cfg()
        return self.engine.state()

    def forget(self, who):
        e = self.engine
        if who == "*":
            e.mem.clear()
            e.note("info", "Đã xoá toàn bộ bộ nhớ")
        else:
            e.mem.people.pop(who, None)
            e.mem.save()
        return e.state()

    def open_folder(self):
        os.startfile(core.APP_DIR) if hasattr(os, "startfile") else None


def install_web():
    """Copy the page to a fixed folder so the page's saved data (keys, history) persists between runs."""
    src = os.path.join(BASE, "web")
    dst = os.path.join(core.APP_DIR, "web")
    os.makedirs(dst, exist_ok=True)
    for f in os.listdir(src):
        shutil.copy2(os.path.join(src, f), os.path.join(dst, f))
    return os.path.join(dst, "index.html")


def selftest():
    """Run in CI on Windows: exercises the native pieces without user input."""
    out = []
    try:
        winapi.set_dpi_aware()
        from overlay import UiThread, grab
        ui = UiThread()
        ui.start()
        ui.ready.wait(5)
        img, origin = grab((0, 0, 300, 200))
        out.append(f"grab {img.size} ok")
        ui.show_frame((100, 100, 300, 200))
        ui.toast("selftest", "hello", "hint", timeout=2)
        time.sleep(1.5)
        out.append(f"frame {'ok' if ui.frame else 'missing'}")
        out.append(f"idle {winapi.idle_ms()}")
        out.append(f"clip {winapi.clip_set('rt selftest') and winapi.clip_get() == 'rt selftest'}")
        out.append(f"new_lines {core.new_lines([{'name':'a','text':'hi'}], [{'name':'a','text':'hi'},{'name':'b','text':'yo'}])}")
        out.append("web " + install_web())
        out.append("PASS")
    except Exception:
        out.append("FAIL " + traceback.format_exc())
    with open(os.path.join(os.getcwd(), "selftest.txt"), "w", encoding="utf-8") as f:
        f.write("\n".join(out))
    os._exit(0)


def main():
    if "--selftest" in sys.argv:
        return selftest()
    winapi.set_dpi_aware()
    import webview
    from overlay import UiThread

    ui = UiThread()
    ui.start()
    ui.ready.wait(5)
    bridge = Bridge()
    holder = {}

    def push(state):
        w = holder.get("w")
        if w:
            w.evaluate_js("window.rtAI&&window.rtAI.onState(%s)" % json.dumps(state, ensure_ascii=False))

    engine = Engine(ui, push)
    bridge.engine = engine

    def on_hotkey(name):
        {"toggle": engine.toggle, "translate": engine.snip_translate, "send": engine.send_draft,
         "skip": engine.skip_draft, "region": engine.pick_region}[name]()

    hk = winapi.Hotkeys({
        "toggle": (0, winapi.VK_F["F6"]),
        "translate": (0, winapi.VK_F["F7"]),
        "send": (0, winapi.VK_F["F8"]),
        "skip": (winapi.MOD_CONTROL, winapi.VK_F["F8"]),
        "region": (winapi.MOD_CONTROL, winapi.VK_F["F6"]),
    }, on_hotkey)
    hk.start()
    threading.Timer(1.0, lambda: [engine.note('err', f'Phím tắt {n} đang bị app khác dùng') for n in hk.failed]).start()

    url = install_web()
    log("starting webview", url, "webview", getattr(webview, "__version__", "?"))
    w = webview.create_window("Roblox Translate", url="file:///" + url.replace("\\", "/"), js_api=bridge,
                              width=460, height=760, min_size=(340, 480), background_color="#f6f4ef")
    bridge.window = w
    holder["w"] = w
    if engine.cfg.get("region"):
        engine._frame()
    def ui_check(win):
        """--selftest-ui: open the real window, confirm the page talks to Python, then close."""
        res = ["ui"]
        try:
            log("ui_check start, waiting loaded")
            res.append("loaded " + str(win.events.loaded.wait(40)))
            log("loaded", res[-1])
            for _ in range(60):
                time.sleep(0.5)
                try:
                    if win.evaluate_js("document.body.classList.contains('desk')"):
                        break
                except Exception:
                    pass
            res.append("desk " + str(win.evaluate_js("document.body.classList.contains('desk')")))
            win.evaluate_js("document.querySelector('#tAi').click()")
            time.sleep(1)
            res.append("tab " + str(win.evaluate_js("document.body.classList.contains('aion')")))
            res.append("status " + str(win.evaluate_js("document.querySelector('#aiStatus').textContent")))
            res.append("PASS" if "desk True" in res and "tab True" in res else "FAIL")
        except Exception:
            res.append("FAIL " + traceback.format_exc())
        with open(os.path.join(os.getcwd(), "selftest-ui.txt"), "w", encoding="utf-8") as f:
            f.write("\n".join(res))
        win.destroy()

    kw = {"func": ui_check, "args": (w,)} if "--selftest-ui" in sys.argv else {}
    webview.start(private_mode=False, storage_path=os.path.join(core.APP_DIR, "webview"), **kw)
    engine.stop()
    os._exit(0)


if __name__ == "__main__":
    try:
        main()
    except Exception:
        log("FATAL", traceback.format_exc())
        raise
