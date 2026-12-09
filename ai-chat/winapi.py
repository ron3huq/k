"""Windows-only helpers (ctypes): DPI, idle time, overlay styles, capture exclusion,
global hotkeys, keyboard input, clipboard, ADB for MuMu. Safe to import elsewhere (no-ops)."""
import ctypes
import os
import re
import shutil
import subprocess
import sys
import threading
import time

IS_WIN = sys.platform == "win32"

if IS_WIN:
    from ctypes import wintypes

    user32 = ctypes.WinDLL("user32", use_last_error=True)
    kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)

    ULONG_PTR = ctypes.c_size_t

    class KEYBDINPUT(ctypes.Structure):
        _fields_ = [("wVk", wintypes.WORD), ("wScan", wintypes.WORD), ("dwFlags", wintypes.DWORD), ("time", wintypes.DWORD), ("dwExtraInfo", ULONG_PTR)]

    class MOUSEINPUT(ctypes.Structure):
        _fields_ = [("dx", wintypes.LONG), ("dy", wintypes.LONG), ("mouseData", wintypes.DWORD), ("dwFlags", wintypes.DWORD), ("time", wintypes.DWORD), ("dwExtraInfo", ULONG_PTR)]

    class _INPUTUNION(ctypes.Union):
        _fields_ = [("ki", KEYBDINPUT), ("mi", MOUSEINPUT)]

    class INPUT(ctypes.Structure):
        _fields_ = [("type", wintypes.DWORD), ("u", _INPUTUNION)]

    class LASTINPUTINFO(ctypes.Structure):
        _fields_ = [("cbSize", wintypes.UINT), ("dwTime", wintypes.DWORD)]

    user32.SendInput.argtypes = (wintypes.UINT, ctypes.POINTER(INPUT), ctypes.c_int)
    user32.GetForegroundWindow.restype = wintypes.HWND
    user32.GetWindowTextW.argtypes = (wintypes.HWND, wintypes.LPWSTR, ctypes.c_int)
    user32.GetParent.argtypes = (wintypes.HWND,)
    user32.GetParent.restype = wintypes.HWND
    user32.GetWindowLongW.argtypes = (wintypes.HWND, ctypes.c_int)
    user32.SetWindowLongW.argtypes = (wintypes.HWND, ctypes.c_int, ctypes.c_long)
    user32.SetWindowDisplayAffinity.argtypes = (wintypes.HWND, wintypes.DWORD)
    user32.OpenClipboard.argtypes = (wintypes.HWND,)
    user32.SetClipboardData.argtypes = (wintypes.UINT, wintypes.HANDLE)
    user32.SetClipboardData.restype = wintypes.HANDLE
    user32.GetClipboardData.argtypes = (wintypes.UINT,)
    user32.GetClipboardData.restype = wintypes.HANDLE
    user32.RegisterHotKey.argtypes = (wintypes.HWND, ctypes.c_int, wintypes.UINT, wintypes.UINT)
    kernel32.GlobalAlloc.argtypes = (wintypes.UINT, ctypes.c_size_t)
    kernel32.GlobalAlloc.restype = wintypes.HGLOBAL
    kernel32.GlobalLock.argtypes = (wintypes.HGLOBAL,)
    kernel32.GlobalLock.restype = wintypes.LPVOID
    kernel32.GlobalUnlock.argtypes = (wintypes.HGLOBAL,)

INPUT_KEYBOARD = 1
KEYEVENTF_KEYUP = 0x2
KEYEVENTF_UNICODE = 0x4
VK = {"enter": 0x0D, "ctrl": 0x11, "shift": 0x10, "alt": 0x12, "v": 0x56, "slash": 0xBF, "esc": 0x1B, "back": 0x08}


def set_dpi_aware():
    if not IS_WIN:
        return
    try:
        ctypes.windll.shcore.SetProcessDpiAwareness(2)
    except Exception:
        try:
            user32.SetProcessDPIAware()
        except Exception:
            pass


def idle_ms():
    """Milliseconds since the last keyboard/mouse input anywhere on the PC."""
    if not IS_WIN:
        return 10**9
    li = LASTINPUTINFO(ctypes.sizeof(LASTINPUTINFO), 0)
    user32.GetLastInputInfo(ctypes.byref(li))
    return (kernel32.GetTickCount() - li.dwTime) & 0xFFFFFFFF


