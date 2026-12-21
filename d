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
    for _, connection in ipairs(connections) do safeDisconnect(connection) end
    safeDestroy(ScreenGui)
end

-- Optional global unload handle for the executor console.
_G.TomBotCompanionUnload = unload
updateButtons()
