
const express = require("express");
const { rateLimit } = require("express-rate-limit");

const router = express.Router();

const { loginStaff } = require("../services/staffAuthService");
const requireStaff = require("../services/authMiddleware");

// Rate limit: Maximum 5 login attempts within 15 minutes
const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 5,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: {
        success: false,
        message: "Too many login attempts. Please try again after 15 minutes."
    }
});

// Staff login route
router.post("/login", loginLimiter, async (req, res) => {
    try {
        const { email, password } = req.body || {};

        const result = await loginStaff(email, password);

        res.json({
            success: true,
            message: "Login successful.",
            token: result.token,
            staff: result.staff
        });

    } catch (error) {
        res.status(401).json({
            success: false,
            message: error.message
        });
    }
});

// Protected staff authentication verification route
router.get("/me", requireStaff, (req, res) => {
    res.json({
        success: true,
        message: "Staff authentication verified.",
        staff: req.staff
    });
});

module.exports = router;