def foreground_title():
    if not IS_WIN:
        return ""
    h = user32.GetForegroundWindow()
    buf = ctypes.create_unicode_buffer(256)
    user32.GetWindowTextW(h, buf, 256)
    return buf.value


def toplevel_hwnd(tk_widget):
    if not IS_WIN:
        return 0
    return user32.GetParent(tk_widget.winfo_id()) or tk_widget.winfo_id()


GWL_EXSTYLE = -20
WS_EX_LAYERED, WS_EX_TRANSPARENT, WS_EX_TOOLWINDOW, WS_EX_NOACTIVATE, WS_EX_TOPMOST = 0x80000, 0x20, 0x80, 0x08000000, 0x8


def style_overlay(tk_widget, click_through=True):
    """Make a tk window float without stealing focus; optionally let clicks pass through."""
    if not IS_WIN:
        return
    h = toplevel_hwnd(tk_widget)
    ex = user32.GetWindowLongW(h, GWL_EXSTYLE)
    ex |= WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE | WS_EX_TOPMOST | WS_EX_LAYERED
    if click_through:
        ex |= WS_EX_TRANSPARENT
    user32.SetWindowLongW(h, GWL_EXSTYLE, ex)


def exclude_from_capture(tk_widget):
    """Windows 10 2004+: the window is invisible to screenshots (so the red frame is never read by the AI)."""
    if not IS_WIN:
        return False
    return bool(user32.SetWindowDisplayAffinity(toplevel_hwnd(tk_widget), 0x11))


# ---------------------------------------------------------------- keyboard
def _key(vk=0, scan=0, flags=0):
    i = INPUT(type=INPUT_KEYBOARD)
    i.u.ki = KEYBDINPUT(vk, scan, flags, 0, 0)
    return i


def _send(inputs):
    arr = (INPUT * len(inputs))(*inputs)
    user32.SendInput(len(inputs), arr, ctypes.sizeof(INPUT))


def tap(*names):
    """Press keys together, e.g. tap('ctrl','v')."""
    vks = [VK[n] for n in names]
    _send([_key(v) for v in vks] + [_key(v, flags=KEYEVENTF_KEYUP) for v in reversed(vks)])


def type_unicode(text, per_char=0.0):
    for ch in text:
        code = ord(ch)
        _send([_key(0, code, KEYEVENTF_UNICODE), _key(0, code, KEYEVENTF_UNICODE | KEYEVENTF_KEYUP)])
        if per_char:
            time.sleep(per_char)


# ---------------------------------------------------------------- clipboard
CF_UNICODETEXT = 13


def _open_clip():
    for _ in range(20):
        if user32.OpenClipboard(None):
            return True
        time.sleep(0.02)
    return False


def clip_get():
    if not IS_WIN or not _open_clip():
        return None
    try:
        h = user32.GetClipboardData(CF_UNICODETEXT)
        if not h:
            return None
        p = kernel32.GlobalLock(h)
        try:
            return ctypes.wstring_at(p)
        finally:
            kernel32.GlobalUnlock(h)
    finally:
        user32.CloseClipboard()


def clip_set(text):
    if not IS_WIN or not _open_clip():
        return False
    try:
        user32.EmptyClipboard()
        data = ctypes.create_unicode_buffer(text)
        size = ctypes.sizeof(data)
        h = kernel32.GlobalAlloc(0x0002, size)
        p = kernel32.GlobalLock(h)
        ctypes.memmove(p, data, size)
        kernel32.GlobalUnlock(h)
        return bool(user32.SetClipboardData(CF_UNICODETEXT, h))
    finally:
        user32.CloseClipboard()


def paste_text(text, restore=True):
    old = clip_get() if restore else None
    clip_set(text)
    time.sleep(0.03)
    tap("ctrl", "v")
    if restore and old is not None:
        def back():
            time.sleep(0.5)
            clip_set(old)
        threading.Thread(target=back, daemon=True).start()


def send_to_roblox(text, method="paste"):
    """Open Roblox chat with '/', put the text, press Enter. Roblox must be the foreground window."""
    tap("slash")
    time.sleep(0.12)
    if method == "type":
        type_unicode(text, 0.012)
    else:
        paste_text(text)
    time.sleep(0.08)
    tap("enter")


def send_to_window(text, method="paste"):
    if method == "type":
        type_unicode(text, 0.012)
    else:
        paste_text(text)
    time.sleep(0.08)
    tap("enter")


