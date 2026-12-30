const express = require("express");
const mongoose = require("mongoose");

const router = express.Router();

const { requireStaff } = require("../services/authMiddleware");
const CitizenApplication = require("../models/CitizenApplication");
const Citizen = require("../models/Citizen");
const CitizenDocument = require("../models/CitizenDocument");
const ApplicationForm = require("../models/ApplicationForm");
const ActivityLog = require("../models/ActivityLog");
const {
    getStatusLabel,
    buildAIPreparation
} = require("../services/applicationAutomationService");

// Every staff endpoint strictly requires staff/admin role!
// Citizen tokens are rejected with 401/403.
router.use(requireStaff);

const ALLOWED_STAFF_STATUSES = [
    "submitted_demo",
    "awaiting_verification",
    "missing_documents",
    "correction_requested",
    "reviewed_demo",
    "completed_demo"
];

function formatStaffListItem(app, citizenMap) {
    const citizen = app.citizenId ? citizenMap.get(String(app.citizenId)) : null;
    const answersObj =
        app.answers instanceof Map ? Object.fromEntries(app.answers) : app.answers || {};
    const applicantName =
        citizen?.name || answersObj.applicantName || answersObj.fullName || "Demo Applicant";

    return {
        applicationId: app._id,
        referenceNumber: app.referenceNumber || "DRAFT",
        citizenId: app.citizenId,
        citizenName: applicantName,
        citizenEmail: citizen?.email || "",
        citizenPhone: citizen?.phone || answersObj.mobileNumber || "",
        schemeId: app.schemeId,
        schemeName: app.schemeName,
        status: app.status,
        statusLabel: getStatusLabel(app.status),
        completenessScore: app.aiPreparation?.completenessScore || 0,
        missingFieldsCount: app.aiPreparation?.missingFields?.length || 0,
        missingDocumentsCount: app.aiPreparation?.missingDocuments?.length || 0,
        attachedDocumentsCount: app.documents?.length || 0,
        submittedAt: app.submittedAt || app.createdAt,
        updatedAt: app.updatedAt,
        isMockData: Boolean(app.isMockData),
        isDemoSubmission: app.isDemoSubmission !== false,
        reviewedByName: app.staffReview?.reviewedByName || "",
        reviewedAt: app.staffReview?.reviewedAt || null
    };
}

// ============================================
// STAFF DASHBOARD KPIs & SUMMARY
// ============================================
router.get("/dashboard", async (req, res) => {
    try {
        // Staff queue shows submitted/processed applications (excludes incomplete private drafts)
        const allApps = await CitizenApplication.find({
            status: { $ne: "draft" }
        })
            .sort({ submittedAt: -1, updatedAt: -1 })
            .lean();

        const kpis = {
            totalApplications: allApps.length,
            newlyReceived: allApps.filter((a) => a.status === "submitted_demo").length,
            awaitingVerification: allApps.filter((a) =>
                ["awaiting_verification", "pending_review"].includes(a.status)
            ).length,
            missingDocuments: allApps.filter(
                (a) =>
                    a.status === "missing_documents" ||
                    (a.aiPreparation?.missingDocuments?.length || 0) > 0
            ).length,
            correctionRequested: allApps.filter((a) => a.status === "correction_requested").length,
            completedRecords: allApps.filter((a) =>
                ["reviewed_demo", "completed_demo", "approved"].includes(a.status)
            ).length
        };

        const schemeCounts = {};
        for (const app of allApps) {
            schemeCounts[app.schemeName] = (schemeCounts[app.schemeName] || 0) + 1;
        }
        const schemeBreakdown = Object.entries(schemeCounts)
            .map(([schemeName, count]) => ({ schemeName, count }))
            .sort((a, b) => b.count - a.count);

        const recentActivity = await ActivityLog.find()
            .sort({ createdAt: -1 })
            .limit(15)
            .lean();

        const activeFormsCount = await ApplicationForm.countDocuments({ isActive: true });

        res.json({
            success: true,
            demoDisclaimer: "Demo environment — Records labeled MOCK DATA are simulated for hackathon demonstration and do not represent official government approvals.",
            staff: req.staff,
            kpis,
            activeFormsCount,
            schemeBreakdown,
            recentActivity: recentActivity.map((log) => ({
                id: log._id,
                actorRole: log.actorRole,
                actorName: log.actorName,
                action: log.action,
                description: log.description,
                referenceNumber: log.referenceNumber,
                isMockData: Boolean(log.isMockData),
                createdAt: log.createdAt
            }))
        });
    } catch (error) {
        console.error("Staff dashboard error:", error.message);
        res.status(500).json({ success: false, message: "Unable to load staff dashboard." });
    }
});

