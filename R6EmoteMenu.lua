--[[
	R6 Emote Menu - TONG HOP (ban 2: Ragdoll + Pose Lab Studio)
	Emote: Insane Arms, Laugh, Dab, Floor Faint, Slash, HUG, Lean Back, Slash Belly, Siuuu,
	       Ragdoll, Ragdoll Front, Pose Lab, Walk Loop, Fall Loop, Sword Pump Up
	       + cac emote ban tu tao trong Pose Lab (luu vao file, tu nap lai lan sau)

	RAGDOLL (kieu bi Beast danh nga trong Flee the Facility):
	- Bi hat vang ve sau (hoac ve truoc), lon nhao tren khong, tay chan vung vay
	- Cham dat -> nam bet, tay chan rã ra, thinh thoang giat nhe
	- Bam lai nut (hoac het RAGDOLL.Duration) -> dung day
	- NGUOI KHAC THAY DUOC vi:
	    + cu nga / lon / nam la vat ly cua HumanoidRootPart (client so huu nhan vat -> replicate)
	    + dang tay chan la animation (Play / AdjustWeight / AdjustSpeed deu replicate)
	  Khong dung C0 / tat Motor6D (cai do chi minh ban thay).

	POSE LAB STUDIO:
	- 4 lop A B C D, moi lop: ID, frame, weight (w), speed (s). s = 0 -> dong bang; s > 0 -> chay lap
	- Bam chu A/B/C/D de chon lop dich cho nut < > (luot ID)
	- Step: doi buoc nhay cua frame (0.01 / 0.02 / 0.05 / 0.1 / 0.25)
	- Keyframe: +Key chup tu the hien tai thanh 1 khung. Nhieu khung -> emote chuyen dong
	  (giu "hold" giay, chuyen muot "fade" giay). Play de xem thu, Loop bat/tat lap
	- Save: luu thanh emote moi (nut moi hien trong menu, luu file R6EmoteCustom.json)
	- Load: nap emote da luu vao Lab de sua; Del: xoa; Export: in code Lua ra F9 + copy
	- >Rag: dung tu the dang chinh lam tu the nam cua Ragdoll

	LUU Y: Cac phan ghi de khop (LeftSwing cua Slash Belly, C0 dau/than/chan cua Siuuu) CHI MINH BAN THAY.
]]

local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local UserInputService = game:GetService("UserInputService")
local HttpService = game:GetService("HttpService")

local Player = Players.LocalPlayer
local SAVE_FILE = "R6EmoteCustom.json"

-- ================= EMOTE DATA =================
local Emotes = {
	{Name = "Insane Arms", Id = "27432691", Hold = true},
	{Name = "Laugh", Id = "129423131", Looped = true},
	{Name = "Dab", Id = "248263260"},
	{Name = "Floor Faint", Id = "181525546", Hold = true},
	{Name = "Slash", Id = "129967390", Speed = 2, Looped = true},

	{Name = "HUG", Layers = { -- Punches + Head Throw
		{Id = "126753849", Time = 1.00, Weight = 0.65},
		{Id = "35154961",  Time = 1.63, Weight = 0.20},
	}},

	{Name = "Lean Back", Layers = { -- Slash + Weird Dance
		{Id = "129967390", Time = 0.24, Weight = 0.35},
		{Id = "28488254",  Time = 1.65, Weight = 0.40},
	}},

	{Name = "Slash Belly", Layers = { -- Idle 2 Loop + Sword Thrust
		{Id = "180435792", Time = 1.00, Weight = 0.85},
		{Id = "32659703",  Time = 0.35, Weight = 0.70},
	}, LeftSwing = {Deg = 45, Hz = 4, Axis = "Z"}},

	{Name = "Siuuu", Siuuu = true},
	{Name = "Ragdoll", Ragdoll = {Dir = 1}},        -- nga ngua (bi danh tu phia truoc)
	{Name = "Ragdoll Front", Ragdoll = {Dir = -1}}, -- nga sap (bi danh tu sau lung)
	{Name = "Pose Lab", Lab = true},
	{Name = "Walk Loop", Id = "180426354", Looped = true},
	{Name = "Fall Loop", Id = "180436148", Looped = true},
	{Name = "Sword Pump Up", Id = "85723345"},
}
local BUILTIN_COUNT = #Emotes

-- ================= CAU HINH RAGDOLL =================
local RAGDOLL = {
	Knock = 20,      -- luc hat vang theo phuong ngang
	Up = 16,         -- luc hat len
	Spin = 7,        -- toc do lon nhao (rad/s)
	Duration = 0,    -- 0 = nam den khi bam lai nut; > 0 = tu dung day sau N giay
	Twitch = true,   -- thinh thoang giat tay chan
	-- Tu the luc dang bay (chay lap, nhanh -> tay chan vung vay)
	Air = {
		{Id = "180436148", Time = 0.00, Weight = 1.00, Speed = 2.5}, -- Fall Loop
		{Id = "27432691",  Time = 0.20, Weight = 0.45, Speed = 1.5}, -- Insane Arms
	},
	-- Tu the nam bet (dong bang). Chinh trong Pose Lab roi bam >Rag de thay
	Pose = {
		{Id = "180436148", Time = 0.32, Weight = 0.65, Speed = 0}, -- Fall Loop: tay dang ra
		{Id = "180426354", Time = 0.25, Weight = 0.50, Speed = 0}, -- Walk Loop: 2 chan lech nhau
		{Id = "129423131", Time = 0.30, Weight = 0.35, Speed = 0}, -- Laugh: dau ngoeo
	},
}

-- Cau hinh Siuuu
local JUMPING_JACKS_TIME = 0.50
local HOLD_TIME = 3
local JUMP_BOOST = 1.2
local HEAD_TILT = 25
local BELLY = {
	{Id = "129967390", Time = 0.28, Weight = 1.00},
	{Id = "129423131", Time = 0.30, Weight = 0.75},
}
local COPY_JOINTS = {
	["Neck"] = true, ["RootJoint"] = true,
	["Left Hip"] = true, ["Right Hip"] = true,
}

-- Danh sach ID de luot trong Pose Lab
local Candidates = {
	{"Dance 1", "182491037"}, {"Dance 2", "182436842"}, {"Dance 3", "182491368"},
	{"Dance 4", "182435998"}, {"Dance 5", "182491065"}, {"Dance 6", "182491248"},
	{"Dance 7", "182491277"}, {"Dance 8", "182436935"}, {"Dance 9", "182491423"},
	{"Moon Dance", "45834924"}, {"Spin Dance", "429730430"}, {"Jumping Jacks", "429681631"},
	{"Bang", "148840371"}, {"Moving Dance", "429703734"}, {"Goofy Dance", "27789359"},
	{"Weird Dance", "28488254"}, {"Laugh", "129423131"}, {"Cheer", "129423030"},
	{"Point", "128853357"}, {"Wave", "128777973"}, {"Dab", "248263260"},
	{"Tool Handle", "125750867"}, {"Crouch", "182724289"}, {"Faint", "181526230"},
	{"Floor Crawl", "282574440"}, {"Levitate", "313762630"}, {"Dino Walk", "204328711"},
	{"Climb Walk", "125750800"}, {"Scared", "180612465"}, {"Floating Head", "121572214"},
	{"Float Sit", "179224234"}, {"Spinner", "188632011"}, {"Strange Position", "248336459"},
	{"Head Throw", "35154961"}, {"Arm Turbine", "259438880"}, {"Barrel Roll", "136801964"},
	{"Mega Insane", "184574340"}, {"Weird Move", "215384594"}, {"Insane", "33796059"},
	{"Full Swing", "218504594"}, {"Nunchak Slash", "204292303"}, {"Full Punch", "204062532"},
	{"Sword Spin", "186934910"}, {"Punches", "126753849"}, {"Double Slash", "35978879"},
	{"Sword Swing", "32659699"}, {"Slash", "129967390"}, {"Lunge", "129967478"},
	{"Ninja Slash", "45873069"}, {"Ninja Dash", "45828430"}, {"Dual Slash", "85576403"},
	{"Sword Pump Up", "85723345"}, {"Sword Thrust", "32659703"}, {"Two-Hand Swing", "32659706"},
	{"Sword Slam", "204295235"}, {"Idle 1", "125750544"}, {"Idle 1 Loop", "180435571"},
	{"Idle 2", "125750618"}, {"Idle 2 Loop", "180435792"}, {"Walk", "125749145"},
	{"Walk Loop", "180426354"}, {"Jump", "125750702"}, {"Fall", "125750759"},
	{"Fall Loop", "180436148"}, {"Climb Loop", "180436334"}, {"Sitting", "178130996"},
	{"Tool Loop", "182393478"}, {"Floor Faint", "181525546"}, {"Insane Arms", "27432691"},
	{"Arm Detach", "33169583"},
}

