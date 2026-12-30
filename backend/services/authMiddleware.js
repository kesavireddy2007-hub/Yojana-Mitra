const { verifyToken, verifyCitizenToken } = require("./authService");
const Staff = require("../models/Staff");
const Citizen = require("../models/Citizen");

function extractBearerToken(req) {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
        return null;
    }
    return authHeader.slice(7).trim();
}

async function requireStaff(req, res, next) {
    try {
        const token = extractBearerToken(req);

        if (!token) {
            return res.status(401).json({
                success: false,
                message: "Staff authentication required."
            });
        }

        const decoded = verifyToken(token);

        if (!decoded.staffId || decoded.userType === "citizen") {
            return res.status(403).json({
                success: false,
                message: "Access denied. Staff account required."
            });
        }

        const staff = await Staff.findById(decoded.staffId);

        if (!staff || !staff.isActive) {
            return res.status(401).json({
                success: false,
                message: "Staff account is invalid or inactive."
            });
        }

        if (staff.role !== "staff" && staff.role !== "admin") {
            return res.status(403).json({
                success: false,
                message: "Access denied."
            });
        }

        req.staff = {
            id: staff._id,
            name: staff.name,
            email: staff.email,
            role: staff.role,
            sachivalayamName: staff.sachivalayamName || "Grama/Ward Sachivalayam (Demo)"
        };
        req.userRole = staff.role;

        next();
    } catch (error) {
        return res.status(401).json({
            success: false,
            message: "Invalid or expired staff login token."
        });
    }
}

async function requireCitizen(req, res, next) {
    try {
        const token = extractBearerToken(req);

        if (!token) {
            return res.status(401).json({
                success: false,
                message: "Citizen authentication required."
            });
        }

        const decoded = verifyCitizenToken(token);

        if (!decoded.citizenId || decoded.role !== "citizen") {
            return res.status(403).json({
                success: false,
                message: "Access denied. Citizen account required."
            });
        }

        const citizen = await Citizen.findById(decoded.citizenId);

        if (!citizen || !citizen.isActive) {
            return res.status(401).json({
                success: false,
                message: "Citizen account is invalid or inactive."
            });
        }

        req.citizen = {
            id: citizen._id,
            name: citizen.name,
            email: citizen.email,
            role: "citizen",
            preferredLanguage: citizen.preferredLanguage,
            isMockData: citizen.isMockData
        };
        req.userRole = "citizen";

        next();
    } catch (error) {
        return res.status(401).json({
            success: false,
            message: "Invalid or expired citizen login token."
        });
    }
}

async function requireCitizenOrStaff(req, res, next) {
    const token = extractBearerToken(req);
    if (!token) {
        return res.status(401).json({
            success: false,
            message: "Authentication required."
        });
    }

    try {
        const decodedStaff = verifyToken(token);
        if (decodedStaff.staffId) {
            const staff = await Staff.findById(decodedStaff.staffId);
            if (staff && staff.isActive && ["staff", "admin"].includes(staff.role)) {
                req.staff = {
                    id: staff._id,
                    name: staff.name,
                    email: staff.email,
                    role: staff.role,
                    sachivalayamName: staff.sachivalayamName
                };
                req.userRole = staff.role;
                return next();
            }
        }
    } catch (_) {
        // Fall through to citizen token check
    }

    try {
        const decodedCitizen = verifyCitizenToken(token);
        if (decodedCitizen.citizenId) {
            const citizen = await Citizen.findById(decodedCitizen.citizenId);
            if (citizen && citizen.isActive) {
                req.citizen = {
                    id: citizen._id,
                    name: citizen.name,
                    email: citizen.email,
                    role: "citizen",
                    preferredLanguage: citizen.preferredLanguage,
                    isMockData: citizen.isMockData
                };
                req.userRole = "citizen";
                return next();
            }
        }
    } catch (_) {
        // Neither valid
    }

    return res.status(401).json({
        success: false,
        message: "Invalid or expired authentication token."
    });
}

module.exports = requireStaff;
module.exports.requireStaff = requireStaff;
module.exports.requireCitizen = requireCitizen;
module.exports.requireCitizenOrStaff = requireCitizenOrStaff;
