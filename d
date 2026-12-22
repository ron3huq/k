--[[
    TOM LITE  -  AutoFollow v2 + AutoHide + AutoHelp + Player ESP
    Phím:  0 Follow | 9 AutoHide | 8 AutoHelp | F ESP | [ ] chỉnh khoảng cách | R ẩn UI | T gỡ
]]
if getgenv then
    local ok, g = pcall(getgenv)
    if ok and g and g.NovaTomUnload then pcall(g.NovaTomUnload) end
end

local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local UserInputService = game:GetService("UserInputService")
local Workspace = game:GetService("Workspace")
local RepStore = game:GetService("ReplicatedStorage")
local PathfindingService = game:GetService("PathfindingService")
local CoreGui = (gethui and gethui()) or game:GetService("CoreGui")
local VIM
pcall(function() VIM = game:GetService("VirtualInputManager") end)
local LocalPlayer = Players.LocalPlayer
local Clock = os.clock

local Theme = {
    Background = Color3.fromRGB(15, 15, 18), ElementBg = Color3.fromRGB(28, 28, 34),
    Text = Color3.fromRGB(245, 245, 245), SubText = Color3.fromRGB(140, 140, 150),
    Accent = Color3.fromRGB(90, 105, 235), ActiveTab = Color3.fromRGB(50, 60, 150),
    Outline = Color3.fromRGB(45, 45, 50),
}
local GREEN = Color3.fromRGB(0, 255, 100)
local YELLOW = Color3.fromRGB(255, 200, 0)
local RED = Color3.fromRGB(255, 90, 90)
local BRIGHT_GREEN = BrickColor.new("Bright green")