-- 4 lop cua Pose Lab. Id = "" -> lop khong dung. Speed 0 = dong bang
local Lab = {
	{Id = "129423030", Time = 0.52, Weight = 1.00, Speed = 0, Auto = false},
	{Id = "180436148", Time = 0.32, Weight = 1.00, Speed = 0, Auto = false},
	{Id = "", Time = 0, Weight = 1.00, Speed = 0, Auto = false},
	{Id = "", Time = 0, Weight = 1.00, Speed = 0, Auto = false},
}
local LAYER_NAMES = {"A", "B", "C", "D"}
local LabTarget = 1
local BrowseIdx = 0
local STEPS = {0.01, 0.02, 0.05, 0.1, 0.25}
local StepIdx = 2
local Keys = {}          -- keyframe dang soan
local KeyHold = 0.6      -- giay giu moi khung
local KeyFade = 0.25     -- giay chuyen giua 2 khung
local KeyLoop = true

-- ================= THEME =================
local BgColor = Color3.fromRGB(137, 165, 255)
local PanelColor = Color3.fromRGB(240, 255, 255)
local ButtonColor = Color3.fromRGB(230, 230, 240)
local SelectedColor = Color3.fromRGB(90, 220, 140)
local CustomColor = Color3.fromRGB(255, 236, 200)
local TextColor = Color3.new(0, 0, 0)

