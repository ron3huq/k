-- ================= ADDON: RAGDOLL + EMOTE TU TAO (cho bang EMOTE [6] cua v5) =================
-- CACH GAN: dan TOAN BO khoi nay vao v5, NGAY TREN dong:
--     -- ================= END R6 EMOTE ENGINE =================
-- Khong tao bien local cap ngoai (v5 da gan gioi han 200 local) -> moi thu nam trong bang EM.
-- Them vao bang phim 6 (bam Q de chuyen nhom):
--   * Nhom "RAGDOLL": Ragdoll / Ragdoll Front / ban 5 giay / "Reload Custom"
--   * Nhom "CUSTOM 1, 2, ...": emote ban tao trong Pose Lab (doc file R6EmoteCustom.json)
-- Cung phim so nhu emote khac: bam lan 1 = bat, bam lai = tat, 6 = dong bang + tat het.
-- Nguoi khac THAY: than nguoi nga = vat ly RootPart (ban so huu), dang tay chan = animation.

EM.RD = {
    Knock = 9, Up = 7, Spin = 5.5, Twitch = true, LimbCollide = true,
    File = "R6EmoteCustom.json",
    Air = {
        { Id = "180436148", Time = 0, Weight = 0.85, Speed = 2.2 },
        { Id = "27432691", Time = 0.2, Weight = 0.35, Speed = 1.4 },
    },
    Pose = { -- ghi de boi RagdollPose trong file neu ban da bam >Rag o Pose Lab
        { Id = "180436148", Time = 0.32, Weight = 0.65, Speed = 0 },
        { Id = "180426354", Time = 0.25, Weight = 0.50, Speed = 0 },
        { Id = "129423131", Time = 0.30, Weight = 0.35, Speed = 0 },
    },
    Limbs = { "Head", "Left Arm", "Right Arm", "Left Leg", "Right Leg" },
}
EM.AddonState = nil

function EM.AddonValid(st)
    return not unloaded
        and EM.AddonState == st
        and EM.Token == st.gen
        and LocalPlayer.Character == st.char
        and st.hum.Parent == st.char
        and st.hum.Health > 0
end
function EM.AddonWait(st, sec)
    local untilT = os.clock() + sec
    while os.clock() < untilT do
        if not EM.AddonValid(st) then return false end
        RunService.Heartbeat:Wait()
    end
    return EM.AddonValid(st)
