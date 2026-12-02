@echo off
chcp 65001 >nul
cd /d %~dp0
echo === Truyen Audio Studio ===
where python >nul 2>&1
if errorlevel 1 (
  echo Chua cai Python. Tai o python.org va nho tich "Add python.exe to PATH".
  pause & exit /b
)
where ffmpeg >nul 2>&1
if errorlevel 1 (
  echo Chua co ffmpeg. Mo PowerShell va chay:  winget install Gyan.FFmpeg
  echo Sau do dong het cua so va chay lai file nay.
  pause & exit /b
)
if not exist .venv (
  echo Dang tao moi truong lan dau, hay doi 2-5 phut...
  python -m venv .venv
)
call .venv\Scripts\activate
pip install -q -r requirements.txt
echo Mo trinh duyet tai http://localhost:8501
streamlit run app.py
pause
