# -*- coding: utf-8 -*-
"""Giao dien web chay tren may ban: dan truyen + chon video mau -> bam nut -> ra video doc truyen."""
import os
from pathlib import Path

import streamlit as st

from pipeline import Config, VOICES, make_video, tts_sample, HERE, VIDEO_EXT

TEMPLATE_DIR = HERE / "video_mau"
TEMPLATE_DIR.mkdir(exist_ok=True)

st.set_page_config(page_title="Truyện Audio Studio", page_icon="🎧", layout="wide")
st.title("🎧 Truyện Audio Studio")
st.caption("Dán nội dung → chọn video mẫu có sẵn → bấm nút. App tự đọc, tự lặp video mẫu cho đủ dài, "
           "tự thêm nhạc nền, mục lục chương và ảnh bìa.")

# ------------------------------------------------------------------ cot trai: noi dung
col1, col2 = st.columns([3, 2])
with col1:
    title = st.text_input("Tiêu đề video", "")
    up = st.file_uploader("Hoặc tải tệp .txt", type=["txt"])
    default_text = up.read().decode("utf-8") if up else ""
    story = st.text_area(
        "Nội dung truyện",
        value=default_text, height=420,
        help="Dòng dạng 'Chương 1: ...' (hoặc bắt đầu bằng #) tự được nhận là tên chương và đưa vào mục lục.",
        placeholder="Chương 1: Mở đầu\nNgày xưa, ở một ngôi làng bên chân núi...\n\nChương 2: ...")

# ------------------------------------------------------------------ cot phai: video mau + giong
with col2:
    st.subheader("1. Video mẫu")
    new_tpl = st.file_uploader("Thêm video mẫu (lưu lại để dùng các lần sau)",
                               type=[e.strip(".") for e in VIDEO_EXT])
    if new_tpl is not None:
        dst = TEMPLATE_DIR / new_tpl.name
        if not dst.exists() or dst.stat().st_size != new_tpl.size:
            dst.write_bytes(new_tpl.getbuffer())
    templates = sorted(f.name for f in TEMPLATE_DIR.iterdir() if f.suffix.lower() in VIDEO_EXT)
    NO_TPL = "(Không dùng – nền tự tạo)"
    pick = st.selectbox("Chọn video mẫu", templates + [NO_TPL],
                        index=templates.index(new_tpl.name) if new_tpl is not None and new_tpl.name in templates else 0)
    bg_video = "" if pick == NO_TPL else str(TEMPLATE_DIR / pick)
    if bg_video:
        st.video(bg_video)
        bg_vol = st.slider("Âm thanh gốc của video mẫu", 0.0, 0.5, 0.0, 0.01,
                           help="0 = tắt tiếng gốc. Nâng lên nếu video mẫu có tiếng nấu ăn, mưa... muốn giữ lại.")
    else:
        bg_vol = 0.0
    st.caption(f"Video mẫu được lưu trong thư mục: {TEMPLATE_DIR}")

    st.subheader("2. Giọng đọc")
    labels = [v[1] for v in VOICES]
    voice = VOICES[labels.index(st.selectbox("Giọng", labels))][0]
    rate_n = st.slider("Tốc độ (%)", -30, 30, -5)
    pitch_n = st.slider("Cao độ (Hz)", -20, 20, 0)
    if st.button("🔊 Nghe thử 300 ký tự đầu"):
        if not story.strip():
            st.warning("Hãy dán truyện trước.")
        else:
            try:
                sample = " ".join(l for l in story.splitlines() if not l.startswith("#"))[:300]
                st.audio(tts_sample(sample, voice, f"{rate_n:+d}%", f"{pitch_n:+d}Hz"), format="audio/mp3")
            except Exception as e:
                st.error(f"Không tạo được giọng thử: {e}")