// ============================================
// SEARCH & FILTER APPLICATIONS QUEUE
// ============================================
router.get("/applications", async (req, res) => {
    try {
        const {
            status = "",
            schemeId = "",
            missingDocs = "",
            search = "",
            mockOnly = ""
        } = req.query || {};

        const query = { status: { $ne: "draft" } };

        if (status && status !== "all") {
            if (status === "completed") {
                query.status = { $in: ["reviewed_demo", "completed_demo", "approved"] };
            } else if (status === "awaiting") {
                query.status = { $in: ["awaiting_verification", "pending_review"] };
            } else {
                query.status = status;
            }
        }

        if (schemeId && schemeId !== "all") {
            query.schemeId = schemeId;
        }

        if (mockOnly === "true") {
            query.isMockData = true;
        } else if (mockOnly === "false") {
            query.isMockData = false;
        }

        if (missingDocs === "true") {
            query.$or = [
                { status: "missing_documents" },
                { "aiPreparation.missingDocuments.0": { $exists: true } }
            ];
        }

        const apps = await CitizenApplication.find(query)
            .sort({ submittedAt: -1, updatedAt: -1 })
            .lean();

        const citizenIds = [
            ...new Set(apps.map((a) => (a.citizenId ? String(a.citizenId) : null)).filter(Boolean))
        ];
        const citizens = await Citizen.find({ _id: { $in: citizenIds } })
            .select("name email phone isMockData")
            .lean();
        const citizenMap = new Map(citizens.map((c) => [String(c._id), c]));

        let items = apps.map((app) => formatStaffListItem(app, citizenMap));

        const q = String(search || "").trim().toLowerCase();
        if (q) {
            items = items.filter(
                (item) =>
                    item.referenceNumber.toLowerCase().includes(q) ||
                    item.citizenName.toLowerCase().includes(q) ||
                    item.schemeName.toLowerCase().includes(q) ||
                    item.citizenEmail.toLowerCase().includes(q) ||
                    item.citizenPhone.toLowerCase().includes(q)
            );
        }

        res.json({
            success: true,
            count: items.length,
            applications: items
        });
    } catch (error) {
        console.error("Staff list applications error:", error.message);
        res.status(500).json({ success: false, message: "Unable to load applications queue." });
    }
});

// ============================================
// GET FULL APPLICATION DETAIL & AI CHECKLIST
// ============================================
router.get("/applications/:id", async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(400).json({ success: false, message: "Invalid application ID." });
        }

        const application = await CitizenApplication.findById(req.params.id).lean();
        if (!application) {
            return res.status(404).json({ success: false, message: "Application not found." });
        }

        const [citizen, form, citizenDocs] = await Promise.all([
            application.citizenId
                ? Citizen.findById(application.citizenId).select("-passwordHash").lean()
                : null,
            ApplicationForm.findById(application.applicationFormId).lean(),
            application.citizenId
                ? CitizenDocument.find({ citizenId: application.citizenId })
                    .select("documentType label originalFileName mimeType source storageType extractedFields confirmationStatus confirmedAt isMockData createdAt")
                    .lean()
                : []
        ]);

        const fields = form?.fields?.length
            ? form.fields
            : application.fieldDefinitionsSnapshot || [];

        const answersObj =
            application.answers instanceof Map
                ? Object.fromEntries(application.answers)
                : application.answers || {};

        const sourcesObj =
            application.fieldSources instanceof Map
                ? Object.fromEntries(application.fieldSources)
                : application.fieldSources || {};

        const aiPreparation = application.aiPreparation?.checklist?.length
            ? application.aiPreparation
            : buildAIPreparation(application, fields);

        res.json({
            success: true,
            demoNotice: "DEMO REVIEW ONLY — Staff actions are persisted for hackathon demonstration and do not constitute official government approval.",
            application: {
                applicationId: application._id,
                referenceNumber: application.referenceNumber || "DRAFT",
                schemeId: application.schemeId,
                schemeName: application.schemeName,
                formTitle: application.formTitle || form?.formTitle || application.schemeName,
                status: application.status,
                statusLabel: getStatusLabel(application.status),
                language: application.language,
                isMockData: Boolean(application.isMockData),
                isDemoSubmission: application.isDemoSubmission !== false,
                submittedAt: application.submittedAt,
                citizenConfirmedAt: application.citizenConfirmedAt,
                createdAt: application.createdAt,
                updatedAt: application.updatedAt,
                fields: fields.map((f) => ({
                    fieldName: f.fieldName,
                    fieldLabel: f.fieldLabel,
                    fieldType: f.fieldType || "text",
                    required: Boolean(f.required),
                    value: answersObj[f.fieldName] || "",
                    source: sourcesObj[f.fieldName] || "unknown"
                })),
                answers: answersObj,
                fieldSources: sourcesObj,
                documents: application.documents || [],
                citizenDocuments: citizenDocs.map((d) => ({
                    id: d._id,
                    documentType: d.documentType,
                    label: d.label,
                    originalFileName: d.originalFileName,
                    source: d.source,
                    storageType: d.storageType,
                    confirmationStatus: d.confirmationStatus,
                    extractedFields:
                        d.extractedFields instanceof Map
                            ? Object.fromEntries(d.extractedFields)
                            : d.extractedFields || {},
                    isMockData: Boolean(d.isMockData),
                    createdAt: d.createdAt
                })),
                aiPreparation,
                staffReview: application.staffReview || {},
                statusHistory: application.statusHistory || []
            },
            citizen: citizen
                ? {
                    id: citizen._id,
                    name: citizen.name,
                    email: citizen.email,
                    phone: citizen.phone,
                    preferredLanguage: citizen.preferredLanguage,
                    isMockData: Boolean(citizen.isMockData),
                    profile: citizen.profile || {}
                }
                : null
        });
    } catch (error) {
        console.error("Staff get application error:", error.message);
        res.status(500).json({ success: false, message: "Unable to load application details." });
    }
});

