-- ============ AI MODE: cau hinh TRUOC khi load v5 ============
-- Sua cac dong duoi day roi chay CA file nay trong executor (khong can bam gi them).
-- Dong nao khong can thi xoa / de nguyen, script dung mac dinh.
getgenv().AIMode = {
    -- Key Gemini (mien phi: aistudio.google.com/apikey). Nhieu key -> tu xoay vong khi het luot.
    GeminiKeys = {
        "DAN_KEY_1_VAO_DAY",
        -- "DAN_KEY_2_VAO_DAY",
    },

    AutoStart = true,          -- true: bat AI Mode ngay khi load (khong can bam 5). false: bam 5 moi bat
    ShowPanel = true,          -- false: an bang AI; bang tu hien khi co cau can bam F8 duyet / khi co loi

    Policy    = "conversation",-- "mentioned" (chi khi goi ten) | "conversation" (dang chat voi ban) | "all" (hoa vao ca chat)
    Mode      = "hotkey",      -- "suggest" (chi goi y) | "hotkey" (F8 gui, Ctrl+F8 bo) | "auto" (tu gui)
    Style     = "chill",       -- "chill" "funny" "friendly" "cool" "hype" "banter" "polite" "tryhard" "cute" "custom"
    CustomStyle = "",          -- dung khi Style = "custom", vd: "noi nhu streamer, hay dung 'bro'"
    Lang      = "match",       -- "match" (theo nguoi noi) | "en" | "vi"
    Slang     = "genz",        -- "chill" (nhe) | "genz" (chuan) | "heavy" (dam)
    Speed     = "human",       -- "human" (go nhu nguoi that) | "instant"
    Brain     = "fast",        -- "fast" (nhanh, it ton luot) | "smart" (thong minh hon)
    MaxPerMin = 6,             -- 3 | 6 | 10  (so tin tu gui toi da moi phut)
    Safe      = true,          -- true: chan link, so, thong tin ca nhan, tu bi loc ####
    AFK       = false,         -- true: ai nho gi thi tra loi la dang AFK

    Names     = "",            -- biet danh khac cua ban, cach nhau dau phay (ten trong game tu nhan)
    Persona   = "",            -- vd: "lop 8, hay dua, ghet toxic"
    Situation = "",            -- vd: "dang choi voi ban than ten Ken"
}
loadstring(game:HttpGet("https://raw.githubusercontent.com/ron3huq/k/claude/quirky-knuth-fmc5er/v5_final.lua"))()
