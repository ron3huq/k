TRUYEN AUDIO STUDIO - HUONG DAN (WINDOWS)
=========================================
Dan noi dung truyen + chon video mau co san -> app tu doc, tu lap video mau cho du dai,
tu ghep nhac nen, tu tao muc luc chuong va anh bia.

CAI DAT (1 lan)
1. Cai Python 3.12+ tu python.org (TICH "Add python.exe to PATH").
2. Mo PowerShell, chay:   winget install Gyan.FFmpeg    roi DONG PowerShell.
3. Giai nen thu muc, bam doi file  cai_dat_va_chay.bat  (lan dau mat 2-5 phut).
   Trinh duyet se mo ra giao dien. Cac lan sau chi can bam lai file nay.

DUNG
1. "Video mau": tai len video nen ban da lam san (vd: khung anh + video nau an, canh mua...).
   Video duoc luu vao thu muc video_mau/, lan sau chi can chon trong danh sach.
   Co the copy thang nhieu video vao thu muc video_mau/.
2. Dan truyen vao o noi dung. Dong dang "Chuong 1: ..." (hoac bat dau bang #) la ten chuong.
3. Chon giong, bam "Nghe thu" de chinh toc do.
4. Bam "Tao video". Ket qua nam trong thu muc output/:
      video.mp4   - video hoan chinh
      mo_ta.txt   - tieu de + muc luc chuong (dan vao mo ta YouTube)
      anh_bia.jpg - anh bia goi y
      voice.m4a   - rieng file giong doc

CHE DO NHANH
- Dung video mau + KHONG bat phu de / song am: app giu nguyen hinh video mau, khong render lai.
  Truyen dai 1-2 tieng van xong trong vai phut (chu yeu la thoi gian tao giong doc, can mang).
- Bat phu de hoac song am: phai render lai tung khung hinh, lau hon nhieu
  (may co card NVIDIA se nhanh hon, app tu nhan ra).

TUY CHON THEM (mo muc "Tuy chon them")
- Nhac nen: tai nhac mien ban quyen (YouTube Audio Library). Nhac tu nho di khi co giong.
- Am thanh goc cua video mau: giu lai tieng nau an, tieng mua... (mac dinh tat).
- Loi chao dau video / loi ket cuoi video: app doc luon.
- Phu de to sang tung tu (khop chinh xac theo moc thoi gian cua giong doc).
- Khong co video mau: dung video Pexels (can khoa API mien phi) hoac nen mau don gian.

DONG LENH (khong can giao dien):
   python pipeline.py stories\mau_co_tich.txt --video video_mau\nen.mp4 --music nhac.mp3
   (them --subs de bat phu de, --bg-volume 0.15 de giu tieng goc video mau,
    --intro "..." --outro "..." cho loi chao/loi ket)

GHI CHU / GIOI HAN
- Giong Edge TTS la mien phi, khong chinh thuc cua Microsoft; co the loi khi Microsoft doi.
- Video mau nen la .mp4 (H.264). Dinh dang la (.mov ProRes...) van chay nhung app se render lai, lau hon.
- Chi dung truyen ban co quyen (truyen dan gian, het han ban quyen, tu viet) va video nen ban co quyen dung.