// ============================================
// MARK AS REVIEWED (DEMO)
// ============================================
router.post("/applications/:id/review", async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(400).json({ success: false, message: "Invalid application ID." });
        }
        const application = await CitizenApplication.findById(req.params.id);
        if (!application) {
            return res.status(404).json({ success: false, message: "Application not found." });
        }

        const { notes = "", markCompleted = false } = req.body || {};
        const now = new Date();
        const nextStatus = markCompleted ? "completed_demo" : "reviewed_demo";

        application.status = nextStatus;
        application.staffReview = {
            ...(application.staffReview?.toObject?.() || application.staffReview || {}),
            reviewedBy: req.staff.id,
            reviewedByName: req.staff.name,
            reviewedAt: now,
            verificationStatus: nextStatus,
            notes: String(notes || "").trim() || "Reviewed in Sachivalayam Demo Portal."
        };
        application.statusHistory.push({
            status: nextStatus,
            label: getStatusLabel(nextStatus),
            actorRole: req.staff.role || "staff",
            actorName: req.staff.name,
            note: `${String(notes || "Checked citizen fields and AI checklist.").trim()} (Demo Review — not official government approval)`,
            timestamp: now
        });

        await application.save();

        await ActivityLog.create({
            actorRole: req.staff.role || "staff",
            actorId: req.staff.id,
            actorName: req.staff.name,
            action: markCompleted ? "application_completed_demo" : "application_reviewed_demo",
            description: `${req.staff.name} marked ${application.referenceNumber || application._id} (${application.schemeName}) as ${getStatusLabel(nextStatus)}.`,
            applicationId: application._id,
            referenceNumber: application.referenceNumber,
            isMockData: Boolean(application.isMockData)
        }).catch(() => {});

        res.json({
            success: true,
            message: `Application marked as ${getStatusLabel(nextStatus)}. (Demo record only — not an official government approval.)`,
            status: application.status,
            statusLabel: getStatusLabel(application.status),
            staffReview: application.staffReview,
            statusHistory: application.statusHistory
        });
    } catch (error) {
        console.error("Staff review error:", error.message);
        res.status(500).json({ success: false, message: "Unable to save staff review." });
    }
});