def roblox_focused():
    return foreground_title().strip().lower() == "roblox"


# ---------------------------------------------------------------- global hotkeys
MOD_ALT, MOD_CONTROL, MOD_SHIFT, MOD_NOREPEAT = 1, 2, 4, 0x4000
VK_F = {f"F{i}": 0x6F + i for i in range(1, 13)}


class Hotkeys(threading.Thread):
    """RegisterHotKey on its own thread; callback(name) is called from that thread."""

    def __init__(self, combos, callback):
        super().__init__(daemon=True)
        self.combos = combos  # {name: (mods, vk)}
        self.callback = callback
        self.failed = []

    def run(self):
        if not IS_WIN:
            return
        ids = {}
        for i, (name, (mods, vk)) in enumerate(self.combos.items(), 1):
            if user32.RegisterHotKey(None, i, mods | MOD_NOREPEAT, vk):
                ids[i] = name
            else:
                self.failed.append(name)
        msg = wintypes.MSG()
        while user32.GetMessageW(ctypes.byref(msg), None, 0, 0) != 0:
            if msg.message == 0x0312 and msg.wParam in ids:
                try:
                    self.callback(ids[msg.wParam])
                except Exception:
                    pass


# ---------------------------------------------------------------- ADB (MuMu / other emulators)
NO_WINDOW = 0x08000000 if IS_WIN else 0
MUMU_PORTS = ["127.0.0.1:16384", "127.0.0.1:16416", "127.0.0.1:7555", "127.0.0.1:5555", "127.0.0.1:62001", "127.0.0.1:21503"]
ADB_GUESSES = [
    r"C:\Program Files\Netease\MuMuPlayer-12.0\shell\adb.exe",
    r"C:\Program Files\Netease\MuMu Player 12\shell\adb.exe",
    r"C:\Program Files\Netease\MuMuPlayer\shell\adb.exe",
    r"C:\Program Files\Netease\MuMu\emulator\nemu9\vmonitor\bin\adb_server.exe",
    r"C:\Program Files (x86)\MuMu\emulator\nemu\vmonitor\bin\adb_server.exe",
    r"D:\Program Files\Netease\MuMuPlayer-12.0\shell\adb.exe",
    r"C:\Program Files\BlueStacks_nxt\HD-Adb.exe",
    r"C:\LDPlayer\LDPlayer9\adb.exe",
]


def find_adb(saved=""):
    for p in [saved, shutil.which("adb") or ""] + ADB_GUESSES:
        if p and os.path.isfile(p):
            return p
    return ""


def adb(adb_path, serial, *args, timeout=8, binary=False):
    cmd = [adb_path] + (["-s", serial] if serial else []) + list(args)
    r = subprocess.run(cmd, capture_output=True, timeout=timeout, creationflags=NO_WINDOW)
    return r.stdout if binary else r.stdout.decode("utf-8", "ignore")


def adb_connect(adb_path):
    """Return a working device serial (tries MuMu/other emulator ports)."""
    out = adb(adb_path, "", "devices")
    devs = [l.split()[0] for l in out.splitlines()[1:] if l.strip().endswith("device")]
    if devs:
        return devs[0]
    for port in MUMU_PORTS:
        try:
            o = adb(adb_path, "", "connect", port, timeout=4)
            if "connected" in o and "cannot" not in o:
                return port
        except subprocess.TimeoutExpired:
            continue
    return ""


def adb_screencap(adb_path, serial):
    data = adb(adb_path, serial, "exec-out", "screencap", "-p", timeout=10, binary=True)
    from PIL import Image
    import io
    return Image.open(io.BytesIO(data))


def adb_escape(text):
    t = re.sub(r"[^\x20-\x7e]", "", text)  # adb 'input text' is ascii only
    t = t.replace("\\", "").replace("%", "")
    t = re.sub(r"([\"'`&|;<>()$*?~#!\[\]{}])", r"\\\1", t)
    return t.replace(" ", "%s")


def adb_send(adb_path, serial, tap_xy, text):
    if tap_xy:
        adb(adb_path, serial, "shell", "input", "tap", str(int(tap_xy[0])), str(int(tap_xy[1])))
        time.sleep(0.35)
    adb(adb_path, serial, "shell", "input", "text", adb_escape(text))
    time.sleep(0.1)
    adb(adb_path, serial, "shell", "input", "keyevent", "66")
