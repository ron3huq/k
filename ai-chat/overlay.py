"""Tk on its own thread: the faint red dashed frame, the snipping selector,
the draft toast and image pickers (for MuMu). All calls are thread-safe (queued)."""
import queue
import threading
import tkinter as tk

import mss
from PIL import Image, ImageTk

import winapi

KEY = "#010203"  # transparent color key


def grab(rect=None):
    """Screenshot of rect (x, y, w, h) or the whole virtual screen -> PIL image, plus the origin."""
    with mss.mss() as sct:
        mon = sct.monitors[0] if rect is None else {"left": rect[0], "top": rect[1], "width": rect[2], "height": rect[3]}
        s = sct.grab(mon)
        return Image.frombytes("RGB", s.size, s.bgra, "raw", "BGRX"), (mon["left"], mon["top"])


class UiThread(threading.Thread):
    def __init__(self):
        super().__init__(daemon=True)
        self.q = queue.Queue()
        self.ready = threading.Event()
        self.frame = None
        self.toast_win = None

    # ---- thread plumbing
    def run(self):
        self.root = tk.Tk()
        self.root.withdraw()
        self.root.after(30, self._pump)
        self.ready.set()
        self.root.mainloop()

    def _pump(self):
        try:
            while True:
                fn, a, kw = self.q.get_nowait()
                try:
                    fn(*a, **kw)
                except Exception as e:  # never let one UI error kill the thread
                    import core
                    core.log("ui error", repr(e))
        except queue.Empty:
            pass
        self.root.after(30, self._pump)

    def call(self, fn, *a, **kw):
        self.q.put((fn, a, kw))

    # ---- red dashed frame around the watched region
    def show_frame(self, rect, color="#ff6b6b", label="AI đang đọc"):
        self.call(self._show_frame, rect, color, label)

    def hide_frame(self):
        self.call(self._hide_frame)

    def _hide_frame(self):
        if self.frame:
            self.frame.destroy()
            self.frame = None

    def _show_frame(self, rect, color, label):
        self._hide_frame()
        x, y, w, h = rect
        pad = 5
        top = 16
        win = tk.Toplevel(self.root)
        win.overrideredirect(True)
        win.attributes("-topmost", True)
        win.configure(bg=KEY)
        try:
            win.attributes("-transparentcolor", KEY)
            win.attributes("-alpha", 0.8)
        except tk.TclError:
            pass
        W, H = w + pad * 2, h + pad * 2 + top
        win.geometry(f"{W}x{H}+{x - pad}+{y - pad - top}")
        c = tk.Canvas(win, width=W, height=H, bg=KEY, highlightthickness=0)
        c.pack()
        c.create_rectangle(2, top + 2, W - 3, H - 3, outline=color, width=2, dash=(7, 5))
        c.create_text(4, top // 2 + 1, text="● " + label, anchor="w", fill=color, font=("Segoe UI", 8, "bold"))
        win.update_idletasks()
        winapi.style_overlay(win, click_through=True)
        winapi.exclude_from_capture(win)
        self.frame = win

    # ---- snipping selector over a frozen screenshot
    def snip(self, callback, hint="Kéo chuột khoanh vùng khung chat · Esc để huỷ"):
        self.call(self._snip, callback, hint)

    def _snip(self, callback, hint):
        img, (ox, oy) = grab()
        self._picker(img, "rect", hint, lambda r: callback(None if r is None else (r[0] + ox, r[1] + oy, r[2], r[3])), origin=(ox, oy), fullscreen=True)

    def pick_on_image(self, img, mode, hint, callback):
        """Show an image (e.g. MuMu screenshot) and let the user drag a rect or click a point (image coords)."""
        self.call(self._picker, img, mode, hint, callback)

    def _picker(self, img, mode, hint, callback, origin=(0, 0), fullscreen=False):
        win = tk.Toplevel(self.root)
        win.overrideredirect(fullscreen)
        win.attributes("-topmost", True)
        scale = 1.0
        if fullscreen:
            win.geometry(f"{img.width}x{img.height}+{origin[0]}+{origin[1]}")
        else:
            sw, sh = win.winfo_screenwidth() * 0.85, win.winfo_screenheight() * 0.8
            scale = min(1.0, sw / img.width, sh / img.height)
            win.title(hint)
        shown = img if scale == 1.0 else img.resize((int(img.width * scale), int(img.height * scale)))
        dim = Image.blend(shown.convert("RGB"), Image.new("RGB", shown.size, (0, 0, 0)), 0.35)
        photo = ImageTk.PhotoImage(dim)
        c = tk.Canvas(win, width=shown.width, height=shown.height, highlightthickness=0, cursor="crosshair")
        c.pack()
        c.create_image(0, 0, image=photo, anchor="nw")
        c._keep = photo
        c.create_rectangle(shown.width // 2 - 230, 14, shown.width // 2 + 230, 48, fill="#111318", outline="")
        c.create_text(shown.width // 2, 31, text=hint, fill="white", font=("Segoe UI", 11, "bold"))
        st = {"x": 0, "y": 0, "rect": None}
        done = {"v": False}

        def finish(val):
            if done["v"]:
                return
            done["v"] = True
            win.destroy()
            callback(val)

        def down(e):
            st["x"], st["y"] = e.x, e.y
            if mode == "point":
                finish((int(e.x / scale), int(e.y / scale)))

        def move(e):
            if mode != "rect":
                return
            if st["rect"]:
                c.delete(st["rect"])
            x0, y0, x1, y1 = min(st["x"], e.x), min(st["y"], e.y), max(st["x"], e.x), max(st["y"], e.y)
            st["rect"] = c.create_rectangle(x0, y0, x1, y1, outline="#ff6b6b", width=2, dash=(7, 5))

        def up(e):
            if mode != "rect":
                return
            x0, y0, x1, y1 = min(st["x"], e.x), min(st["y"], e.y), max(st["x"], e.x), max(st["y"], e.y)
            if x1 - x0 < 30 or y1 - y0 < 20:
                return
            finish((int(x0 / scale), int(y0 / scale), int((x1 - x0) / scale), int((y1 - y0) / scale)))

        c.bind("<ButtonPress-1>", down)
        c.bind("<B1-Motion>", move)
        c.bind("<ButtonRelease-1>", up)
        win.bind("<Escape>", lambda e: finish(None))
        win.protocol("WM_DELETE_WINDOW", lambda: finish(None))
        win.focus_force()
        win.grab_set()

    # ---- toast (draft reply / status), never steals focus from the game
    def toast(self, title, body="", hint="", color="#3b5bff", timeout=0, actions=None):
        self.call(self._toast, title, body, hint, color, timeout, actions or [])

    def hide_toast(self):
        self.call(self._hide_toast)

    def _hide_toast(self):
        if self.toast_win:
            self.toast_win.destroy()
            self.toast_win = None

    def _toast(self, title, body, hint, color, timeout, actions):
        self._hide_toast()
        win = tk.Toplevel(self.root)
        win.overrideredirect(True)
        win.attributes("-topmost", True)
        try:
            win.attributes("-alpha", 0.94)
        except tk.TclError:
            pass
        bg, fg, mute = "#16181e", "#f1f2f5", "#9aa0ab"
        f = tk.Frame(win, bg=bg, highlightthickness=2, highlightbackground=color, padx=12, pady=9)
        f.pack(fill="both", expand=True)
        tk.Label(f, text=title, bg=bg, fg=color, font=("Segoe UI", 9, "bold"), anchor="w").pack(fill="x")
        if body:
            tk.Label(f, text=body, bg=bg, fg=fg, font=("Consolas", 12), anchor="w", justify="left", wraplength=380).pack(fill="x", pady=(3, 2))
        if hint:
            tk.Label(f, text=hint, bg=bg, fg=mute, font=("Segoe UI", 8), anchor="w", justify="left", wraplength=380).pack(fill="x")
        if actions:
            row = tk.Frame(f, bg=bg)
            row.pack(fill="x", pady=(6, 0))
            for label, fn in actions:
                b = tk.Label(row, text=label, bg=color, fg="white", font=("Segoe UI", 9, "bold"), padx=10, pady=3, cursor="hand2")
                b.pack(side="left", padx=(0, 6))
                b.bind("<Button-1>", lambda e, fn=fn: (self._hide_toast(), fn()))
        win.update_idletasks()
        sw, sh = win.winfo_screenwidth(), win.winfo_screenheight()
        w, h = max(win.winfo_reqwidth(), 260), win.winfo_reqheight()
        win.geometry(f"{w}x{h}+{sw - w - 18}+{sh - h - 70}")
        winapi.style_overlay(win, click_through=False)
        winapi.exclude_from_capture(win)
        self.toast_win = win
        if timeout:
            win.after(int(timeout * 1000), lambda: self.toast_win is win and self._hide_toast())