// ============================================
// REQUEST CORRECTION
// ============================================
router.post("/applications/:id/request-correction", async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(400).json({ success: false, message: "Invalid application ID." });
        }
        const application = await CitizenApplication.findById(req.params.id);
        if (!application) {
            return res.status(404).json({ success: false, message: "Application not found." });
        }

        const { message = "", fields = [] } = req.body || {};
        if (!String(message).trim()) {
            return res.status(400).json({
                success: false,
                message: "Please describe what correction or missing document is needed."
            });
        }

        const now = new Date();
        const flaggedFields = Array.isArray(fields)
            ? fields.map((f) => String(f).trim()).filter(Boolean)
            : [];

        application.status = "correction_requested";
        application.staffReview = {
            ...(application.staffReview?.toObject?.() || application.staffReview || {}),
            reviewedBy: req.staff.id,
            reviewedByName: req.staff.name,
            reviewedAt: now,
            verificationStatus: "correction_requested",
            notes: String(message).trim(),
            correctionRequest: {
                message: String(message).trim(),
                fields: flaggedFields,
                requestedAt: now,
                resolvedAt: null
            }
        };
        application.statusHistory.push({
            status: "correction_requested",
            label: "Correction Requested",
            actorRole: req.staff.role || "staff",
            actorName: req.staff.name,
            note: String(message).trim(),
            timestamp: now
        });

        await application.save();

        await ActivityLog.create({
            actorRole: req.staff.role || "staff",
            actorId: req.staff.id,
            actorName: req.staff.name,
            action: "correction_requested",
            description: `${req.staff.name} requested corrections on ${application.referenceNumber || application._id}: ${String(message).trim()}`,
            applicationId: application._id,
            referenceNumber: application.referenceNumber,
            isMockData: Boolean(application.isMockData)
        }).catch(() => {});

        res.json({
            success: true,
            message: "Correction request sent to citizen dashboard and saved.",
            status: application.status,
            statusLabel: getStatusLabel(application.status),
            staffReview: application.staffReview,
            statusHistory: application.statusHistory
        });
    } catch (error) {
        console.error("Correction request error:", error.message);
        res.status(500).json({ success: false, message: "Unable to request correction." });
    }
});

// ============================================
// UPDATE VERIFICATION STATUS
// ============================================
router.patch("/applications/:id/status", async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(400).json({ success: false, message: "Invalid application ID." });
        }

        const { status, notes = "" } = req.body || {};

        if (!ALLOWED_STAFF_STATUSES.includes(status)) {
            return res.status(400).json({
                success: false,
                message: `Invalid status. Allowed values: ${ALLOWED_STAFF_STATUSES.join(", ")}`
            });
        }

        const application = await CitizenApplication.findById(req.params.id);
        if (!application) {
            return res.status(404).json({ success: false, message: "Application not found." });
        }

        const now = new Date();
        application.status = status;
        application.staffReview = {
            ...(application.staffReview?.toObject?.() || application.staffReview || {}),
            reviewedBy: req.staff.id,
            reviewedByName: req.staff.name,
            reviewedAt: now,
            verificationStatus: status,
            notes: String(notes || "").trim() || application.staffReview?.notes || ""
        };
        application.statusHistory.push({
            status,
            label: getStatusLabel(status),
            actorRole: req.staff.role || "staff",
            actorName: req.staff.name,
            note: String(notes || `Status updated to ${getStatusLabel(status)} (Demo portal).`).trim(),
            timestamp: now
        });

        await application.save();

        await ActivityLog.create({
            actorRole: req.staff.role || "staff",
            actorId: req.staff.id,
            actorName: req.staff.name,
            action: "status_updated",
            description: `${req.staff.name} updated ${application.referenceNumber || application._id} to ${getStatusLabel(status)}.`,
            applicationId: application._id,
            referenceNumber: application.referenceNumber,
            isMockData: Boolean(application.isMockData)
        }).catch(() => {});

        res.json({
            success: true,
            message: `Status updated to ${getStatusLabel(status)}.`,
            status: application.status,
            statusLabel: getStatusLabel(application.status),
            staffReview: application.staffReview,
            statusHistory: application.statusHistory
        });
    } catch (error) {
        console.error("Update status error:", error.message);
        res.status(500).json({ success: false, message: "Unable to update verification status." });
    }
});

// ============================================
// ACTIVITY LOG
// ============================================
router.get("/activity", async (req, res) => {
    try {
        const limit = Math.min(Number(req.query.limit) || 40, 100);
        const logs = await ActivityLog.find()
            .sort({ createdAt: -1 })
            .limit(limit)
            .lean();

        res.json({
            success: true,
            count: logs.length,
            activity: logs
        });
    } catch (error) {
        res.status(500).json({ success: false, message: "Unable to load activity log." });
    }
});

module.exports = router;
