--[=[
    TOMBOT COMPANION
    Kept features: AutoFollow, Player ESP, AutoHide, AutoHelp.

    Based on the game-specific object/stat names in the supplied TOMBOT and
    the stronger movement / threat / rescue design in V5.

    Notes:
      * Client-side Luau. Run in the supported client environment for your game.
      * AutoFollow / AutoHide / AutoHelp are client movement automation.
      * Pathfinding and obstacle traversal depend on the map's collision and navmesh.
      * AutoHelp expects FreezePod / PodTrigger / CapturedTorso / Event objects.
      * This file has not been live-tested inside the Roblox experience.
]=]
--// Hiện lỗi ngay trên màn hình (executor thường nuốt lỗi nên trước đây nhìn như "không chạy")
local function __tombotShowError(message)
    warn("[TomBot] LỖI KHI CHẠY: " .. tostring(message))
    pcall(function()
        local gui = Instance.new("ScreenGui")
        gui.Name = "TOMBOT_ERROR"
        gui.ResetOnSpawn = false
        pcall(function() gui.DisplayOrder = 1000 end)
        local label = Instance.new("TextLabel")
        label.Size = UDim2.new(1, -20, 0, 160)
        label.Position = UDim2.new(0, 10, 0, 10)
        label.BackgroundColor3 = Color3.fromRGB(60, 10, 10)
        label.BackgroundTransparency = 0.1
        label.TextColor3 = Color3.fromRGB(255, 220, 220)
        label.TextWrapped = true
        label.TextXAlignment = Enum.TextXAlignment.Left
        label.TextYAlignment = Enum.TextYAlignment.Top
        label.TextSize = 14
        label.Text = "TomBot Companion - LỖI (chụp màn hình gửi lại):\n" .. tostring(message):sub(1, 700)
        label.Parent = gui
        local ok = pcall(function()
            gui.Parent = (type(gethui) == "function" and gethui()) or game:GetService("CoreGui")
        end)
        if not ok or not gui.Parent then
            gui.Parent = game:GetService("Players").LocalPlayer:WaitForChild("PlayerGui", 10)
        end
        task.delay(30, function() pcall(function() gui:Destroy() end) end)
    end)
end