local unloaded = false
local conns = {}
local function Track(c) conns[#conns + 1] = c return c end

-- ================= CẤU HÌNH =================
local Cfg = {
    FollowDist = 10,   -- khoảng cách theo dõi (stud), chỉnh bằng [ ] hoặc nút +/-
    MinDist = 3, MaxDist = 40,
    AirJump = true,    -- cho phép nhảy lần 2 trên không để qua vật cao
    MaxDrop = 9,       -- rơi tối đa chấp nhận khi đi
}

-- ================= TIỆN ÍCH =================
local function Flat(v) return Vector3.new(v.X, 0, v.Z) end
local function New(class, parent, props)
    local o = Instance.new(class)
    for k, v in pairs(props) do o[k] = v end
    o.Parent = parent
    return o
end
local function SafeParent(gui)
    local ok = pcall(function() gui.Parent = CoreGui end)
    if not ok or not gui.Parent then
        local pg = LocalPlayer:FindFirstChildOfClass("PlayerGui")
        if pg then gui.Parent = pg end
    end
end
local function Rand(a, b) return a + math.random() * (b - a) end

-- Xoay vector đơn vị (mặt phẳng XZ) về hướng `want` tối đa maxStep radian
local function RotateToward(cur, want, maxStep)
    local dot = math.clamp(cur.X * want.X + cur.Z * want.Z, -1, 1)
    local ang = math.acos(dot)
    if ang <= maxStep or ang < 1e-4 then return want end
    local cross = cur.X * want.Z - cur.Z * want.X
    local th = cross >= 0 and maxStep or -maxStep
    local c, s = math.cos(th), math.sin(th)
    local x, z = cur.X * c - cur.Z * s, cur.X * s + cur.Z * c
    local m = math.sqrt(x * x + z * z)
    if m < 1e-6 then return want end
    return Vector3.new(x / m, 0, z / m)
end

local cachedChar, cachedHum
local function GetHum()
    local c = LocalPlayer.Character
    if not c then return nil end
    if c ~= cachedChar or not cachedHum or cachedHum.Parent ~= c then
        cachedChar = c
        cachedHum = c:FindFirstChildOfClass("Humanoid")
    end
    return cachedHum
end
local function RootNow()
    local c = LocalPlayer.Character
    return c and c:FindFirstChild("HumanoidRootPart")
end
local function InWorld(inst)
    return inst ~= nil and inst.Parent ~= nil and inst:IsDescendantOf(Workspace)
end
local function FlashText(btn, text, orig, t)
    if not btn then return end
    btn.Text = text
    task.delay(t, function() if btn then btn.Text = orig end end)
end

-- ================= BẠN ĐANG ĐIỀU KHIỂN (bot nhường quyền) =================
local Ctl = { Last = 0, Grace = 0.25, SpaceUntil = 0 }
Ctl.Keys = {
    Enum.KeyCode.W, Enum.KeyCode.A, Enum.KeyCode.S, Enum.KeyCode.D,
    Enum.KeyCode.Up, Enum.KeyCode.Down, Enum.KeyCode.Left, Enum.KeyCode.Right, Enum.KeyCode.Space,
}
function Ctl.On()
    if UserInputService:GetFocusedTextBox() then return false end
    local now = Clock()
    for _, k in ipairs(Ctl.Keys) do
        if (k ~= Enum.KeyCode.Space or now >= Ctl.SpaceUntil) and UserInputService:IsKeyDown(k) then
            Ctl.Last = now
            return true
        end
    end
    return now - Ctl.Last < Ctl.Grace
end

-- ================= TRẠNG THÁI GAME =================
local G = {}
G.Beast = { "IsBeast" }
G.Cap = { "Captured", "InPodium", "InPod" }
G.Rag = { "Ragdoll" }
G.Esc = { "Escaped" }
G.Hp = { "Health" }

function G.Stat(p, names)
    local ts = p and p:FindFirstChild("TempPlayerStatsModule")
    if not ts then return nil end
    for i = 1, #names do
        local v = ts:FindFirstChild(names[i])
        if v then return v end
    end
    return nil
end
function G.True(p, names)
    local v = G.Stat(p, names)
    return v ~= nil and v.Value == true
end
function G.AmBeast() return G.True(LocalPlayer, G.Beast) end
function G.Dead(p)
    local hp = G.Stat(p, G.Hp)
    return hp ~= nil and type(hp.Value) == "number" and hp.Value <= 0
end
-- Mình đang bị ngã / bị giam / chết
function G.Down()
    local hum = GetHum()
    return not hum or hum.Health <= 0 or G.True(LocalPlayer, G.Rag) or G.True(LocalPlayer, G.Cap)
end

-- ================= CACHE THẾ GIỚI (theo sự kiện) =================
local World = { Computers = {}, ExitDoors = {}, Doors = {}, DoorSet = {}, Pods = {}, Tracked = setmetatable({}, { __mode = "k" }) }
local function ArrayRemove(arr, inst)
    for i = #arr, 1, -1 do
        if arr[i] == inst then table.remove(arr, i) return end
    end
end
local doorNameCache = {}
local function IsDoorName(n)
    local r = doorNameCache[n]
    if r == nil then
        r = string.find(string.lower(n), "door", 1, true) ~= nil
        doorNameCache[n] = r
    end
    return r
end
local function OnAdded(v)
    if World.Tracked[v] then return end
    local n = v.Name
    if n == "ExitDoor" then
        World.Tracked[v] = "exit"
        World.ExitDoors[#World.ExitDoors + 1] = v
    elseif n == "ComputerTable" then
        if v:IsA("Model") then
            World.Tracked[v] = "comp"
            World.Computers[#World.Computers + 1] = v
        end
    elseif n == "PodTrigger" then
        if v:IsA("BasePart") then
            World.Tracked[v] = "pod"
            World.Pods[#World.Pods + 1] = v
        end
    elseif v:IsA("Model") and IsDoorName(n) then
        World.Tracked[v] = "door"
        World.DoorSet[v] = true
        World.Doors[#World.Doors + 1] = v
    end
end
local function OnRemoving(v)
    local k = World.Tracked[v]
    if not k then return end
    World.Tracked[v] = nil
    if k == "exit" then ArrayRemove(World.ExitDoors, v)
    elseif k == "comp" then ArrayRemove(World.Computers, v)
    elseif k == "pod" then ArrayRemove(World.Pods, v)
    elseif k == "door" then World.DoorSet[v] = nil ArrayRemove(World.Doors, v) end
end
Track(Workspace.DescendantAdded:Connect(OnAdded))
Track(Workspace.DescendantRemoving:Connect(OnRemoving))
task.spawn(function()
    local list = Workspace:GetDescendants()
    for i = 1, #list do
        if unloaded then return end
        local v = list[i]
        if v.Parent then OnAdded(v) end
        if i % 3000 == 0 then task.wait() end
    end
end)

local RemoteEvent = RepStore:FindFirstChild("RemoteEvent")
if not RemoteEvent then
    task.spawn(function() RemoteEvent = RepStore:WaitForChild("RemoteEvent", 10) end)
end

-- Map hiện tại / trận đang chạy
local Map = { obj = nil, objTry = 0, cache = nil, cacheAt = 0, podTry = 0 }
local function GetCurrentMap()
    local now = Clock()
    if now - Map.cacheAt < 0.5 and (Map.cache == nil or Map.cache.Parent) then return Map.cache end
    Map.cacheAt = now
    local map
    if not (Map.obj and Map.obj.Parent) and now - Map.objTry > 5 then
        Map.objTry = now
        Map.obj = RepStore:FindFirstChild("CurrentMap", true)
    end
    local ov = Map.obj
    if ov and ov:IsA("ObjectValue") then
        local v = ov.Value
        if v and v.Parent then map = v end
    end
    if not map then
        for _, comp in ipairs(World.Computers) do
            if InWorld(comp) then map = comp.Parent break end
        end
    end
    if not map and now - Map.podTry > 10 then
        Map.podTry = now
        local pod = Workspace:FindFirstChild("FreezePod", true)
        if pod and pod.Parent then map = pod.Parent end
    end
    Map.cache = map
    return map
end

local realCache = setmetatable({}, { __mode = "k" })
local function IsRealComputer(v, map)
    local now = Clock()
    local c = realCache[v]
    if c and c.map == map and now - c.at < 2 then return c.r end
    local r = false
    if v.Name == "ComputerTable" and v:IsA("Model") and InWorld(v) then
        local screen = v:FindFirstChild("Screen")
        if screen and screen:IsA("BasePart") and not (map and not v:IsDescendantOf(map)) then
            r = true
            for _, p in ipairs(Players:GetPlayers()) do
                if p.Character and v:IsDescendantOf(p.Character) then r = false break end
            end
            if r then
                local anc = v.Parent
                while anc and anc ~= Workspace do
                    if anc.Name == "ComputerTable" then r = false break end
                    anc = anc.Parent
                end
            end
        end
    end
    realCache[v] = { at = now, map = map, r = r }
    return r
end

local Match = { at = 0, v = false, since = 0 }
local function MatchOn()
    local now = Clock()
    if now - Match.at < 1 then return Match.v end
    Match.at = now
    local map = GetCurrentMap()
    local on = false
    for _, comp in ipairs(World.Computers) do
        if IsRealComputer(comp, map) then on = true break end
    end
    if on and not Match.v then Match.since = now end
    Match.v = on
    return on
end

-- Máy đã hack xong: màn hình xanh lá / trong suốt. Nhớ luôn (máy xong không quay lại chưa xong).
local DoneSet = setmetatable({}, { __mode = "k" })
local function ComputerDone(comp)
    if DoneSet[comp] then return true end
    local screen = comp:FindFirstChild("Screen")
    if not screen or not screen:IsA("BasePart") then return false end
    local done = screen.BrickColor == BRIGHT_GREEN or screen.Transparency > 0.5
    if not done then
        local c = screen.Color
        done = c.G > 0.4 and c.G > c.R * 1.4 and c.G > c.B * 1.4
    end
    if done then DoneSet[comp] = true end
    return done
end
local function UndoneCount()
    local map = GetCurrentMap()
    local total, undone = 0, 0
    for _, comp in ipairs(World.Computers) do
        if IsRealComputer(comp, map) then
            total = total + 1
            if not ComputerDone(comp) then undone = undone + 1 end
        end
    end
    return total, undone
end

-- ================= VẬT LÝ NHẢY =================
local Phys = { g = 196.2, v0 = 50, H = 6.37, speed = 16, rad = 1.0, at = -9, Step = 1.15 }
function Phys.Update(hum)
    local now = Clock()
    if now - Phys.at < 2 then return end
    Phys.at = now
    Phys.g = Workspace.Gravity
    local v0
    if hum.UseJumpPower then v0 = hum.JumpPower else v0 = math.sqrt(2 * Phys.g * math.max(hum.JumpHeight, 0.1)) end
    if not v0 or v0 ~= v0 or v0 < 20 then v0 = 50 end
    Phys.v0 = v0
    Phys.H = v0 * v0 / (2 * Phys.g)
    Phys.speed = math.max(hum.WalkSpeed, 8)
end
function Phys.SingleMax() return Phys.H - 0.55 end
function Phys.MaxH() return Cfg.AirJump and (Phys.H * 1.3) or (Phys.H - 0.55) end
-- Thời gian (giây) để chân lên tới độ cao y so với lúc nhảy
function Phys.TimeTo(y, dbl)
    local g, v0 = Phys.g, Phys.v0
    local t, vy, py, second = 0.04, v0, 0, false
    local dt = 0.004
    while t < 2 do
        vy = vy - g * dt
        py = py + vy * dt
        t = t + dt
        if py >= y then return t end
        if dbl and not second and vy <= 0 then vy = v0 second = true end
    end
    return nil
end
-- Khoảng cách (từ tâm nhân vật tới mặt vật cản) cần bật nhảy để vượt vật cao h
function Phys.Takeoff(h, dbl)
    local t = Phys.TimeTo(h + 0.45, dbl) or 0.35
    return math.clamp(Phys.rad + Phys.speed * t + 0.25, 1.4, 9)
end

-- ================= HÌNH HỌC / RAYCAST =================
local Geo = { P = RaycastParams.new(), fAt = -9, Bad = {}, H = { 1.25, 2.4, 3.8 }, DoorInfo = setmetatable({}, { __mode = "k" }) }
Geo.P.FilterType = Enum.RaycastFilterType.Exclude
pcall(function() Geo.P.RespectCanCollide = true end)

function Geo.Refresh(force)
    local now = Clock()
    if not force and now - Geo.fAt < 1 then return end
    Geo.fAt = now
    local f = {}
    for _, pl in ipairs(Players:GetPlayers()) do
        if pl.Character then f[#f + 1] = pl.Character end
    end
    Geo.P.FilterDescendantsInstances = f
end
function Geo.Cast(o, v) return Workspace:Raycast(o, v, Geo.P) end
function Geo.Feet(hum, root)
    local hip = hum.HipHeight > 0 and hum.HipHeight or 2
    return root.Position.Y - hip - root.Size.Y / 2
end
function Geo.Ground(pos)
    local r = Workspace:Raycast(pos + Vector3.new(0, 3, 0), Vector3.new(0, -60, 0), Geo.P)
    return r and (r.Position + Vector3.new(0, 0.5, 0)) or pos
end
function Geo.Sight(a, b) return Workspace:Raycast(a, b - a, Geo.P) == nil end

-- Chỗ kẹt đã ghi nhớ (tránh đi lại)
function Geo.AddBad(pos, ttl)
    local now = Clock()
    for i = #Geo.Bad, 1, -1 do
        if Geo.Bad[i].t < now then table.remove(Geo.Bad, i) end
    end
    Geo.Bad[#Geo.Bad + 1] = { x = pos.X, z = pos.Z, t = now + (ttl or 15) }
    if #Geo.Bad > 40 then table.remove(Geo.Bad, 1) end
end
function Geo.IsBad(x, z, r)
    if #Geo.Bad == 0 then return false end
    local now = Clock()
    r = r or 2.2
    for i = 1, #Geo.Bad do
        local b = Geo.Bad[i]
        if b.t > now then
            local dx, dz = b.x - x, b.z - z
            if dx * dx + dz * dz < r * r then return true end
        end
    end
    return false
end

-- Cửa (có trigger): không coi là tường, phải mở bằng giữ E
function Geo.Triggers(model)
    local list = {}
    for _, x in ipairs(model:GetDescendants()) do
        if x:IsA("BasePart") and string.find(string.lower(x.Name), "trigger", 1, true) then list[#list + 1] = x end
    end
    return list
end
function Geo.DoorOk(d)
    local info = Geo.DoorInfo[d]
    local now = Clock()
    if info and (info.ok or now - info.at < 8) then return info.ok and info or nil end
    info = { ok = false, at = now, trigs = Geo.Triggers(d) }
    if #info.trigs > 0 and #info.trigs <= 8 then
        local lo, hi
        for _, x in ipairs(d:GetDescendants()) do
            if x:IsA("BasePart") then
                local p, s = x.Position, x.Size
                lo = lo and Vector3.new(math.min(lo.X, p.X - s.X / 2), math.min(lo.Y, p.Y - s.Y / 2), math.min(lo.Z, p.Z - s.Z / 2)) or (p - s / 2)
                hi = hi and Vector3.new(math.max(hi.X, p.X + s.X / 2), math.max(hi.Y, p.Y + s.Y / 2), math.max(hi.Z, p.Z + s.Z / 2)) or (p + s / 2)
            end
        end
        if lo and hi then
            local sz = hi - lo
            info.center, info.size = (lo + hi) / 2, sz
            if math.max(sz.X, sz.Y, sz.Z) <= 22 then info.ok = true end
        end
    end
    Geo.DoorInfo[d] = info
    return info.ok and info or nil
end
function Geo.DoorOf(inst)
    local cur = inst
    while cur and cur ~= Workspace do
        if World.DoorSet[cur] and Geo.DoorOk(cur) then return cur end
        cur = cur.Parent
    end
    return nil
end

-- Bắn 3 tia (thấp / thân / đầu) theo hướng dir; bỏ qua mặt đi được (dốc, sàn)
function Geo.Body(px, py, pz, dir, len)
    local d = dir * len
    local best, bestD
    local hs = {}
    for i = 1, 3 do
        local r = Workspace:Raycast(Vector3.new(px, py + Geo.H[i], pz), d, Geo.P)
        if r and r.Normal.Y > 0.6 then r = nil end
        hs[i] = r or false
        if r and (not bestD or r.Distance < bestD) then best, bestD = r, r.Distance end
    end
    return hs, bestD, best
end

-- Vượt vật cản thấp phía trước (cửa sổ, thùng, lan can...). Trả info | nil, lý do
function Geo.Vault(px, pz, feetY, dir, reach, maxH)
    maxH = maxH or Phys.MaxH()
    local hs = Geo.Body(px, feetY, pz, dir, reach)
    local face
    for i = 1, 2 do
        if hs[i] then face = face and math.min(face, hs[i].Distance) or hs[i].Distance end
    end
    if not face then return nil, "nolow" end
    -- mép trên vật cản: quét ngang từ thấp lên cao, chỗ đầu tiên hết vật = ngay trên mép
    local gapH
    if not hs[2] then gapH = Geo.H[2]
    elseif not hs[3] then gapH = Geo.H[3]
    else
        local y = Geo.H[3] + 1.0
        while y <= maxH + 0.6 do
            if not Workspace:Raycast(Vector3.new(px, feetY + y, pz), dir * (face + 1.0), Geo.P) then gapH = y break end
            y = y + 1.0
        end
    end
    if not gapH then return nil, "tall" end
    local fx, fz = px + dir.X * (face + 0.35), pz + dir.Z * (face + 0.35)
    local tc = Workspace:Raycast(Vector3.new(fx, feetY + gapH, fz), Vector3.new(0, -(gapH + 0.2), 0), Geo.P)
    if not tc or tc.Normal.Y < 0.5 then return nil, "notop" end
    local top = tc.Position.Y
    local h = top - feetY
    if h <= Phys.Step then return nil, "step" end
    if h > maxH then return nil, "tall" end
    -- trần thấp trên mặt vật cản? (cửa sổ có khung trên)
    if Workspace:Raycast(Vector3.new(fx, top + 0.1, fz), Vector3.new(0, 4.4, 0), Geo.P) then return nil, "ceil" end
    -- thân người phải lọt qua: kiểm tra phía trước mặt vật cản và hai bên
    local perp = Vector3.new(-dir.Z, 0, dir.X)
    for _, hh in ipairs({ 1.3, 3.5 }) do
        if Workspace:Raycast(Vector3.new(px + dir.X * face, top + hh, pz + dir.Z * face), dir * 3.0, Geo.P) then return nil, "blockedtop" end
    end
    for _, off in ipairs({ 0.9, -0.9 }) do
        local o = Vector3.new(fx + perp.X * off, top + 1.6, fz + perp.Z * off)
        if Workspace:Raycast(o, dir * 2.2, Geo.P) then return nil, "narrow" end
    end
    -- điểm đáp
    local land, landY
    local base = face + 0.35
    for _, t in ipairs({ 0.8, 1.6, 2.5, 3.5, 4.6, 6.0 }) do
        local x, z = px + dir.X * (base + t), pz + dir.Z * (base + t)
        local r = Workspace:Raycast(Vector3.new(x, top + 0.6, z), Vector3.new(0, -(h + Cfg.MaxDrop + 1.5), 0), Geo.P)
        if not r then break end
        local y = r.Position.Y
        if y <= feetY + 1.0 then
            if feetY - y <= Cfg.MaxDrop then land, landY = base + t, y end
            break
        elseif y > top + 0.6 then
            return nil, "wallbehind"
        end
    end
    if not land then return nil, "noland" end
    return { face = face, top = top, h = h, land = land, landY = landY, dir = dir }
end

-- Một bước 'seg' stud theo hướng dir từ (ax,az) đang ở độ cao chân curY.
-- Trả: độ cao đất ở cuối, loại nhảy ("jump"/"jump2"/nil), info vault, quãng đi thực tế | nil, lý do
-- (nếu có vượt vật thì bước kéo dài tới điểm đáp, không bị cố định theo 'seg')
function Geo.Seg(ax, az, dir, curY, seg)
    local hs, dmin, hit = Geo.Body(ax, curY, az, dir, seg + 0.5)
    local kind, vinfo
    local baseY, adv = curY, seg
    if dmin then
        if Geo.DoorOf(hit.Instance) then return nil, "door" end
        local v, why = Geo.Vault(ax, az, curY, dir, seg + 0.5)
        if not v then return nil, why or "wall" end
        kind = (v.h > Phys.SingleMax()) and "jump2" or "jump"
        vinfo = v
        baseY = v.landY
        adv = math.max(seg, v.land + 0.6)
    end
    local bx, bz = ax + dir.X * adv, az + dir.Z * adv
    if Geo.IsBad(bx, bz, 2.2) then return nil, "bad" end
    local g = Workspace:Raycast(Vector3.new(bx, math.max(curY, baseY) + 3.2, bz), Vector3.new(0, -(Cfg.MaxDrop + 7.5), 0), Geo.P)
    if not g then return nil, "hole" end
    local gy = g.Position.Y
    if gy - baseY > 3.4 then return nil, "rise" end
    if baseY - gy > Cfg.MaxDrop then return nil, "drop" end
    return gy, kind, vinfo, adv
end

-- Đường thẳng tới goal có đi được không (tính cả vượt vật)? ok, số lần nhảy, số lần nhảy cao, quãng hỏng
function Geo.Line(rp, feetY, goal, maxLen)
    local d = Flat(goal - rp)
    local len = d.Magnitude
    if len < 0.8 then return true, 0, 0, 0 end
    len = math.min(len, maxLen or 70)
    local dir = d.Unit
    local pos, curY, jumps, big = 0, feetY, 0, 0
    local guard = 0
    while pos < len - 0.2 and guard < 40 do
        guard = guard + 1
        local seg = math.min(3, len - pos)
        local ny, kind, _, adv = Geo.Seg(rp.X + dir.X * pos, rp.Z + dir.Z * pos, dir, curY, seg)
        if not ny then return false, jumps, big, pos end
        if kind then
            jumps = jumps + 1
            if kind == "jump2" then big = big + 1 end
        end
        curY = ny
        pos = pos + (adv or seg)
    end
    return true, jumps, big, 0
end

local GRID_DIRS = {}
for i = 0, 7 do
    local a = i * math.pi / 4
    GRID_DIRS[#GRID_DIRS + 1] = Vector3.new(math.cos(a), 0, math.sin(a))
end

-- A* tổng quát trên lưới 4 stud (có vượt vật). Chia nhỏ theo thời gian (3ms/khung) => không giật.
--   h(p) heuristic, done(p) điều kiện đích, extra(np) chi phí thêm.
-- Trả: danh sách điểm {p=Vector3} | nil, nút tốt nhất
function Geo.Astar(rp, feetY, h, done, extra, maxNodes, alive)
    local CS = 4
    local function key(p)
        return math.floor(p.X / 2 + 0.5) .. "," .. math.floor(p.Z / 2 + 0.5) .. "," .. math.floor(p.Y / 3 + 0.5)
    end
    local start = Vector3.new(rp.X, feetY, rp.Z)
    local s = { pos = start, g = 0, f = h(start) }
    local nodes = { [key(start)] = s }
    local open = { s }
    local expanded, lastY = 0, Clock()
    local best, bestH = s, s.f
    local function build(n)
        local list = {}
        local cur = n
        while cur do
            table.insert(list, 1, { p = cur.pos, kind = cur.kind })
            cur = cur.parent
        end
        return list
    end
    while #open > 0 and expanded < maxNodes do
        local bi, bn = 1, open[1]
        for i = 2, #open do
            if open[i].f < bn.f then bi, bn = i, open[i] end
        end
        open[bi] = open[#open]
        open[#open] = nil
        bn.closed = true
        expanded = expanded + 1
        local p = bn.pos
        local hv = h(p)
        if hv < bestH then best, bestH = bn, hv end
        if done(p) then return build(bn), bn end
        for _, dv in ipairs(GRID_DIRS) do
            local ny, kind, _, adv = Geo.Seg(p.X, p.Z, dv, p.Y, CS)
            if ny then
                adv = adv or CS
                local np = Vector3.new(p.X + dv.X * adv, ny, p.Z + dv.Z * adv)
                local cost = bn.g + adv + (kind == "jump" and 3 or (kind == "jump2" and 7 or 0)) + (extra and extra(np) or 0)
                local k = key(np)
                local ex = nodes[k]
                if not ex then
                    local node = { pos = np, g = cost, f = cost + h(np), parent = bn, kind = kind }
                    nodes[k] = node
                    open[#open + 1] = node
                elseif not ex.closed and cost < ex.g then
                    ex.g, ex.f, ex.parent, ex.pos, ex.kind = cost, cost + h(np), bn, np, kind
                end
            end
        end
        if Clock() - lastY > 0.002 then
            task.wait()
            lastY = Clock()
            if alive and not alive() then return nil, best end
        end
    end
    return nil, best, #open == 0
end

function Geo.PathLen(list)
    local l = 0
    for i = 1, #list - 1 do l = l + (list[i + 1].p - list[i].p).Magnitude end
    return l
end

-- ================= NAV: BỘ ĐIỀU KHIỂN DI CHUYỂN LIÊN TỤC =================
-- Mỗi khung hình: giữ hướng đi mượt (xoay dần, không lắc), né vật cản bằng tia, vượt cửa sổ/thùng
-- bằng cú nhảy tính toán, dò tuyến (Roblox path + lưới A* có nhảy) chạy ngầm, tự gỡ kẹt theo cấp.
local Nav = {
    cmd = nil, dir = Vector3.new(0, 0, 1), vault = nil, air = nil, ovr = nil,
    moving = false, lastJump = 0, trail = {}, trailAt = 0,
}

function Nav.Jump(hum, dbl)
    local now = Clock()
    if now - Nav.lastJump < 0.35 then return false end
    if hum.FloorMaterial == Enum.Material.Air then return false end
    Nav.lastJump = now
    hum.Jump = true
    pcall(function() hum:ChangeState(Enum.HumanoidStateType.Jumping) end)
    Nav.air = { t0 = now, dbl = dbl and Cfg.AirJump or false, second = false }
    return true
end

local function Release(hum)
    if Nav.moving and hum then pcall(function() hum:Move(Vector3.zero, false) end) end
    Nav.moving = false
end

-- ---------- lệnh ----------
function Nav.Set(owner, prio, goalFn, stop, opts)
    local c = Nav.cmd
    if c and c.owner == owner then
        if c.goal ~= goalFn then c.arrived, c.fail, c.route, c.mode = false, nil, nil, nil end
        c.goal, c.stop, c.opts, c.prio = goalFn, stop, opts or {}, prio
        return c
    end
    if c and c.prio > prio then return nil end
    local root = RootNow()
    if root then
        local lv = Flat(root.CFrame.LookVector)
        if lv.Magnitude > 0.1 then Nav.dir = lv.Unit end
    end
    Nav.vault, Nav.ovr = nil, nil
    Nav.cmd = {
        owner = owner, prio = prio, goal = goalFn, stop = stop, opts = opts or {}, born = Clock(),
        arrived = false, fail = nil, mode = nil, route = nil, decAt = -9, planAt = -9, planBusy = false,
        stuckN = 0, stuckLvl = 0, sAt = Clock(), side = 0, sideUntil = 0, pilotAt = -9, wantDir = nil,
    }
    return Nav.cmd
end
function Nav.Clear(owner)
    local c = Nav.cmd
    if c and (owner == nil or c.owner == owner) then
        Nav.cmd, Nav.vault, Nav.ovr = nil, nil, nil
        Release(GetHum())
    end
end
function Nav.Owner() return Nav.cmd and Nav.cmd.owner end
function Nav.Arrived(owner)
    local c = Nav.cmd
    return c ~= nil and (owner == nil or c.owner == owner) and c.arrived
end

-- Đi tới goal và CHỜ tới khi xong. Trả: arrived|timeout|stuck|nopath|door|preempted|aborted
function Nav.Go(owner, prio, goalFn, stop, opts, timeout)
    local c = Nav.Set(owner, prio, goalFn, stop, opts)
    if not c then return "preempted" end
    c.arrived, c.fail = false, nil
    local t0 = Clock()
    while true do
        task.wait(0.03)
        if unloaded then return "aborted" end
        if Nav.cmd ~= c then return "preempted" end
        if c.arrived then return "arrived" end
        if c.fail and Clock() - (c.failAt or 0) < 1.2 then return c.fail end
        if opts and opts.abort and opts.abort() then return "aborted" end
        if timeout and Clock() - t0 > timeout then return "timeout" end
    end
end

-- ---------- dò tuyến ----------
function Nav.FromWaypoints(w)
    local list = {}
    for i, wp in ipairs(w) do list[i] = { p = wp.Position, jump = wp.Action == Enum.PathWaypointAction.Jump } end
    return list
end
function Nav.RobloxPath(from, to)
    local best
    for _, spec in ipairs({ { 2.2, 5 }, { 1.2, 4 } }) do
        local ok, path = pcall(function()
            local p = PathfindingService:CreatePath({
                AgentRadius = spec[1], AgentHeight = spec[2], AgentCanJump = true, WaypointSpacing = 4,
            })
            p:ComputeAsync(from, to)
            return p
        end)
        if ok and path then
            local st = path.Status
            if st == Enum.PathStatus.Success then
                local w = path:GetWaypoints()
                if #w >= 2 then return Nav.FromWaypoints(w), true end
            elseif (st == Enum.PathStatus.ClosestNoPath or st == Enum.PathStatus.ClosestOutOfRange) and not best then
                local w = path:GetWaypoints()
                if #w >= 2 then best = Nav.FromWaypoints(w) end
            end
        end
    end
    return best, false
end

-- Kết quả: { pts = {{p=,jump=}}, full = bool, kind = "rbx"|"grid" } | nil
function Nav.Plan(rp, feetY, goal, dead)
    local straight = Flat(goal - rp).Magnitude
    local dy = math.abs(goal.Y - rp.Y)
    local gp = Geo.Ground(goal)
    local rb, full = Nav.RobloxPath(rp, gp)
    if dead() then return nil end
    local rbLen = rb and Geo.PathLen(rb)
    if rb and full and rbLen <= straight * 1.45 + 10 then return { pts = rb, full = true, kind = "rbx" } end

    local gridList, gridBest
    if dy < 6 and straight < 120 then
        local function h(p) return Flat(gp - p).Magnitude + math.abs(p.Y - gp.Y) * 1.2 end
        local function done(p) return Flat(gp - p).Magnitude < 4.5 and math.abs(p.Y - gp.Y) < 4 end
        local bestNode
        gridList, bestNode = Geo.Astar(rp, feetY, h, done, nil, 900, dead)
        if dead() then return nil end
        if not gridList and bestNode and bestNode.parent and h(bestNode.pos) < h(Vector3.new(rp.X, feetY, rp.Z)) - 6 then
            local list, cur = {}, bestNode
            while cur do
                table.insert(list, 1, { p = cur.pos, kind = cur.kind })
                cur = cur.parent
            end
            gridBest = list
        end
    end
    if rb and full and gridList then
        if Geo.PathLen(gridList) < rbLen * 0.8 then return { pts = gridList, full = true, kind = "grid" } end
        return { pts = rb, full = true, kind = "rbx" }
    elseif gridList then
        return { pts = gridList, full = true, kind = "grid" }
    elseif rb and full then
        return { pts = rb, full = true, kind = "rbx" }
    elseif gridBest and not (rb and Geo.PathLen(rb) > Geo.PathLen(gridBest)) then
        return { pts = gridBest, full = false, kind = "grid" }
    elseif rb then
        return { pts = rb, full = false, kind = "rbx" }
    elseif gridBest then
        return { pts = gridBest, full = false, kind = "grid" }
    end
    return nil
end

function Nav.RequestPlan(c, rp, feetY, goal)
    if c.planBusy then return end
    c.planBusy, c.planAt = true, Clock()
    local g = goal
    task.spawn(function()
        local ok, res = pcall(Nav.Plan, rp, feetY, g, function() return unloaded or Nav.cmd ~= c end)
        c.planBusy = false
        if Nav.cmd == c then
            c.planDone, c.planGoal = true, g
            c.planResult = ok and res or nil
        end
    end)
end

-- Chọn chế độ: đi thẳng (có vượt vật) hay theo tuyến; có trễ để không nhảy qua lại
function Nav.Decide(c, rp, feetY, goal, dist, now)
    local ok, jumps, big = false, 0, 0
    if dist < 75 then ok, jumps, big = Geo.Line(rp, feetY, goal, 75) end
    local good = ok and jumps <= 4 and (big == 0 or Cfg.AirJump) and not (dist < 6 and math.abs(goal.Y - rp.Y) > 6.5)
    if good then c.okN, c.badN = (c.okN or 0) + 1, 0 else c.okN, c.badN = 0, (c.badN or 0) + 1 end
    if c.mode ~= "direct" then
        if (c.okN or 0) >= (c.mode and 2 or 1) then c.mode, c.route = "direct", nil end
    elseif (c.badN or 0) >= 2 then
        c.mode = "search"
    end
    if c.mode == "direct" then return end
    local r = c.route
    local need = (r == nil) or c.replan
    if r then
        if Flat(goal - r.goal).Magnitude > math.max(7, 0.18 * dist) then need = true end
        if not r.full and now - r.born > 1.5 then need = true end
        local lastp = r.pts[#r.pts].p
        if r.i >= #r.pts and Flat(lastp - rp).Magnitude < 3.5 and dist > 5 then need = true end
    end
    if need and not c.planBusy and now - c.planAt > (c.planGap or 0.7) then
        c.replan = false
        Nav.RequestPlan(c, rp, feetY, goal)
    end
end

function Nav.AdoptPlan(c, rp, now)
    c.planDone = false
    local res = c.planResult
    c.planResult = nil
    if res and res.full then
        c.planGap, c.planFails = 0.7, 0
    else
        c.planFails = (c.planFails or 0) + 1                    -- dò hỏng / chỉ một phần: thử lại càng lúc càng thưa
        c.planGap = math.min(3 * 1.7 ^ (c.planFails - 1), 14)
    end
    if not res then
        c.noProgressAt = now   -- không có đường và cũng không tiến gần hơn được: đứng chờ, đừng đi lại lắc lư
        c.noPathN = (c.noPathN or 0) + 1
        if c.noPathN >= 2 then c.fail, c.failAt = "nopath", now end
        return
    end
    local pts = res.pts
    local bi, bd = 1, math.huge
    for i = 1, math.min(#pts, 10) do
        local d = Flat(pts[i].p - rp).Magnitude
        if d < bd then bi, bd = i, d end
    end
    c.noProgressAt = nil
    c.route = { pts = pts, i = math.max(2, bi + 1), full = res.full, born = now, goal = c.planGoal, kind = res.kind }
    c.noPathN = 0
    if c.fail == "nopath" then c.fail = nil end
end

-- Điểm 'cà rốt' trên tuyến: cắt góc khi đường thẳng thông, tới gần điểm kế thì chuyển
function Nav.Carrot(c, rp, feetY, look)
    local r = c.route
    local pts = r.pts
    local n = #pts
    while r.i < n do
        local p = pts[r.i].p
        if Flat(p - rp).Magnitude < 2.4 then
            r.i = r.i + 1
        else
            local prev = pts[r.i - 1] and pts[r.i - 1].p
            if prev then
                local seg = Flat(p - prev)
                if seg.Magnitude > 0.1 and seg:Dot(Flat(rp - p)) > 0 and Flat(p - rp).Magnitude < 5 then
                    r.i = r.i + 1
                else break end
            else break end
        end
    end
    local best = pts[r.i].p
    local jump = pts[r.i].jump
    if r.i < n then
        for j = math.min(n, r.i + 3), r.i + 1, -1 do
            local pj = pts[j].p
            local d = Flat(pj - rp).Magnitude
            if d <= look and math.abs(pj.Y - feetY) < 3.5 then
                local ok, jumps = Geo.Line(rp, feetY, pj, look + 1)
                if ok and jumps == 0 then best, jump = pj, false break end
            end
        end
    end
    return best, jump
end

-- ---------- phi công: tránh vật cản cục bộ ----------
local FAN = { 0, 12, -12, 25, -25, 40, -40, 58, -58, 80, -80, 105, -105, 135, -135 }
local function RotDir(d, deg)
    local a = math.rad(deg)
    local c, s = math.cos(a), math.sin(a)
    return Vector3.new(d.X * c - d.Z * s, 0, d.X * s + d.Z * c)
end

function Nav.StartVault(c, v, dir, now)
    local dbl = v.h > Phys.SingleMax()
    if dbl and not Cfg.AirJump then return false end
    local key = math.floor(v.face * 2) .. dir.X .. dir.Z
    Nav.vault = { info = v, dir = dir, state = "approach", t0 = now, dbl = dbl, tries = (Nav.vaultTries and Nav.vaultTries[key]) or 0 }
    Nav.dir = dir
    return true
end

-- trả: dir, slow(0..1), info("free"|"vault"|"avoid"|"trapped"|"door")
function Nav.Pilot(c, rp, feetY, want, carrot, now)
    local L = math.clamp(Phys.speed * 0.5, 5, 10)
    local hs, dmin, hit = Geo.Body(rp.X, feetY, rp.Z, want, L)
    local evade = c.opts.evade

    if not dmin then
        -- không có gì trong tầm: kiểm tra mặt đất phía trước (hố / vực)
        local ny = Geo.Seg(rp.X, rp.Z, want, feetY, 3.5)
        if ny then return want, 1, "free" end
    else
        local door = Geo.DoorOf(hit.Instance)
        if door and dmin < 4.5 then
            c.door, c.doorAt = door, now
        end
        -- vật thấp có thể vượt?
        if not door and dmin <= math.max(L, Phys.Takeoff(Phys.MaxH(), true) + 1) then
            local v = Geo.Vault(rp.X, rp.Z, feetY, want, math.max(L, 9))
            if v then
                local along = Flat(carrot - rp):Dot(want)
                if (evade or along >= v.face + 0.8 or v.h <= 2.0) and Nav.StartVault(c, v, want, now) then
                    return want, 1, "vault"
                end
            end
        end
        if dmin > 5.2 then
            local ny = Geo.Seg(rp.X, rp.Z, want, feetY, 3.5)
            if ny then return want, 1, "free" end
        end
    end

    -- quạt hướng: chọn hướng thoáng gần hướng muốn nhất, có "cam kết" 1 bên để không lắc
    local bestScore, bestDir, bestClear, bestA
    for _, a in ipairs(FAN) do
        local d = (a == 0) and want or RotDir(want, a)
        local ny, kd = Geo.Seg(rp.X, rp.Z, d, feetY, 3.0)
        if ny and not kd then
            local _, dm = Geo.Body(rp.X, feetY, rp.Z, d, L)
            local clear = math.min(dm or L, L)
            local score = clear * 2.2 - math.abs(a) * 0.55
            if a ~= 0 and now < c.sideUntil and (a > 0) == (c.side > 0) then score = score + 10 end
            if a ~= 0 and now < c.sideUntil and (a > 0) ~= (c.side > 0) then score = score - 6 end
            local px, pz = rp.X + d.X * 5, rp.Z + d.Z * 5
            for i = 1, #Nav.trail do
                local t = Nav.trail[i]
                if now - t.t > 1.2 then
                    local dx, dz = t.x - px, t.z - pz
                    if dx * dx + dz * dz < 12 then score = score - 8 break end
                end
            end
            if Geo.IsBad(px, pz, 2.5) then score = score - 20 end
            if not bestScore or score > bestScore then bestScore, bestDir, bestClear, bestA = score, d, clear, a end
        end
    end
    if not bestDir then return want, 0.2, "trapped" end
    if bestA ~= 0 then
        c.side, c.sideUntil = (bestA > 0) and 1 or -1, now + 0.9
    end
    -- tránh sát tường: đẩy nhẹ ra xa tường hai bên
    local perp = Vector3.new(-bestDir.Z, 0, bestDir.X)
    local o = Vector3.new(rp.X, feetY + 2.2, rp.Z)
    local lh = Workspace:Raycast(o, perp * 1.7, Geo.P)
    local rh = Workspace:Raycast(o, -perp * 1.7, Geo.P)
    local push = Vector3.zero
    if lh and lh.Normal.Y < 0.6 then push = push - perp * (1 - lh.Distance / 1.7) * 0.7 end
    if rh and rh.Normal.Y < 0.6 then push = push + perp * (1 - rh.Distance / 1.7) * 0.7 end
    local out = bestDir + push
    if out.Magnitude > 0.05 then bestDir = out.Unit end
    local slow = bestClear < 3 and 0.5 or 1
    return bestDir, slow, (bestA == 0) and "free" or "avoid"
end

-- ---------- vượt vật cản (máy trạng thái) ----------
function Nav.VaultStep(c, hum, root, rp, feetY, now)
    local v = Nav.vault
    if not v then return nil end
    if v.state == "approach" then
        local hs = Geo.Body(rp.X, feetY, rp.Z, v.dir, 9)
        local face
        for i = 1, 2 do
            if hs[i] then face = face and math.min(face, hs[i].Distance) or hs[i].Distance end
        end
        if not face then
            if now - v.t0 > 0.35 then Nav.vault = nil return nil end
            face = v.info.face
        end
        local need = Phys.Takeoff(v.info.h, v.dbl)
        if face <= need + 0.2 then
            if Nav.Jump(hum, v.dbl) then
                v.state, v.tj, v.p0 = "air", now, rp
            end
        end
        if now - v.t0 > 3.0 then
            Geo.AddBad(rp + v.dir * (face + 0.5), 12)
            Nav.vault = nil
            return nil
        end
        return v.dir, 1
    end
    -- đang bay / vừa tiếp đất
    local prog = Flat(rp - v.p0):Dot(v.dir)
    local grounded = hum.FloorMaterial ~= Enum.Material.Air
    if grounded and now - v.tj > 0.3 and prog >= v.info.land - 0.4 then
        Nav.vault = nil
        c.stuckN = 0
        return nil
    end
    if now - v.tj > 1.7 or (grounded and now - v.tj > 0.45 and prog < v.info.land - 0.9) then
        -- đứng trên mặt vật cản thì đi tiếp, ngược lại thử lại tối đa 2 lần
        local onTop = grounded and (Geo.Feet(hum, root) > v.info.top - 0.8)
        if onTop and now - v.tj < 2.4 then return v.dir, 1 end
        v.tries = v.tries + 1
        if v.tries >= 2 then
            Geo.AddBad(v.p0 + v.dir * v.info.face, 15)
            Nav.vault = nil
            return nil
        end
        v.state, v.t0 = "approach", now
        return -v.dir, 0.6
    end
    return v.dir, 1
end

-- ---------- vòng điều khiển mỗi khung hình ----------
function Nav.Step(dt)
    if unloaded then return end
    local c = Nav.cmd
    local hum, root = GetHum(), RootNow()
    if not c or not hum or not root or hum.Health <= 0 then
        if hum then Release(hum) end
        return
    end
    if Ctl.On() then
        Nav.moving = false
        return
    end
    if hum.PlatformStand or hum.Sit then Release(hum) return end
    local now = Clock()
    Geo.Refresh()
    Phys.Update(hum)
    local rp = root.Position
    local feetY = Geo.Feet(hum, root)

    -- nhảy lần 2 trên không (khi đã lên đỉnh)
    local air = Nav.air
    if air then
        if air.dbl and not air.second and now - air.t0 >= 0.1 and root.AssemblyLinearVelocity.Y <= 3 then
            air.second = true
            pcall(function() hum:ChangeState(Enum.HumanoidStateType.Jumping) end)
        end
        if now - air.t0 > 1.6 or (now - air.t0 > 0.4 and hum.FloorMaterial ~= Enum.Material.Air) then Nav.air = nil end
    end

    local goal = c.goal()
    if not goal then Release(hum) return end
    if now - Nav.trailAt > 0.5 then
        Nav.trailAt = now
        Nav.trail[#Nav.trail + 1] = { x = rp.X, z = rp.Z, t = now }
        if #Nav.trail > 14 then table.remove(Nav.trail, 1) end
    end

    local opts = c.opts
    local flat = Flat(goal - rp)
    local dist = flat.Magnitude
    local dyr = goal.Y - rp.Y
    local stop = type(c.stop) == "function" and c.stop() or c.stop or 2

    -- đến nơi (có trễ để không dừng/đi liên tục)
    if c.arrived then
        if dist > stop + (opts.resume or 1.6) or math.abs(dyr) > 7 then c.arrived = false end
    elseif dist <= stop and math.abs(dyr) <= 6.5 and (dist <= 3.5 or Geo.Sight(rp, goal)) then
        c.arrived = true
    end
    if c.arrived and not Nav.vault then
        c.stuckN, c.stuckLvl = 0, 0
        Release(hum)
        return
    end

    local outDir, outSpeed, info = nil, 1, "free"

    -- ghi đè tạm (gỡ kẹt)
    if Nav.ovr then
        if now < Nav.ovr.t then outDir, outSpeed, info = Nav.ovr.dir, Nav.ovr.speed or 1, "ovr" else Nav.ovr = nil end
    end

    if not outDir then
        local vd, vs = Nav.VaultStep(c, hum, root, rp, feetY, now)
        if vd then
            outDir, outSpeed, info = vd, vs or 1, "vault"
            Nav.dir = (info == "vault" and vs == 1) and vd or Nav.dir
        end
    end

    if not outDir then
        -- cập nhật kế hoạch
        if not opts.noRoute then
            if c.planDone then Nav.AdoptPlan(c, rp, now) end
            if now - c.decAt > 0.25 then
                c.decAt = now
                Nav.Decide(c, rp, feetY, goal, dist, now)
            end
        end
        if c.noProgressAt and c.mode ~= "direct" and not c.route and not opts.noRoute
            and now - c.noProgressAt < (c.planGap or 3) and dist < 140 then
            c.fail, c.failAt = "nopath", now
            Release(hum)
            return
        end
        local carrot, jumpHint = goal, false
        if c.mode ~= "direct" and c.route and not opts.noRoute then
            carrot, jumpHint = Nav.Carrot(c, rp, feetY, math.clamp(Phys.speed * 0.55, 5, 11))
        end
        local rt = c.route
        local lastp = rt and rt.pts[#rt.pts].p
        if rt and c.mode ~= "direct" and not rt.full
            and ((rt.i >= #rt.pts and Flat(lastp - rp).Magnitude < 3.5)
                or Flat(goal - rp).Magnitude <= Flat(goal - lastp).Magnitude + 1.0) then
            -- chỉ tới được gần đích (bị chắn): đứng chờ, thử dò lại sau, KHÔNG đi lại lắc lư
            c.fail, c.failAt = "nopath", now
            Release(hum)
            return
        end
        local to = Flat(carrot - rp)
        if to.Magnitude < 0.05 then to = flat end
        if to.Magnitude < 0.05 then Release(hum) return end
        local want = to.Unit
        -- gợi ý nhảy của Roblox path
        if jumpHint and Flat(carrot - rp).Magnitude < 4 then Nav.Jump(hum, false) end

        if now - c.pilotAt >= 0.05 or not c.wantDir then
            c.pilotAt = now
            local d, s, inf = Nav.Pilot(c, rp, feetY, want, carrot, now)
            c.pilotDir, c.pilotSlow, c.pilotInfo = d, s, inf
        end
        if Nav.vault then
            outDir, outSpeed, info = Nav.vault.dir, 1, "vault"
        else
            -- hướng pilot tính từ 'want' cũ; nếu want đổi nhiều thì dựng lại ngay
            outDir, outSpeed, info = c.pilotDir or want, c.pilotSlow or 1, c.pilotInfo or "free"
            if c.pilotDir and c.wantDir and c.wantDir:Dot(want) < 0.8 then c.pilotAt = -9 end
        end
        c.wantDir = want
        if info == "trapped" then
            c.trappedN = (c.trappedN or 0) + 1
        else
            c.trappedN = 0
        end

        -- tốc độ: chậm dần khi tới gần đích (trừ khi đang chạy trốn)
        if not opts.evade and not opts.keepSpeed then
            if opts.speedFn then
                outSpeed = math.min(outSpeed, opts.speedFn(dist))
            else
                outSpeed = math.min(outSpeed, math.clamp((dist - stop) / 5 + 0.3, 0.3, 1))
            end
        end
    end

    -- phát hiện kẹt (mỗi 0.25s)
    if now - c.sAt >= 0.25 then
        local moved = c.sPos and Flat(rp - c.sPos).Magnitude or 99
        c.sPos, c.sAt = rp, now
        if Nav.vault or Nav.air or info == "ovr" then
            c.stuckN = 0
        elseif moved < 0.45 and outSpeed > 0.3 then
            c.stuckN = c.stuckN + 1
        else
            c.stuckN = 0
            if moved > 2 then c.stuckLvl = 0 end
        end
        if c.stuckN >= 3 then
            c.stuckN = 0
            c.stuckLvl = c.stuckLvl + 1
            local fwd = outDir or Nav.dir
            Geo.AddBad(rp + fwd * 2.6, 10)
            local perp = Vector3.new(-fwd.Z, 0, fwd.X)
            local sideSign = (c.side ~= 0) and -c.side or ((math.random() < 0.5) and 1 or -1)
            if c.stuckLvl == 1 then
                Nav.Jump(hum, true)
                Nav.ovr = { dir = (fwd + perp * sideSign * 0.9).Unit, t = now + 0.7, speed = 1 }
            elseif c.stuckLvl == 2 then
                c.route, c.mode, c.replan = nil, "search", true
                Nav.ovr = { dir = (-fwd * 0.6 + perp * sideSign).Unit, t = now + 0.6, speed = 1 }
            else
                local best, bs
                for i = 0, 11 do
                    local d = Vector3.new(math.cos(i * math.pi / 6), 0, math.sin(i * math.pi / 6))
                    local free = 8
                    for _, h in ipairs({ 1.2, 3.2 }) do
                        local r = Workspace:Raycast(Vector3.new(rp.X, feetY + h, rp.Z), d * 8, Geo.P)
                        if r and r.Normal.Y <= 0.6 then free = math.min(free, r.Distance) end
                    end
                    local sc = free + math.random() * 2
                    if not bs or sc > bs then best, bs = d, sc end
                end
                Nav.ovr = { dir = best, t = now + 0.9, speed = 1 }
                c.route, c.mode, c.replan = nil, "search", true
                c.fail, c.failAt = "stuck", now
                c.stuckLvl = 0
            end
        end
    end

    -- xuất lệnh di chuyển: xoay hướng dần (không bật qua lại trái/phải)
    local want = outDir
    if want.Magnitude < 0.05 then Release(hum) return end
    want = Flat(want)
    if want.Magnitude < 0.05 then Release(hum) return end
    want = want.Unit
    local rate = (info == "vault" or info == "ovr" or opts.evade) and 16 or ((info == "avoid" or info == "trapped") and 10 or 7)
    if info == "vault" and outSpeed == 1 then
        Nav.dir = want
    else
        Nav.dir = RotateToward(Nav.dir, want, rate * dt)
    end
    local ang = math.acos(math.clamp(Nav.dir.X * want.X + Nav.dir.Z * want.Z, -1, 1))
    local sp = outSpeed * math.clamp(1.2 - ang / math.pi, 0.3, 1)
    hum:Move(Nav.dir * sp, false)
    Nav.moving = true
end

pcall(function()
    RunService:BindToRenderStep("NovaTomNav", Enum.RenderPriority.Input.Value + 2, function(dt)
        local ok, err = pcall(Nav.Step, dt)
        if not ok and Nav.lastErr ~= tostring(err) then
            Nav.lastErr = tostring(err)
            warn("[Nav] " .. tostring(err))
        end
    end)
end)

-- ================= TƯƠNG TÁC: GIỮ E / CỬA / MÁY TÍNH / POD / EXIT =================
-- Quyền ưu tiên điều khiển Nav
local PRIO = { follow = 5, task = 10, rescue = 20, flee = 30 }

local Hold = { ev = nil, at = 0, key = false }
function Hold.Press(ev, minigame, withKey)
    local now = Clock()
    if ev and RemoteEvent and (now - Hold.at > 0.1 or Hold.ev ~= ev) then
        Hold.at = now
        pcall(function()
            RemoteEvent:FireServer("Input", "Trigger", true, ev)
            RemoteEvent:FireServer("Input", "Action", true)
        end)
    end
    if minigame and RemoteEvent then
        pcall(function() RemoteEvent:FireServer("SetPlayerMinigameResult", true) end)
    end
    if withKey and VIM and not Hold.key and not UserInputService:GetFocusedTextBox() then
        pcall(function() VIM:SendKeyEvent(true, Enum.KeyCode.E, false, game) end)
        Hold.key = true
    end
    Hold.ev = ev or Hold.ev
end
function Hold.Release()
    local ev, key = Hold.ev, Hold.key
    Hold.ev, Hold.key = nil, false
    if key and VIM then pcall(function() VIM:SendKeyEvent(false, Enum.KeyCode.E, false, game) end) end
    if ev and RemoteEvent then
        pcall(function()
            RemoteEvent:FireServer("Input", "Trigger", false, ev)
            RemoteEvent:FireServer("Input", "Action", false)
        end)
    end
end
-- Gõ phím nhanh (Space / E)
function Hold.Tap(keyCode)
    if not VIM or UserInputService:GetFocusedTextBox() then return end
    if keyCode == Enum.KeyCode.Space then Ctl.SpaceUntil = Clock() + 0.3 end
    pcall(function() VIM:SendKeyEvent(true, keyCode, false, game) end)
    task.delay(0.05, function()
        pcall(function() VIM:SendKeyEvent(false, keyCode, false, game) end)
    end)
end

-- ---------- CỬA ----------
local Doors = {}
function Doors.Blocked(door, info)
    local r = RootNow()
    if not r or not info.center then return false end
    for _, h in ipairs({ 1.5, 3.5 }) do
        local o = r.Position + Vector3.new(0, h - 2.2, 0)
        local tgt = Vector3.new(info.center.X, o.Y, info.center.Z)
        local hit = Workspace:Raycast(o, tgt - o, Geo.P)
        if hit and hit.Instance:IsDescendantOf(door) then return true end
    end
    return false
end
-- Cửa đang đóng? (có phần tử chặn thật sự: va chạm bật và không trong suốt)
function Doors.Closed(door)
    for _, x in ipairs(door:GetDescendants()) do
        if x:IsA("BasePart") and x.CanCollide and x.Transparency < 0.8 and not string.find(string.lower(x.Name), "trigger", 1, true) then
            return true
        end
    end
    return false
end
-- Mở cửa: tới trigger gần nhất, giữ E tới khi cửa không còn chắn. true nếu mở được.
function Doors.Open(door, abort, prio)
    local info = Geo.DoorOk(door)
    if not info then return false end
    local me = RootNow()
    if not me then return false end
    local trigs = {}
    for _, t in ipairs(info.trigs) do
        if t.Parent then trigs[#trigs + 1] = t end
    end
    table.sort(trigs, function(a, b)
        return (a.Position - me.Position).Magnitude < (b.Position - me.Position).Magnitude
    end)
    for ti = 1, math.min(2, #trigs) do
        local trig = trigs[ti]
        local ev = trig:FindFirstChild("Event")
        local res = Nav.Go("task", prio, function() return trig.Position end, 1.5, { abort = abort, noDoorFix = true }, 14)
        if res ~= "arrived" and res ~= "timeout" and res ~= "stuck" then Nav.Clear("task") Hold.Release() return false end
        local t0 = Clock()
        local opened = not Doors.Blocked(door, info)
        while not opened and Clock() - t0 < 7 and not (abort and abort()) and not unloaded do
            local r = RootNow()
            if r and Flat(trig.Position - r.Position).Magnitude <= 4 then Hold.Press(ev, false, true) else Hold.Release() end
            task.wait(0.05)
            opened = not Doors.Blocked(door, info)
        end
        Hold.Release()
        if opened then Nav.Clear("task") return true end
        if abort and abort() then break end
    end
    Nav.Clear("task")
    return false
end

-- ---------- MÁY TÍNH ----------
local Comp = { skip = {}, timed = {}, trigCache = setmetatable({}, { __mode = "k" }) }
Comp.HackMax = 60
function Comp.Triggers(comp)
    local now = Clock()
    local c = Comp.trigCache[comp]
    if c and now - c.at < 10 then return c.list end
    local list = {}
    for _, t in ipairs(comp:GetDescendants()) do
        if t:IsA("BasePart") and string.sub(t.Name, 1, 15) == "ComputerTrigger" and t:FindFirstChild("Event") then
            list[#list + 1] = t
        end
    end
    Comp.trigCache[comp] = { at = now, list = list }
    return list
end
-- Các vị trí đứng hack còn trống (chưa có người khác đứng sát)
function Comp.Free(comp, avoidPos)
    local me = RootNow()
    local mp = me and me.Position or Vector3.zero
    local all = {}
    for _, t in ipairs(Comp.Triggers(comp)) do
        if t.Parent then all[#all + 1] = t end
    end
    local taken = {}
    local function mark(pos)
        local best, bd
        for _, t in ipairs(all) do
            if math.abs(t.Position.Y - pos.Y) < 7 then
                local d = Flat(t.Position - pos).Magnitude
                if not bd or d < bd then best, bd = t, d end
            end
        end
        if best and bd <= 4.5 then taken[best] = true end
    end
    for _, p in ipairs(Players:GetPlayers()) do
        if p ~= LocalPlayer then
            local r = p.Character and p.Character:FindFirstChild("HumanoidRootPart")
            if r then mark(r.Position) end
        end
    end
    if avoidPos then mark(avoidPos) end
    local free = {}
    for _, t in ipairs(all) do
        if not taken[t] then free[#free + 1] = t end
    end
    table.sort(free, function(a, b) return (a.Position - mp).Magnitude < (b.Position - mp).Magnitude end)
    return free
end
-- Máy chưa xong gần `pos` nhất (trong bán kính), bỏ qua máy đang tạm bỏ
function Comp.Nearest(pos, radius, unsafe)
    local map = GetCurrentMap()
    local now = Clock()
    local best, bd = nil, radius or math.huge
    for _, comp in ipairs(World.Computers) do
        if not (Comp.skip[comp] and Comp.skip[comp] > now) and not (Comp.timed[comp] and Comp.timed[comp] > now)
            and IsRealComputer(comp, map) and not ComputerDone(comp) then
            local p = comp:GetPivot().Position
            local d = Flat(p - pos).Magnitude + math.abs(p.Y - pos.Y) * 1.5
            if d < bd and not (unsafe and unsafe(p)) then best, bd = comp, d end
        end
    end
    return best, bd
end
-- Hack một máy (chặn tới khi xong / bị ngắt). Trả "done" | "abort" | "busy" | "fail"
function Comp.Hack(comp, abort, prio, avoidPos)
    if ComputerDone(comp) then return "done" end
    local trigs = Comp.Free(comp, avoidPos)
    if #trigs == 0 then Comp.skip[comp] = Clock() + 2 return "busy" end
    local function stop() return unloaded or (abort and abort()) or not comp.Parent or Nav.Owner() == "flee" end
    for _, trig in ipairs(trigs) do
        local ev = trig:FindFirstChild("Event")
        local res = Nav.Go("task", prio, function() return trig.Position end, 1.1, { abort = stop }, 30)
        if stop() then Nav.Clear("task") Hold.Release() return "abort" end
        local r = RootNow()
        if r and Flat(trig.Position - r.Position).Magnitude <= 6 then
            local t0 = Clock()
            while not stop() and not ComputerDone(comp) and Clock() - t0 < Comp.HackMax do
                local rr = RootNow()
                if rr and Flat(trig.Position - rr.Position).Magnitude <= 4.4 then
                    Hold.Press(ev, true, false)
                else
                    Hold.Release()
                end
                task.wait(0.04)
            end
            Hold.Release()
            Nav.Clear("task")
            if ComputerDone(comp) then return "done" end
            if stop() then return "abort" end
            Comp.timed[comp] = Clock() + 40
            Comp.skip[comp] = Clock() + 8
            return "fail"
        elseif res == "nopath" or res == "stuck" or res == "timeout" then
            Comp.skip[comp] = Clock() + 10
            Nav.Clear("task")
            return "fail"
        end
    end
    Comp.skip[comp] = Clock() + 3
    Nav.Clear("task")
    return "busy"
end

-- ---------- POD (giải cứu) ----------
local Pods = { skip = {}, rayCache = setmetatable({}, { __mode = "k" }) }
Cfg.HelpDist = 3.9
function Pods.List()
    local now = Clock()
    local res = {}
    for _, trig in ipairs(World.Pods) do
        if trig.Parent and not (Pods.skip[trig] and Pods.skip[trig] > now) then
            local ev = trig:FindFirstChild("Event")
            local torso = trig:FindFirstChild("CapturedTorso")
            local tv = torso and torso:IsA("ObjectValue") and torso.Value or nil
            if ev and tv then
                local m = tv:FindFirstAncestorOfClass("Model")
                local owner = m and Players:GetPlayerFromCharacter(m)
                if owner ~= LocalPlayer then res[#res + 1] = { trig = trig, ev = ev, owner = owner } end
            end
        end
    end
    return res
end
function Pods.Ray(trig)
    local now = Clock()
    local c = Pods.rayCache[trig]
    if c and now - c.at < 1 then return c.p end
    local p = RaycastParams.new()
    p.FilterType = Enum.RaycastFilterType.Exclude
    pcall(function() p.RespectCanCollide = true end)
    local f = {}
    for _, pl in ipairs(Players:GetPlayers()) do
        if pl.Character then f[#f + 1] = pl.Character end
    end
    local anc = trig
    while anc and anc ~= Workspace do
        if anc.Name == "FreezePod" then f[#f + 1] = anc break end
        anc = anc.Parent
    end
    p.FilterDescendantsInstances = f
    Pods.rayCache[trig] = { at = now, p = p }
    return p
end
-- Giải cứu pod (chặn tới khi xong / bị ngắt). Trả "done" | "abort" | "far"
function Pods.Rescue(info, abort, prio, owner)
    local trig, ev = info.trig, info.ev
    local function holds()
        local t = trig:FindFirstChild("CapturedTorso")
        return t ~= nil and t:IsA("ObjectValue") and t.Value ~= nil
    end
    local function sees()
        local r = RootNow()
        return r ~= nil and Workspace:Raycast(r.Position, trig.Position - r.Position, Pods.Ray(trig)) == nil
    end
    local function dist()
        local r = RootNow()
        return r and Flat(trig.Position - r.Position).Magnitude or math.huge
    end
    local function near()
        local r = RootNow()
        return r ~= nil and dist() <= Cfg.HelpDist + 1.4 and math.abs(trig.Position.Y - r.Position.Y) < 7 and sees()
    end
    local function stop()
        return unloaded or not trig.Parent or not holds() or (abort and abort()) or Nav.Owner() == "flee"
    end
    local t0, fails = Clock(), 0
    while not stop() and Clock() - t0 < 75 do
        if not near() then
            Hold.Release()
            local res = Nav.Go(owner or "rescue", prio, function() return trig.Position end, 2.4, {
                abort = function()
                    if stop() then return true end
                    if dist() <= 9 and sees() then Hold.Press(ev, false, false) end
                    return near()
                end,
            }, 16)
            if stop() then break end
            if not near() then
                fails = fails + 1
                if fails >= 3 then
                    Pods.skip[trig] = Clock() + 15
                    Hold.Release()
                    Nav.Clear(owner or "rescue")
                    return "far"
                end
            end
        end
        if near() and not stop() then
            local h0 = Clock()
            while not stop() and Clock() - h0 < 40 do
                if dist() <= Cfg.HelpDist + 2.2 and sees() then
                    Hold.Press(ev, false, true)
                else
                    Hold.Release()
                    break
                end
                task.wait(0.04)
            end
        end
    end
    Hold.Release()
    Nav.Clear(owner or "rescue")
    if abort and abort() then return "abort" end
    return "done"
end

-- ---------- EXIT ----------
local Exit = { base = setmetatable({}, { __mode = "k" }), changedN = 0, softBan = 0, open = false, map = nil, at = 0 }
function Exit.Sig(door)
    local n, c, sum, tc = 0, 0, Vector3.zero, 0
    for _, d in ipairs(door:GetDescendants()) do
        if d:IsA("BasePart") then
            c = c + 1
            if d.CanCollide then n = n + 1 end
            if d.Transparency > 0.5 then tc = tc + 1 end
            sum = sum + d.Position
            if c >= 60 then break end
        end
    end
    return n, sum, tc
end
function Exit.Changed()
    for _, d in ipairs(World.ExitDoors) do
        if d:IsA("Model") and InWorld(d) then
            local n, sum, tc = Exit.Sig(d)
            local b = Exit.base[d]
            if not b then
                Exit.base[d] = { n = n, sum = sum, tc = tc }
            elseif b.n ~= n or b.tc ~= tc or (sum - b.sum).Magnitude > 2 then
                return true
            end
        end
    end
    return false
end
function Exit.IsOpen()
    local map = GetCurrentMap()
    if Exit.open and Exit.map == map then return true end
    Exit.open = false
    local now = Clock()
    if now - Exit.at < 0.5 then return false end
    Exit.at = now
    if not MatchOn() then return false end
    local total, undone = UndoneCount()
    if total > 0 and undone == 0 then Exit.open, Exit.map = true, map return true end
    if Exit.Changed() then Exit.changedN = Exit.changedN + 1 else Exit.changedN = 0 end
    if now >= Exit.softBan and now - Match.since > 20 then
        if Exit.changedN >= 2 then Exit.open, Exit.map = true, map return true end
        if undone <= 2 then
            for _, p in ipairs(Players:GetPlayers()) do
                if p ~= LocalPlayer and G.True(p, G.Esc) then Exit.open, Exit.map = true, map return true end
            end
        end
    end
    return false
end
function Exit.Area(model)
    if model:IsA("BasePart") then return model.Position end
    for _, x in ipairs(model:GetDescendants()) do
        if x:IsA("BasePart") then
            local l = string.lower(x.Name)
            if string.find(l, "exitarea", 1, true) or (string.find(l, "exit", 1, true) and string.find(l, "area", 1, true)) then
                return x.Position
            end
        end
    end
    local info = model:IsA("Model") and model:GetPivot().Position
    return info
end
-- Còn người sống chưa thoát (trừ ignore)?
function Exit.OthersRemain(ignore)
    for _, p in ipairs(Players:GetPlayers()) do
        if p ~= LocalPlayer and p ~= ignore and p:FindFirstChild("TempPlayerStatsModule") then
            if not G.True(p, G.Beast) and not G.Dead(p) and not G.True(p, G.Esc) then return true end
        end
    end
    return false
end
-- Chạy ra cửa exit và thoát. Trả true nếu đã thoát.
function Exit.Run(abort, prio)
    local me = RootNow()
    if not me then return false end
    local best, bd
    for _, d in ipairs(World.ExitDoors) do
        if InWorld(d) then
            local ok, pv = pcall(function() return d:GetPivot().Position end)
            if ok then
                local dd = (pv - me.Position).Magnitude
                if not bd or dd < bd then best, bd = d, dd end
            end
        end
    end
    if not best then return false end
    local center = Exit.Area(best)
    if not center then return false end
    local cg = Geo.Ground(center)
    local trigs = best:IsA("Model") and Geo.Triggers(best) or {}
    local function stop() return unloaded or (abort and abort()) or G.True(LocalPlayer, G.Esc) or Nav.Owner() == "flee" end
    local function blocked()
        local r = RootNow()
        if not r then return false end
        for _, h in ipairs({ -1, 1 }) do
            local o = r.Position + Vector3.new(0, h, 0)
            local tgt = Vector3.new(center.X, o.Y, center.Z)
            local hit = Workspace:Raycast(o, tgt - o, Geo.P)
            if hit and hit.Instance:IsDescendantOf(best) then return true end
        end
        return false
    end
    local stand
    if #trigs > 0 then
        table.sort(trigs, function(a, b) return (a.Position - me.Position).Magnitude < (b.Position - me.Position).Magnitude end)
        stand = trigs[1]
    end
    local standPos = stand and stand.Position
    if not standPos then
        local dv = Flat(me.Position - cg)
        if dv.Magnitude < 0.5 then dv = Vector3.new(0, 0, 1) end
        standPos = Geo.Ground(cg + dv.Unit * 6)
    end
    Nav.Go("task", prio, function() return standPos end, 1.4, { abort = stop }, 60)
    if stop() then Nav.Clear("task") return G.True(LocalPlayer, G.Esc) end
    if stand and blocked() then
        local ev = stand:FindFirstChild("Event")
        local t0 = Clock()
        while not stop() and Clock() - t0 < 12 and blocked() do
            local r = RootNow()
            if r and Flat(stand.Position - r.Position).Magnitude <= 4 then Hold.Press(ev, false, true) else Hold.Release() end
            task.wait(0.04)
        end
        Hold.Release()
    end
    local r2 = RootNow()
    if r2 and not stop() then
        local dv = Flat(cg - r2.Position)
        local dirv = dv.Magnitude > 0.5 and dv.Unit or Vector3.new(0, 0, 1)
        if dv.Magnitude > 8 then Nav.Go("task", prio, function() return cg end, 1.2, { abort = stop }, 10) end
        Nav.Go("task", prio, function() return cg + dirv * 10 end, 1.5, { abort = stop, noRoute = true, keepSpeed = true }, 6)
    end
    Nav.Clear("task")
    return G.True(LocalPlayer, G.Esc)
end

-- ================= DÙNG CHUNG: BEAST / UI NHÃN =================
local Btn = {}
local AH = { Active = false, Busy = false }
local AR = { Active = false, Busy = false }

local Beast = {}
function Beast.List()
    local out = {}
    for _, p in ipairs(Players:GetPlayers()) do
        if p ~= LocalPlayer and G.True(p, G.Beast) then
            local r = p.Character and p.Character:FindFirstChild("HumanoidRootPart")
            if r then out[#out + 1] = { player = p, root = r, pos = r.Position, vel = r.AssemblyLinearVelocity } end
        end
    end
    return out
end
function Beast.Near(pos, radius)
    for _, b in ipairs(Beast.List()) do
        if Flat(b.pos - pos).Magnitude < radius then return b end
    end
    return nil
end

-- ================= AUTO FOLLOW v2 =================
-- Hành vi như game thủ đi cùng bạn: bám theo liên tục, giữ khoảng cách, vượt cửa sổ/vật cản,
-- tự tìm đường lên/xuống tầng, mở cửa, khi bạn đứng yên thì phụ hack máy / nhìn quanh / đi lại nhẹ.
local Follow = {
    Target = nil, Token = 0, Picking = false, List = {}, Rows = {}, Key = nil, Frame = nil,
    tp = nil, vel = Vector3.zero, speed = 0, hist = {}, idleSince = nil, idleFor = 0, anchor = nil,
    wander = nil, idleNext = 0, faceDir = nil, faceUntil = 0, label = "", doorFail = {}, altAt = -9,
    statusText = "", lastTpAt = 0, tooCloseAt = nil, moveFast = 0,
}
Cfg.AssistDelay = 1.8

function Follow.SetLabel(t, color)
    if Btn.Follow and Follow.Target then
        Btn.Follow.Text = t
        Btn.Follow.TextColor3 = color or GREEN
    end
end
function Follow.Status(s)
    if Follow.statusText ~= s then
        Follow.statusText = s
        local p = Follow.Target
        Follow.SetLabel("Follow [0]: " .. (p and string.sub(p.Name, 1, 7) or "") .. (s ~= "" and (" " .. s) or ""))
    end
end
function Follow.ResetButton()
    if Btn.Follow then
        Btn.Follow.Text = "Follow [0]"
        Btn.Follow.TextColor3 = Theme.Text
    end
end

function Follow.TargetRoot()
    local p = Follow.Target
    local c = p and p.Character
    return c and c:FindFirstChild("HumanoidRootPart")
end
function Follow.StopDist() return math.max(2.2, Cfg.FollowDist * 0.85) end

-- Theo dõi vận tốc / đứng yên của bạn
function Follow.Track(tr, now)
    local pos = tr.Position
    local h = Follow.hist
    h[#h + 1] = { t = now, p = pos }
    while #h > 1 and now - h[1].t > 0.6 do table.remove(h, 1) end
    local first = h[1]
    local dt = now - first.t
    if dt > 0.15 then
        local v = Flat(pos - first.p) / dt
        Follow.vel = v
        Follow.speed = v.Magnitude
    end
    -- teleport / chết hồi sinh: xóa lịch sử
    if first and Flat(pos - first.p).Magnitude > 60 then table.clear(h) Follow.anchor = nil end
    if not Follow.anchor or Flat(pos - Follow.anchor).Magnitude > 2.5 or Follow.speed > 2.5 then
        Follow.anchor = pos
        Follow.idleSince = nil
    elseif not Follow.idleSince then
        Follow.idleSince = now
    end
    Follow.idleFor = Follow.idleSince and (now - Follow.idleSince) or 0
    Follow.tp = pos
end

function Follow.GoalFn()
    local r = Follow.TargetRoot()
    if not r then return nil end
    if Follow.wander and Clock() < Follow.wander.t then return Follow.wander.pos end
    return r.Position
end
-- Bán kính 'đến nơi': đi lang thang nhỏ thì sát điểm, còn lại giữ khoảng cách theo dõi
function Follow.StopFn()
    if Follow.wander and Clock() < Follow.wander.t then return 0.9 end
    return Follow.StopDist()
end
function Follow.SpeedFn(dist)
    local D = Cfg.FollowDist
    local f = Follow.speed / math.max(Phys.speed, 8) + (dist - D) / 8
    return math.clamp(f, 0.35, 1)
end

-- ---------- mặt hướng / ánh nhìn tự nhiên ----------
function Follow.FaceStep(dt)
    local fd = Follow.faceDir
    if not fd or Clock() > Follow.faceUntil then Follow.faceDir = nil return end
    if Nav.moving or Ctl.On() then return end
    local root = RootNow()
    if not root then return end
    local cur = Flat(root.CFrame.LookVector)
    if cur.Magnitude < 0.1 then return end
    local nd = RotateToward(cur.Unit, fd, 5 * dt)
    root.CFrame = CFrame.lookAt(root.Position, root.Position + nd)
end
function Follow.Look(dir, secs)
    local f = Flat(dir)
    if f.Magnitude < 0.1 then return end
    Follow.faceDir, Follow.faceUntil = f.Unit, Clock() + secs
end

-- ---------- hành vi khi bạn đứng yên (không có việc gì làm) ----------
function Follow.IdleTick(now, tr)
    local me = RootNow()
    if not me then return end
    -- nếu bạn bước vào sát mình: lùi ra nhường chỗ
    local toMe = Flat(me.Position - tr.Position)
    if toMe.Magnitude < Cfg.FollowDist * 0.45 and Follow.speed < 1.5 then
        Follow.tooCloseAt = Follow.tooCloseAt or now
        if now - Follow.tooCloseAt > 1.2 and not Follow.wander then
            local away = toMe.Magnitude > 0.3 and toMe.Unit or Vector3.new(1, 0, 0)
            local pos = Geo.Ground(tr.Position + away * math.max(Follow.StopDist() + 1.2, 4.5))
            Follow.wander = { pos = pos, t = now + 2.5 }
        end
    else
        Follow.tooCloseAt = nil
    end
    if Follow.wander and now > Follow.wander.t then Follow.wander = nil end
    if Follow.wander then return end
    if not Nav.Arrived("follow") then return end

    -- mặc định nhìn về phía bạn
    if not Follow.faceDir then Follow.Look(tr.Position - me.Position, 2.5) end
    if now < Follow.idleNext then return end
    Follow.idleNext = now + Rand(3.5, 9)
    local r = math.random()
    if r < 0.30 then
        Follow.Look(tr.Position - me.Position, Rand(2, 4))
    elseif r < 0.55 then
        local a = Rand(0, math.pi * 2)
        Follow.Look(Vector3.new(math.cos(a), 0, math.sin(a)), Rand(1.2, 2.6))
    elseif r < 0.85 then
        for _ = 1, 6 do
            local a, d = Rand(0, math.pi * 2), Rand(2, 4.5)
            local pos = Geo.Ground(me.Position + Vector3.new(math.cos(a) * d, 0, math.sin(a) * d))
            local dt = Flat(pos - tr.Position).Magnitude
            if dt >= Cfg.FollowDist * 0.65 and dt <= Cfg.FollowDist * 1.05
                and Geo.Line(me.Position, Geo.Feet(GetHum(), me), pos, d + 1) then
                Follow.wander = { pos = pos, t = now + 3 }
                break
            end
        end
    else
        local hum = GetHum()
        if hum then Nav.Jump(hum, false) end
    end
end

-- ---------- phụ giúp: hack máy khi bạn đứng yên / AFK ----------
function Follow.Assist(tr, now)
    if not MatchOn() or G.AmBeast() or G.True(Follow.Target, G.Cap) then return false end
    local idle = Follow.idleFor
    local me = RootNow()
    if not me or idle < Cfg.AssistDelay then return false end
    local tp = tr.Position
    local comp = Comp.Nearest(tp, 16)
    if not comp and idle >= Cfg.AssistDelay + 3 then comp = Comp.Nearest(tp, 48) end
    if not comp and idle >= 25 then comp = Comp.Nearest(me.Position, math.huge) end
    if not comp then return false end
    local anchor = tp
    local fast = 0
    local function abort()
        local t = Follow.TargetRoot()
        if not t or unloaded or Follow.Target == nil then return true end
        if Flat(t.Position - anchor).Magnitude > 8 then return true end
        if Follow.speed > 5 then fast = fast + 1 else fast = 0 end
        if fast > 12 then return true end
        if G.True(Follow.Target, G.Cap) or G.Down() or AH.Busy or AR.Busy then return true end
        return false
    end
    Follow.Status("HACK")
    Nav.Clear("follow")
    local res = Comp.Hack(comp, abort, PRIO.task, tp)
    Follow.Status("")
    return true
end

-- ---------- bạn bị bắt vào pod ----------
function Follow.RescueTarget()
    local p = Follow.Target
    local best, bd
    local me = RootNow()
    if not me then return false end
    for _, info in ipairs(Pods.List()) do
        if info.owner == p then
            local d = (info.trig.Position - me.Position).Magnitude
            if not bd or d < bd then best, bd = info, d end
        end
    end
    if not best then return false end
    if Beast.Near(best.trig.Position, 11) then return false end   -- beast đang canh pod: đứng ngoài, không lao vào
    Follow.Status("CUU")
    Nav.Clear("follow")
    Pods.Rescue(best, function()
        return unloaded or Follow.Target ~= p or not G.True(p, G.Cap) or G.Down() or AH.Busy
            or Beast.Near(best.trig.Position, 11) ~= nil
    end, PRIO.rescue, "task")
    Follow.Status("")
    return true
end

-- ---------- bạn đã thoát / chết: tự làm nốt (cứu pod, hack, exit) ----------
function Follow.Solo()
    local me = RootNow()
    if not me or not MatchOn() or G.AmBeast() then return false end
    local function abort()
        local p = Follow.Target
        return unloaded or Follow.Target == nil or AH.Busy or G.Down() or (p and not G.True(p, G.Esc) and not G.Dead(p))
    end
    Follow.Status("SOLO")
    Nav.Clear("follow")
    local pods = Pods.List()
    if #pods > 0 then
        local best, bd
        for _, info in ipairs(pods) do
            local d = (info.trig.Position - me.Position).Magnitude
            if not bd or d < bd then best, bd = info, d end
        end
        Pods.Rescue(best, function() return abort() or Beast.Near(best.trig.Position, 11) ~= nil end, PRIO.rescue, "task")
        return true
    end
    if Exit.IsOpen() then
        if not Exit.OthersRemain(nil) then
            Exit.Run(abort, PRIO.task)
            return true
        end
    end
    local comp = Comp.Nearest(me.Position, math.huge)
    if comp then
        Comp.Hack(comp, abort, PRIO.task)
        return true
    end
    return false
end

-- ---------- cửa chắn đường ----------
function Follow.OpenDoor(door)
    local now = Clock()
    if Follow.doorFail[door] and Follow.doorFail[door] > now then return false end
    Follow.Status("CUA")
    local ok = Doors.Open(door, function() return unloaded or Follow.Target == nil or AH.Busy end, PRIO.task)
    if not ok then Follow.doorFail[door] = now + 15 end
    local c = Nav.cmd
    if c then c.route, c.mode, c.replan, c.fail = nil, nil, true, nil end
    Follow.Status("")
    return ok
end
-- Không có đường: thử mở cửa gần nằm giữa mình và bạn
function Follow.TryDoors(tp)
    local me = RootNow()
    if not me then return false end
    local straight = Flat(tp - me.Position).Magnitude
    local cands = {}
    for _, d in ipairs(World.Doors) do
        if InWorld(d) and not (Follow.doorFail[d] and Follow.doorFail[d] > Clock()) then
            local info = Geo.DoorOk(d)
            if info and info.center and Doors.Closed(d) then
                local s = Flat(info.center - me.Position).Magnitude + Flat(info.center - tp).Magnitude
                if s < straight * 1.7 + 30 then cands[#cands + 1] = { d = d, s = s } end
            end
        end
    end
    table.sort(cands, function(a, b) return a.s < b.s end)
    for i = 1, math.min(2, #cands) do
        if Follow.OpenDoor(cands[i].d) then return true end
    end
    return false
end

-- ---------- vòng lặp chính ----------
function Follow.Tick()
    local p = Follow.Target
    if not p or p.Parent ~= Players then Follow.Stop() return end
    local now = Clock()
    if G.Down() or AH.Busy or AR.Busy then
        if Nav.Owner() == "follow" then Nav.Clear("follow") end
        Follow.Status(AH.Busy and "TRON" or "")
        return
    end
    local tr = Follow.TargetRoot()
    if not tr then
        if Nav.Owner() == "follow" then Nav.Clear("follow") end
        Follow.Status("...")
        return
    end
    Follow.Track(tr, now)
    -- đang đi lang thang / lùi chỗ mà bạn bắt đầu chạy đi hoặc ra xa: bỏ ngay, bám theo bạn
    if Follow.wander then
        local me = RootNow()
        if Follow.speed > 2.5 or (me and Flat(tr.Position - me.Position).Magnitude > Cfg.FollowDist * 1.4) then
            Follow.wander = nil
        end
    end

    if MatchOn() then
        if G.True(p, G.Cap) and Follow.RescueTarget() then return end
        if (G.True(p, G.Esc) or G.Dead(p)) and Follow.Solo() then return end
        if Follow.Assist(tr, now) then return end
    end

    -- di chuyển bám theo
    local c = Nav.Set("follow", PRIO.follow, Follow.GoalFn, Follow.StopFn, {
        speedFn = Follow.SpeedFn, resume = math.max(2, Cfg.FollowDist * 0.3),
    })
    if not c then return end
    Follow.Status(c.fail == "nopath" and "CHO" or "")
    if c.door and now - (c.doorAt or 0) < 0.8 then
        local d = c.door
        c.door = nil
        if Follow.OpenDoor(d) then return end
    end
    if c.fail == "nopath" and now - Follow.altAt > 4 then
        Follow.altAt = now
        if Follow.TryDoors(tr.Position) then return end
    end
    -- đường vòng quá dài trong khi giữa mình và bạn có cửa đóng: thử mở cửa (người thật sẽ mở cửa)
    local r = c.route
    if r and r.full and not r.doorChecked then
        r.doorChecked = true
        local me = RootNow()
        if me and Geo.PathLen(r.pts) > Flat(tr.Position - me.Position).Magnitude * 1.9 + 25 then
            if Follow.TryDoors(tr.Position) then return end
        end
    end
    if c.arrived then Follow.IdleTick(now, tr) else Follow.tooCloseAt = nil end
end

function Follow.Main(token)
    while not unloaded and Follow.Token == token and Follow.Target do
        local ok, err = pcall(Follow.Tick)
        if not ok then warn("[Follow] " .. tostring(err)) task.wait(0.3) end
        task.wait(0.08)
    end
end

function Follow.Select(i)
    local p = Follow.List[i]
    if not p or p.Parent ~= Players then return false end
    Follow.Close()
    Follow.Token = Follow.Token + 1
    Follow.Target = p
    Follow.hist, Follow.anchor, Follow.idleSince, Follow.wander = {}, nil, nil, nil
    Follow.statusText = ""
    Follow.Status("")
    task.spawn(Follow.Main, Follow.Token)
    return true
end
function Follow.Stop()
    Follow.Token = Follow.Token + 1
    Follow.Target = nil
    Follow.wander, Follow.faceDir = nil, nil
    Hold.Release()
    if Nav.Owner() == "follow" or Nav.Owner() == "task" then Nav.Clear() end
    Follow.Close()
    Follow.ResetButton()
end
function Follow.SetDist(d)
    Cfg.FollowDist = math.clamp(math.floor(d + 0.5), Cfg.MinDist, Cfg.MaxDist)
    if Btn.DistLabel then Btn.DistLabel.Text = "Dist: " .. Cfg.FollowDist end
end

pcall(function()
    RunService:BindToRenderStep("NovaTomFace", Enum.RenderPriority.Character.Value + 5, function(dt)
        local ok = pcall(Follow.FaceStep, dt)
    end)
end)

-- ================= AUTO HIDE (chạy / lách beast) =================
AH.SeeRange, AH.NearRange, AH.LeaveRange, AH.SafeTime, AH.JukeRange = 75, 32, 60, 1.2, 26
AH.ScanSegs, AH.SegLen = 5, 4
AH.State, AH.Token = "idle", 0
AH.last = { danger = false, dist = math.huge }
AH.aim, AH.dir, AH.alertUntil, AH.steerAt, AH.every = nil, nil, 0, 0, 0.3
AH.plan, AH.planIdx, AH.planUntil, AH.planBusy, AH.planAt = nil, 1, 0, false, 0
AH.tapAt, AH.ragAt, AH.evalAt, AH.afk = 0, 0, 0, {}

function AH.SetLabel()
    local b = Btn.AutoHide
    if not b then return end
    if not AH.Active then
        b.Text, b.TextColor3 = "AutoHide [9]", Theme.Text
    elseif G.AmBeast() then
        b.Text, b.TextColor3 = "AutoHide [9]: BEAST", Theme.SubText
    elseif AH.State == "flee" then
        b.Text, b.TextColor3 = "AutoHide [9]: CHAY!", RED
    else
        b.Text, b.TextColor3 = "AutoHide [9]", GREEN
    end
end
function AH.SetState(s)
    if AH.State ~= s then AH.State = s AH.SetLabel() end
end

-- Có quái vật nào đang đe dọa không? (tầm nhìn, đường nhìn thẳng, beast đứng yên/AFK thì bỏ qua)
function AH.Eval()
    local now = Clock()
    if now - AH.evalAt < 0.05 then return AH.last end
    AH.evalAt = now
    local res = { danger = false, dist = math.huge, pos = nil, vel = nil }
    local mr = RootNow()
    if mr then
        Geo.Refresh()
        for _, b in ipairs(Beast.List()) do
            local d = (b.pos - mr.Position).Magnitude
            -- beast đứng yên rất lâu ở xa => AFK, không coi là mối đe dọa
            local rec = AH.afk[b.player]
            local sp = Flat(b.vel).Magnitude
            if not rec then rec = { still = nil } AH.afk[b.player] = rec end
            if sp < 0.6 then rec.still = rec.still or now else rec.still = nil end
            local afk = rec.still and now - rec.still > 8 and d > 20
            if d < res.dist then res.dist, res.pos, res.vel = d, b.pos, b.vel end
            if not afk then
                local vis = d <= AH.NearRange
                if not vis and d <= AH.SeeRange then
                    local o = b.pos + Vector3.new(0, 1.5, 0)
                    vis = Workspace:Raycast(o, (mr.Position + Vector3.new(0, 1, 0)) - o, Geo.P) == nil
                end
                if vis then res.danger = true end
            end
        end
    end
    AH.last = res
    return res
end

function AH.Scan(rp, dir, feetY)
    local curY, run, jumps = feetY, 0, 0
    local px, pz = rp.X, rp.Z
    for _ = 1, AH.ScanSegs do
        local ny, kind, _, adv = Geo.Seg(px, pz, dir, curY, AH.SegLen)
        if not ny then return run, jumps end
        if kind then jumps = jumps + 1 end
        adv = adv or AH.SegLen
        run = run + adv
        px, pz, curY = px + dir.X * adv, pz + dir.Z * adv, ny
    end
    return run, jumps
end

-- Chọn điểm chạy. juke = beast đã tới gần: đổi hướng bất ngờ + ưu tiên vượt cửa sổ/vật cản.
-- Trả: aim(Vector3)|nil, quãng chạy, bị dồn?
function AH.Steer(rp, bp, bvel, feetY, juke)
    local pred = bp
    local fv = Flat(bvel or Vector3.zero)
    if fv.Magnitude > 2 then pred = bp + fv * 0.5 end
    local away = Flat(rp - pred)
    if away.Magnitude < 0.5 then away = Vector3.new(math.random() - 0.5, 0, math.random() - 0.5) end
    away = away.Unit
    local prev = AH.dir
    local now = Clock()
    local full = AH.ScanSegs * AH.SegLen

    local function pass(minDot, closestMin, minRun)
        local best, bestScore, bestRun, bestDir
        for i = 0, 15 do
            local a = i * math.pi / 8
            local dir = Vector3.new(math.cos(a), 0, math.sin(a))
            local dot = dir:Dot(away)
            if dot > minDot then
                local run, jumps = AH.Scan(rp, dir, feetY)
                if run >= minRun then
                    local P = rp + dir * run
                    local ok = true
                    if closestMin then
                        local seg = Flat(P - rp)
                        local t = math.clamp(Flat(pred - rp):Dot(seg) / math.max(seg:Dot(seg), 1), 0, 1)
                        if (Flat(rp) + seg * t - Flat(pred)).Magnitude < closestMin then ok = false end
                    end
                    if ok then
                        local sc = Flat(P - pred).Magnitude + run * 0.8 + dot * (closestMin and 4 or 10)
                        if juke then sc = sc + jumps * 4 + math.random() * 14 else sc = sc - jumps * 1.2 end
                        if run >= full then sc = sc + 8 end
                        if run < 12 then sc = sc - (12 - run) * 3 end
                        if prev and not juke then sc = sc + math.max(dir:Dot(prev), 0) * 8 end
                        for ti = 1, #Nav.trail do
                            local t = Nav.trail[ti]
                            if now - t.t > 0.8 and Flat(P - Vector3.new(t.x, 0, t.z)).Magnitude < 6 then sc = sc - 10 break end
                        end
                        if not bestScore or sc > bestScore then bestScore, best, bestRun, bestDir = sc, P, run, dir end
                    end
                end
            end
        end
        return best, bestRun, bestDir
    end

    local best, bestRun, bestDir = pass(juke and -0.1 or -0.3, nil, 4)
    if not best or bestRun < 10 then
        local b2, r2, d2 = pass(-0.95, 8, 4)
        if b2 and (not best or r2 > bestRun) then best, bestRun, bestDir = b2, r2, d2 end
    end
    if not best then best, bestRun, bestDir = pass(-1.01, nil, 2) end
    if not best then return nil, 0, true end
    AH.dir = bestDir
    return best, bestRun, bestRun < 10
end

-- Bị dồn vào góc / phòng kín: A* tìm đường thoát (kể cả nhảy qua cửa sổ), đích = chỗ xa beast
function AH.Plan(rp, feetY, bp, alive)
    local TARGET = 48
    local function dB(p) return Flat(p - bp).Magnitude end
    local d0 = dB(Vector3.new(rp.X, feetY, rp.Z))
    if d0 >= TARGET then return nil end
    local function h(p) return math.max(0, TARGET - dB(p)) end
    local function done(p) return dB(p) >= TARGET end
    local function extra(p) return dB(p) < 7 and 30 or 0 end
    local list, best = Geo.Astar(rp, feetY, h, done, extra, 280, alive)
    if not list and best and best.parent and dB(best.pos) > d0 + 8 then
        list = {}
        local cur = best
        while cur do
            table.insert(list, 1, { p = cur.pos, kind = cur.kind })
            cur = cur.parent
        end
    end
    if not list or #list < 2 then return nil end
    local out = {}
    for i, n in ipairs(list) do out[i] = n.p + Vector3.new(0, 1.5, 0) end
    return out
end
function AH.RequestPlan(rp, feetY, bp)
    if AH.planBusy or Clock() - AH.planAt < 0.5 then return end
    AH.planBusy, AH.planAt = true, Clock()
    local tok = AH.Token
    task.spawn(function()
        local ok, res = pcall(AH.Plan, rp, feetY, bp, function() return unloaded or not AH.Busy or AH.Token ~= tok end)
        AH.planBusy = false
        if ok and res and AH.Busy and AH.Token == tok then
            AH.plan, AH.planIdx, AH.planUntil, AH.aim = res, 2, Clock() + 5, nil
        end
    end)
end

function AH.AimFn() return AH.aim end

function AH.Release()
    if AH.Busy then
        AH.Busy = false
        AH.aim, AH.plan = nil, nil
        if Nav.Owner() == "flee" then Nav.Clear("flee") end
    end
    AH.SetState("idle")
end

function AH.Flee(e, now)
    local hum, root = GetHum(), RootNow()
    if not hum or not root then return end
    if not AH.Busy then
        AH.Busy = true
        Hold.Release()
        AH.aim, AH.plan = nil, nil
    end
    AH.SetState("flee")
    if e.danger then AH.alertUntil = now + AH.SafeTime end
    local rp = root.Position
    local feetY = Geo.Feet(hum, root)
    local c = Nav.Set("flee", PRIO.flee, AH.AimFn, 0, { evade = true, noRoute = true, keepSpeed = true })
    if c and c.fail then
        -- kẹt: bỏ hướng cũ, chọn lại ngay
        AH.aim, AH.plan, AH.dir = nil, nil, nil
        c.fail, c.arrived = nil, false
    end
    if e.pos then
        -- đang theo đường thoát đã dò
        if AH.plan then
            if now > AH.planUntil or AH.planIdx > #AH.plan then
                AH.plan = nil
            else
                while AH.planIdx < #AH.plan and Flat(AH.plan[AH.planIdx] - rp).Magnitude < 2.8 do AH.planIdx = AH.planIdx + 1 end
                if AH.planIdx >= #AH.plan and Flat(AH.plan[#AH.plan] - rp).Magnitude < 2.8 then AH.plan = nil else AH.aim = AH.plan[AH.planIdx] end
            end
        end
        local juke = e.dist < AH.JukeRange
        if not AH.plan and (not AH.aim or now - AH.steerAt > AH.every or Flat(AH.aim - rp).Magnitude < 3) then
            AH.steerAt = now
            AH.every = juke and (0.2 + math.random() * 0.3) or 0.32
            if juke and math.random() < 0.5 then AH.dir = nil end
            local a, _, trapped = AH.Steer(rp, e.pos, e.vel, feetY, juke)
            if a then AH.aim = a end
            if trapped then AH.RequestPlan(rp, feetY, e.pos) end
        end
    end
    -- bấm E mỗi 3 giây trong lúc chạy (mở/đóng cửa, tương tác)
    if now - AH.tapAt >= 3 then
        AH.tapAt = now
        Hold.Tap(Enum.KeyCode.E)
    end
end

function AH.Step()
    local now = Clock()
    -- bị ngã (ragdoll) nhưng chưa bị giam: gõ Space liên tục để đứng dậy nhanh
    if G.True(LocalPlayer, G.Rag) and not G.True(LocalPlayer, G.Cap) and not G.AmBeast() and now - AH.ragAt > 0.12 then
        AH.ragAt = now
        Hold.Tap(Enum.KeyCode.Space)
    end
    if Ctl.On() then AH.Release() return end
    local hum = GetHum()
    if not hum or hum.Health <= 0 or not MatchOn() or G.AmBeast() or G.True(LocalPlayer, G.Cap) then
        AH.last = { danger = false, dist = math.huge }
        AH.Release()
        return
    end
    local e = AH.Eval()
    if e.danger or (AH.Busy and (now < AH.alertUntil or e.dist < AH.LeaveRange)) then
        AH.Flee(e, now)
    else
        AH.Release()
    end
end

function AH.Loop(token)
    while not unloaded and AH.Active and AH.Token == token do
        local ok, err = pcall(AH.Step)
        if not ok then
            warn("[AutoHide] " .. tostring(err))
            AH.Release()
            task.wait(0.4)
        end
        task.wait(0.04)
    end
    if AH.Token == token then AH.Release() end
end
function AH.Stop()
    AH.Active = false
    AH.Token = AH.Token + 1
    AH.Release()
    AH.last = { danger = false, dist = math.huge }
    AH.SetLabel()
end
function AH.Toggle()
    if AH.Active then
        AH.Stop()
    else
        AH.Active = true
        AH.Token = AH.Token + 1
        AH.SetLabel()
        task.spawn(AH.Loop, AH.Token)
    end
end

-- ================= AUTO HELP (giải cứu pod) =================
AR.Token, AR.pick, AR.pickAt = 0, nil, 0
function AR.SetLabel()
    local b = Btn.AutoRescue
    if not b then return end
    if not AR.Active then
        b.Text, b.TextColor3 = "AutoHelp [8]", Theme.Text
    elseif G.AmBeast() then
        b.Text, b.TextColor3 = "AutoHelp [8]: BEAST", Theme.SubText
    elseif AR.Busy then
        b.Text, b.TextColor3 = "AutoHelp [8]: CUU", YELLOW
    else
        b.Text, b.TextColor3 = "AutoHelp [8]", GREEN
    end
end
function AR.SetBusy(v)
    if AR.Busy ~= v then AR.Busy = v AR.SetLabel() end
end

-- Chọn pod: gần nhất, phạt nặng pod có beast đang canh
function AR.Nearest()
    local me = RootNow()
    if not me then return nil end
    local pods = Pods.List()
    if #pods == 0 then AR.pick = nil return nil end
    if AR.pick and Clock() - AR.pickAt < 2.5 then
        for _, info in ipairs(pods) do
            if info.trig == AR.pick.trig then return AR.pick end
        end
    end
    local beasts = Beast.List()
    local best, bs
    for _, info in ipairs(pods) do
        local s = (info.trig.Position - me.Position).Magnitude
        for _, b in ipairs(beasts) do
            if Flat(b.pos - info.trig.Position).Magnitude < 18 then s = s + 120 end
        end
        if not bs or s < bs then best, bs = info, s end
    end
    AR.pick, AR.pickAt = best, Clock()
    return best
end

function AR.Step()
    local hum = GetHum()
    if not hum or hum.Health <= 0 or not MatchOn() or G.AmBeast() or G.Down() or AH.Busy then
        AR.SetBusy(false)
        return
    end
    local pod = AR.Nearest()
    if not pod then AR.SetBusy(false) return end
    local me = RootNow()
    -- beast đang canh pod hoặc đang sát mình: đợi (AutoHide lo chạy), không lao vào
    if me and (Beast.Near(pod.trig.Position, 13) or Beast.Near(me.Position, 11)) then
        AR.SetBusy(false)
        Hold.Release()
        return
    end
    AR.SetBusy(true)
    Nav.Clear("follow")
    local res = Pods.Rescue(pod, function()
        if not AR.Active or AH.Busy or G.Down() then return true end
        local m = RootNow()
        return m ~= nil and (Beast.Near(pod.trig.Position, 11) ~= nil or Beast.Near(m.Position, 9) ~= nil)
    end, PRIO.rescue, "rescue")
    if res == "far" then AR.pick = nil end
    AR.SetBusy(false)
end
function AR.Loop(token)
    while not unloaded and AR.Active and AR.Token == token do
        local ok, err = pcall(AR.Step)
        if not ok then
            warn("[AutoHelp] " .. tostring(err))
            Hold.Release()
            AR.SetBusy(false)
            task.wait(0.4)
        end
        task.wait(0.08)
    end
    if AR.Token == token then AR.SetBusy(false) end
end
function AR.Stop()
    AR.Active = false
    AR.Token = AR.Token + 1
    Hold.Release()
    AR.SetBusy(false)
    if Nav.Owner() == "rescue" then Nav.Clear("rescue") end
    AR.SetLabel()
end
function AR.Toggle()
    if AR.Active then
        AR.Stop()
    else
        AR.Active = true
        AR.Token = AR.Token + 1
        AR.pick = nil
        AR.SetLabel()
        task.spawn(AR.Loop, AR.Token)
    end
end

-- ================= UI =================
local ScreenGui = New("ScreenGui", nil, { Name = "TOM_LITE_UI", ResetOnSpawn = false })
SafeParent(ScreenGui)
local MainFrame = New("Frame", ScreenGui, {
    Size = UDim2.new(0, 172, 0, 206), Position = UDim2.new(0.5, -86, 0.5, -103),
    BackgroundColor3 = Theme.Background, BackgroundTransparency = 0.12, ClipsDescendants = true,
})
New("UICorner", MainFrame, { CornerRadius = UDim.new(0, 6) })
New("UIStroke", MainFrame, { Color = Theme.Outline, Transparency = 0.4 })
local Topbar = New("Frame", MainFrame, { Size = UDim2.new(1, 0, 0, 28), BackgroundTransparency = 1 })
New("TextLabel", Topbar, {
    Size = UDim2.new(0, 80, 0, 20), Position = UDim2.new(0, 8, 0, 4), BackgroundTransparency = 1, Text = "TOM LITE",
    TextColor3 = Theme.Accent, Font = Enum.Font.GothamBold, TextSize = 11, TextXAlignment = Enum.TextXAlignment.Left,
})
local CloseBtn = New("TextButton", Topbar, {
    Size = UDim2.new(0, 16, 0, 16), Position = UDim2.new(1, -22, 0, 6), BackgroundColor3 = Color3.fromRGB(180, 40, 40),
    BackgroundTransparency = 0.6, Text = "X", TextColor3 = Color3.fromRGB(255, 255, 255), Font = Enum.Font.GothamBold, TextSize = 9,
})
New("UICorner", CloseBtn, { CornerRadius = UDim.new(0, 3) })

local uiLocked = false
local dragging, dragInput, dragStart, startPos
Topbar.InputBegan:Connect(function(input)
    if uiLocked then return end
    if input.UserInputType == Enum.UserInputType.MouseButton1 or input.UserInputType == Enum.UserInputType.Touch then
        dragging, dragStart, startPos = true, input.Position, MainFrame.Position
        input.Changed:Connect(function()
            if input.UserInputState == Enum.UserInputState.End then dragging = false end
        end)
    end
end)
Topbar.InputChanged:Connect(function(input)
    if input.UserInputType == Enum.UserInputType.MouseMovement or input.UserInputType == Enum.UserInputType.Touch then dragInput = input end
end)
Track(UserInputService.InputChanged:Connect(function(input)
    if dragging and not uiLocked and input == dragInput then
        local d = input.Position - dragStart
        MainFrame.Position = UDim2.new(startPos.X.Scale, startPos.X.Offset + d.X, startPos.Y.Scale, startPos.Y.Offset + d.Y)
    end
end))

local List = New("Frame", MainFrame, { Size = UDim2.new(1, -10, 1, -34), Position = UDim2.new(0, 5, 0, 30), BackgroundTransparency = 1 })
New("UIListLayout", List, { SortOrder = Enum.SortOrder.LayoutOrder, Padding = UDim.new(0, 3) })

local function MakeBtn(parent, text, order, cb, size)
    local b = New("TextButton", parent, {
        Size = size or UDim2.new(1, 0, 0, 24), BackgroundColor3 = Theme.ElementBg, BackgroundTransparency = 0.25,
        Text = text, TextColor3 = Theme.Text, Font = Enum.Font.GothamMedium, TextSize = 10, LayoutOrder = order,
    })
    New("UICorner", b, { CornerRadius = UDim.new(0, 4) })
    New("UIStroke", b, { Color = Theme.Outline })
    b.MouseButton1Click:Connect(function() cb() end)
    return b
end

-- ================= ESP PLAYER =================
local ESP = { Active = false, TAG = "NovaTomESP", BB = "NovaTomESP_BB" }
local COLOR_ALIVE, COLOR_BEAST = Color3.fromRGB(0, 255, 100), Color3.fromRGB(255, 0, 0)
local COLOR_CAP, COLOR_RAG = Color3.fromRGB(0, 191, 255), Color3.fromRGB(255, 105, 180)
function ESP.Attach(target, color)
    local hl = target:FindFirstChild(ESP.TAG)
    if hl and not hl:IsA("Highlight") then hl:Destroy() hl = nil end
    if not hl then
        hl = New("Highlight", target, {
            Name = ESP.TAG, DepthMode = Enum.HighlightDepthMode.AlwaysOnTop, FillTransparency = 0.5, OutlineTransparency = 0,
        })
    end
    if hl.FillColor ~= color then hl.FillColor = color end
    if hl.OutlineColor ~= color then hl.OutlineColor = color end
    if not hl.Enabled then hl.Enabled = true end
end
function ESP.Label(head, text)
    local bb = head:FindFirstChild(ESP.BB)
    if bb and not bb:IsA("BillboardGui") then bb:Destroy() bb = nil end
    if not bb then
        bb = New("BillboardGui", nil, {
            Name = ESP.BB, Size = UDim2.new(0, 40, 0, 16), StudsOffset = Vector3.new(0, 2.5, 0), AlwaysOnTop = true, Adornee = head,
        })
        New("TextLabel", bb, {
            Name = "Text", Size = UDim2.new(1, 0, 1, 0), BackgroundTransparency = 1, TextSize = 10,
            Font = Enum.Font.GothamBold, TextStrokeTransparency = 0.5, TextColor3 = Color3.fromRGB(255, 215, 0),
        })
        bb.Parent = head
    end
    local t = bb:FindFirstChild("Text")
    if t and t.Text ~= text then t.Text = text end
    if not bb.Enabled then bb.Enabled = true end
end
function ESP.Remove(char)
    if not char then return end
    local hl = char:FindFirstChild(ESP.TAG)
    if hl then hl:Destroy() end
    local head = char:FindFirstChild("Head")
    if head then
        local bb = head:FindFirstChild(ESP.BB)
        if bb then bb:Destroy() end
    end
end
function ESP.Clear()
    for _, p in ipairs(Players:GetPlayers()) do ESP.Remove(p.Character) end
end
function ESP.Update()
    local idx = 0
    for _, v in ipairs(Players:GetPlayers()) do
        if v ~= LocalPlayer then
            idx = idx + 1
            local char = v.Character
            local head = char and char:FindFirstChild("Head")
            if char and head and InWorld(char) then
                local isBeast = G.True(v, G.Beast)
                local alive = true
                if not isBeast and (G.Dead(v) or G.True(v, G.Esc)) then alive = false end
                if alive then
                    local col = COLOR_ALIVE
                    if isBeast then col = COLOR_BEAST
                    elseif G.True(v, G.Cap) then col = COLOR_CAP
                    elseif G.True(v, G.Rag) then col = COLOR_RAG end
                    ESP.Attach(char, col)
                    ESP.Label(head, tostring(idx))
                else
                    ESP.Remove(char)
                end
            else
                ESP.Remove(char)
            end
        end
    end
end
function ESP.Toggle()
    ESP.Active = not ESP.Active
    if Btn.ESP then Btn.ESP.TextColor3 = ESP.Active and GREEN or Theme.Text end
    if not ESP.Active then ESP.Clear() end
end
local espTimer = 0
Track(RunService.Heartbeat:Connect(function(dt)
    if ESP.Active then
        espTimer = espTimer + dt
        if espTimer >= 0.12 then
            espTimer = 0
            ESP.Update()
        end
    end
end))

-- ================= BẢNG CHỌN NGƯỜI ĐỂ FOLLOW =================
local function PlayerLabel(p, idx)
    local head = "  <font color='#FFFFFF'>" .. idx .. ".</font> "
    local out = head .. "<font color='#FFFFFF'>[NO]</font> <font color='#888888'>" .. p.Name .. "</font>"
    if not p.Parent then return out end
    local isBeast = G.True(p, G.Beast)
    if not isBeast and (G.Dead(p) or G.True(p, G.Esc) or not p.Character) then return out end
    if isBeast then return head .. "<font color='#FF0000'>" .. p.Name .. "</font>" end
    if G.True(p, G.Cap) then return head .. "<font color='#00BFFF'>" .. p.Name .. "</font>" end
    if G.True(p, G.Rag) then return head .. "<font color='#FF69B4'>" .. p.Name .. "</font>" end
    return head .. "<font color='#00FF64'>" .. p.Name .. "</font>"
end

Follow.Frame = New("Frame", ScreenGui, {
    Size = UDim2.new(0, 150, 0, 0), AutomaticSize = Enum.AutomaticSize.Y, BackgroundColor3 = Theme.Background,
    BackgroundTransparency = 0.25, Visible = false,
})
New("UICorner", Follow.Frame, { CornerRadius = UDim.new(0, 6) })
New("UIStroke", Follow.Frame, { Color = Theme.Outline, Transparency = 0.4 })
New("UIListLayout", Follow.Frame, { SortOrder = Enum.SortOrder.LayoutOrder, Padding = UDim.new(0, 2) })
New("UIPadding", Follow.Frame, {
    PaddingTop = UDim.new(0, 3), PaddingBottom = UDim.new(0, 3), PaddingLeft = UDim.new(0, 3), PaddingRight = UDim.new(0, 3),
})
New("TextLabel", Follow.Frame, {
    Size = UDim2.new(1, 0, 0, 16), BackgroundTransparency = 1, LayoutOrder = 0, Text = "Follow: bam so | 0 = huy",
    TextColor3 = Theme.Accent, Font = Enum.Font.GothamBold, TextSize = 10,
})

function Follow.Refresh()
    local list, keys = {}, {}
    for _, p in ipairs(Players:GetPlayers()) do
        if p ~= LocalPlayer then
            list[#list + 1] = p
            keys[#keys + 1] = tostring(p.UserId)
        end
    end
    local k = table.concat(keys, ",")
    if k ~= Follow.Key then
        Follow.Key = k
        for _, r in ipairs(Follow.Rows) do r:Destroy() end
        Follow.Rows = {}
        for i = 1, #list do
            local b = New("TextButton", Follow.Frame, {
                Size = UDim2.new(1, 0, 0, 20), BackgroundColor3 = Theme.ElementBg, BackgroundTransparency = 0.4,
                RichText = true, Text = "", Font = Enum.Font.GothamMedium, TextSize = 10,
                TextXAlignment = Enum.TextXAlignment.Left, LayoutOrder = i,
            })
            New("UICorner", b, { CornerRadius = UDim.new(0, 4) })
            b.MouseButton1Click:Connect(function() Follow.Select(i) end)
            Follow.Rows[i] = b
        end
    end
    Follow.List = list
    for i, b in ipairs(Follow.Rows) do
        local t = PlayerLabel(list[i], i)
        if b.Text ~= t then b.Text = t end
    end
end
function Follow.Close()
    Follow.Picking = false
    Follow.Frame.Visible = false
end
function Follow.Open()
    Follow.Key = nil
    Follow.Refresh()
    if #Follow.List == 0 then
        FlashText(Btn.Follow, "Follow [0] (0)", "Follow [0]", 1)
        return
    end
    local p = MainFrame.Position
    Follow.Frame.Position = UDim2.new(p.X.Scale, p.X.Offset + 180, p.Y.Scale, p.Y.Offset)
    Follow.Frame.Visible = true
    Follow.Picking = true
    if Btn.Follow then Btn.Follow.TextColor3 = YELLOW end
    task.spawn(function()
        while Follow.Picking and not unloaded do
            Follow.Refresh()
            task.wait(0.25)
        end
    end)
end
function Follow.Toggle()
    if Follow.Target then
        Follow.Stop()
    elseif Follow.Picking then
        Follow.Close()
        Follow.ResetButton()
    else
        Follow.Open()
    end
end

-- ================= NÚT =================
Btn.Follow = MakeBtn(List, "Follow [0]", 1, function() Follow.Toggle() end)
Btn.AutoHide = MakeBtn(List, "AutoHide [9]", 2, function() AH.Toggle() end)
Btn.AutoRescue = MakeBtn(List, "AutoHelp [8]", 3, function() AR.Toggle() end)
Btn.ESP = MakeBtn(List, "Player ESP [F]", 4, function() ESP.Toggle() end)

local DistRow = New("Frame", List, { Size = UDim2.new(1, 0, 0, 24), BackgroundTransparency = 1, LayoutOrder = 5 })
Btn.DistMinus = New("TextButton", DistRow, {
    Size = UDim2.new(0, 34, 1, 0), BackgroundColor3 = Theme.ElementBg, BackgroundTransparency = 0.25, Text = "-",
    TextColor3 = Theme.Text, Font = Enum.Font.GothamBold, TextSize = 13,
})
Btn.DistLabel = New("TextLabel", DistRow, {
    Size = UDim2.new(1, -72, 1, 0), Position = UDim2.new(0, 36, 0, 0), BackgroundTransparency = 1,
    Text = "Dist: " .. Cfg.FollowDist, TextColor3 = Theme.Text, Font = Enum.Font.GothamMedium, TextSize = 10,
})
Btn.DistPlus = New("TextButton", DistRow, {
    Size = UDim2.new(0, 34, 1, 0), Position = UDim2.new(1, -34, 0, 0), BackgroundColor3 = Theme.ElementBg,
    BackgroundTransparency = 0.25, Text = "+", TextColor3 = Theme.Text, Font = Enum.Font.GothamBold, TextSize = 13,
})
New("UICorner", Btn.DistMinus, { CornerRadius = UDim.new(0, 4) })
New("UICorner", Btn.DistPlus, { CornerRadius = UDim.new(0, 4) })
Btn.DistMinus.MouseButton1Click:Connect(function() Follow.SetDist(Cfg.FollowDist - 1) end)
Btn.DistPlus.MouseButton1Click:Connect(function() Follow.SetDist(Cfg.FollowDist + 1) end)

Btn.LockUI = MakeBtn(List, "Lock UI [P]", 6, function()
    uiLocked = not uiLocked
    Btn.LockUI.TextColor3 = uiLocked and GREEN or Theme.Text
end)

New("TextLabel", List, {
    Size = UDim2.new(1, 0, 0, 30), BackgroundTransparency = 1, LayoutOrder = 7, TextWrapped = true,
    Text = "[ ] chinh khoang cach | R an UI | T go", TextColor3 = Theme.SubText, Font = Enum.Font.Gotham, TextSize = 9,
})

-- ================= GỠ SCRIPT =================
local function Unload()
    if unloaded then return end
    unloaded = true
    pcall(function() AH.Stop() end)
    pcall(function() AR.Stop() end)
    pcall(function() Follow.Stop() end)
    pcall(function() Nav.Clear() end)
    pcall(Hold.Release)
    pcall(function() RunService:UnbindFromRenderStep("NovaTomNav") end)
    pcall(function() RunService:UnbindFromRenderStep("NovaTomFace") end)
    for _, c in ipairs(conns) do pcall(function() c:Disconnect() end) end
    pcall(ESP.Clear)
    pcall(function() ScreenGui:Destroy() end)
    local hum = GetHum()
    if hum then pcall(function() hum:Move(Vector3.zero, false) end) end
    if getgenv then
        local ok, g = pcall(getgenv)
        if ok and g then g.NovaTomUnload = nil end
    end
end
CloseBtn.MouseButton1Click:Connect(Unload)
if getgenv then
    local ok, g = pcall(getgenv)
    if ok and g then g.NovaTomUnload = Unload end
end

-- ================= PHÍM TẮT =================
local NUM = {
    [Enum.KeyCode.One] = 1, [Enum.KeyCode.Two] = 2, [Enum.KeyCode.Three] = 3, [Enum.KeyCode.Four] = 4,
    [Enum.KeyCode.Five] = 5, [Enum.KeyCode.Six] = 6, [Enum.KeyCode.Seven] = 7, [Enum.KeyCode.Eight] = 8,
    [Enum.KeyCode.Nine] = 9,
    [Enum.KeyCode.KeypadOne] = 1, [Enum.KeyCode.KeypadTwo] = 2, [Enum.KeyCode.KeypadThree] = 3, [Enum.KeyCode.KeypadFour] = 4,
    [Enum.KeyCode.KeypadFive] = 5, [Enum.KeyCode.KeypadSix] = 6, [Enum.KeyCode.KeypadSeven] = 7, [Enum.KeyCode.KeypadEight] = 8,
    [Enum.KeyCode.KeypadNine] = 9,
}
Track(UserInputService.InputBegan:Connect(function(input, gp)
    if gp then return end
    local k = input.KeyCode
    if k == Enum.KeyCode.R then ScreenGui.Enabled = not ScreenGui.Enabled return end
    if k == Enum.KeyCode.T then Unload() return end
    if k == Enum.KeyCode.Zero or k == Enum.KeyCode.KeypadZero then Follow.Toggle() return end
    if Follow.Picking and NUM[k] then Follow.Select(NUM[k]) return end
    if k == Enum.KeyCode.Nine or k == Enum.KeyCode.KeypadNine then AH.Toggle() return end
    if k == Enum.KeyCode.Eight or k == Enum.KeyCode.KeypadEight then AR.Toggle() return end
    if k == Enum.KeyCode.F then ESP.Toggle() return end
    if k == Enum.KeyCode.P then
        uiLocked = not uiLocked
        Btn.LockUI.TextColor3 = uiLocked and GREEN or Theme.Text
        return
    end
    if k == Enum.KeyCode.LeftBracket or k == Enum.KeyCode.Minus then Follow.SetDist(Cfg.FollowDist - 1) return end
    if k == Enum.KeyCode.RightBracket or k == Enum.KeyCode.Equals then Follow.SetDist(Cfg.FollowDist + 1) return end
end))

-- Cập nhật nhãn trạng thái định kỳ
task.spawn(function()
    while not unloaded do
        task.wait(0.5)
        pcall(AH.SetLabel)
        pcall(AR.SetLabel)
    end
end)