end
-- Nap san 1 animation (an), tra ve track co Length
function EM.AddonLoad(st, id)
    local animator = EM.Animator(st.hum)
    if not animator then return nil end
    local track, anim = EM.LoadTrack(animator, { Id = id, Looped = false, Speed = 1, Weight = 0.001, Fade = 0 })
    if not track then return nil end
    st.clips[#st.clips + 1] = { track = track, animation = anim }
    local t0 = os.clock()
    while track.Length == 0 and os.clock() - t0 < 0.8 do
        if not EM.AddonValid(st) then return nil end
        RunService.Heartbeat:Wait()
    end
    pcall(function() track:AdjustSpeed(1); track:Stop(0) end)
    if track.Length == 0 then return nil end
    return track
end
function EM.AddonShow(track, L, fade, weightMul)
    local speed = L.Speed or 0
    if L.Loop then speed = L.Speed or 1 end
    pcall(function()
        track.Looped = speed > 0
        track:Play(fade or 0.1, math.clamp((L.Weight or 1) * (weightMul or 1), 0.001, 1), 1)
        track.TimePosition = math.clamp(L.Time or 0, 0, math.max(track.Length - 0.01, 0))
        track:AdjustSpeed(speed)
    end)
end
function EM.AddonHide(track, fade)
    pcall(function() track:AdjustSpeed(1); track:Stop(fade or 0) end)
end
function EM.AddonBegin(data)
    local hum = GetHumanoid()
    if not EM.Animator(hum) then
        EM.LastError = "R6 character required"
        EM.Changed()
        return nil
    end
    local st = { gen = EM.Token, hum = hum, char = LocalPlayer.Character, clips = {}, cleanup = {}, data = data }
    EM.AddonState, EM.CurrentData, EM.LastError = st, data, nil
    EM.WatchDeath(hum, st.gen)
    EM.Changed()
    return st
end
function EM.AddonEnd(st)
    for _, fn in ipairs(st.cleanup) do pcall(fn) end
    st.cleanup = {}
    for _, clip in ipairs(st.clips) do EM.DisposeClip(clip.track, clip.animation) end
    st.clips = {}
end
function EM.AddonFail(st, msg)
    if EM.AddonState == st and EM.Token == st.gen then
        EM.Stop()
        EM.LastError = msg
        EM.Changed()
    end
end

-- ---------- RAGDOLL ----------
function EM.RagdollRun(st)
    local R, hum, char = EM.RD, st.hum, st.char
    local root = char:FindFirstChild("HumanoidRootPart")
    if not root then return EM.AddonFail(st, "No root part") end
    local dir = st.data.Dir or 1
    local air, pose = {}, {}
    for _, L in ipairs(R.Air) do
        local t = EM.AddonLoad(st, L.Id)
        if not EM.AddonValid(st) then return end
        if t then air[#air + 1] = { t = t, L = L } end
    end
    for _, L in ipairs(R.Pose) do
        local t = EM.AddonLoad(st, L.Id)
        if not EM.AddonValid(st) then return end
        if t then pose[#pose + 1] = { t = t, L = L } end
    end
    if #pose == 0 then return EM.AddonFail(st, "Ragdoll pose unavailable") end

    local wasAuto = hum.AutoRotate
    hum.AutoRotate = false
    hum.PlatformStand = true
    pcall(function() hum:SetStateEnabled(Enum.HumanoidStateType.GettingUp, false) end)
    pcall(function() hum:ChangeState(Enum.HumanoidStateType.Physics) end)
    local saved, conn = {}, nil
    for _, n in ipairs(R.Limbs) do
        local p = char:FindFirstChild(n)
        if p and p:IsA("BasePart") then saved[p] = p.CanCollide end
    end
    if R.LimbCollide then
        conn = RunService.Stepped:Connect(function()
            for p in pairs(saved) do
                if p.Parent then p.CanCollide = true end
            end
        end)
    end
    st.cleanup[#st.cleanup + 1] = function()
        if conn then conn:Disconnect() end
        for p, v in pairs(saved) do
            if p.Parent then p.CanCollide = v end
        end
        if not hum.Parent or not root.Parent or hum.Health <= 0 then return end
        pcall(function() hum:SetStateEnabled(Enum.HumanoidStateType.GettingUp, true) end)
        hum.PlatformStand = false
        hum.AutoRotate = wasAuto
        local look = root.CFrame.LookVector
        local flat = Vector3.new(look.X, 0, look.Z)
        if flat.Magnitude < 0.2 then
            local up = root.CFrame.UpVector * -dir
            flat = Vector3.new(up.X, 0, up.Z)
        end
        if flat.Magnitude < 0.05 then flat = Vector3.new(0, 0, -1) end
        local pos = root.Position + Vector3.new(0, 2.2, 0)
        root.AssemblyLinearVelocity = Vector3.zero
        root.AssemblyAngularVelocity = Vector3.zero
        root.CFrame = CFrame.lookAt(pos, pos + flat.Unit)
        pcall(function() hum:ChangeState(Enum.HumanoidStateType.GettingUp) end)
    end

    -- Cu dap
    local cf = root.CFrame
    local fl = Vector3.new(cf.LookVector.X, 0, cf.LookVector.Z)
    if fl.Magnitude < 0.05 then fl = Vector3.new(0, 0, -1) end
    fl = fl.Unit
    local side = (math.random() - 0.5) * 2
    root.AssemblyLinearVelocity = -fl * R.Knock * dir + Vector3.new(0, R.Up, 0) + cf.RightVector * side * 2.5
    root.AssemblyAngularVelocity = cf.RightVector * R.Spin * dir + cf.LookVector * side * 1.8 + Vector3.new(0, side * 1.2, 0)
    for _, e in ipairs(air) do EM.AddonShow(e.t, e.L, 0.05) end

    -- Cho cham dat
    local params = RaycastParams.new()
    params.FilterType = Enum.RaycastFilterType.Exclude
    params.FilterDescendantsInstances = { char }
    if not EM.AddonWait(st, 0.3) then return end
    local t0 = os.clock()
    while os.clock() - t0 < 2.5 do
        if not EM.AddonValid(st) then return end
        local hit = Workspace:Raycast(root.Position, Vector3.new(0, -3.4, 0), params)
        if hit and math.abs(root.AssemblyLinearVelocity.Y) < 6 then break end
        RunService.Heartbeat:Wait()
    end

    -- Dap dat
    pcall(function() root.AssemblyAngularVelocity = root.AssemblyAngularVelocity * 0.35 end)
    for _, e in ipairs(pose) do
        local L = e.L
        EM.AddonShow(e.t, { Id = L.Id, Time = L.Time, Weight = L.Weight, Speed = 0 }, 0.12, 1.3)
    end
    for _, e in ipairs(air) do EM.AddonHide(e.t, 0.2) end
    if not EM.AddonWait(st, 0.14) then return end
    for _, e in ipairs(pose) do
        pcall(function() e.t:AdjustWeight(math.max(e.L.Weight, 0.001), 0.35) end)
    end

    -- Nam ru
    local startLie, nextTwitch, airOn = os.clock(), os.clock() + 1 + math.random() * 1.5, false
    while EM.AddonValid(st) do
        local now = os.clock()
        if (st.data.Duration or 0) > 0 and now - startLie >= st.data.Duration then
            EM.Stop()
            return
        end
        local moving = root.AssemblyAngularVelocity.Magnitude > 3 or root.AssemblyLinearVelocity.Magnitude > 8
        if moving ~= airOn then
            airOn = moving
            for _, e in ipairs(air) do
                if moving then
                    EM.AddonShow(e.t, { Id = e.L.Id, Time = 0, Speed = e.L.Speed, Weight = e.L.Weight }, 0.2, 0.5)
                else
                    EM.AddonHide(e.t, 0.3)
                end
            end
        end
        if R.Twitch and now >= nextTwitch then
            nextTwitch = now + 0.9 + math.random() * 2.2
            local e = pose[math.random(1, #pose)]
            local w = e.L.Weight
            pcall(function() e.t:AdjustWeight(math.clamp(w * (0.55 + math.random() * 0.7), 0.001, 1), 0.1) end)
            if not EM.AddonWait(st, 0.16) then return end
            pcall(function() e.t:AdjustWeight(math.max(w, 0.001), 0.35) end)
        end
        if not EM.AddonWait(st, 0.1) then return end
    end
end

-- ---------- EMOTE NHIEU KHUNG (Keys) ----------
function EM.KeysRun(st)
    local keys, loaded = st.data.Keys, {}
    for k, key in ipairs(keys) do
        loaded[k] = {}
        for _, L in ipairs(key.Layers or {}) do
            local t = EM.AddonLoad(st, L.Id)
            if not EM.AddonValid(st) then return end
            if t then loaded[k][#loaded[k] + 1] = { t = t, L = L } end
        end
    end
    local prev = {}
    repeat
        for k, key in ipairs(keys) do
            local fade = key.Fade or 0.25
            for _, e in ipairs(loaded[k]) do EM.AddonShow(e.t, e.L, fade) end
            for _, e in ipairs(prev) do EM.AddonHide(e.t, fade) end
            prev = loaded[k]
            if not EM.AddonWait(st, fade + (key.Hold or 0.6)) then return end
        end
    until st.data.Loop == false or #keys < 2
    EM.Frozen = true
end

-- ---------- DOC FILE POSE LAB ----------
function EM.AddonLayers(list)
    local out = {}
    if type(list) ~= "table" then return out end
    for _, L in ipairs(list) do
        if type(L) == "table" and L.Id then
            out[#out + 1] = {
                Id = tostring(L.Id),
                Time = tonumber(L.Time) or 0,
                Weight = tonumber(L.Weight) or 1,
                Speed = tonumber(L.Speed) or 0,
            }
        end
    end
    return out
end
-- Lop cua Pose Lab (Speed > 0 = lap) -> dang lop cua v5 (Loop/Speed)
function EM.AddonToV5Layers(list)
    local out = {}
    for _, L in ipairs(list) do
        if L.Speed > 0 then
            out[#out + 1] = { Id = L.Id, Loop = true, Speed = L.Speed, Weight = L.Weight }
        else
            out[#out + 1] = { Id = L.Id, Time = L.Time, Weight = L.Weight }
        end
    end
    return out
end
function EM.AddonReload()
    -- bo cac nhom custom cu
    for i = #EM.Groups, 1, -1 do
        if EM.Groups[i].AddonCustom then table.remove(EM.Groups, i) end
    end
    local items = {}
    if type(readfile) == "function" then
        local ok, data = pcall(function()
            if type(isfile) == "function" and not isfile(EM.RD.File) then return nil end
            return HttpService:JSONDecode(readfile(EM.RD.File))
        end)
        if ok and type(data) == "table" then
            local rp = EM.AddonLayers(data.RagdollPose)
            if #rp > 0 then EM.RD.Pose = rp end
            for _, e in ipairs(type(data.Emotes) == "table" and data.Emotes or {}) do
                if type(e) == "table" and type(e.Name) == "string" then
                    if type(e.Keys) == "table" then
                        local keys = {}
                        for _, k in ipairs(e.Keys) do
                            keys[#keys + 1] = {
                                Layers = EM.AddonLayers(k.Layers),
                                Hold = tonumber(k.Hold) or 0.6,
                                Fade = tonumber(k.Fade) or 0.25,
                            }
                        end
                        items[#items + 1] = { Name = e.Name, Type = "Keys", Keys = keys, Loop = e.Loop ~= false }
                    else
                        local layers = EM.AddonToV5Layers(EM.AddonLayers(e.Layers))
                        if #layers > 0 then items[#items + 1] = { Name = e.Name, Layers = layers } end
                    end
                end
            end
        end
    end
    -- 5 emote / nhom (phim 1-5); o trong -> "-"
    for g = 1, math.ceil(#items / 5) do
        local group = { Name = "CUSTOM " .. g, AddonCustom = true }
        for i = 1, 5 do
            group[i] = items[(g - 1) * 5 + i] or { Name = "-", Type = "Empty" }
        end
        EM.Groups[#EM.Groups + 1] = group
    end
    if EX.Group > #EM.Groups then EX.Group = 1 end
    return #items
end

-- ---------- GAN VAO ENGINE ----------
EM.Groups[#EM.Groups + 1] = {
    Name = "RAGDOLL",
    { Name = "Ragdoll", Type = "Ragdoll", Dir = 1 },
    { Name = "Ragdoll Front", Type = "Ragdoll", Dir = -1 },
    { Name = "Ragdoll 5s", Type = "Ragdoll", Dir = 1, Duration = 5 },
    { Name = "Ragdoll Front 5s", Type = "Ragdoll", Dir = -1, Duration = 5 },
    { Name = "Reload Custom", Type = "Reload" },
}

EM.AddonOldStop = EM.Stop
function EM.Stop()
    local st = EM.AddonState
    EM.AddonState = nil
    if st then EM.AddonEnd(st) end
    return EM.AddonOldStop()
end

EM.AddonOldStart = EM.Start
function EM.Start(data, position)
    if unloaded then return false end
    if data.Type == "Ragdoll" or data.Type == "Keys" then
        local st = EM.AddonBegin(data)
        if not st then return false end
        task.spawn(function()
            local ok, err = pcall(data.Type == "Ragdoll" and EM.RagdollRun or EM.KeysRun, st)
            if not ok then EM.AddonFail(st, "Emote error: " .. tostring(err)) end
        end)
        return true
    end
    return EM.AddonOldStart(data, position)
end

EM.AddonOldToggle = EM.Toggle
function EM.Toggle(group, index)
    local items = EM.Groups[group]
    local data = items and items[index]
    if data and data.Type == "Empty" then return false end
    if data and data.Type == "Reload" then
        local n = EM.AddonReload()
        EM.LastError = "Loaded " .. n .. " custom emote(s)"
        EM.Changed()
        return true
    end
    return EM.AddonOldToggle(group, index)
end

pcall(EM.AddonReload)
-- ================= END ADDON =================