local __tombotOk, __tombotErr = xpcall(function()


--// Stop a prior copy before creating new connections or UI.
if type(_G.TomBotCompanionUnload) == "function" then
    pcall(_G.TomBotCompanionUnload)
end
pcall(function()
    if getgenv and type(getgenv().TomBotCompanionUnload) == "function" then pcall(getgenv().TomBotCompanionUnload) end
end)

--// Services
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local UserInputService = game:GetService("UserInputService")
local Workspace = game:GetService("Workspace")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local PathfindingService = game:GetService("PathfindingService")
local LocalPlayer = Players.LocalPlayer

local CoreGui
pcall(function()
    CoreGui = (type(gethui) == "function" and gethui()) or game:GetService("CoreGui")
end)
CoreGui = CoreGui or LocalPlayer:WaitForChild("PlayerGui")

local VirtualInputManager
pcall(function()
    VirtualInputManager = game:GetService("VirtualInputManager")
end)

local RemoteEvent = ReplicatedStorage:FindFirstChild("RemoteEvent")
if not RemoteEvent then
    task.spawn(function()
        RemoteEvent = ReplicatedStorage:WaitForChild("RemoteEvent", 8)
    end)
end

--// Theme / state
local Theme = {
    Background = Color3.fromRGB(16, 17, 22),
    Panel = Color3.fromRGB(27, 29, 37),
    PanelHover = Color3.fromRGB(39, 42, 54),
    Text = Color3.fromRGB(242, 244, 250),
    Muted = Color3.fromRGB(151, 157, 171),
    Accent = Color3.fromRGB(107, 127, 255),
    Green = Color3.fromRGB(82, 230, 139),
    Red = Color3.fromRGB(255, 98, 105),
    Yellow = Color3.fromRGB(255, 205, 92),
    Blue = Color3.fromRGB(90, 185, 255),
    Pink = Color3.fromRGB(255, 125, 190),
}

local unloaded = false
local connections = {}
local function track(connection)
    connections[#connections + 1] = connection
    return connection
end

local Settings = {
    FollowDistance = 10,
    FollowMinDistance = 6,
    FollowMaxDistance = 30,
    MoveUpdate = 0.05,
    PathRefresh = 0.85,
    PathGoalShift = 5.5,
    StuckAfter = 1.35,
    JumpCooldown = 0.9,
    MaxJumpHeight = 7.5,
    ESPInterval = 0.12,
    PodScanInterval = 0.45,
}

local Follow = {
    Active = false,
    Target = nil,
    Token = 0,
    Moving = false,
    Formation = nil,
    TravelDirection = nil,
    TargetStillSince = 0,
    LastTargetPos = nil,
    LastTargetSample = 0,
    LastTargetSpeed = 0,
    LastTargetDirection = nil,
}

local AH = {
    Active = false,
    Busy = false,
    State = "idle",
    Token = 0,
    SeeRange = 75,
    NearRange = 32,
    LeaveRange = 70,
    ContactRange = 10,
    SafeTime = 1.25,
    Last = { danger = false, dist = math.huge },
    LastEval = 0,
    BeastMotion = setmetatable({}, { __mode = "k" }),
    LastDirection = nil,
    NextJukeAt = 0,
}

local AR = {
    Active = false,
    Busy = false,
    Token = 0,
    PodCache = {},
    PodCacheAt = 0,
    PodTriggers = {},
    Skip = setmetatable({}, { __mode = "k" }),
    HeldEvent = nil,
    KeyDown = false,
    KeyBackend = nil,
    HoldAt = 0,
    Pick = nil,
    PodMap = nil,
    PreemptUntil = 0,
    HpMax = 0,
}

local ESP = {
    Active = false,
    LastUpdate = 0,
    Indices = {},
}

--// Small helpers
local function safeDisconnect(connection)
    if connection then
        pcall(function() connection:Disconnect() end)
    end
end

local function safeDestroy(instance)
    if instance then
        pcall(function() instance:Destroy() end)
    end
end

local function flat(vector)
    return Vector3.new(vector.X, 0, vector.Z)
end

local function unitOr(vector, fallback)
    if vector.Magnitude > 0.001 then
        return vector.Unit
    end
    return fallback or Vector3.new(0, 0, -1)
end

local function getCharacter(player)
    return player and player.Character
end

local function getHumanoid(character)
    character = character or LocalPlayer.Character
    return character and character:FindFirstChildOfClass("Humanoid")
end

local function getRoot(character)
    character = character or LocalPlayer.Character
    return character and character:FindFirstChild("HumanoidRootPart")
end

local function getLocalHumanoid()
    return getHumanoid(LocalPlayer.Character)
end

local function getLocalRoot()
    return getRoot(LocalPlayer.Character)
end

local function inWorkspace(instance)
    return instance ~= nil and instance.Parent ~= nil and instance:IsDescendantOf(Workspace)
end

local function statObject(player, name)
    local stats = player and player:FindFirstChild("TempPlayerStatsModule")
    return stats and stats:FindFirstChild(name)
end

local function statValue(player, name, fallback)
    local object = statObject(player, name)
    if object then
        local ok, value = pcall(function() return object.Value end)
        if ok then return value end
    end
    return fallback
end

local function isBeast(player)
    return statValue(player, "IsBeast", false) == true
end

local function isCaptured(player)
    return statValue(player, "Captured", false) == true
        or statValue(player, "InPodium", false) == true
        or statValue(player, "InPod", false) == true
end

local function isRagdoll(player)
    return statValue(player, "Ragdoll", false) == true
end

local function targetIsUsable(player)
    if not player or player == LocalPlayer or player.Parent ~= Players then
        return false
    end
    local character = player.Character
    local humanoid = getHumanoid(character)
    local root = getRoot(character)
    if not character or not humanoid or not root or humanoid.Health <= 0 then
        return false
    end
    local gameHealth = statValue(player, "Health", 1)
    if (type(gameHealth) == "number" and gameHealth <= 0) or statValue(player, "Escaped", false) == true
        or isCaptured(player) or isRagdoll(player) then
        return false
    end
    return true
end

local function getLiveMap()
    local current = ReplicatedStorage:FindFirstChild("CurrentMap", true)
    if not current or not current:IsA("ObjectValue") then return nil end
    local value = current.Value
    if value and value.Parent and value:IsDescendantOf(Workspace) then
        return value
    end
    return nil
end

local function getRootHeight(humanoid, root)
    local hipHeight = humanoid and humanoid.HipHeight or 2
    local rootHalf = root and root.Size.Y * 0.5 or 1
    return hipHeight + rootHalf
end

local function getJumpHeight(humanoid)
    if not humanoid then return Settings.MaxJumpHeight end
    local height
    if humanoid.UseJumpPower ~= false then
        local gravity = Workspace.Gravity
        local power = humanoid.JumpPower
        if type(gravity) == "number" and gravity > 0 and type(power) == "number" then
            height = (power * power) / (2 * gravity)
        end
    else
        height = humanoid.JumpHeight
    end
    if type(height) ~= "number" or height <= 0 then
        return Settings.MaxJumpHeight
    end
    return math.clamp(height, 3.5, 14)
end

--// Manual-input gate. Player input always has priority over automation.
local Ctl = {
    Down = {},
    ReleaseAt = 0,
    Grace = 0.18,
    SyntheticEUntil = 0,
}

local FeatureKeys = {
    [Enum.KeyCode.Zero] = true,
    [Enum.KeyCode.KeypadZero] = true,
    [Enum.KeyCode.F] = true,
    [Enum.KeyCode.Eight] = true,
    [Enum.KeyCode.KeypadEight] = true,
    [Enum.KeyCode.Nine] = true,
    [Enum.KeyCode.KeypadNine] = true,
    [Enum.KeyCode.Escape] = true,
    [Enum.KeyCode.RightShift] = true,
}

function Ctl.On()
    local focused = false
    pcall(function() focused = UserInputService:GetFocusedTextBox() ~= nil end)
    if focused then return true end
    local now = os.clock()
    for key in pairs(Ctl.Down) do
        local ok, held = pcall(function()
            return UserInputService:IsKeyDown(key)
        end)
        if ok and not held then
            Ctl.Down[key] = nil
            Ctl.ReleaseAt = now
        end
    end
    return next(Ctl.Down) ~= nil or now - Ctl.ReleaseAt < Ctl.Grace
end

track(UserInputService.InputBegan:Connect(function(input, processed)
    if processed or UserInputService:GetFocusedTextBox() then return end
    if input.UserInputType ~= Enum.UserInputType.Keyboard then return end
    local key = input.KeyCode
    if FeatureKeys[key] then return end
    if key == Enum.KeyCode.E and (AR.KeyDown or os.clock() < Ctl.SyntheticEUntil) then return end
    Ctl.Down[key] = true
end))

track(UserInputService.InputEnded:Connect(function(input)
    if input.UserInputType ~= Enum.UserInputType.Keyboard then return end
    if Ctl.Down[input.KeyCode] then
        Ctl.Down[input.KeyCode] = nil
        Ctl.ReleaseAt = os.clock()
    end
end))

--// Raycast filter: non-collidable decorations are ignored; player avatars
--// are excluded so other characters never become fake walls.
local rayParams = RaycastParams.new()
rayParams.FilterType = Enum.RaycastFilterType.Exclude
rayParams.IgnoreWater = true
pcall(function()
    rayParams.RespectCanCollide = true
end)

local rayFilterAt = 0
local function refreshRayFilter(force)
    local now = os.clock()
    if not force and now - rayFilterAt < 0.5 then return end
    rayFilterAt = now
    local filter = {}
    for _, player in ipairs(Players:GetPlayers()) do
        if player.Character then
            filter[#filter + 1] = player.Character
        end
    end
    rayParams.FilterDescendantsInstances = filter
end

local function raycast(origin, direction)
    if direction.Magnitude < 0.001 then return nil end
    refreshRayFilter(false)
    local ok, result = pcall(function()
        return Workspace:Raycast(origin, direction, rayParams)
    end)
    return ok and result or nil
end

local function groundAt(position, up, down)
    up = up or 7
    down = down or 22
    local result = raycast(position + Vector3.new(0, up, 0), Vector3.new(0, -(up + down), 0))
    if result and result.Normal.Y >= 0.55 then
        return result.Position, result
    end
    return nil, result
end

local function lineClear(from, to, feetY)
    local delta = flat(to - from)
    if delta.Magnitude < 0.25 then
        return true
    end
    local direction = delta.Unit
    local perpendicular = Vector3.new(-direction.Z, 0, direction.X)
    -- Centre rays check body/head clearance; two shoulder rays prevent the
    -- avatar from scraping a wall even when the centre ray looks clear.
    for _, height in ipairs({ 1.15, 2.45, 4.0 }) do
        local origin = Vector3.new(from.X, feetY + height, from.Z)
        local hit = raycast(origin, delta)
        if hit and hit.Distance < delta.Magnitude - 1.0 then
            return false, hit
        end
    end
    for _, side in ipairs({ -0.72, 0.72 }) do
        local origin = Vector3.new(from.X, feetY + 2.1, from.Z) + perpendicular * side
        local hit = raycast(origin, delta)
        if hit and hit.Distance < delta.Magnitude - 1.0 then
            return false, hit
        end
    end
    return true
end

-- A clear ray is not enough: prevent direct steering across ledges, holes,
-- and abrupt floor drops. The caller throttles this probe while moving.
local function floorLaneSupported(from, to, feetY)
    local delta = flat(to - from)
    local distance = delta.Magnitude
    if distance <= 3 then return true end
    local samples = math.clamp(math.ceil(distance / 2.4), 2, 16)
    local previousY = feetY
    for index = 1, samples do
        local alpha = index / samples
        local point = from + delta * alpha
        local floorPosition = groundAt(Vector3.new(point.X, previousY, point.Z), 4, 9)
        if not floorPosition then return false end
        local rise = floorPosition.Y - previousY
        if rise > 1.45 or rise < -2.0 then return false end
        previousY = floorPosition.Y
    end
    return true
end

local function isWindowOrVent(instance)
    local current = instance
    for _ = 1, 5 do
        if not current then break end
        local name = string.lower(current.Name)
        if string.find(name, "window", 1, true) or string.find(name, "vault", 1, true) then
            return true
        end
        if string.find(name, "vent", 1, true) then
            return false
        end
        current = current.Parent
    end
    return false
end

local function obstacleCanBeJumped(root, humanoid, direction, hit)
    if not root or not humanoid or not hit then return false end
    local part = hit.Instance
    if not part or not part:IsA("BasePart") then
        return isWindowOrVent(hit.Instance)
    end
    local feetY = root.Position.Y - getRootHeight(humanoid, root)
    local topY = part.Position.Y + part.Size.Y * 0.5
    local obstacleHeight = topY - feetY
    local jumpHeight = getJumpHeight(humanoid)
    -- Window/vault parts get no unconditional pass: a full-height sealed wall
    -- is still a wall, while a low sill with head clearance is vaultable.
    if obstacleHeight < 0.55 or obstacleHeight > jumpHeight - 0.65 then
        return false
    end
    local headClearance = math.min(jumpHeight - 0.2, obstacleHeight + 1.35)
    local headOrigin = root.Position + Vector3.new(0, headClearance, 0)
    local headHit = raycast(headOrigin, flat(direction).Unit * 3.8)
    return headHit == nil
end

local Motion -- forward declaration used by tryJump

local function tryJump(humanoid, root, direction, force)
    if not humanoid or not root then return false end
    if os.clock() < (Motion and Motion.NextJumpAt or 0) then return false end
    if humanoid.FloorMaterial == Enum.Material.Air and not force then return false end
    local state = humanoid:GetState()
    if state == Enum.HumanoidStateType.Swimming or state == Enum.HumanoidStateType.Climbing
        or state == Enum.HumanoidStateType.Seated then
        return false
    end
    if Motion then Motion.NextJumpAt = os.clock() + Settings.JumpCooldown end
    humanoid.Jump = true
    pcall(function() humanoid:ChangeState(Enum.HumanoidStateType.Jumping) end)
    return true
end

--// One motion lease for every feature. Priority: AutoHide > AutoHelp > Follow.
Motion = {
    Owner = nil,
    Priority = 0,
    LastDirection = Vector3.zero,
    LastPosition = nil,
    LastProgressAt = 0,
    NextJumpAt = 0,
    Replan = false,
}

local function ownsMotion(owner)
    return Motion.Owner == owner
end

local function claimMotion(owner, priority)
    if Motion.Owner == owner then
        Motion.Priority = priority
        return true
    end
    if Motion.Owner ~= nil and priority <= Motion.Priority then
        return false
    end
    local previous = Motion.Owner
    if priority > Motion.Priority then
        -- A higher-priority emergency controller must not inherit a just-used jump cooldown.
        Motion.NextJumpAt = 0
    end
    Motion.Owner = owner
    Motion.Priority = priority
    Motion.LastDirection = Vector3.zero
    Motion.LastPosition = nil
    Motion.LastProgressAt = os.clock()
    Motion.Replan = true
    if previous then
        -- The next owner will write movement on its next tick. Do not let an
        -- expired owner's cleanup cancel the new owner's movement.
    end
    return true
end

local function releaseMotion(owner)
    if owner ~= nil and Motion.Owner ~= owner then return end
    local humanoid = getLocalHumanoid()
    if humanoid then
        pcall(function()
            humanoid:Move(Vector3.zero, false)
            humanoid.AutoRotate = true
        end)
    end
    Motion.Owner = nil
    Motion.Cmd = nil
    Motion.Priority = 0
    Motion.LastDirection = Vector3.zero
    Motion.LastPosition = nil
    Motion.LastProgressAt = 0
    Motion.Replan = false
end

local function pushMove(owner, humanoid, rawDirection, dt)
    if not ownsMotion(owner) or not humanoid then return false end
    local direction = flat(rawDirection)
    if direction.Magnitude < 0.05 then
        humanoid:Move(Vector3.zero, false)
        Motion.LastDirection = Vector3.zero
        Motion.Cmd = nil
        return true
    end
    direction = direction.Unit
    local previous = Motion.LastDirection
    if previous.Magnitude > 0.05 then
        local alpha = 1 - math.exp(-9 * math.max(dt or 0.05, 0.01))
        local blended = previous:Lerp(direction, alpha)
        if blended.Magnitude > 0.15 then
            direction = blended.Unit
        end
    end
    Motion.LastDirection = direction
    Motion.Cmd = direction
    Motion.CmdAt = os.clock()
    humanoid.AutoRotate = true
    humanoid:Move(direction, false)
    return true
end

-- SỬA LỖI "đi một tí rồi chậm rì": ControlModule của Roblox gọi Move(0) MỖI FRAME và ghi đè lệnh của script
-- (script chỉ gọi 20 lần/giây). Nay lệnh được gán lại MỖI FRAME ngay sau ControlModule nên đi full tốc độ.
pcall(function() RunService:UnbindFromRenderStep("TomBotMoveApply") end)
RunService:BindToRenderStep("TomBotMoveApply", Enum.RenderPriority.Input.Value + 1, function()
    local cmd = Motion.Cmd
    if not cmd or not Motion.Owner or os.clock() - (Motion.CmdAt or 0) > 0.25 then return end
    local humanoid = getLocalHumanoid()
    if humanoid and not Ctl.On() then
        humanoid:Move(cmd, false)
    end
end)

local function computePath(startPosition, goalPosition, alive)
    if alive and not alive() then return nil end
    local humanoid = getLocalHumanoid()
    local jumpHeight = getJumpHeight(humanoid)
    -- The narrow second profile helps with ordinary doors and compact rooms.
    for _, profile in ipairs({
        { Radius = 2.0, Height = 5.2 },
        { Radius = 1.2, Height = 4.4 },
    }) do
        if alive and not alive() then return nil end
        local path
        local ok = pcall(function()
            path = PathfindingService:CreatePath({
                AgentRadius = profile.Radius,
                AgentHeight = profile.Height,
                AgentCanJump = true,
                AgentJumpHeight = jumpHeight,
                AgentMaxSlope = 42,
                WaypointSpacing = 3.5,
            })
            path:ComputeAsync(startPosition, goalPosition)
        end)
        if ok and path and path.Status == Enum.PathStatus.Success then
            local waypoints = path:GetWaypoints()
            if waypoints and #waypoints >= 2 then
                return path, waypoints
            end
        end
        safeDestroy(path)
    end
    return nil
end

local function pathGoalCandidates(goal)
    local candidates = { goal }
    local root = getLocalRoot()
    local humanoid = getLocalHumanoid()
    if not root or not humanoid then return candidates end
    local height = getRootHeight(humanoid, root)
    for _, radius in ipairs({ 3.5, 6.5 }) do
        for index = 0, 7 do
            local angle = index * math.pi / 4
            local p = goal + Vector3.new(math.cos(angle) * radius, 0, math.sin(angle) * radius)
            local floorPosition = groundAt(p, 9, 26)
            if floorPosition then
                candidates[#candidates + 1] = Vector3.new(p.X, floorPosition.Y + height, p.Z)
            end
        end
    end
    return candidates
end

local function choosePath(startPosition, goal, alive)
    local firstPath, firstWaypoints = computePath(startPosition, goal, alive)
    if firstPath then return firstPath, firstWaypoints, goal end
    local candidates = pathGoalCandidates(goal)
    local bestPath, bestWaypoints, bestGoal, bestScore
    for index = 2, math.min(#candidates, 9) do
        if alive and not alive() then break end
        local candidate = candidates[index]
        local path, waypoints = computePath(startPosition, candidate, alive)
        if path and waypoints then
            local score = (candidate - goal).Magnitude * 0.6 + (candidate - startPosition).Magnitude
            if not bestScore or score < bestScore then
                if bestPath then safeDestroy(bestPath) end
                bestPath, bestWaypoints, bestGoal, bestScore = path, waypoints, candidate, score
            else
                safeDestroy(path)
            end
        end
    end
    return bestPath, bestWaypoints, bestGoal
end

local function pickLocalDetour(root, humanoid, goal, previousDirection, visited)
    local rp = root.Position
    local desired = unitOr(flat(goal - rp), previousDirection)
    local feetY = rp.Y - getRootHeight(humanoid, root)
    local bestDirection, bestScore
    local side = Vector3.new(-desired.Z, 0, desired.X)
    local candidates = { desired }
    for _, degrees in ipairs({ 22.5, -22.5, 45, -45, 67.5, -67.5, 90, -90, 112.5, -112.5, 135, -135, 157.5, -157.5, 180 }) do
        local angle = math.rad(degrees)
        candidates[#candidates + 1] = desired * math.cos(angle) + side * math.sin(angle)
    end
    for _, direction in ipairs(candidates) do
        local free = 8
        local nearestHit
        for _, height in ipairs({ 1.1, 2.6, 4.1 }) do
            local hit = raycast(Vector3.new(rp.X, feetY + height, rp.Z), direction * 8)
            if hit and hit.Normal.Y <= 0.6 then
                if hit.Distance < free then
                    free = hit.Distance
                    nearestHit = hit
                end
            end
        end
        if free >= 2.8 then
            local stepLength = math.min(6, free - 0.7)
            local point = rp + direction * stepLength
            local floorPosition = groundAt(point, 5, 14)
            if floorPosition then
                local deltaY = floorPosition.Y - feetY
                if deltaY <= 4.2 and deltaY >= -9 then
                    local after = flat(goal - point).Magnitude
                    local progress = flat(goal - rp).Magnitude - after
                    local turn = previousDirection and previousDirection.Magnitude > 0.1
                        and (1 - math.clamp(previousDirection:Dot(direction), -1, 1)) or 0
                    local cellX, cellZ = math.floor(point.X / 4), math.floor(point.Z / 4)
                    local cell = tostring(cellX) .. ":" .. tostring(cellZ)
                    local revisit = visited[cell] and 10 or 0
                    local score = progress * 2 + free * 0.8 + direction:Dot(desired) * 3 - turn * 7 - revisit
                    if nearestHit and obstacleCanBeJumped(root, humanoid, direction, nearestHit) then
                        score = score + 4
                    end
                    if not bestScore or score > bestScore then
                        bestDirection, bestScore = direction, score
                    end
                end
            end
        end
    end
    return bestDirection
end

--// Shared continuous navigator.
--// The goal can move while the routine is running. It replans only when the
--// destination has materially changed, the path is blocked, or progress stalls.
local function navigate(owner, priority, getGoal, stopDistance, shouldAbort, options)
    options = options or {}
    local maxTime = options.maxTime or 18
    local startedAt = os.clock()
    local lastPlanAt = 0
    local lastPlanGoal = nil
    local path, waypoints, waypointIndex, pathBlocked = nil, nil, 2, false
    local currentPathConnection = nil
    local visited = {}
    local visitedOrder = {}
    local lastSamplePosition = nil
    local lastProgressAt = os.clock()
    local stuckCount = 0
    local localDetourUntil = 0
    local detourDirection = nil
    local lastJumpAt = 0
    local lastDirectJumpAt = 0
    local directAvoidUntil = 0
    local laneCache = { At = 0, From = nil, To = nil, Clear = false }
    local result = "timeout"

    local function cleanPath()
        safeDisconnect(currentPathConnection)
        currentPathConnection = nil
        safeDestroy(path)
        path, waypoints = nil, nil
        waypointIndex = 2
    end

    local function alive()
        return not unloaded and not (shouldAbort and shouldAbort()) and os.clock() - startedAt < maxTime
    end

    local ok, runtimeError = pcall(function()
    while alive() do
        if Ctl.On() then
            if ownsMotion(owner) then releaseMotion(owner) end
            task.wait(0.06)
            continue
        end

        if not claimMotion(owner, priority) then
            task.wait(0.07)
            continue
        end

        local humanoid, root = getLocalHumanoid(), getLocalRoot()
        if not humanoid or not root or humanoid.Health <= 0 then
            task.wait(0.12)
            continue
        end

        local goal = getGoal and getGoal() or nil
        if typeof(goal) ~= "Vector3" then
            result = "no-goal"
            break
        end

        local position = root.Position
        local delta = flat(goal - position)
        local distance = delta.Magnitude
        local verticalDistance = math.abs(goal.Y - position.Y)
        local requiredStop = type(stopDistance) == "function" and stopDistance() or stopDistance
        requiredStop = tonumber(requiredStop) or 2

        if distance <= requiredStop and verticalDistance <= (options.verticalStop or 4.5) then
            result = "arrived"
            break
        end

        local feetY = position.Y - getRootHeight(humanoid, root)
        local moving = humanoid.FloorMaterial == Enum.Material.Air
        if lastSamplePosition == nil then
            lastSamplePosition = position
            lastProgressAt = os.clock()
        elseif (position - lastSamplePosition).Magnitude >= 0.55 then
            lastSamplePosition = position
            lastProgressAt = os.clock()
            stuckCount = 0
        elseif os.clock() - lastProgressAt >= Settings.StuckAfter and not moving then
            stuckCount = stuckCount + 1
            lastProgressAt = os.clock()
            pathBlocked = true
            if os.clock() - lastDirectJumpAt < 2.0 then
                directAvoidUntil = os.clock() + 5
            end
            local cell = tostring(math.floor(position.X / 4)) .. ":" .. tostring(math.floor(position.Z / 4))
            visited[cell] = true
            visitedOrder[#visitedOrder + 1] = cell
            if #visitedOrder > 12 then
                local old = table.remove(visitedOrder, 1)
                visited[old] = nil
            end
            localDetourUntil = os.clock() + 0.85
            detourDirection = pickLocalDetour(root, humanoid, goal, Motion.LastDirection, visited)
            if stuckCount >= 3 then
                cleanPath()
                stuckCount = 0
                lastPlanAt = 0
            end
        end

        local sameFloor = verticalDistance <= 3.6
        local direct, obstruction, directJump = false, nil, false
        if sameFloor and distance <= 36 then
            direct, obstruction = lineClear(position, goal, feetY)
            if direct then
                local cacheFresh = os.clock() - laneCache.At < 0.24
                    and laneCache.From ~= nil
                    and (position - laneCache.From).Magnitude < 1.1
                    and (goal - laneCache.To).Magnitude < 1.8
                if not cacheFresh then
                    laneCache.At = os.clock()
                    laneCache.From = position
                    laneCache.To = goal
                    laneCache.Clear = floorLaneSupported(position, goal, feetY)
                end
                direct = laneCache.Clear
            elseif obstruction and os.clock() >= directAvoidUntil
                and distance <= 28
                and floorLaneSupported(position, goal, feetY)
                and obstacleCanBeJumped(root, humanoid, delta.Unit, obstruction) then
                -- Vault a low prop/window sill in the actual travel direction.
                direct, directJump = true, true
            end
        end

        local shouldPlan = not direct and distance > 2.8 and (
            path == nil and (lastPlanAt == 0 or os.clock() - lastPlanAt >= 1.1)
            or pathBlocked and (path ~= nil or os.clock() - lastPlanAt >= 0.55)
            or os.clock() - lastPlanAt >= Settings.PathRefresh
                and (not lastPlanGoal or (goal - lastPlanGoal).Magnitude >= Settings.PathGoalShift)
            or Motion.Replan
        )

        if shouldPlan then
            cleanPath()
            pathBlocked = false
            Motion.Replan = false
            lastPlanAt = os.clock()
            lastPlanGoal = goal
            local newPath, newWaypoints, chosenGoal = choosePath(position, goal, alive)
            if newPath and newWaypoints then
                path, waypoints = newPath, newWaypoints
                waypointIndex = math.min(2, #waypoints)
                safeDisconnect(currentPathConnection)
                currentPathConnection = path.Blocked:Connect(function(blockedIndex)
                    if blockedIndex >= waypointIndex then
                        pathBlocked = true
                    end
                end)
                if chosenGoal then lastPlanGoal = chosenGoal end
            end
        end

        local aim = goal
        if direct then
            cleanPath()
            pathBlocked = false
        elseif os.clock() < localDetourUntil and detourDirection then
            aim = position + detourDirection * 6
        elseif path and waypoints and waypoints[waypointIndex] then
            local waypoint = waypoints[waypointIndex]
            while waypoint and (waypoint.Position - position).Magnitude <= 2.35 and waypointIndex < #waypoints do
                waypointIndex = waypointIndex + 1
                waypoint = waypoints[waypointIndex]
            end
            if waypoint then
                aim = waypoint.Position
                if waypoint.Action == Enum.PathWaypointAction.Jump and humanoid.FloorMaterial ~= Enum.Material.Air then
                    if os.clock() - lastJumpAt >= Settings.JumpCooldown then
                        tryJump(humanoid, root, flat(aim - position), true)
                        lastJumpAt = os.clock()
                    end
                end
            end
        elseif not direct then
            local direction = pickLocalDetour(root, humanoid, goal, Motion.LastDirection, visited)
            if direction then
                detourDirection = direction
                localDetourUntil = os.clock() + 0.45
                aim = position + direction * 5
            else
                -- No speculative rotation in place. Stop briefly, then recompute
                -- a route from the new position rather than spinning around props.
                humanoid:Move(Vector3.zero, false)
                Motion.LastDirection = Vector3.zero
                pathBlocked = true
                task.wait(0.1)
                continue
            end
        end

        local moveVector = flat(aim - position)
        if moveVector.Magnitude > 0.35 then
            local moveDirection = moveVector.Unit
            local obstacleHit
            for _, height in ipairs({ 1.15, 2.5 }) do
                local hit = raycast(Vector3.new(position.X, feetY + height, position.Z), moveDirection * 3.5)
                if hit and hit.Normal.Y <= 0.6 and (not obstacleHit or hit.Distance < obstacleHit.Distance) then
                    obstacleHit = hit
                end
            end
            local jumpHit = obstacleHit or (directJump and obstruction and obstruction.Distance <= 4.5 and obstruction)
            if jumpHit and humanoid.FloorMaterial ~= Enum.Material.Air
                and os.clock() - lastJumpAt >= Settings.JumpCooldown
                and obstacleCanBeJumped(root, humanoid, moveDirection, jumpHit) then
                if tryJump(humanoid, root, moveDirection, false) then
                    lastJumpAt = os.clock()
                    if directJump then lastDirectJumpAt = lastJumpAt end
                end
            end
            pushMove(owner, humanoid, moveDirection, Settings.MoveUpdate)
        else
            pushMove(owner, humanoid, Vector3.zero, Settings.MoveUpdate)
        end

        task.wait(Settings.MoveUpdate)
    end
    end)

    cleanPath()
    if ownsMotion(owner) then
        releaseMotion(owner)
    end
    if not ok then
        warn("[TomBot Companion] navigation error: " .. tostring(runtimeError))
        return "error"
    end
    return result
end

--// Follow formation logic.
local function rotateFlat(direction, radians)
    local c, s = math.cos(radians), math.sin(radians)
    return Vector3.new(direction.X * c - direction.Z * s, 0, direction.X * s + direction.Z * c)
end

local function updateTargetMotion(targetRoot)
    local now = os.clock()
    local position = targetRoot.Position
    local velocity = flat(targetRoot.AssemblyLinearVelocity)
    local observedSpeed = velocity.Magnitude
    local travelDirection = velocity.Magnitude >= 1.4 and velocity.Unit or nil
    if Follow.LastTargetPos and Follow.LastTargetSample > 0 then
        local dt = now - Follow.LastTargetSample
        if dt >= 0.05 and dt <= 0.8 then
            local displacement = flat(position - Follow.LastTargetPos)
            local measured = displacement.Magnitude / dt
            if measured <= 60 then
                observedSpeed = math.max(observedSpeed, measured)
                if measured >= 1.4 then travelDirection = displacement.Unit end
            end
        end
    end
    if observedSpeed < 1.4 then
        if Follow.TargetStillSince == 0 then Follow.TargetStillSince = now end
    else
        Follow.TargetStillSince = 0
    end
    if travelDirection then
        local previous = Follow.LastTargetDirection
        if previous and previous.Magnitude > 0.1 and previous:Dot(travelDirection) > -0.4 then
            Follow.LastTargetDirection = unitOr(previous:Lerp(travelDirection, 0.3), travelDirection)
        else
            Follow.LastTargetDirection = travelDirection
        end
    end
    Follow.LastTargetPos = position
    Follow.LastTargetSample = now
    Follow.LastTargetSpeed = observedSpeed
    return observedSpeed
end

local function chooseFollowFormation(targetRoot, myRoot, speed)
    local targetPosition = targetRoot.Position
    local cached = Follow.Formation
    if cached and cached.TargetPosition and os.clock() - cached.At < 0.16 then
        local shift = targetPosition - cached.TargetPosition
        if shift.Magnitude <= 2.5 and math.abs(shift.Y) <= 3 then
            cached.Goal = cached.Goal + shift
            cached.TargetPosition = targetPosition
            return cached.Goal
        end
    end
    local targetVelocity = flat(targetRoot.AssemblyLinearVelocity)
    local moving = speed >= 2.0
    local baseDirection

    if moving and (targetVelocity.Magnitude > 0.5 or Follow.LastTargetDirection ~= nil) then
        -- Follow behind actual travel, not camera yaw. Smooth noisy velocity
        -- samples so a target weaving around props does not swing the follower.
        local travel = Follow.LastTargetDirection or targetVelocity.Unit
        local desired = -travel
        local previous = Follow.TravelDirection
        if previous and previous.Magnitude > 0.1 and previous:Dot(desired) > -0.35 then
            baseDirection = unitOr(previous:Lerp(desired, 0.22), desired)
        else
            baseDirection = desired
        end
        Follow.TravelDirection = baseDirection
    elseif Follow.Formation and Follow.Formation.Direction then
        -- An idle player turning their camera should not make the bot orbit them.
        baseDirection = Follow.Formation.Direction
        Follow.TravelDirection = baseDirection
    else
        baseDirection = unitOr(flat(myRoot.Position - targetPosition), -flat(targetRoot.CFrame.LookVector))
        Follow.TravelDirection = baseDirection
    end

    local distance = Settings.FollowDistance
    local angles = { 0, 32, -32, 58, -58, 90, -90, 125, -125 }
    local best, bestScore, bestDirection
    local feetY = myRoot.Position.Y - getRootHeight(getLocalHumanoid(), myRoot)

    for _, degrees in ipairs(angles) do
        local direction = unitOr(rotateFlat(baseDirection, math.rad(degrees)), baseDirection)
        local raw = targetPosition + direction * distance
        local floorPosition = groundAt(raw, 8, 24)
        local goal = floorPosition and Vector3.new(raw.X, floorPosition.Y + getRootHeight(getLocalHumanoid(), myRoot), raw.Z)
            or Vector3.new(raw.X, targetPosition.Y, raw.Z)
        local gap = flat(goal - myRoot.Position).Magnitude
        local blocked = not lineClear(myRoot.Position, goal, feetY)
        local verticalPenalty = math.abs(goal.Y - myRoot.Position.Y) * 1.35
        local continuity = 0
        if Follow.Formation and Follow.Formation.Goal then
            continuity = (goal - Follow.Formation.Goal).Magnitude * 0.55
        end
        local anglePenalty = math.abs(degrees) * (moving and 0.025 or 0.012)
        local score = gap + verticalPenalty + continuity + anglePenalty + (blocked and 12 or 0)
        if not bestScore or score < bestScore then
            best, bestScore, bestDirection = goal, score, direction
        end
    end

    if not best then
        bestDirection = unitOr(flat(myRoot.Position - targetPosition), baseDirection)
        best = targetPosition + bestDirection * distance
    end
    Follow.Formation = {
        Goal = best,
        Direction = bestDirection,
        TargetPosition = targetPosition,
        At = os.clock(),
    }
    return best
end

local function shouldFollowMove(myRoot, targetRoot, speed)
    local delta = targetRoot.Position - myRoot.Position
    local horizontal = flat(delta).Magnitude
    local vertical = math.abs(delta.Y)
    local moving = speed >= 2.0
    local startDistance = Settings.FollowDistance + (moving and 2.4 or 1.8)
    local stopDistance = math.max(Settings.FollowMinDistance - 1, Settings.FollowDistance - (moving and 1.6 or 1.1))
    if Follow.Moving then
        return horizontal > stopDistance or vertical > 4.2
    end
    return horizontal > startDistance or vertical > 4.2
end

local function stopFollow()
    Follow.Token = Follow.Token + 1
    Follow.Active = false
    Follow.Moving = false
    Follow.Target = nil
    Follow.Formation = nil
    Follow.TravelDirection = nil
    Follow.TargetStillSince = 0
    Follow.LastTargetPos = nil
    Follow.LastTargetSample = 0
    Follow.LastTargetSpeed = 0
    Follow.LastTargetDirection = nil
    releaseMotion("follow")
end

local function startFollow(player)
    if not player or player == LocalPlayer or player.Parent ~= Players then return false end
    stopFollow()
    Follow.Active = true
    Follow.Target = player
    Follow.Token = Follow.Token + 1
    local token = Follow.Token
    task.spawn(function()
        local workerOK, workerError = pcall(function()
        while not unloaded and Follow.Active and Follow.Token == token do
            if player.Parent ~= Players then break end
            local targetRoot = getRoot(player.Character)
            local myRoot = getLocalRoot()
            local humanoid = getLocalHumanoid()
            if not targetRoot or not myRoot or not humanoid or humanoid.Health <= 0
                or isCaptured(LocalPlayer) or isRagdoll(LocalPlayer) or not targetIsUsable(player) then
                releaseMotion("follow")
                Follow.Moving = false
                task.wait(0.25)
                continue
            end

            local speed = updateTargetMotion(targetRoot)
            if shouldFollowMove(myRoot, targetRoot, speed) then
                Follow.Moving = true
                local function getGoal()
                    local liveTarget = getRoot(player.Character)
                    local liveRoot = getLocalRoot()
                    if not liveTarget or not liveRoot then return nil end
                    local liveSpeed = updateTargetMotion(liveTarget)
                    return chooseFollowFormation(liveTarget, liveRoot, liveSpeed)
                end
                local function abort()
                    if not Follow.Active or Follow.Token ~= token or Follow.Target ~= player then return true end
                    if not targetIsUsable(player) then return true end
                    local liveTarget, liveRoot = getRoot(player.Character), getLocalRoot()
                    if not liveTarget or not liveRoot then return true end
                    local liveSpeed = Follow.LastTargetSpeed
                    return not shouldFollowMove(liveRoot, liveTarget, liveSpeed)
                end
                local result = navigate("follow", 20, getGoal, 2.1, abort, {
                    maxTime = 12,
                    verticalStop = 4.2,
                })
                if result == "arrived" then
                    Follow.Moving = false
                elseif result == "timeout" or result == "no-goal" then
                    task.wait(0.08)
                end
            else
                Follow.Moving = false
                releaseMotion("follow")
                task.wait(0.1)
            end
            Follow.LastTargetPos = targetRoot.Position
            Follow.LastTargetSample = os.clock()
            task.wait(0.03)
        end
        end)
        if not workerOK then
            warn("[TomBot Companion] follow error: " .. tostring(workerError))
        end
        if Follow.Token == token then
            stopFollow()
        end
    end)
    return true
end

--// AutoHide threat evaluation, adapted from V5's pursuit/contact checks.
local function beastIsPursuing(beastRoot, ourRoot, observedVelocity)
    local toUs = flat(ourRoot.Position - beastRoot.Position)
    if toUs.Magnitude < 0.1 then return true end
    local velocity = flat(beastRoot.AssemblyLinearVelocity)
    if velocity.Magnitude < 1.5 and observedVelocity then
        velocity = flat(observedVelocity)
    end
    local facing = flat(beastRoot.CFrame.LookVector)
    if velocity.Magnitude < 1.5 or facing.Magnitude < 0.1 then return false end
    return velocity.Unit:Dot(toUs.Unit) > 0.32 and facing.Unit:Dot(toUs.Unit) > 0.35
end

local function evaluateThreat()
    local now = os.clock()
    if now - AH.LastEval < 0.06 then return AH.Last end
    AH.LastEval = now
    local ourRoot = getLocalRoot()
    local best = { danger = false, dist = math.huge, pos = nil, vel = nil, look = nil, player = nil }
    local bestMetric = math.huge
    if not ourRoot then
        AH.Last = best
        return best
    end

    refreshRayFilter(true)
    for _, player in ipairs(Players:GetPlayers()) do
        if player ~= LocalPlayer and isBeast(player) then
            local beastRoot = getRoot(player.Character)
            local beastHumanoid = getHumanoid(player.Character)
            if beastRoot and beastHumanoid and beastHumanoid.Health > 0 then
                local distance = flat(beastRoot.Position - ourRoot.Position).Magnitude
                local verticalDistance = math.abs(beastRoot.Position.Y - ourRoot.Position.Y)
                local sameLevel = verticalDistance <= 7.5
                local motion = AH.BeastMotion[player]
                local position = beastRoot.Position
                if not motion or motion.Root ~= beastRoot then
                    motion = { Root = beastRoot, Anchor = position, MovedAt = now, Sample = position, SampleAt = now, Observed = Vector3.zero }
                    AH.BeastMotion[player] = motion
                else
                    if (position - motion.Anchor).Magnitude > 0.2 then
                        motion.Anchor = position
                        motion.MovedAt = now
                    end
                    local sampleDt = now - motion.SampleAt
                    if sampleDt >= 0.08 and sampleDt <= 0.8 then
                        local displacement = flat(position - motion.Sample)
                        if displacement.Magnitude > 0.05 and displacement.Magnitude / sampleDt < 80 then
                            motion.Observed = displacement / sampleDt
                        end
                        motion.Sample, motion.SampleAt = position, now
                    end
                end

                local origin = beastRoot.Position + Vector3.new(0, 1.5, 0)
                local destination = ourRoot.Position + Vector3.new(0, 1.1, 0)
                local visible = raycast(origin, destination - origin) == nil
                local pursues = beastIsPursuing(beastRoot, ourRoot, motion.Observed)
                local facing = flat(beastRoot.CFrame.LookVector)
                local toUs = flat(ourRoot.Position - beastRoot.Position)
                local facingUs = facing.Magnitude > 0.1 and toUs.Magnitude > 0.1
                    and facing.Unit:Dot(toUs.Unit) > 0.45
                local afk = now - motion.MovedAt >= 45
                local idleFacing = now - motion.MovedAt >= 20 and facingUs
                local contact = distance <= AH.ContactRange and sameLevel and facingUs

                local danger = sameLevel and not afk and not idleFacing and (
                    distance <= AH.NearRange
                    or distance <= AH.SeeRange and visible and pursues
                    or contact
                )
                local effectiveDistance = sameLevel and distance or math.huge
                local metric = effectiveDistance - (danger and 1000 or 0)
                if metric < bestMetric then
                    bestMetric = metric
                    best = {
                        danger = danger,
                        dist = effectiveDistance,
                        pos = beastRoot.Position,
                        vel = beastRoot.AssemblyLinearVelocity,
                        observedVelocity = motion.Observed,
                        look = beastRoot.CFrame.LookVector,
                        player = player,
                        visible = visible,
                        pursuing = pursues,
                        afk = afk,
                    }
                end
            end
        end
    end
    AH.Last = best
    return best
end

local function pointSegmentDistance2D(point, a, b)
    local segment = flat(b - a)
    local lengthSquared = segment:Dot(segment)
    if lengthSquared < 0.001 then return flat(point - a).Magnitude end
    local t = math.clamp(flat(point - a):Dot(segment) / lengthSquared, 0, 1)
    return flat(point - (a + segment * t)).Magnitude
end

local function chooseFleeGoal(root, humanoid, threat)
    local rp = root.Position
    local feetY = rp.Y - getRootHeight(humanoid, root)
    local beastPosition = threat.pos
    if not beastPosition then return nil end
    local velocity = flat(threat.vel or threat.observedVelocity or Vector3.zero)
    local predicted = beastPosition + velocity * 0.32
    local away = unitOr(flat(rp - predicted), -flat(root.CFrame.LookVector))
    local side = Vector3.new(-away.Z, 0, away.X)
    local bestGoal, bestScore, bestDirection

    for index = 0, 15 do
        local angle = index * math.pi / 8
        local direction = unitOr(away * math.cos(angle) + side * math.sin(angle), away)
        local free = 38
        local firstHit
        for _, height in ipairs({ 1.1, 2.7, 4.2 }) do
            local hit = raycast(Vector3.new(rp.X, feetY + height, rp.Z), direction * 38)
            if hit and hit.Normal.Y <= 0.6 and hit.Distance < free then
                free = hit.Distance
                firstHit = hit
            end
        end
        local length = math.max(0, free - 1.7)
        if length >= 7 then
            local raw = rp + direction * length
            local floorPosition = groundAt(raw, 8, 22)
            if floorPosition then
                local rise = floorPosition.Y - feetY
                if rise <= 4.5 and rise >= -9 then
                    local goal = Vector3.new(raw.X, floorPosition.Y + getRootHeight(humanoid, root), raw.Z)
                    local separation = flat(goal - predicted).Magnitude
                    local closest = pointSegmentDistance2D(predicted, rp, goal)
                    local awayDot = direction:Dot(away)
                    local turnPenalty = 0
                    if AH.LastDirection then
                        turnPenalty = (1 - math.clamp(AH.LastDirection:Dot(direction), -1, 1)) * 4
                    end
                    local frontPenalty = 0
                    local look = flat(threat.look or Vector3.zero)
                    local toGoal = flat(goal - beastPosition)
                    if look.Magnitude > 0.1 and toGoal.Magnitude > 0.1 then
                        local front = look.Unit:Dot(toGoal.Unit)
                        if front > 0.45 then frontPenalty = front * 7 end
                    end
                    local score = separation * 1.3 + length * 0.65 + awayDot * 8
                        + closest * 0.8 - turnPenalty - frontPenalty
                    if firstHit and obstacleCanBeJumped(root, humanoid, direction, firstHit) then
                        score = score + 4
                    end
                    if not bestScore or score > bestScore then
                        bestGoal, bestScore, bestDirection = goal, score, direction
                    end
                end
            end
        end
    end

    if bestDirection then AH.LastDirection = bestDirection end
    if bestGoal then return bestGoal end

    -- Last-resort safe vector; navigator will path around a wall if possible.
    return rp + away * 18
end

local function autoHideLoop(token)
    local safeSince = nil
    local cachedFleeGoal, cachedThreatPosition, cachedFleeAt = nil, nil, 0
    while not unloaded and AH.Active and AH.Token == token do
        local humanoid, root = getLocalHumanoid(), getLocalRoot()
        if not humanoid or not root or humanoid.Health <= 0 or isBeast(LocalPlayer)
            or isRagdoll(LocalPlayer) or isCaptured(LocalPlayer) or UserInputService:GetFocusedTextBox() then
            AH.Busy = false
            AH.State = "idle"
            releaseMotion("hide")
            task.wait(0.2)
            continue
        end

        if Ctl.On() then
            AH.Busy = false
            AH.State = "idle"
            releaseMotion("hide")
            task.wait(0.08)
            continue
        end

        local threat = evaluateThreat()
        local now = os.clock()
        local shouldFlee = threat.danger or (AH.Busy and not threat.afk and threat.dist < AH.LeaveRange)
        if shouldFlee then
            safeSince = nil
            AH.Busy = true
            AH.State = "flee"
            local goal = chooseFleeGoal(root, humanoid, threat)
            if goal then
                cachedFleeGoal = goal
                cachedThreatPosition = threat.pos
                cachedFleeAt = now
                local function getGoal()
                    local liveRoot = getLocalRoot()
                    local liveHumanoid = getLocalHumanoid()
                    local liveThreat = evaluateThreat()
                    if not liveRoot or not liveHumanoid or not liveThreat.pos then return nil end
                    local threatShifted = not cachedThreatPosition
                        or (liveThreat.pos - cachedThreatPosition).Magnitude >= 6
                    if not cachedFleeGoal or threatShifted or os.clock() - cachedFleeAt >= 0.75 then
                        cachedFleeGoal = chooseFleeGoal(liveRoot, liveHumanoid, liveThreat)
                        cachedThreatPosition = liveThreat.pos
                        cachedFleeAt = os.clock()
                    end
                    return cachedFleeGoal
                end
                local function abort()
                    if not AH.Active or AH.Token ~= token or Ctl.On() or isRagdoll(LocalPlayer)
                        or isCaptured(LocalPlayer) or isBeast(LocalPlayer) then
                        return true
                    end
                    local live = evaluateThreat()
                    if not live.pos then return true end
                    return not live.danger and (live.afk or live.dist >= AH.LeaveRange)
                end
                navigate("hide", 80, getGoal, 3.2, abort, { maxTime = 2.1, verticalStop = 5 })
            else
                task.wait(0.1)
            end
        else
            if threat.afk or threat.dist >= AH.LeaveRange then
                safeSince = safeSince or now
            else
                safeSince = nil
            end
            if safeSince and now - safeSince >= AH.SafeTime then
                AH.Busy = false
                AH.State = "idle"
                AH.LastDirection = nil
                releaseMotion("hide")
            end
            task.wait(0.08)
        end
    end

    if AH.Token == token then
        AH.Busy = false
        AH.State = "idle"
        releaseMotion("hide")
    end
end

local function toggleAutoHide()
    AH.Active = not AH.Active
    AH.Token = AH.Token + 1
    if AH.Active then
        AH.Busy = false
        AH.State = "idle"
        local token = AH.Token
        task.spawn(function()
            local ok, err = pcall(autoHideLoop, token)
            if not ok then
                warn("[TomBot Companion] AutoHide error: " .. tostring(err))
                if AH.Token == token then
                    AH.Busy = false
                    AH.State = "idle"
                    releaseMotion("hide")
                end
            end
        end)
    else
        AH.Busy = false
        AH.State = "idle"
        releaseMotion("hide")
    end
end

--// AutoHelp: find occupied freeze pods, route to a real interaction side,
--// then keep the interaction held until the captive is released.
local function resolvePlayerFromOccupant(occupant)
    if not occupant then return nil end
    local model
    if occupant:IsA("Model") then
        model = occupant
    else
        model = occupant:FindFirstAncestorOfClass("Model")
    end
    local player = model and Players:GetPlayerFromCharacter(model)
    if player then return player end
    for _, candidate in ipairs(Players:GetPlayers()) do
        local character = candidate.Character
        if character and (occupant == character or occupant:IsDescendantOf(character)) then
            return candidate
        end
    end
    return nil
end

local function getPodInfo(trigger, map)
    if not trigger or not trigger.Parent or not trigger:IsA("BasePart") then return nil end
    if map and not trigger:IsDescendantOf(map) then return nil end
    local pod = trigger:FindFirstAncestor("FreezePod")
    if not pod then return nil end
    local event = trigger:FindFirstChild("Event")
    local torso = trigger:FindFirstChild("CapturedTorso")
    local occupant = torso and torso:IsA("ObjectValue") and torso.Value or nil
    if not event or not occupant or not occupant.Parent then return nil end
    local owner = resolvePlayerFromOccupant(occupant)
    if not owner or owner == LocalPlayer or owner.Parent ~= Players or isBeast(owner) then return nil end
    return { Trigger = trigger, Event = event, Occupant = occupant, Owner = owner, Pod = pod }
end

local function rebuildPodTriggerCache(map)
    table.clear(AR.PodTriggers)
    if not map then return end
    local ok, descendants = pcall(function() return map:GetDescendants() end)
    if not ok then return end
    for _, object in ipairs(descendants) do
        if object.Name == "PodTrigger" and object:IsA("BasePart") then
            AR.PodTriggers[#AR.PodTriggers + 1] = object
        end
    end
end

track(Workspace.DescendantAdded:Connect(function(object)
    if object.Name == "PodTrigger" and object:IsA("BasePart") then
        local map = AR.PodMap
        if map and object:IsDescendantOf(map) and not table.find(AR.PodTriggers, object) then
            AR.PodTriggers[#AR.PodTriggers + 1] = object
            AR.PodCacheAt = 0
        end
    end
end))

track(Workspace.DescendantRemoving:Connect(function(object)
    if object.Name == "PodTrigger" then
        for index = #AR.PodTriggers, 1, -1 do
            if AR.PodTriggers[index] == object then
                table.remove(AR.PodTriggers, index)
                AR.PodCacheAt = 0
                break
            end
        end
    end
end))

local function scanPods()
    local now = os.clock()
    local map = getLiveMap()
    if AR.PodMap ~= map then
        AR.PodMap = map
        AR.PodCache = {}
        AR.PodCacheAt = 0
        AR.Pick = nil
        table.clear(AR.Skip)
        rebuildPodTriggerCache(map)
    end
    if not map then
        AR.PodCache = {}
        return AR.PodCache
    end
    if now - AR.PodCacheAt < Settings.PodScanInterval then
        return AR.PodCache
    end
    AR.PodCacheAt = now
    local result = {}
    for _, trigger in ipairs(AR.PodTriggers) do
        if trigger.Parent and trigger:IsDescendantOf(map) then
            local info = getPodInfo(trigger, map)
            if info then
                local skip = AR.Skip[trigger]
                if not (skip and skip.Occupant == info.Occupant and skip.Until > now) then
                    result[#result + 1] = info
                end
            end
        end
    end
    AR.PodCache = result
    return result
end

local function autoHelpLowHealth()
    local others = 0
    for _, player in ipairs(Players:GetPlayers()) do
        if player ~= LocalPlayer and player:FindFirstChild("TempPlayerStatsModule")
            and not isBeast(player) and statValue(player, "Escaped", false) ~= true then
            local hp = statValue(player, "Health", 1)
            local characterHumanoid = getHumanoid(player.Character)
            if type(hp) == "number" and hp > 0 and characterHumanoid and characterHumanoid.Health > 0 then
                others = others + 1
            end
        end
    end
    -- Like V5: when only one other survivor remains, still attempt the rescue.
    if others == 1 then return false end

    local humanoid = getLocalHumanoid()
    if humanoid and humanoid.MaxHealth > 0 and humanoid.Health < humanoid.MaxHealth * 0.1 then
        return true
    end
    local health = statValue(LocalPlayer, "Health", nil)
    if type(health) == "number" and health > 0 then
        AR.HpMax = math.max(AR.HpMax or 0, health)
        return AR.HpMax > 0 and health < AR.HpMax * 0.1
    end
    return false
end

local function activeSurvivorForHelp()
    if not getLiveMap() or isBeast(LocalPlayer) or isCaptured(LocalPlayer) or isRagdoll(LocalPlayer)
        or statValue(LocalPlayer, "Escaped", false) == true then
        return false
    end
    local stats = LocalPlayer:FindFirstChild("TempPlayerStatsModule")
    local humanoid, root = getLocalHumanoid(), getLocalRoot()
    local health = statValue(LocalPlayer, "Health", 1)
    return stats ~= nil and humanoid ~= nil and root ~= nil
        and humanoid.Health > 0 and type(health) == "number" and health > 0
end

local function findBeastRoot()
    for _, player in ipairs(Players:GetPlayers()) do
        if player ~= LocalPlayer and isBeast(player) then
            local root = getRoot(player.Character)
            if root then return root end
        end
    end
    return nil
end

local function choosePod()
    local root = getLocalRoot()
    if not root then return nil end
    local pods = scanPods()
    if #pods == 0 then
        AR.Pick = nil
        return nil
    end
    local beastRoot = findBeastRoot()
    local best, bestScore
    for _, info in ipairs(pods) do
        local skipped = AR.Skip[info.Trigger]
        local skipActive = skipped and skipped.Occupant == info.Occupant and skipped.Until > os.clock()
        local distance = (info.Trigger.Position - root.Position).Magnitude
        local campPenalty = 0
        if beastRoot then
            local beastDelta = beastRoot.Position - info.Trigger.Position
            local beastDistance = flat(beastDelta).Magnitude
            if beastDistance < 16 and math.abs(beastDelta.Y) < 7 then
                campPenalty = math.huge
            elseif beastDistance < 24 then
                campPenalty = (24 - beastDistance) * 2
            end
        end
        local verticalPenalty = math.abs(info.Trigger.Position.Y - root.Position.Y) * 0.35
        local score = distance + campPenalty + verticalPenalty
        if not skipActive and score < math.huge and (not bestScore or score < bestScore) then
            best, bestScore = info, score
        end
    end
    AR.Pick = best
    return best
end

local function podStillOccupied(info)
    if not info or not info.Trigger or not info.Trigger.Parent then return false end
    local torso = info.Trigger:FindFirstChild("CapturedTorso")
    return torso and torso:IsA("ObjectValue") and torso.Value == info.Occupant
end

local function choosePodApproach(info)
    local root, humanoid = getLocalRoot(), getLocalHumanoid()
    if not root or not humanoid or not podStillOccupied(info) then return nil end
    local trigger = info.Trigger
    local half = trigger.Size * 0.5
    local candidates = {}
    local margin = 3.8
    local localPoints = {
        Vector3.new(half.X + margin, 0, 0),
        Vector3.new(-half.X - margin, 0, 0),
        Vector3.new(0, 0, half.Z + margin),
        Vector3.new(0, 0, -half.Z - margin),
        Vector3.new(half.X + margin, 0, half.Z + margin),
        Vector3.new(-half.X - margin, 0, half.Z + margin),
        Vector3.new(half.X + margin, 0, -half.Z - margin),
        Vector3.new(-half.X - margin, 0, -half.Z - margin),
    }
    local beastRoot = findBeastRoot()
    for _, offset in ipairs(localPoints) do
        local world = trigger.CFrame:PointToWorldSpace(offset)
        local floorPosition = groundAt(world, 8, 24)
        if floorPosition then
            local goal = Vector3.new(world.X, floorPosition.Y + getRootHeight(humanoid, root), world.Z)
            local distance = (goal - root.Position).Magnitude
            local blocked = not lineClear(root.Position, goal, root.Position.Y - getRootHeight(humanoid, root))
            local beastPenalty = 0
            if beastRoot then
                local beastDistance = flat(goal - beastRoot.Position).Magnitude
                if beastDistance < 20 then beastPenalty = (20 - beastDistance) * 5 end
            end
            local score = distance + math.abs(goal.Y - root.Position.Y) * 0.4
                + (blocked and 6 or 0) + beastPenalty
            candidates[#candidates + 1] = { Goal = goal, Score = score }
        end
    end
    table.sort(candidates, function(a, b) return a.Score < b.Score end)
    return candidates[1] and candidates[1].Goal or nil
end

local function pressE()
    if AR.KeyDown then return true end
    local physicalHeld = false
    pcall(function() physicalHeld = UserInputService:IsKeyDown(Enum.KeyCode.E) end)
    if physicalHeld or Ctl.Down[Enum.KeyCode.E] then return false end
    Ctl.SyntheticEUntil = os.clock() + 0.45
    local ok = false
    if type(keypress) == "function" and type(keyrelease) == "function" then
        local success, result = pcall(keypress, 0x45)
        ok = success and result ~= false
        if ok then AR.KeyBackend = "keys" end
    end
    if not ok and VirtualInputManager then
        local success, result = pcall(function()
            return VirtualInputManager:SendKeyEvent(true, Enum.KeyCode.E, false, game)
        end)
        ok = success and result ~= false
        if ok then AR.KeyBackend = "vim" end
    end
    AR.KeyDown = ok
    return ok
end

local function releaseE()
    local wasDown, backend = AR.KeyDown, AR.KeyBackend
    AR.KeyDown, AR.KeyBackend = false, nil
    if wasDown and not Ctl.Down[Enum.KeyCode.E] then
        Ctl.SyntheticEUntil = os.clock() + 0.35
        if backend == "keys" and type(keyrelease) == "function" then
            pcall(keyrelease, 0x45)
        elseif backend == "vim" and VirtualInputManager then
            pcall(function()
                VirtualInputManager:SendKeyEvent(false, Enum.KeyCode.E, false, game)
            end)
        end
    end
end

local function holdPod(info)
    if not podStillOccupied(info) then return false end
    local now = os.clock()
    if RemoteEvent and (AR.HeldEvent ~= info.Event or now - AR.HoldAt >= 0.18) then
        local ok = pcall(function()
            RemoteEvent:FireServer("Input", "Trigger", true, info.Event)
            RemoteEvent:FireServer("Input", "Action", true)
        end)
        if ok then
            AR.HeldEvent = info.Event
            AR.HoldAt = now
        end
    end
    pressE()
    return true
end

local function releasePod()
    releaseE()
    local event = AR.HeldEvent
    AR.HeldEvent = nil
    AR.HoldAt = 0
    if event and RemoteEvent then
        pcall(function()
            RemoteEvent:FireServer("Input", "Trigger", false, event)
            RemoteEvent:FireServer("Input", "Action", false)
        end)
    end
end

local function threatPreemptsRescue(info)
    if not AH.Active then
        AR.PreemptUntil = 0
        return false
    end
    local now = os.clock()
    local threat = evaluateThreat()
    local root = getLocalRoot()
    local rawThreat = false
    if threat.danger and threat.pos and root and math.abs(threat.pos.Y - root.Position.Y) <= 8 then
        local toBeast = flat(threat.pos - root.Position)
        local distance = toBeast.Magnitude
        local look = flat(threat.look or Vector3.zero)
        local toMe = -toBeast
        local facing = look.Magnitude > 0.1 and toMe.Magnitude > 0.1 and look.Unit:Dot(toMe.Unit) > 0.65
        rawThreat = distance <= 7 or distance <= 14 and facing
        if not rawThreat and info and info.Trigger and info.Trigger.Parent then
            local toPod = flat(info.Trigger.Position - root.Position)
            rawThreat = math.abs(threat.pos.Y - info.Trigger.Position.Y) <= 8
                and distance <= 30 and distance < toPod.Magnitude + 2
                and toBeast.Magnitude > 0.5 and toPod.Magnitude > 0.5
                and toBeast.Unit:Dot(toPod.Unit) > 0.55
        end
    end
    if rawThreat then
        AR.PreemptUntil = now + 1.4
        return true
    end
    return now < (AR.PreemptUntil or 0)
end

local function autoHelpLoop(token)
    while not unloaded and AR.Active and AR.Token == token do
        local humanoid, root = getLocalHumanoid(), getLocalRoot()
        if not humanoid or not root or humanoid.Health <= 0 or not activeSurvivorForHelp()
            or autoHelpLowHealth() then
            AR.Busy = false
            releasePod()
            releaseMotion("help")
            task.wait(0.2)
            continue
        end
        if Ctl.On() then
            AR.Busy = false
            releasePod()
            releaseMotion("help")
            task.wait(0.08)
            continue
        end

        local info = choosePod()
        if not info then
            AR.Busy = false
            releasePod()
            releaseMotion("help")
            task.wait(0.25)
            continue
        end
        if threatPreemptsRescue(info) then
            AR.Busy = false
            releasePod()
            releaseMotion("help")
            task.wait(0.12)
            continue
        end

        AR.Busy = true
        local goal = choosePodApproach(info)
        if not goal then
            AR.Busy = false
            AR.Skip[info.Trigger] = { Occupant = info.Occupant, Until = os.clock() + 2 }
            task.wait(0.15)
            continue
        end

        local function getGoal()
            if not podStillOccupied(info) then return nil end
            return goal
        end
        local function abort()
            return not AR.Active or AR.Token ~= token or not podStillOccupied(info)
                or Ctl.On() or autoHelpLowHealth() or not activeSurvivorForHelp()
                or threatPreemptsRescue(info) or isRagdoll(LocalPlayer)
        end
        local navResult = navigate("help", 60, getGoal, 1.2, abort, {
            maxTime = 18,
            verticalStop = 5,
        })

        if navResult == "arrived" and podStillOccupied(info) and not threatPreemptsRescue(info) then
            local started = os.clock()
            local confirmed = false
            while not unloaded and AR.Active and AR.Token == token and podStillOccupied(info)
                and os.clock() - started < 13 and not Ctl.On() and not autoHelpLowHealth()
                and activeSurvivorForHelp() and not threatPreemptsRescue(info) do
                local liveRoot = getLocalRoot()
                if not liveRoot or (liveRoot.Position - info.Trigger.Position).Magnitude > 7.5 then
                    break
                end
                holdPod(info)
                task.wait(0.07)
            end
            confirmed = not podStillOccupied(info)
            releasePod()
            releaseMotion("help")
            if not confirmed and podStillOccupied(info) then
                AR.Skip[info.Trigger] = { Occupant = info.Occupant, Until = os.clock() + 2.5 }
            end
        else
            releasePod()
            releaseMotion("help")
            if (navResult == "timeout" or navResult == "error") and podStillOccupied(info) then
                AR.Skip[info.Trigger] = { Occupant = info.Occupant, Until = os.clock() + 2 }
            end
        end
        AR.Busy = false
        task.wait(0.08)
    end

    if AR.Token == token then
        AR.Busy = false
        releasePod()
        releaseMotion("help")
    end
end

local function toggleAutoHelp()
    AR.Active = not AR.Active
    AR.Token = AR.Token + 1
    if AR.Active then
        AR.Busy = false
        AR.HpMax = 0
        AR.PreemptUntil = 0
        local token = AR.Token
        task.spawn(function()
            local ok, err = pcall(autoHelpLoop, token)
            if not ok then
                warn("[TomBot Companion] AutoHelp error: " .. tostring(err))
                if AR.Token == token then
                    AR.Busy = false
                    releasePod()
                    releaseMotion("help")
                end
            end
        end)
    else
        AR.Busy = false
        AR.PreemptUntil = 0
        releasePod()
        releaseMotion("help")
    end
end

--// ESP Player
local ESP_TAG = "NovaESP"
local BILLBOARD_TAG = "NovaESP_BB"
local COLOR_ALIVE = Color3.fromRGB(0, 255, 100)
local COLOR_BEAST = Color3.fromRGB(255, 0, 0)
local COLOR_CAPTURED = Color3.fromRGB(0, 191, 255)
local COLOR_RAGDOLL = Color3.fromRGB(255, 105, 180)

local function attachPlayerESP(character, head, color, label)
    local highlight = character:FindFirstChild(ESP_TAG)
    if highlight and not highlight:IsA("Highlight") then
        safeDestroy(highlight)
        highlight = nil
    end
    if not highlight then
        highlight = Instance.new("Highlight")
        highlight.Name = ESP_TAG
        highlight.DepthMode = Enum.HighlightDepthMode.AlwaysOnTop
        highlight.FillTransparency = 0.5
        highlight.OutlineTransparency = 0
        highlight.Parent = character
    end
    highlight.FillColor = color
    highlight.OutlineColor = color
    highlight.Enabled = true

    local billboard = head:FindFirstChild(BILLBOARD_TAG)
    if billboard and not billboard:IsA("BillboardGui") then
        safeDestroy(billboard)
        billboard = nil
    end
    if not billboard then
        billboard = Instance.new("BillboardGui")
        billboard.Name = BILLBOARD_TAG
        billboard.Size = UDim2.fromOffset(44, 17)
        billboard.StudsOffset = Vector3.new(0, 2.6, 0)
        billboard.AlwaysOnTop = true
        billboard.Adornee = head
        local text = Instance.new("TextLabel")
        text.Name = "Text"
        text.Size = UDim2.fromScale(1, 1)
        text.BackgroundTransparency = 1
        text.TextColor3 = Color3.fromRGB(255, 215, 0)
        text.TextStrokeTransparency = 0.4
        text.Font = Enum.Font.GothamBold
        text.TextSize = 10
        text.Parent = billboard
        billboard.Parent = head
    end
    local text = billboard:FindFirstChild("Text")
    if text then text.Text = label end
    billboard.Enabled = true
end

local function removePlayerESP(character)
    if not character then return end
    safeDestroy(character:FindFirstChild(ESP_TAG))
    local head = character:FindFirstChild("Head")
    if head then safeDestroy(head:FindFirstChild(BILLBOARD_TAG)) end
end

local function clearPlayerESP()
    for _, player in ipairs(Players:GetPlayers()) do
        removePlayerESP(player.Character)
    end
end

local espPlayerHooks = {}
local function hookESPPlayer(player)
    if player == LocalPlayer or espPlayerHooks[player] then return end
    espPlayerHooks[player] = player.CharacterRemoving:Connect(function(character)
        removePlayerESP(character)
    end)
end
for _, player in ipairs(Players:GetPlayers()) do hookESPPlayer(player) end
track(Players.PlayerAdded:Connect(hookESPPlayer))
track(Players.PlayerRemoving:Connect(function(player)
    removePlayerESP(player.Character)
    safeDisconnect(espPlayerHooks[player])
    espPlayerHooks[player] = nil
    ESP.Indices[player] = nil
end))

local function updatePlayerESP()
    local players = Players:GetPlayers()
    local index = 0
    for _, player in ipairs(players) do
        if player ~= LocalPlayer then
            index = index + 1
            ESP.Indices[player] = index
            local character = player.Character
            local head = character and character:FindFirstChild("Head")
            if character and head and inWorkspace(character) then
                local beast = isBeast(player)
                local health = statValue(player, "Health", 1)
                local escaped = statValue(player, "Escaped", false) == true
                local captured = isCaptured(player)
                local ragdoll = isRagdoll(player)
                local alive = beast or ((type(health) ~= "number" or health > 0) and not escaped)
                if alive then
                    local color = COLOR_ALIVE
                    if beast then
                        color = COLOR_BEAST
                    elseif captured then
                        color = COLOR_CAPTURED
                    elseif ragdoll then
                        color = COLOR_RAGDOLL
                    end
                    attachPlayerESP(character, head, color, tostring(index))
                else
                    removePlayerESP(character)
                end
            else
                removePlayerESP(character)
            end
        end
    end
end

local function toggleESP()
    ESP.Active = not ESP.Active
    if ESP.Active then
        updatePlayerESP()
    else
        clearPlayerESP()
    end
end

--// UI
local function new(className, parent, properties)
    local object = Instance.new(className)
    for property, value in pairs(properties or {}) do
        object[property] = value
    end
    object.Parent = parent
    return object
end

local ScreenGui = new("ScreenGui", nil, {
    Name = "TOMBOT_COMPANION_UI",
    ResetOnSpawn = false,
    ZIndexBehavior = Enum.ZIndexBehavior.Sibling,
})
pcall(function() if syn and syn.protect_gui then syn.protect_gui(ScreenGui) end end)
pcall(function() ScreenGui.Parent = CoreGui end)
if not ScreenGui.Parent then pcall(function() ScreenGui.Parent = game:GetService("CoreGui") end) end
if not ScreenGui.Parent then ScreenGui.Parent = LocalPlayer:WaitForChild("PlayerGui", 10) end
pcall(function() ScreenGui.DisplayOrder = 999 end)

local MainFrame = new("Frame", ScreenGui, {
    Name = "Main",
    Size = UDim2.fromOffset(210, 250),
    Position = UDim2.new(0, 14, 0.38, 0),
    BackgroundColor3 = Theme.Background,
    BackgroundTransparency = 0.06,
    BorderSizePixel = 0,
    Active = true,
    ClipsDescendants = true,
})
new("UICorner", MainFrame, { CornerRadius = UDim.new(0, 8) })
new("UIStroke", MainFrame, { Color = Color3.fromRGB(64, 70, 90), Transparency = 0.3, Thickness = 1 })

local Topbar = new("Frame", MainFrame, {
    Size = UDim2.new(1, 0, 0, 31),
    BackgroundColor3 = Theme.Panel,
    BorderSizePixel = 0,
})
new("UICorner", Topbar, { CornerRadius = UDim.new(0, 8) })
new("TextLabel", Topbar, {
    Size = UDim2.new(1, -62, 1, 0),
    Position = UDim2.fromOffset(10, 0),
    BackgroundTransparency = 1,
    Text = "TOMBOT  /  COMPANION",
    TextColor3 = Theme.Accent,
    Font = Enum.Font.GothamBold,
    TextSize = 10,
    TextXAlignment = Enum.TextXAlignment.Left,
})

local CloseButton = new("TextButton", Topbar, {
    Size = UDim2.fromOffset(23, 22),
    Position = UDim2.new(1, -28, 0, 4),
    BackgroundColor3 = Color3.fromRGB(120, 47, 55),
    Text = "×",
    TextColor3 = Theme.Text,
    Font = Enum.Font.GothamBold,
    TextSize = 16,
    BorderSizePixel = 0,
})
new("UICorner", CloseButton, { CornerRadius = UDim.new(0, 5) })

local Content = new("Frame", MainFrame, {
    Position = UDim2.fromOffset(7, 37),
    Size = UDim2.new(1, -14, 1, -44),
    BackgroundTransparency = 1,
})
new("UIListLayout", Content, {
    Padding = UDim.new(0, 5),
    SortOrder = Enum.SortOrder.LayoutOrder,
})

local function makeButton(text, order)
    local button = new("TextButton", Content, {
        Size = UDim2.new(1, 0, 0, 28),
        BackgroundColor3 = Theme.Panel,
        Text = text,
        TextColor3 = Theme.Text,
        Font = Enum.Font.GothamMedium,
        TextSize = 11,
        BorderSizePixel = 0,
        AutoButtonColor = true,
        LayoutOrder = order,
    })
    new("UICorner", button, { CornerRadius = UDim.new(0, 5) })
    return button
end

local FollowButton = makeButton("AutoFollow [0]  /  choose player", 1)
local EspButton = makeButton("Player ESP [F]  OFF", 2)
local HideButton = makeButton("AutoHide [9]  OFF", 3)
local HelpButton = makeButton("AutoHelp [8]  OFF", 4)

local DistanceRow = new("Frame", Content, {
    Size = UDim2.new(1, 0, 0, 29),
    BackgroundTransparency = 1,
    LayoutOrder = 5,
})
new("TextLabel", DistanceRow, {
    Size = UDim2.new(0.56, 0, 1, 0),
    BackgroundTransparency = 1,
    Text = "Follow distance",
    TextColor3 = Theme.Muted,
    Font = Enum.Font.GothamMedium,
    TextSize = 10,
    TextXAlignment = Enum.TextXAlignment.Left,
})
local DistanceBox = new("TextBox", DistanceRow, {
    Size = UDim2.new(0.42, 0, 1, 0),
    Position = UDim2.new(0.58, 0, 0, 0),
    BackgroundColor3 = Theme.Panel,
    Text = tostring(Settings.FollowDistance),
    PlaceholderText = "6 - 30",
    TextColor3 = Theme.Text,
    Font = Enum.Font.GothamBold,
    TextSize = 11,
    ClearTextOnFocus = false,
    BorderSizePixel = 0,
})
new("UICorner", DistanceBox, { CornerRadius = UDim.new(0, 5) })

local StatusLabel = new("TextLabel", Content, {
    Size = UDim2.new(1, 0, 0, 24),
    BackgroundTransparency = 1,
    Text = "Ready",
    TextColor3 = Theme.Muted,
    Font = Enum.Font.Gotham,
    TextSize = 9,
    TextWrapped = true,
    TextXAlignment = Enum.TextXAlignment.Left,
    LayoutOrder = 6,
})

local Picker = new("Frame", ScreenGui, {
    Name = "PlayerPicker",
    Size = UDim2.fromOffset(170, 220),
    Position = UDim2.new(0, 230, 0.38, 0),
    BackgroundColor3 = Theme.Background,
    BorderSizePixel = 0,
    Visible = false,
})
new("UICorner", Picker, { CornerRadius = UDim.new(0, 7) })
new("UIStroke", Picker, { Color = Color3.fromRGB(64, 70, 90), Transparency = 0.3 })
new("TextLabel", Picker, {
    Size = UDim2.new(1, -12, 0, 25),
    Position = UDim2.fromOffset(7, 3),
    BackgroundTransparency = 1,
    Text = "SELECT PLAYER",
    TextColor3 = Theme.Accent,
    Font = Enum.Font.GothamBold,
    TextSize = 10,
    TextXAlignment = Enum.TextXAlignment.Left,
})
local PlayerList = new("ScrollingFrame", Picker, {
    Position = UDim2.fromOffset(6, 31),
    Size = UDim2.new(1, -12, 1, -37),
    BackgroundTransparency = 1,
    BorderSizePixel = 0,
    ScrollBarThickness = 3,
    AutomaticCanvasSize = Enum.AutomaticSize.Y,
    CanvasSize = UDim2.new(),
})
new("UIListLayout", PlayerList, { Padding = UDim.new(0, 3), SortOrder = Enum.SortOrder.LayoutOrder })
local playerRows = {}

local function updateButtons()
    FollowButton.Text = Follow.Active and ("Following: " .. (Follow.Target and Follow.Target.Name or "?"))
        or "AutoFollow [0]  /  choose player"
    FollowButton.TextColor3 = Follow.Active and Theme.Green or Theme.Text
    EspButton.Text = ESP.Active and "Player ESP [F]  ON" or "Player ESP [F]  OFF"
    EspButton.TextColor3 = ESP.Active and Theme.Green or Theme.Text
    HideButton.Text = AH.Active and (AH.Busy and "AutoHide [9]  FLEE" or "AutoHide [9]  ON") or "AutoHide [9]  OFF"
    HideButton.TextColor3 = AH.Active and (AH.Busy and Theme.Red or Theme.Green) or Theme.Text
    HelpButton.Text = AR.Active and (AR.Busy and "AutoHelp [8]  RESCUING" or "AutoHelp [8]  ON") or "AutoHelp [8]  OFF"
    HelpButton.TextColor3 = AR.Active and (AR.Busy and Theme.Yellow or Theme.Green) or Theme.Text
    if AH.Busy then
        StatusLabel.Text = "AutoHide: avoiding the Beast"
        StatusLabel.TextColor3 = Theme.Red
    elseif AR.Busy then
        StatusLabel.Text = "AutoHelp: moving to a teammate"
        StatusLabel.TextColor3 = Theme.Yellow
    elseif Follow.Active then
        StatusLabel.Text = "Following " .. (Follow.Target and Follow.Target.Name or "player")
        StatusLabel.TextColor3 = Theme.Green
    else
        StatusLabel.Text = "Ready  |  0 follow  •  F ESP  •  9 hide  •  8 help  •  RightShift UI"
        StatusLabel.TextColor3 = Theme.Muted
    end
end

local function refreshPlayerPicker()
    local available = {}
    for _, player in ipairs(Players:GetPlayers()) do
        if player ~= LocalPlayer then available[#available + 1] = player end
    end
    for player, row in pairs(playerRows) do
        if not table.find(available, player) then
            safeDestroy(row)
            playerRows[player] = nil
        end
    end
    for index, player in ipairs(available) do
        local row = playerRows[player]
        if not row then
            local targetPlayer = player
            row = new("TextButton", PlayerList, {
                Size = UDim2.new(1, -3, 0, 24),
                BackgroundColor3 = Theme.Panel,
                Text = player.Name,
                TextColor3 = Theme.Text,
                Font = Enum.Font.GothamMedium,
                TextSize = 10,
                BorderSizePixel = 0,
                LayoutOrder = index,
            })
            new("UICorner", row, { CornerRadius = UDim.new(0, 4) })
            playerRows[player] = row
            row.MouseButton1Click:Connect(function()
                if startFollow(targetPlayer) then
                    Picker.Visible = false
                    updateButtons()
                end
            end)
        end
        row.LayoutOrder = index
        row.Text = player.DisplayName ~= player.Name and (player.DisplayName .. "  (" .. player.Name .. ")") or player.Name
        row.TextColor3 = Follow.Target == player and Theme.Green or Theme.Text
    end
end

local function openPicker()
    refreshPlayerPicker()
    Picker.Visible = not Picker.Visible
end

local function commitDistance()
    local value = tonumber(DistanceBox.Text)
    if not value then
        DistanceBox.Text = tostring(Settings.FollowDistance)
        return
    end
    Settings.FollowDistance = math.clamp(math.floor(value + 0.5), Settings.FollowMinDistance, Settings.FollowMaxDistance)
    DistanceBox.Text = tostring(Settings.FollowDistance)
    Follow.Formation = nil
end

DistanceBox.FocusLost:Connect(commitDistance)

FollowButton.MouseButton1Click:Connect(function()
    if Follow.Active then
        stopFollow()
        Picker.Visible = false
    else
        openPicker()
    end
    updateButtons()
end)
EspButton.MouseButton1Click:Connect(toggleESP)
HideButton.MouseButton1Click:Connect(toggleAutoHide)
HelpButton.MouseButton1Click:Connect(toggleAutoHelp)

-- Drag the main window.
local dragging, dragStart, startPosition
Topbar.InputBegan:Connect(function(input)
    if input.UserInputType == Enum.UserInputType.MouseButton1 or input.UserInputType == Enum.UserInputType.Touch then
        dragging = true
        dragStart = input.Position
        startPosition = MainFrame.Position
        input.Changed:Connect(function()
            if input.UserInputState == Enum.UserInputState.End then dragging = false end
        end)
    end
end)
track(UserInputService.InputChanged:Connect(function(input)
    if dragging and (input.UserInputType == Enum.UserInputType.MouseMovement or input.UserInputType == Enum.UserInputType.Touch) then
        local delta = input.Position - dragStart
        MainFrame.Position = UDim2.new(
            startPosition.X.Scale,
            startPosition.X.Offset + delta.X,
            startPosition.Y.Scale,
            startPosition.Y.Offset + delta.Y
        )
    end
end))

CloseButton.MouseButton1Click:Connect(function()
    ScreenGui.Enabled = false
end)

--// Hotkeys: 0 follow picker / stop, F ESP, 9 AutoHide, 8 AutoHelp, RightShift UI.
track(UserInputService.InputBegan:Connect(function(input, processed)
    if processed or UserInputService:GetFocusedTextBox() then return end
    if input.UserInputType ~= Enum.UserInputType.Keyboard then return end
    local key = input.KeyCode
    if key == Enum.KeyCode.Zero or key == Enum.KeyCode.KeypadZero then
        if Follow.Active then stopFollow() else openPicker() end
    elseif key == Enum.KeyCode.F then
        toggleESP()
    elseif key == Enum.KeyCode.Nine or key == Enum.KeyCode.KeypadNine then
        toggleAutoHide()
    elseif key == Enum.KeyCode.Eight or key == Enum.KeyCode.KeypadEight then
        toggleAutoHelp()
    elseif key == Enum.KeyCode.RightShift then
        ScreenGui.Enabled = not ScreenGui.Enabled
    end
    updateButtons()
end))

--// Periodic UI / ESP refresh.
local uiRefreshAt = 0
track(RunService.Heartbeat:Connect(function(dt)
    if unloaded then return end
    if ESP.Active and os.clock() - ESP.LastUpdate >= Settings.ESPInterval then
        ESP.LastUpdate = os.clock()
        updatePlayerESP()
    end
    if os.clock() >= uiRefreshAt then
        uiRefreshAt = os.clock() + 0.2
        updateButtons()
        if Picker.Visible then refreshPlayerPicker() end
        if Follow.Active and Follow.Target and Follow.Target.Parent ~= Players then
            stopFollow()
        end
    end
end))

--// Clean up when character disappears; active routines resume after respawn.
track(LocalPlayer.CharacterRemoving:Connect(function()
    releaseMotion()
    releasePod()
end))

local function unload()
    if unloaded then return end
    unloaded = true
    Follow.Active = false
    Follow.Token = Follow.Token + 1
    AH.Active = false
    AH.Token = AH.Token + 1
    AR.Active = false
    AR.Token = AR.Token + 1
    releasePod()
    releaseMotion()
    clearPlayerESP()
    pcall(function() RunService:UnbindFromRenderStep("TomBotMoveApply") end)
    for _, connection in ipairs(connections) do safeDisconnect(connection) end
    safeDestroy(ScreenGui)
end

-- Optional global unload handle for the executor console.
_G.TomBotCompanionUnload = unload
pcall(function() if getgenv then getgenv().TomBotCompanionUnload = unload end end)
updateButtons()
print("[TomBot] Đã tải xong. RightShift = ẩn/hiện menu | 0 = Follow | F = ESP | 9 = AutoHide | 8 = AutoHelp")
pcall(function()
    game:GetService("StarterGui"):SetCore("SendNotification", {
        Title = "TomBot Companion", Text = "Đã tải xong! RightShift = ẩn/hiện menu", Duration = 5,
    })
end)

end, function(e)
    local tb = ""
    pcall(function() tb = "\n" .. debug.traceback() end)
    return tostring(e) .. tb
end)
if not __tombotOk then __tombotShowError(__tombotErr) end
