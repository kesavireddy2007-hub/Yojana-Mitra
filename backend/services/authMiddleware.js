
const { verifyToken } = require("./authService");
const Staff = require("../models/Staff");

async function requireStaff(req, res, next) {
    try {
        const authHeader = req.headers.authorization;

        if (!authHeader || !authHeader.startsWith("Bearer ")) {
            return res.status(401).json({
                success: false,
                message: "Staff authentication required."
            });
        }

        const token = authHeader.slice(7);
        const decoded = verifyToken(token);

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
            role: staff.role
        };

        next();

    } catch (error) {
        return res.status(401).json({
            success: false,
            message: "Invalid or expired login token."
        });
    }
}

module.exports = requireStaff;
