const express = require("express");
const { rateLimit } = require("express-rate-limit");

const router = express.Router();

const { loginStaff } = require("../services/staffAuthService");
const {
    loginCitizen,
    registerCitizen,
    sanitizeCitizen
} = require("../services/citizenAuthService");
const { requireStaff, requireCitizen } = require("../services/authMiddleware");
const Citizen = require("../models/Citizen");
const ActivityLog = require("../models/ActivityLog");

// Rate limit for login endpoints (generous enough for demo testing, still protective)
const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 30,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: {
        success: false,
        message: "Too many login attempts. Please try again after 15 minutes."
    }
});

// Public demo credentials info (ONLY shown when demo mode is enabled)
router.get("/demo-accounts", (req, res) => {
    const isDemoMode = process.env.DEMO_MODE !== "false";
    if (!isDemoMode) {
        return res.json({ success: true, demoMode: false, accounts: null });
    }

    return res.json({
        success: true,
        demoMode: true,
        disclaimer: "DEMO / MOCK DATA ONLY — Do not enter real Aadhaar, bank numbers, or sensitive personal data.",
        accounts: {
            staff: {
                label: "Sachivalayam Staff (Demo)",
                email: "staff.demo@yojanamithra.demo",
                passwordHint: "StaffDemo@2026!",
                ward: "Ward 12 Sachivalayam, Vijayawada (DEMO)"
            },
            citizens: [
                {
                    label: "Lakshmi Devi — Farmer / Parent (Telugu)",
                    email: "lakshmi.demo@yojanamithra.demo",
                    passwordHint: "CitizenDemo@2026!"
                },
                {
                    label: "Ravi Kumar — Student (English)",
                    email: "ravi.demo@yojanamithra.demo",
                    passwordHint: "CitizenDemo@2026!"
                },
                {
                    label: "Narayana Rao — Senior Citizen (Telugu)",
                    email: "narayana.demo@yojanamithra.demo",
                    passwordHint: "CitizenDemo@2026!"
                }
            ]
        }
    });
});

// Staff login route
router.post("/login", loginLimiter, async (req, res) => {
    try {
        const { email, password } = req.body || {};
        const result = await loginStaff(email, password);

        await ActivityLog.create({
            actorRole: result.staff.role || "staff",
            actorId: result.staff.id,
            actorName: result.staff.name,
            action: "staff_login",
            description: `${result.staff.name} signed in to the Sachivalayam staff portal.`,
            isMockData: Boolean(result.staff.email?.endsWith(".demo"))
        }).catch(() => {});

        res.json({
            success: true,
            message: "Staff login successful.",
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

// Citizen login route
router.post("/citizen/login", loginLimiter, async (req, res) => {
    try {
        const { email, password } = req.body || {};
        const result = await loginCitizen(email, password);

        await ActivityLog.create({
            actorRole: "citizen",
            actorId: result.citizen.id,
            actorName: result.citizen.name,
            action: "citizen_login",
            description: `${result.citizen.name} signed in to the citizen portal.`,
            isMockData: result.citizen.isMockData
        }).catch(() => {});

        res.json({
            success: true,
            message: "Citizen login successful.",
            token: result.token,
            citizen: result.citizen
        });
    } catch (error) {
        res.status(401).json({
            success: false,
            message: error.message
        });
    }
});

// Citizen registration route
router.post("/citizen/register", loginLimiter, async (req, res) => {
    try {
        const { name, email, password, phone, preferredLanguage } = req.body || {};
        const result = await registerCitizen({
            name,
            email,
            password,
            phone,
            preferredLanguage
        });

        res.status(201).json({
            success: true,
            message: "Citizen account created successfully.",
            token: result.token,
            citizen: result.citizen
        });
    } catch (error) {
        res.status(400).json({
            success: false,
            message: error.message
        });
    }
});

// Protected citizen verification route
router.get("/citizen/me", requireCitizen, async (req, res) => {
    try {
        const citizen = await Citizen.findById(req.citizen.id);
        if (!citizen) {
            return res.status(404).json({
                success: false,
                message: "Citizen account not found."
            });
        }
        res.json({
            success: true,
            message: "Citizen authentication verified.",
            citizen: sanitizeCitizen(citizen)
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: "Unable to verify citizen session."
        });
    }
});

module.exports = router;
