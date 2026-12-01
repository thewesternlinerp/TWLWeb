-- Append to twl_garage/server.lua so the portal uses the live spawn permission rules.
exports('GetPortalFleetAccess', function(source)
    local snapshot = exports.twl_permissions:GetSnapshot(source)
    local access = accessFrom(snapshot)
    if not access then return nil end

    local rows = {}
    for _, vehicle in ipairs(Vehicles) do
        local category = categoriesById[vehicle.category]
        if category then
            local allowed, reason = vehicleAllowed(source, access, vehicle)
            rows[#rows + 1] = {
                name = vehicle.label,
                category = category.label,
                allowed = allowed == true,
                reason = allowed and nil or (reason or 'Access denied by the garage')
            }
            if #rows >= 1024 then
                return {rows = rows, limited = true}
            end
        end
    end
    return {rows = rows, limited = false}
end)