# ------------------------------------------------------------------ tuy chon them
with st.expander("Tuỳ chọn thêm (nhạc nền, lời chào, phụ đề...)"):
    c1, c2 = st.columns(2)
    with c1:
        music_up = st.file_uploader("Nhạc nền (mp3/wav) – tự nhỏ đi khi có giọng", type=["mp3", "wav", "m4a"])
        music_vol = st.slider("Âm lượng nhạc", 0.02, 0.4, 0.10)
        intro = st.text_area("Lời chào đầu video", "", height=70,
                             placeholder="Chào mừng các bạn đến với kênh ... Chúc các bạn nghe truyện vui vẻ.")
        outro = st.text_area("Lời kết cuối video", "", height=70,
                             placeholder="Cảm ơn các bạn đã lắng nghe. Hãy đăng ký kênh để nghe thêm truyện mới nhé.")
        read_titles = st.checkbox("Đọc to tên chương", True)
    with c2:
        subtitles = st.checkbox("Hiện phụ đề trên video", False,
                                help="Bật thì video phải render lại từng khung hình nên lâu hơn nhiều.")
        karaoke = st.checkbox("Phụ đề tô sáng từng từ", True, disabled=not subtitles)
        sub_pos = st.radio("Vị trí phụ đề", ["Dưới", "Giữa"], horizontal=True, disabled=not subtitles)
        waveform = st.checkbox("Sóng âm nhảy theo giọng", False)
        quality = st.radio("Chất lượng (khi phải render lại)", ["Nhanh (720p)", "Đẹp (1080p)"], horizontal=True)
        st.markdown("**Khi không dùng video mẫu**")
        orient = st.radio("Khổ video", ["Ngang 16:9", "Dọc 9:16"], horizontal=True)
        kw = st.text_input("Từ khóa video nền Pexels (tiếng Anh)", "rain, forest, night city")
        pexels = st.text_input("Khóa Pexels API (tuỳ chọn)", value=os.environ.get("PEXELS_API_KEY", ""),
                               type="password")

if bg_video and not subtitles and not waveform:
    st.info("⚡ Chế độ nhanh: giữ nguyên hình video mẫu, không render lại. Truyện dài vài tiếng vẫn xong trong vài phút "
            "(chủ yếu là thời gian tạo giọng đọc).")

if st.button("🎬 Tạo video", type="primary", use_container_width=True):
    if not story.strip():
        st.warning("Hãy dán nội dung truyện.")
        st.stop()
    music_path = ""
    if music_up is not None:
        mdir = HERE / "assets" / "music"; mdir.mkdir(parents=True, exist_ok=True)
        mp = mdir / music_up.name; mp.write_bytes(music_up.getbuffer()); music_path = str(mp)
    cfg = Config(
        title=title, voice=voice, rate=f"{rate_n:+d}%", pitch=f"{pitch_n:+d}Hz",
        orientation="portrait" if orient.startswith("Dọc") else "landscape",
        quality="hd" if quality.startswith("Đẹp") else "fast",
        keywords=[k.strip() for k in kw.split(",") if k.strip()], pexels_key=pexels.strip(),
        music_path=music_path, music_volume=music_vol,
        bg_video=bg_video, bg_audio_volume=bg_vol,
        subtitles=subtitles, karaoke=karaoke, waveform=waveform,
        sub_position="middle" if sub_pos == "Giữa" else "bottom",
        read_titles=read_titles, intro_text=intro, outro_text=outro)
    bar = st.progress(0.0); msg = st.empty()

    def cb(p, m):
        bar.progress(min(1.0, max(0.0, p))); msg.write(m)
    try:
        res = make_video(story, cfg, cb)
    except Exception as e:
        st.error(f"Lỗi: {e}")
        st.stop()
    st.success(f"Xong! Video dài {res['duration'] / 60:.1f} phút.")
    st.write("Thư mục kết quả:", res["dir"])
    vp = Path(res["video"])
    if vp.stat().st_size < 300 * 1024 * 1024:
        st.video(str(vp))
    else:
        st.info("Video lớn nên không xem trước trong trình duyệt. Hãy mở trực tiếp trong thư mục kết quả.")
    st.text_area("Mô tả + mục lục (copy dán vào YouTube)", Path(res["description"]).read_text(encoding="utf-8"), height=160)
    if Path(res["thumbnail"]).exists():
        st.image(res["thumbnail"], caption="Ảnh bìa gợi ý")