-- ================= STATE =================
local Connections = {}
local function Track(conn)
	Connections[#Connections + 1] = conn
	return conn
end

local Gen = 0
local CurrentButton = nil
local Tracks, Anims = {}, {}
local SwingConns = {}
local SavedJoints = {}
local Cleanups = {}
local JumpSaved = nil
local LabTracks = {}
local LabButton = nil
local Humanoid = nil
local StatusLabel
local Buttons = {}
local Custom = {}        -- emote tu tao {data, button}

local function SetStatus(text)
	if StatusLabel then StatusLabel.Text = text end
end

local function GetAnimator()
	local char = Player.Character
	if not char then return nil end
	Humanoid = char:FindFirstChildOfClass("Humanoid")
	if not Humanoid then return nil end
	local animator = Humanoid:FindFirstChildOfClass("Animator")
	if not animator then
		animator = Instance.new("Animator")
		animator.Parent = Humanoid
	end
	return animator
end

local function Flash(btn, text)
	local old = btn.Text
	btn.Text = text
	task.delay(1.2, function()
		if btn.Parent then btn.Text = old end
	end)
end

local function CopyLayers(list)
	local out = {}
	for _, L in ipairs(list) do
		if L.Id ~= "" and L.Weight > 0 then
			out[#out + 1] = {Id = L.Id, Time = L.Time, Weight = L.Weight, Speed = L.Speed or 0}
		end
	end
	return out
end

local function RestoreBody()
	for _, s in ipairs(SavedJoints) do
		if s.joint.Parent then s.joint.C0 = s.c0 end
	end
	SavedJoints = {}
	if JumpSaved and JumpSaved.hum.Parent then
		if JumpSaved.usePower then
			JumpSaved.hum.JumpPower = JumpSaved.value
		else
			JumpSaved.hum.JumpHeight = JumpSaved.value
		end
	end
	JumpSaved = nil
	local list = Cleanups
	Cleanups = {}
	for _, fn in ipairs(list) do pcall(fn) end
end

local function HideTrack(t, fade)
	pcall(function()
		t:AdjustSpeed(1) -- track dang dong bang thi Stop se khong tha tay ra
		t:Stop(fade or 0)
	end)
end

local function Stop()
	Gen = Gen + 1
	for _, c in ipairs(SwingConns) do
		pcall(function() c:Disconnect() end)
	end
	SwingConns = {}
	RestoreBody()
	for _, t in ipairs(Tracks) do HideTrack(t, 0) end
	for _, a in ipairs(Anims) do
		pcall(function() a:Destroy() end)
	end
	Tracks, Anims, LabTracks = {}, {}, {}
	if CurrentButton then
		CurrentButton.BackgroundColor3 = CurrentButton:GetAttribute("BaseColor") or ButtonColor
	end
	CurrentButton = nil
end

-- Nap 1 animation, cho co Length, de san (chua hien). Tra ve track hoac nil
local function Preload(animator, id)
	local a = Instance.new("Animation")
	a.AnimationId = "rbxassetid://" .. id
	local ok, t = pcall(function() return animator:LoadAnimation(a) end)
	if not ok or not t then
		pcall(function() a:Destroy() end)
		return nil
	end
	t.Priority = Enum.AnimationPriority.Action4
	if t.Length == 0 then
		pcall(function() t:Play(0, 0.001, 1) end)
		local w0 = os.clock()
		while t.Length == 0 and os.clock() - w0 < 0.8 do
			RunService.Heartbeat:Wait()
		end
		HideTrack(t, 0)
	end
	if t.Length == 0 then
		pcall(function() a:Destroy() end)
		return nil
	end
	Tracks[#Tracks + 1] = t
	Anims[#Anims + 1] = a
	return t
end

-- Hien 1 lop: dat khung hinh, trong so, toc do (0 = dong bang)
local function ShowLayer(t, L, fade)
	local speed = L.Speed or 0
	t.Looped = speed > 0
	pcall(function()
		t:Play(fade or 0.1, math.max(L.Weight, 0.001), 1)
		t.TimePosition = math.clamp(L.Time, 0, math.max(t.Length - 0.01, 0))
		t:AdjustSpeed(speed)
	end)
end

local function LoadLayer(animator, layer, fade)
	local t = Preload(animator, layer.Id)
	if not t then return nil end
	if layer.Auto then
		layer.Time = math.floor(t.Length * 50 + 0.5) / 100 -- khung giua
		layer.Auto = false
		if layer.refresh then layer.refresh() end
	end
	ShowLayer(t, layer, fade)
	return t
end

local function WaitFor(sec, myGen)
	local untilT = os.clock() + sec
	while os.clock() < untilT do
		if Gen ~= myGen then return false end
		RunService.Heartbeat:Wait()
	end
	return Gen == myGen
end

-- Tay trai lac len xuong (ghi de khop vai trai, chi ban thay)
local function StartLeftSwing(cfg, gen)
	local char = Player.Character
	local torso = char and char:FindFirstChild("Torso")
	local ls = torso and torso:FindFirstChild("Left Shoulder")
	if not ls then return end
	local t0 = os.clock()
	local c1, c2
	local function apply()
		if Gen ~= gen or not ls.Parent then
			if c1 then c1:Disconnect() end
			if c2 then c2:Disconnect() end
			return
		end
		local a = math.rad(math.sin((os.clock() - t0) * math.pi * 2 * cfg.Hz) * cfg.Deg)
		local rot
		if cfg.Axis == "X" then
			rot = CFrame.Angles(a, 0, 0)
		elseif cfg.Axis == "Y" then
			rot = CFrame.Angles(0, a, 0)
		else
			rot = CFrame.Angles(0, 0, a)
		end
		ls.Transform = ls.Transform * rot
	end
	c1 = RunService.RenderStepped:Connect(apply)
	c2 = RunService.Stepped:Connect(apply)
	SwingConns[#SwingConns + 1] = c1
	SwingConns[#SwingConns + 1] = c2
end

-- ================= KEYFRAME SEQUENCE =================
-- keys = { {Layers = {...}, Hold = s, Fade = s}, ... }
local function PlayKeys(animator, keys, loop, myGen)
	-- nap truoc tat ca de luc chuyen khung khong bi khung
	local loaded = {}
	for k, key in ipairs(keys) do
		loaded[k] = {}
		for _, L in ipairs(key.Layers) do
			local t = Preload(animator, L.Id)
			if Gen ~= myGen then return end
			if t then loaded[k][#loaded[k] + 1] = {t = t, L = L} end
		end
	end
	local prev = {}
	repeat
		for k, key in ipairs(keys) do
			local fade = key.Fade or KeyFade
			for _, e in ipairs(loaded[k]) do ShowLayer(e.t, e.L, fade) end
			for _, e in ipairs(prev) do
				local same = false
				for _, n in ipairs(loaded[k]) do
					if n.t == e.t then same = true end
				end
				if not same then HideTrack(e.t, fade) end
			end
			prev = loaded[k]
			if not WaitFor(fade + (key.Hold or KeyHold), myGen) then return end
		end
	until not loop or #keys < 2
end

-- Chup dang dung cua BELLY (Siuuu)
local function CaptureBellyPose(animator, char)
	local tracks, anims = {}, {}
	for _, L in ipairs(BELLY) do
		local a = Instance.new("Animation")
		a.AnimationId = "rbxassetid://" .. L.Id
		anims[#anims + 1] = a
		local ok, t = pcall(function() return animator:LoadAnimation(a) end)
		if ok and t then
			t.Looped = false
			t.Priority = Enum.AnimationPriority.Action4
			t:Play(0, math.max(L.Weight, 0.001), 1)
			tracks[#tracks + 1] = {t = t, L = L}
		end
	end
	local w0 = os.clock()
	for _, e in ipairs(tracks) do
		while e.t.Length == 0 and os.clock() - w0 < 0.6 do
			RunService.Heartbeat:Wait()
		end
		pcall(function()
			e.t.TimePosition = math.clamp(e.L.Time, 0, math.max(e.t.Length - 0.01, 0))
			e.t:AdjustSpeed(0)
		end)
	end
	RunService.Heartbeat:Wait()
	RunService.Heartbeat:Wait()
	local joints = {}
	for _, m in ipairs(char:GetDescendants()) do
		if m:IsA("Motor6D") and COPY_JOINTS[m.Name] then
			joints[#joints + 1] = {joint = m, c0 = m.C0, tf = m.Transform}
		end
	end
	for _, e in ipairs(tracks) do HideTrack(e.t, 0) end
	for _, a in ipairs(anims) do
		pcall(function() a:Destroy() end)
	end
	return joints
end

-- Combo Siuuu
local function RunSiuuu(animator, myGen)
	local char = Player.Character
	local root = char and char:FindFirstChild("HumanoidRootPart")
	local hum = char and char:FindFirstChildOfClass("Humanoid")
	if not root or not hum then
		if Gen == myGen then Stop() end
		return
	end
	local function cancelled()
		return Gen ~= myGen or not root.Parent or not hum.Parent
	end

	local goal = root.Position + root.CFrame.LookVector * 14
	local runUntil = os.clock() + 1.2
	pcall(function() hum:MoveTo(goal) end)
	while os.clock() < runUntil do
		if cancelled() then return end
		task.wait(0.05)
	end
	pcall(function() hum:MoveTo(root.Position) end)

	local usePower = hum.UseJumpPower
	JumpSaved = {hum = hum, usePower = usePower, value = usePower and hum.JumpPower or hum.JumpHeight}
	if usePower then
		hum.JumpPower = JumpSaved.value * JUMP_BOOST
	else
		hum.JumpHeight = JumpSaved.value * JUMP_BOOST
	end
	pcall(function() hum:ChangeState(Enum.HumanoidStateType.Jumping) end)
	task.wait(0.1)
	if JumpSaved and JumpSaved.hum.Parent then
		if JumpSaved.usePower then
			JumpSaved.hum.JumpPower = JumpSaved.value
		else
			JumpSaved.hum.JumpHeight = JumpSaved.value
		end
	end
	JumpSaved = nil
	if cancelled() then return end

	local wasAutoRotate = hum.AutoRotate
	hum.AutoRotate = false
	local base = root.CFrame - root.CFrame.Position
	local dur, t0 = 0.5, os.clock()
	while os.clock() - t0 < dur do
		if cancelled() then
			hum.AutoRotate = wasAutoRotate
			return
		end
		local t = math.clamp((os.clock() - t0) / dur, 0, 1)
		root.CFrame = CFrame.new(root.Position) * base * CFrame.Angles(0, math.rad(180 * t), 0)
		RunService.Heartbeat:Wait()
	end
	hum.AutoRotate = wasAutoRotate

	local landBy = os.clock() + 1.5
	while hum.FloorMaterial == Enum.Material.Air and os.clock() < landBy do
		if cancelled() then return end
		RunService.Heartbeat:Wait()
	end
	if cancelled() then return end

	local joints = CaptureBellyPose(animator, char)
	if cancelled() then return end

	local anim = Instance.new("Animation")
	anim.AnimationId = "rbxassetid://429681631"
	local ok, track = pcall(function() return animator:LoadAnimation(anim) end)
	if not ok or not track then
		pcall(function() anim:Destroy() end)
		if Gen == myGen then Stop() end
		return
	end
	track.Looped = false
	track.Priority = Enum.AnimationPriority.Action4
	track:Play(0, 1, 1)
	track.TimePosition = JUMPING_JACKS_TIME
	track:AdjustSpeed(0)
	Tracks[#Tracks + 1] = track
	Anims[#Anims + 1] = anim

	for _, j in ipairs(joints) do
		SavedJoints[#SavedJoints + 1] = {joint = j.joint, c0 = j.c0}
		j.joint.C0 = j.c0 * j.tf
	end
	if #joints == 0 and HEAD_TILT ~= 0 then
		local torso = char:FindFirstChild("Torso")
		local neck = torso and torso:FindFirstChild("Neck")
		if neck then
			SavedJoints[#SavedJoints + 1] = {joint = neck, c0 = neck.C0}
			neck.C0 = neck.C0 * CFrame.Angles(math.rad(-HEAD_TILT), 0, 0)
		end
	end

	local holdUntil = os.clock() + HOLD_TIME
	while os.clock() < holdUntil do
		if cancelled() then return end
		task.wait(0.1)
	end
	if not cancelled() then Stop() end
end

-- ================= RAGDOLL =================
--[[
	Logic:
	1) PlatformStand = true -> Humanoid ngung tu dung thang, than nguoi do vat ly dieu khien
	2) Ban van toc: hat ra sau + len, xoay quanh truc ngang -> nga ngua lon nhao
	   (client so huu nhan vat nen chuyen dong cua RootPart replicate cho moi nguoi)
	3) Tren khong: animation Air chay lap nhanh -> tay chan vung vay
	4) Cham dat: chuyen muot sang Pose (nam bet), tat Air
	5) Nam: thinh thoang AdjustWeight 1 lop -> tay chan giat nhe (replicate)
	6) Dung day: tat PlatformStand, dung thang RootPart, GettingUp
]]
local function RunRagdoll(animator, myGen, cfg)
	local char = Player.Character
	local root = char and char:FindFirstChild("HumanoidRootPart")
	local hum = char and char:FindFirstChildOfClass("Humanoid")
	if not root or not hum then
		if Gen == myGen then Stop() end
		return
	end
	local dir = cfg.Dir or 1

	-- Nap san tat ca animation truoc khi nga (tranh khung hinh bi dung)
	local air, pose = {}, {}
	for _, L in ipairs(RAGDOLL.Air) do
		local t = Preload(animator, L.Id)
		if Gen ~= myGen then return end
		if t then air[#air + 1] = {t = t, L = L} end
	end
	for _, L in ipairs(RAGDOLL.Pose) do
		local t = Preload(animator, L.Id)
		if Gen ~= myGen then return end
		if t then pose[#pose + 1] = {t = t, L = L} end
	end
	if #pose == 0 then
		SetStatus("Ragdoll: khong nap duoc tu the nam (kiem tra ID trong RAGDOLL.Pose)")
		Stop()
		return
	end

	local wasAuto = hum.AutoRotate
	hum.AutoRotate = false
	hum.PlatformStand = true
	pcall(function() hum:SetStateEnabled(Enum.HumanoidStateType.GettingUp, false) end)

	-- Don dep / dung day (chay khi bam lai nut, het gio, hoac bam emote khac)
	Cleanups[#Cleanups + 1] = function()
		if not hum.Parent or not root.Parent then return end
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
		local pos = root.Position + Vector3.new(0, 2, 0)
		root.AssemblyLinearVelocity = Vector3.zero
		root.AssemblyAngularVelocity = Vector3.zero
		root.CFrame = CFrame.lookAt(pos, pos + flat.Unit)
		pcall(function() hum:ChangeState(Enum.HumanoidStateType.GettingUp) end)
	end

	-- 2) Hat vang
	local cf = root.CFrame
	local flatLook = Vector3.new(cf.LookVector.X, 0, cf.LookVector.Z)
	if flatLook.Magnitude < 0.05 then flatLook = Vector3.new(0, 0, -1) end
	flatLook = flatLook.Unit
	local side = (math.random() - 0.5) * 2
	root.AssemblyLinearVelocity = -flatLook * RAGDOLL.Knock * dir
		+ Vector3.new(0, RAGDOLL.Up, 0)
		+ cf.RightVector * side * 3
	-- quay quanh truc phai: duong = nga ngua, am = nga sap. Them chut xoay nghieng cho tu nhien
	root.AssemblyAngularVelocity = cf.RightVector * RAGDOLL.Spin * dir
		+ cf.LookVector * side * 2

	-- 3) Vung vay tren khong
	for _, e in ipairs(air) do ShowLayer(e.t, e.L, 0.05) end

	-- 4) Cho cham dat
	local params = RaycastParams.new()
	params.FilterType = Enum.RaycastFilterType.Exclude
	params.FilterDescendantsInstances = {char}
	if not WaitFor(0.35, myGen) then return end
	local t0 = os.clock()
	while os.clock() - t0 < 2.5 do
		if Gen ~= myGen or not root.Parent then return end
		local hit = workspace:Raycast(root.Position, Vector3.new(0, -3.2, 0), params)
		if hit and math.abs(root.AssemblyLinearVelocity.Y) < 6 then break end
		RunService.Heartbeat:Wait()
	end

	-- Nay nhe khi cham dat
	pcall(function()
		root.AssemblyAngularVelocity = root.AssemblyAngularVelocity * 0.3
			+ Vector3.new(0, (math.random() - 0.5) * 3, 0)
	end)
	for _, e in ipairs(pose) do ShowLayer(e.t, e.L, 0.25) end
	for _, e in ipairs(air) do HideTrack(e.t, 0.25) end

	-- 5) Nam bet + giat nhe
	local startLie = os.clock()
	while Gen == myGen and root.Parent do
		if RAGDOLL.Duration > 0 and os.clock() - startLie >= RAGDOLL.Duration then
			Stop() -- Cleanups se dung day
			return
		end
		if RAGDOLL.Twitch then
			if not WaitFor(0.8 + math.random() * 1.8, myGen) then return end
			local e = pose[math.random(1, #pose)]
			local w = e.L.Weight
			pcall(function() e.t:AdjustWeight(math.clamp(w * (0.55 + math.random() * 0.7), 0.001, 1), 0.12) end)
			if not WaitFor(0.18, myGen) then return end
			pcall(function() e.t:AdjustWeight(math.max(w, 0.001), 0.35) end)
		else
			if not WaitFor(0.25, myGen) then return end
		end
	end
end

-- ================= PLAY =================
local function PlayEmote(data, btn)
	if CurrentButton == btn then
		Stop()
		return
	end
	Stop()

	local animator = GetAnimator()
	if not animator then return end
	if Humanoid and Humanoid.RigType ~= Enum.HumanoidRigType.R6 then
		Flash(btn, "Can R6!")
		return
	end

	Gen = Gen + 1
	local myGen = Gen
	CurrentButton = btn
	btn.BackgroundColor3 = SelectedColor

	if data.Siuuu then
		task.spawn(function() RunSiuuu(animator, myGen) end)
		return
	end

	if data.Ragdoll then
		task.spawn(function() RunRagdoll(animator, myGen, data.Ragdoll) end)
		return
	end

	if data.Keys then
		task.spawn(function()
			PlayKeys(animator, data.Keys, data.Loop ~= false, myGen)
			-- khong lap: giu khung cuoi den khi bam lai
		end)
		return
	end

	if data.Lab then
		task.spawn(function()
			local any = false
			for i = 1, #Lab do
				local L = Lab[i]
				if L.Id ~= "" and L.Weight > 0 then
					any = true
					local t = LoadLayer(animator, L, i == 1 and 0.1 or 0.15)
					if Gen ~= myGen then return end
					if t then
						LabTracks[i] = t
					else
						SetStatus("ID lop " .. LAYER_NAMES[i] .. " khong tai duoc (bam > de qua ID khac)")
					end
				end
			end
			if not any then
				SetStatus("Chua co lop nao, nhap ID vao A/B/C/D")
				if Gen == myGen then Stop() end
			end
		end)
		return
	end

	if data.Layers then
		task.spawn(function()
			for i, layer in ipairs(data.Layers) do
				local t = LoadLayer(animator, layer, i == 1 and 0.1 or 0.15)
				if Gen ~= myGen then return end
				if not t then
					if i == 1 then
						Stop()
						Flash(btn, "Loi ID")
						return
					else
						print("[Emote Menu] Lop " .. i .. " khong tai duoc: " .. layer.Id)
					end
				end
			end
			if data.LeftSwing then
				StartLeftSwing(data.LeftSwing, myGen)
			end
		end)
		return
	end

	-- Emote thuong (1 animation)
	local anim = Instance.new("Animation")
	anim.AnimationId = "rbxassetid://" .. data.Id
	local ok, track = pcall(function() return animator:LoadAnimation(anim) end)
	if not ok or not track then
		pcall(function() anim:Destroy() end)
		Stop()
		Flash(btn, "Loi ID")
		return
	end

	track.Looped = (data.Looped == true) and not data.Hold
	track.Priority = Enum.AnimationPriority.Action4
	track:Play(0.1, 1, data.Speed or 1)
	Tracks[#Tracks + 1] = track
	Anims[#Anims + 1] = anim

	Track(track.Stopped:Connect(function()
		if Gen == myGen then Stop() end
	end))

	task.delay(0.6, function()
		if Gen == myGen and track.Length == 0 then
			print("[Emote Menu] ID khong tai duoc: " .. data.Id)
			Stop()
			Flash(btn, "Loi ID")
		end
	end)

	if data.Hold then
		task.spawn(function()
			while Gen == myGen and track.IsPlaying do
				local len = track.Length
				if len > 0 and track.TimePosition >= len - 0.06 then
					pcall(function()
						track.TimePosition = math.max(len - 0.06, 0)
						track:AdjustSpeed(0)
					end)
					return
				end
				RunService.Heartbeat:Wait()
			end
		end)
	end
end

-- ================= GUI =================
local ScreenGui = Instance.new("ScreenGui")
ScreenGui.Name = "R6EmoteMenuAll"
ScreenGui.ResetOnSpawn = false
ScreenGui.IgnoreGuiInset = true
ScreenGui.ZIndexBehavior = Enum.ZIndexBehavior.Sibling
ScreenGui.Parent = (gethui and gethui()) or game:GetService("CoreGui")

local MainFrame = Instance.new("Frame")
MainFrame.Size = UDim2.new(0, 440, 0, 220)
MainFrame.Position = UDim2.new(0, 20, 0, 60)
MainFrame.BackgroundColor3 = PanelColor
MainFrame.BorderSizePixel = 0
MainFrame.Parent = ScreenGui
Instance.new("UICorner", MainFrame).CornerRadius = UDim.new(0, 6)

local TopBar = Instance.new("Frame")
TopBar.Size = UDim2.new(1, 0, 0, 34)
TopBar.BackgroundColor3 = BgColor
TopBar.BorderSizePixel = 0
TopBar.Parent = MainFrame
Instance.new("UICorner", TopBar).CornerRadius = UDim.new(0, 6)

local TopCornerFix = Instance.new("Frame")
TopCornerFix.Size = UDim2.new(1, 0, 0, 10)
TopCornerFix.Position = UDim2.new(0, 0, 1, -10)
TopCornerFix.BackgroundColor3 = BgColor
TopCornerFix.BorderSizePixel = 0
TopCornerFix.ZIndex = 0
TopCornerFix.Parent = TopBar

local Title = Instance.new("TextLabel")
Title.Size = UDim2.new(1, -110, 1, 0)
Title.Position = UDim2.new(0, 10, 0, 0)
Title.BackgroundTransparency = 1
Title.Text = "R6 Emotes (All)"
Title.Font = Enum.Font.SourceSansBold
Title.TextSize = 20
Title.TextColor3 = Color3.new(1, 1, 1)
Title.TextXAlignment = Enum.TextXAlignment.Left
Title.Parent = TopBar

local function TopButton(text, x, color)
	local b = Instance.new("TextButton")
	b.Size = UDim2.new(0, 28, 0, 28)
	b.Position = UDim2.new(1, x, 0, 3)
	b.BackgroundColor3 = color
	b.Text = text
	b.Font = Enum.Font.SourceSansBold
	b.TextSize = 16
	b.TextColor3 = Color3.new(1, 1, 1)
	b.Parent = TopBar
	Instance.new("UICorner", b).CornerRadius = UDim.new(0, 5)
	return b
end
local CloseButton = TopButton("X", -32, Color3.fromRGB(200, 60, 60))
local LabToggle = TopButton("L", -64, Color3.fromRGB(80, 110, 200))

-- Keo tha GUI
do
	local dragging, dragStart, startPos = false, nil, nil
	Track(TopBar.InputBegan:Connect(function(input)
		if input.UserInputType == Enum.UserInputType.MouseButton1 or input.UserInputType == Enum.UserInputType.Touch then
			dragging = true
			dragStart = input.Position
			startPos = MainFrame.Position
			local conn
			conn = input.Changed:Connect(function()
				if input.UserInputState == Enum.UserInputState.End then
					dragging = false
					conn:Disconnect()
				end
			end)
		end
	end))
	Track(UserInputService.InputChanged:Connect(function(input)
		if dragging and (input.UserInputType == Enum.UserInputType.MouseMovement or input.UserInputType == Enum.UserInputType.Touch) then
			local delta = input.Position - dragStart
			MainFrame.Position = UDim2.new(startPos.X.Scale, startPos.X.Offset + delta.X, startPos.Y.Scale, startPos.Y.Offset + delta.Y)
		end
	end))
end

local ContentFrame = Instance.new("Frame")
ContentFrame.Size = UDim2.new(1, 0, 1, -34)
ContentFrame.Position = UDim2.new(0, 0, 0, 34)
ContentFrame.BackgroundTransparency = 1
ContentFrame.Parent = MainFrame

local Page = Instance.new("ScrollingFrame")
Page.Size = UDim2.new(1, 0, 1, 0)
Page.BackgroundTransparency = 1
Page.BorderSizePixel = 0
Page.ScrollBarThickness = 6
Page.CanvasSize = UDim2.new(0, 0, 0, 0)
Page.AutomaticCanvasSize = Enum.AutomaticSize.Y
Page.Parent = ContentFrame

local Padding = Instance.new("UIPadding")
Padding.PaddingLeft = UDim.new(0, 8)
Padding.PaddingRight = UDim.new(0, 8)
Padding.PaddingTop = UDim.new(0, 8)
Padding.PaddingBottom = UDim.new(0, 8)
Padding.Parent = Page

local Grid = Instance.new("UIGridLayout")
Grid.CellSize = UDim2.new(0, 98, 0, 32)
Grid.CellPadding = UDim2.new(0, 6, 0, 6)
Grid.SortOrder = Enum.SortOrder.LayoutOrder
Grid.Parent = Page

local NextOrder = 0
local ButtonData = {} -- nut -> data (Instance khong gan duoc field tuy y)
local function AddEmoteButton(data, color)
	NextOrder = NextOrder + 1
	local Button = Instance.new("TextButton")
	Button.BackgroundColor3 = color or ButtonColor
	Button:SetAttribute("BaseColor", color or ButtonColor)
	Button.BorderSizePixel = 0
	Button.Text = data.Name
	Button.Font = Enum.Font.SourceSans
	Button.TextSize = 14
	Button.TextColor3 = TextColor
	Button.TextScaled = true
	Button.LayoutOrder = NextOrder
	Button.Parent = Page
	Buttons[#Buttons + 1] = Button
	if data.Lab then LabButton = Button end
	Instance.new("UICorner", Button).CornerRadius = UDim.new(0, 4)
	Track(Button.MouseButton1Click:Connect(function()
		PlayEmote(ButtonData[Button] or data, Button)
	end))
	return Button
end

for _, data in ipairs(Emotes) do
	AddEmoteButton(data)
end

-- ================= POSE LAB STUDIO =================
local Tuner = Instance.new("Frame")
Tuner.Size = UDim2.new(1, 0, 0, 322)
Tuner.Position = UDim2.new(0, 0, 1, 6)
Tuner.BackgroundColor3 = PanelColor
Tuner.BorderSizePixel = 0
Tuner.Parent = MainFrame
Instance.new("UICorner", Tuner).CornerRadius = UDim.new(0, 6)

Track(LabToggle.MouseButton1Click:Connect(function()
	Tuner.Visible = not Tuner.Visible
end))

local function MakeBtn(text, x, y, w, h)
	local b = Instance.new("TextButton")
	b.Size = UDim2.new(0, w, 0, h)
	b.Position = UDim2.new(0, x, 0, y)
	b.BackgroundColor3 = ButtonColor
	b.BorderSizePixel = 0
	b.Text = text
	b.Font = Enum.Font.SourceSansBold
	b.TextSize = 14
	b.TextColor3 = TextColor
	b.Parent = Tuner
	Instance.new("UICorner", b).CornerRadius = UDim.new(0, 4)
	return b
end

local function MakeLabel(text, x, y, w, h, align)
	local l = Instance.new("TextLabel")
	l.Size = UDim2.new(0, w, 0, h)
	l.Position = UDim2.new(0, x, 0, y)
	l.BackgroundTransparency = 1
	l.Text = text
	l.Font = Enum.Font.SourceSans
	l.TextSize = 14
	l.TextColor3 = TextColor
	l.TextXAlignment = align or Enum.TextXAlignment.Left
	l.Parent = Tuner
	return l
end

local function MakeBox(placeholder, text, x, y, w, h)
	local box = Instance.new("TextBox")
	box.Size = UDim2.new(0, w, 0, h)
	box.Position = UDim2.new(0, x, 0, y)
	box.BackgroundColor3 = Color3.new(1, 1, 1)
	box.BorderSizePixel = 0
	box.PlaceholderText = placeholder
	box.Text = text
	box.ClearTextOnFocus = false
	box.Font = Enum.Font.SourceSans
	box.TextSize = 14
	box.TextColor3 = TextColor
	box.Parent = Tuner
	Instance.new("UICorner", box).CornerRadius = UDim.new(0, 4)
	return box
end

local function LabActive()
	return LabButton and CurrentButton == LabButton
end

local function RefreshLab()
	if not LabActive() then return end
	for i = 1, #Lab do
		local t = LabTracks[i]
		if t then
			local L = Lab[i]
			pcall(function()
				t.Looped = (L.Speed or 0) > 0
				t.TimePosition = math.clamp(L.Time, 0, math.max(t.Length - 0.01, 0))
				t:AdjustWeight(math.max(L.Weight, 0.001), 0)
				t:AdjustSpeed(L.Speed or 0)
			end)
		end
	end
end

local function StartLab()
	if LabButton then
		task.spawn(function() PlayEmote({Name = "Pose Lab", Lab = true}, LabButton) end)
	end
end

local function ReloadLab()
	if LabActive() then
		Stop()
		StartLab()
	end
end

-- Tieu de cot
MakeLabel("lop / ID", 8, 2, 100, 18)
MakeLabel("frame", 124, 2, 110, 18, Enum.TextXAlignment.Center)
MakeLabel("weight", 220, 2, 106, 18, Enum.TextXAlignment.Center)
MakeLabel("speed (0=dung)", 300, 2, 120, 18, Enum.TextXAlignment.Center)

local TargetButtons = {}
local function UpdateTargets()
	for i, b in ipairs(TargetButtons) do
		b.BackgroundColor3 = (i == LabTarget) and SelectedColor or ButtonColor
	end
end

local function Round2(x) return math.floor(x * 100 + 0.5) / 100 end

local function BuildLayerRow(idx, y)
	local L = Lab[idx]
	local tb = MakeBtn(LAYER_NAMES[idx], 8, y, 22, 26)
	TargetButtons[idx] = tb
	Track(tb.MouseButton1Click:Connect(function()
		LabTarget = idx
		UpdateTargets()
		SetStatus("Nut < > se doi ID cua lop " .. LAYER_NAMES[idx])
	end))

	local box = MakeBox("ID", L.Id, 34, y, 84, 26)
	Track(box.FocusLost:Connect(function()
		local newId = string.match(box.Text, "%d+") or ""
		if newId ~= L.Id then
			L.Id = newId
			L.Auto = true
			if LabActive() then ReloadLab() elseif newId ~= "" then StartLab() end
		end
		box.Text = L.Id
	end))

	local fm = MakeBtn("-", 124, y, 22, 26)
	local fv = MakeLabel("", 148, y, 40, 26, Enum.TextXAlignment.Center)
	local fp = MakeBtn("+", 190, y, 22, 26)
	local wm = MakeBtn("-", 220, y, 22, 26)
	local wv = MakeLabel("", 244, y, 36, 26, Enum.TextXAlignment.Center)
	local wp = MakeBtn("+", 282, y, 22, 26)
	local sm = MakeBtn("-", 312, y, 22, 26)
	local sv = MakeLabel("", 336, y, 36, 26, Enum.TextXAlignment.Center)
	local sp = MakeBtn("+", 374, y, 22, 26)
	local clr = MakeBtn("x", 402, y, 22, 26)

	L.refresh = function()
		box.Text = L.Id
		fv.Text = string.format("%.2f", L.Time)
		wv.Text = string.format("%.2f", L.Weight)
		sv.Text = string.format("%.2f", L.Speed or 0)
	end
	L.refresh()

	local function step(field, d, lo, hi)
		L[field] = math.clamp(Round2((L[field] or 0) + d), lo, hi)
		L.refresh()
		RefreshLab()
	end
	Track(fm.MouseButton1Click:Connect(function() step("Time", -STEPS[StepIdx], 0, 30) end))
	Track(fp.MouseButton1Click:Connect(function() step("Time", STEPS[StepIdx], 0, 30) end))
	Track(wm.MouseButton1Click:Connect(function() step("Weight", -0.05, 0, 1) end))
	Track(wp.MouseButton1Click:Connect(function() step("Weight", 0.05, 0, 1) end))
	Track(sm.MouseButton1Click:Connect(function() step("Speed", -0.25, 0, 5) end))
	Track(sp.MouseButton1Click:Connect(function() step("Speed", 0.25, 0, 5) end))
	Track(clr.MouseButton1Click:Connect(function()
		L.Id, L.Time, L.Weight, L.Speed = "", 0, 1, 0
		L.refresh()
		ReloadLab()
	end))
end

for i = 1, #Lab do
	BuildLayerRow(i, 22 + (i - 1) * 30)
end
UpdateTargets()

-- Hang luot ID
local ROW1 = 146
local PrevBtn = MakeBtn("<", 8, ROW1, 30, 26)
local NameLabel = MakeLabel("Bam > de luot ID", 42, ROW1, 200, 26, Enum.TextXAlignment.Center)
NameLabel.TextSize = 13
NameLabel.TextScaled = false
local NextBtn = MakeBtn(">", 246, ROW1, 30, 26)
local StepBtn = MakeBtn("Step " .. STEPS[StepIdx], 282, ROW1, 70, 26)
local LabPlayBtn = MakeBtn("Xem", 358, ROW1, 66, 26)

local function ApplyBrowse()
	local c = Candidates[BrowseIdx]
	if not c then return end
	local L = Lab[LabTarget]
	L.Id = c[2]
	L.Auto = true
	if L.Weight <= 0 then L.Weight = 1 end
	L.refresh()
	NameLabel.Text = string.format("%d/%d %s (%s)", BrowseIdx, #Candidates, c[1], c[2])
	SetStatus("Dang xem " .. c[1] .. " o lop " .. LAYER_NAMES[LabTarget] .. ". Chinh frame / w / speed neu can")
	if LabActive() then ReloadLab() else StartLab() end
end

Track(NextBtn.MouseButton1Click:Connect(function()
	BrowseIdx = BrowseIdx % #Candidates + 1
	ApplyBrowse()
end))
Track(PrevBtn.MouseButton1Click:Connect(function()
	BrowseIdx = (BrowseIdx - 2) % #Candidates + 1
	ApplyBrowse()
end))
Track(StepBtn.MouseButton1Click:Connect(function()
	StepIdx = StepIdx % #STEPS + 1
	StepBtn.Text = "Step " .. STEPS[StepIdx]
end))
Track(LabPlayBtn.MouseButton1Click:Connect(function()
	if LabActive() then Stop() else StartLab() end
end))

-- ===== Luu / nap file =====
local function CanFile()
	return type(writefile) == "function" and type(readfile) == "function"
end

local function SaveAll()
	if not CanFile() then return false end
	local out = {Emotes = {}, RagdollPose = RAGDOLL.Pose}
	for _, c in ipairs(Custom) do out.Emotes[#out.Emotes + 1] = c.data end
	local ok = pcall(function() writefile(SAVE_FILE, HttpService:JSONEncode(out)) end)
	return ok
end

local function FindCustom(name)
	for i, c in ipairs(Custom) do
		if string.lower(c.data.Name) == string.lower(name) then return i, c end
	end
	return nil
end

local function AddCustom(data)
	local i, c = FindCustom(data.Name)
	if c then
		c.data = data
		ButtonData[c.button] = data
		return c.button
	end
	local btn = AddEmoteButton(data, CustomColor)
	ButtonData[btn] = data
	Custom[#Custom + 1] = {data = data, button = btn}
	return btn
end

local function SanitizeLayers(list)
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

local function LoadAll()
	if not CanFile() then return 0 end
	local okExist, exists = pcall(function() return isfile == nil or isfile(SAVE_FILE) end)
	if not okExist or not exists then return 0 end
	local ok, data = pcall(function() return HttpService:JSONDecode(readfile(SAVE_FILE)) end)
	if not ok or type(data) ~= "table" then return 0 end
	local n = 0
	if type(data.Emotes) == "table" then
		for _, e in ipairs(data.Emotes) do
			if type(e) == "table" and type(e.Name) == "string" then
				local d = {Name = e.Name}
				if type(e.Keys) == "table" then
					d.Keys, d.Loop = {}, e.Loop ~= false
					for _, k in ipairs(e.Keys) do
						d.Keys[#d.Keys + 1] = {
							Layers = SanitizeLayers(k.Layers),
							Hold = tonumber(k.Hold) or KeyHold,
							Fade = tonumber(k.Fade) or KeyFade,
						}
					end
				else
					d.Layers = SanitizeLayers(e.Layers)
				end
				AddCustom(d)
				n = n + 1
			end
		end
	end
	local rp = SanitizeLayers(data.RagdollPose)
	if #rp > 0 then RAGDOLL.Pose = rp end
	return n
end

-- ===== Xuat code Lua =====
local function LayersToLua(list, indent)
	local s = "{\n"
	for _, L in ipairs(list) do
		s = s .. string.format('%s{Id = "%s", Time = %.2f, Weight = %.2f, Speed = %.2f},\n',
			indent, L.Id, L.Time, L.Weight, L.Speed or 0)
	end
	return s .. string.sub(indent, 2) .. "}"
end

local function DataToLua(d)
	if d.Keys then
		local s = string.format('{Name = "%s", Loop = %s, Keys = {\n', d.Name, tostring(d.Loop ~= false))
		for _, k in ipairs(d.Keys) do
			s = s .. string.format("\t{Hold = %.2f, Fade = %.2f, Layers = %s},\n",
				k.Hold, k.Fade, LayersToLua(k.Layers, "\t\t"))
		end
		return s .. "}},"
	end
	return string.format('{Name = "%s", Layers = %s},', d.Name, LayersToLua(d.Layers, "\t"))
end

-- Lay emote dang soan tu Lab (co keyframe -> Keys, khong -> 1 tu the)
local function BuildFromLab(name)
	if #Keys > 0 then
		local keys = {}
		for _, k in ipairs(Keys) do
			keys[#keys + 1] = {Layers = CopyLayers(k.Layers), Hold = k.Hold, Fade = k.Fade}
		end
		return {Name = name, Keys = keys, Loop = KeyLoop}
	end
	return {Name = name, Layers = CopyLayers(Lab)}
end

-- Nap 1 tu the vao 4 lop cua Lab
local function PutInLab(layers)
	for i = 1, #Lab do
		local L, S = Lab[i], layers[i]
		if S then
			L.Id, L.Time, L.Weight, L.Speed = S.Id, S.Time, S.Weight, S.Speed or 0
		else
			L.Id, L.Time, L.Weight, L.Speed = "", 0, 1, 0
		end
		L.Auto = false
		L.refresh()
	end
	if #layers > #Lab then
		SetStatus("Canh bao: tu the co " .. #layers .. " lop, Lab chi hien " .. #Lab .. " lop dau")
	end
end

-- Hang luu / nap
local ROW2 = 178
local NameBox = MakeBox("Ten emote moi", "", 8, ROW2, 110, 26)
local SaveBtn = MakeBtn("Save", 122, ROW2, 50, 26)
local LoadBtn = MakeBtn("Load", 176, ROW2, 50, 26)
local DelBtn = MakeBtn("Del", 230, ROW2, 44, 26)
local RagBtn = MakeBtn(">Rag", 278, ROW2, 60, 26)
local ExportBtn = MakeBtn("Export", 342, ROW2, 82, 26)

-- Hang keyframe
local ROW3 = 210
local KeyCount = MakeLabel("Keys: 0", 8, ROW3, 56, 26)
local AddKeyBtn = MakeBtn("+Key", 64, ROW3, 46, 26)
local UndoKeyBtn = MakeBtn("-Key", 114, ROW3, 46, 26)
MakeLabel("hold", 166, ROW3, 30, 26)
local hm = MakeBtn("-", 196, ROW3, 22, 26)
local hv = MakeLabel(string.format("%.2f", KeyHold), 220, ROW3, 36, 26, Enum.TextXAlignment.Center)
local hp = MakeBtn("+", 258, ROW3, 22, 26)
MakeLabel("fade", 288, ROW3, 30, 26)
local fdm = MakeBtn("-", 318, ROW3, 22, 26)
local fdv = MakeLabel(string.format("%.2f", KeyFade), 342, ROW3, 36, 26, Enum.TextXAlignment.Center)
local fdp = MakeBtn("+", 380, ROW3, 22, 26)

local ROW4 = 242
local PlayKeysBtn = MakeBtn("Play Keys", 8, ROW4, 90, 26)
local LoopBtn = MakeBtn("Loop: On", 102, ROW4, 80, 26)
local ClearKeysBtn = MakeBtn("Xoa Keys", 186, ROW4, 80, 26)
local KeysToLabBtn = MakeBtn("Key 1 > Lab", 270, ROW4, 90, 26)

local function UpdateKeyCount()
	KeyCount.Text = "Keys: " .. #Keys
end

Track(hm.MouseButton1Click:Connect(function()
	KeyHold = math.clamp(Round2(KeyHold - 0.1), 0, 10); hv.Text = string.format("%.2f", KeyHold)
end))
Track(hp.MouseButton1Click:Connect(function()
	KeyHold = math.clamp(Round2(KeyHold + 0.1), 0, 10); hv.Text = string.format("%.2f", KeyHold)
end))
Track(fdm.MouseButton1Click:Connect(function()
	KeyFade = math.clamp(Round2(KeyFade - 0.05), 0, 3); fdv.Text = string.format("%.2f", KeyFade)
end))
Track(fdp.MouseButton1Click:Connect(function()
	KeyFade = math.clamp(Round2(KeyFade + 0.05), 0, 3); fdv.Text = string.format("%.2f", KeyFade)
end))

Track(AddKeyBtn.MouseButton1Click:Connect(function()
	local layers = CopyLayers(Lab)
	if #layers == 0 then
		SetStatus("Lab dang trong, chua chup duoc khung")
		return
	end
	Keys[#Keys + 1] = {Layers = layers, Hold = KeyHold, Fade = KeyFade}
	UpdateKeyCount()
	SetStatus(string.format("Da chup khung %d (hold %.2f, fade %.2f). Doi tu the roi +Key tiep", #Keys, KeyHold, KeyFade))
end))
Track(UndoKeyBtn.MouseButton1Click:Connect(function()
	if #Keys > 0 then table.remove(Keys) end
	UpdateKeyCount()
	SetStatus("Con " .. #Keys .. " khung")
end))
Track(ClearKeysBtn.MouseButton1Click:Connect(function()
	Keys = {}
	UpdateKeyCount()
	SetStatus("Da xoa het khung. Save luc nay se luu 1 tu the tinh")
end))
Track(LoopBtn.MouseButton1Click:Connect(function()
	KeyLoop = not KeyLoop
	LoopBtn.Text = KeyLoop and "Loop: On" or "Loop: Off"
end))
Track(KeysToLabBtn.MouseButton1Click:Connect(function()
	if Keys[1] then
		PutInLab(Keys[1].Layers)
		ReloadLab()
		SetStatus("Da dua khung 1 vao Lab")
	end
end))
Track(PlayKeysBtn.MouseButton1Click:Connect(function()
	if #Keys == 0 then
		SetStatus("Chua co khung nao. Chinh tu the roi bam +Key")
		return
	end
	if not LabButton then return end
	local d = BuildFromLab("Preview")
	if CurrentButton == LabButton then Stop() end
	task.spawn(function() PlayEmote(d, LabButton) end)
	SetStatus("Dang chay " .. #Keys .. " khung. Bam nut Pose Lab hoac Xem de dung")
end))

Track(SaveBtn.MouseButton1Click:Connect(function()
	local name = (NameBox.Text:gsub("^%s+", ""):gsub("%s+$", ""))
	if name == "" then
		SetStatus("Nhap ten emote vao o 'Ten emote moi' truoc")
		return
	end
	for i = 1, BUILTIN_COUNT do
		if string.lower(Emotes[i].Name) == string.lower(name) then
			SetStatus("Trung ten emote co san, chon ten khac")
			return
		end
	end
	local d = BuildFromLab(name)
	if (d.Layers and #d.Layers == 0) then
		SetStatus("Lab dang trong, khong co gi de luu")
		return
	end
	AddCustom(d)
	local saved = SaveAll()
	SetStatus("Da tao emote '" .. name .. "'" .. (d.Keys and (" (" .. #d.Keys .. " khung)") or " (tu the tinh)")
		.. (saved and ", da luu file" or ", executor khong co writefile -> chi ton tai den khi tat"))
end))

Track(LoadBtn.MouseButton1Click:Connect(function()
	local _, c = FindCustom(NameBox.Text)
	if not c then
		SetStatus("Khong tim thay emote tu tao ten '" .. NameBox.Text .. "'")
		return
	end
	if c.data.Keys then
		Keys = {}
		for _, k in ipairs(c.data.Keys) do
			Keys[#Keys + 1] = {Layers = CopyLayers(k.Layers), Hold = k.Hold, Fade = k.Fade}
		end
		KeyLoop = c.data.Loop ~= false
		LoopBtn.Text = KeyLoop and "Loop: On" or "Loop: Off"
		PutInLab(Keys[1] and Keys[1].Layers or {})
	else
		Keys = {}
		PutInLab(c.data.Layers)
	end
	UpdateKeyCount()
	if LabActive() then ReloadLab() else StartLab() end
	SetStatus("Da nap '" .. c.data.Name .. "' vao Lab (" .. #Keys .. " khung). Sua xong bam Save cung ten de ghi de")
end))

Track(DelBtn.MouseButton1Click:Connect(function()
	local i, c = FindCustom(NameBox.Text)
	if not c then
		SetStatus("Khong tim thay emote tu tao ten '" .. NameBox.Text .. "'")
		return
	end
	if CurrentButton == c.button then Stop() end
	for j, b in ipairs(Buttons) do
		if b == c.button then table.remove(Buttons, j) break end
	end
	ButtonData[c.button] = nil
	c.button:Destroy()
	table.remove(Custom, i)
	SaveAll()
	SetStatus("Da xoa '" .. c.data.Name .. "'")
end))

Track(RagBtn.MouseButton1Click:Connect(function()
	local layers = CopyLayers(Lab)
	if #layers == 0 then
		SetStatus("Lab dang trong")
		return
	end
	for _, L in ipairs(layers) do L.Speed = 0 end -- tu the nam phai dong bang
	RAGDOLL.Pose = layers
	SaveAll()
	SetStatus("Da dat tu the nay lam tu the nam cua Ragdoll (" .. #layers .. " lop). Bam Ragdoll de thu")
end))

Track(ExportBtn.MouseButton1Click:Connect(function()
	local name = NameBox.Text ~= "" and NameBox.Text or "My Emote"
	local code = DataToLua(BuildFromLab(name))
	code = code .. "\n-- Ragdoll Pose:\nRAGDOLL.Pose = " .. LayersToLua(RAGDOLL.Pose, "\t")
	print("[Pose Lab Export]\n" .. code)
	local clip = setclipboard or toclipboard
	if type(clip) == "function" then
		pcall(clip, code)
		SetStatus("Da in ra F9 va copy vao clipboard. Dan vao bang Emotes de thanh emote co dinh")
	else
		SetStatus("Da in ra F9 (executor khong co setclipboard)")
	end
end))

StatusLabel = MakeLabel("Pose Lab: bam > de luot ID, chinh frame/w/speed, +Key de lam emote chuyen dong, Save de tao nut moi",
	8, 274, 416, 44)
StatusLabel.TextSize = 13
StatusLabel.TextWrapped = true
StatusLabel.TextYAlignment = Enum.TextYAlignment.Top

local loadedCount = LoadAll()

-- ================= XU LY RESPAWN =================
Track(Player.CharacterAdded:Connect(function()
	Gen = Gen + 1
	for _, c in ipairs(SwingConns) do
		pcall(function() c:Disconnect() end)
	end
	SwingConns = {}
	SavedJoints, JumpSaved, Cleanups = {}, nil, {}
	Tracks, Anims, LabTracks = {}, {}, {}
	CurrentButton = nil
	Humanoid = nil
	for _, b in ipairs(Buttons) do
		b.BackgroundColor3 = b:GetAttribute("BaseColor") or ButtonColor
	end
end))

-- ================= TAT HOAN TOAN (nut X) =================
local function UnloadMenu()
	Stop()
	for _, conn in ipairs(Connections) do
		pcall(function() conn:Disconnect() end)
	end
	Connections = {}
	ScreenGui:Destroy()
end

CloseButton.MouseButton1Click:Connect(UnloadMenu)

print("[R6 Emote Menu All] Loaded: " .. BUILTIN_COUNT .. " emotes, " .. loadedCount
	.. " emote tu tao, " .. #Candidates .. " ID de luot.")
