const express = require("express");
const fs = require("fs/promises");
const mongoose = require("mongoose");

const router = express.Router();

const { requireCitizen } = require("../services/authMiddleware");
const upload = require("../services/uploadMiddleware");
const { validateUploadedFile } = require("../services/uploadService");
const {
    storeDocument,
    deleteStoredDocument
} = require("../services/documentStorageService");
const { extractDocumentText } = require("../services/ocrService");
const {
    inferDocumentType,
    extractStructuredFields,
    maskSensitiveNumbers,
    computeAgeFromDob
} = require("../services/documentExtractionService");
const { sanitizeCitizen } = require("../services/citizenAuthService");
const {
    discoverSchemes,
    serializeSchemeForClient,
    listSchemes
} = require("../services/schemeEngine");
const { getStatusLabel } = require("../services/applicationAutomationService");

const Citizen = require("../models/Citizen");
const CitizenDocument = require("../models/CitizenDocument");
const CitizenApplication = require("../models/CitizenApplication");
const ApplicationForm = require("../models/ApplicationForm");
const ActivityLog = require("../models/ActivityLog");

// All routes require authenticated citizen
router.use(requireCitizen);

function serializeDocument(doc) {
    return {
        id: doc._id,
        documentType: doc.documentType,
        label: doc.label,
        originalFileName: doc.originalFileName,
        mimeType: doc.mimeType,
        fileSize: doc.fileSize,
        source: doc.source,
        storageType: doc.storageType,
        extractedText: doc.extractedText || "",
        extractedFields:
            doc.extractedFields instanceof Map
                ? Object.fromEntries(doc.extractedFields)
                : doc.extractedFields || {},
        confidenceNote: doc.confidenceNote || "",
        confirmationStatus: doc.confirmationStatus,
        confirmedAt: doc.confirmedAt,
        isMockData: Boolean(doc.isMockData),
        createdAt: doc.createdAt
    };
}

function buildSchemeProfileFromCitizen(citizen) {
    const p = citizen.profile || {};
    const occupations = Array.isArray(p.occupations) ? [...p.occupations] : [];
    if (p.occupation) {
        const occLower = p.occupation.toLowerCase();
        if (/farm|rythu|agricult/.test(occLower) && !occupations.includes("farmer")) occupations.push("farmer");
        if (/student|study|college/.test(occLower) && !occupations.includes("student")) occupations.push("student");
        if (/carpenter|tailor|potter|artisan|weaver|blacksmith|mason/.test(occLower) && !occupations.includes("artisan")) occupations.push("artisan");
        if (/vendor|hawker|street/.test(occLower) && !occupations.includes("street_vendor")) occupations.push("street_vendor");
    }

    return {
        state: p.state || "AP",
        age: typeof p.age === "number" ? p.age : computeAgeFromDob(p.dateOfBirth),
        gender: p.gender || undefined,
        occupations,
        annualIncome: typeof p.annualIncome === "number" ? p.annualIncome : undefined,
        areaType: p.areaType || undefined,
        hasRationCard: p.hasRationCard,
        hasSchoolChild: Boolean(p.hasSchoolChild),
        isWidow: Boolean(p.isWidow),
        isSingleWoman: Boolean(p.isSingleWoman),
        hasDisability: Boolean(p.hasDisability),
        isGovtEmployee: Boolean(p.isGovtEmployee),
        isTaxPayer: Boolean(p.isTaxPayer)
    };
}

// ============================================
// DASHBOARD OVERVIEW
// ============================================
router.get("/overview", async (req, res) => {
    try {
        const citizen = await Citizen.findById(req.citizen.id);
        if (!citizen) {
            return res.status(404).json({ success: false, message: "Citizen not found." });
        }

        const [applications, documents, forms] = await Promise.all([
            CitizenApplication.find({ citizenId: citizen._id }).sort({ updatedAt: -1 }).lean(),
            CitizenDocument.find({ citizenId: citizen._id }).sort({ createdAt: -1 }).lean(),
            ApplicationForm.find({ isActive: true }).select("schemeId schemeName").lean()
        ]);

        const availableSchemeIds = new Set(forms.map((f) => f.schemeId));
        const profileObj = buildSchemeProfileFromCitizen(citizen);
        const discovery = discoverSchemes(profileObj, "eligible schemes for me", citizen.preferredLanguage);

        const p = citizen.profile || {};
        const profileFieldsToCheck = [
            "fullName",
            "dateOfBirth",
            "gender",
            "mobileNumber",
            "address",
            "district",
            "occupation",
            "annualIncome"
        ];
        const filledCount = profileFieldsToCheck.filter(
            (key) => p[key] !== undefined && p[key] !== null && String(p[key]).trim() !== ""
        ).length;
        const profileCompletion = Math.round((filledCount / profileFieldsToCheck.length) * 100);

        const stats = {
            totalApplications: applications.length,
            draftApplications: applications.filter((a) => a.status === "draft").length,
            submittedApplications: applications.filter((a) =>
                ["submitted_demo", "awaiting_verification", "pending_review"].includes(a.status)
            ).length,
            actionRequired: applications.filter((a) =>
                ["correction_requested", "missing_documents"].includes(a.status)
            ).length,
            reviewedApplications: applications.filter((a) =>
                ["reviewed_demo", "completed_demo", "approved"].includes(a.status)
            ).length,
            documentsCount: documents.length,
            pendingDocConfirmations: documents.filter((d) => d.confirmationStatus === "pending_confirmation").length,
            eligibleSchemesCount: discovery.matched.length,
            profileCompletion
        };

        const recentApplications = applications.slice(0, 5).map((app) => ({
            id: app._id,
            referenceNumber: app.referenceNumber || "DRAFT",
            schemeId: app.schemeId,
            schemeName: app.schemeName,
            status: app.status,
            statusLabel: getStatusLabel(app.status),
            completenessScore: app.aiPreparation?.completenessScore || 0,
            correctionMessage: app.staffReview?.correctionRequest?.message || "",
            submittedAt: app.submittedAt,
            updatedAt: app.updatedAt,
            isMockData: Boolean(app.isMockData)
        }));

        res.json({
            success: true,
            citizen: sanitizeCitizen(citizen),
            stats,
            recentApplications,
            eligiblePreview: discovery.matched.slice(0, 4).map((entry) => ({
                ...serializeSchemeForClient(entry, citizen.preferredLanguage),
                hasForm: availableSchemeIds.has(entry.scheme.id)
            }))
        });
    } catch (error) {
        console.error("Citizen overview error:", error.message);
        res.status(500).json({ success: false, message: "Unable to load citizen dashboard overview." });
    }
});

// ============================================
// PROFILE & SETTINGS
// ============================================
router.get("/profile", async (req, res) => {
    try {
        const citizen = await Citizen.findById(req.citizen.id);
        if (!citizen) {
            return res.status(404).json({ success: false, message: "Citizen not found." });
        }
        res.json({ success: true, citizen: sanitizeCitizen(citizen) });
    } catch (error) {
        res.status(500).json({ success: false, message: "Unable to load profile." });
    }
});

router.put("/profile", async (req, res) => {
    try {
        const citizen = await Citizen.findById(req.citizen.id);
        if (!citizen) {
            return res.status(404).json({ success: false, message: "Citizen not found." });
        }

        const input = req.body || {};
        const allowedStrings = [
            "fullName",
            "fatherName",
            "dateOfBirth",
            "gender",
            "mobileNumber",
            "address",
            "district",
            "mandal",
            "villageOrWard",
            "areaType",
            "occupation",
            "category",
            "rationCardType",
            "rationCardRef",
            "idRefMasked",
            "state"
        ];

        const updatedProfile = { ...(citizen.profile?.toObject?.() || citizen.profile || {}) };

        for (const key of allowedStrings) {
            if (typeof input[key] === "string") {
                updatedProfile[key] = maskSensitiveNumbers(input[key].trim());
            }
        }

        if (input.mobileNumber) {
            const digits = String(input.mobileNumber).replace(/[^\d]/g, "");
            const tenDigit = digits.length === 12 && digits.startsWith("91") ? digits.slice(2) : digits;
            if (!/^[6-9]\d{9}$/.test(tenDigit)) {
                return res.status(400).json({
                    success: false,
                    message: "Please provide a valid 10-digit Indian mobile number."
                });
            }
            updatedProfile.mobileNumber = tenDigit;
            citizen.phone = tenDigit;
        }

        if (input.age !== undefined && input.age !== "" && input.age !== null) {
            const age = Number(input.age);
            if (!Number.isFinite(age) || age < 1 || age > 115) {
                return res.status(400).json({ success: false, message: "Age must be between 1 and 115." });
            }
            updatedProfile.age = Math.round(age);
        } else if (updatedProfile.dateOfBirth) {
            const computed = computeAgeFromDob(updatedProfile.dateOfBirth);
            if (computed !== null) updatedProfile.age = computed;
        }

        if (input.annualIncome !== undefined && input.annualIncome !== "" && input.annualIncome !== null) {
            const income = Number(String(input.annualIncome).replace(/[,₹\s]/g, ""));
            if (!Number.isFinite(income) || income < 0) {
                return res.status(400).json({ success: false, message: "Annual income must be a valid positive number." });
            }
            updatedProfile.annualIncome = Math.round(income);
        }

        const boolFields = [
            "hasRationCard",
            "hasSchoolChild",
            "isWidow",
            "isSingleWoman",
            "hasDisability",
            "isGovtEmployee",
            "isTaxPayer",
            "bankLinked"
        ];
        for (const key of boolFields) {
            if (typeof input[key] === "boolean") {
                updatedProfile[key] = input[key];
            }
        }

        if (Array.isArray(input.occupations)) {
            updatedProfile.occupations = input.occupations.map((o) => String(o).trim()).filter(Boolean);
        }

        if (updatedProfile.fullName) {
            citizen.name = updatedProfile.fullName;
        }

        citizen.profile = updatedProfile;
        citizen.profileConfirmedAt = new Date();
        await citizen.save();

        await ActivityLog.create({
            actorRole: "citizen",
            actorId: citizen._id,
            actorName: citizen.name,
            action: "profile_updated",
            description: `${citizen.name} updated and confirmed their profile details.`,
            isMockData: citizen.isMockData
        }).catch(() => {});

        res.json({
            success: true,
            message: "Profile saved and confirmed successfully.",
            citizen: sanitizeCitizen(citizen)
        });
    } catch (error) {
        console.error("Profile update error:", error.message);
        res.status(500).json({ success: false, message: "Unable to save profile." });
    }
});

router.put("/settings", async (req, res) => {
    try {
        const citizen = await Citizen.findById(req.citizen.id);
        if (!citizen) {
            return res.status(404).json({ success: false, message: "Citizen not found." });
        }

        const { preferredLanguage, notificationsEnabled, voiceAutoPlay } = req.body || {};

        if (["te-IN", "en-IN"].includes(preferredLanguage)) {
            citizen.preferredLanguage = preferredLanguage;
        }
        if (typeof notificationsEnabled === "boolean") {
            citizen.notificationsEnabled = notificationsEnabled;
        }
        if (typeof voiceAutoPlay === "boolean") {
            citizen.voiceAutoPlay = voiceAutoPlay;
        }

        await citizen.save();

        res.json({
            success: true,
            message: "Settings updated successfully.",
            citizen: sanitizeCitizen(citizen)
        });
    } catch (error) {
        res.status(500).json({ success: false, message: "Unable to save settings." });
    }
});

// ============================================
// ELIGIBLE SCHEMES FOR CITIZEN
// ============================================
router.get("/eligible-schemes", async (req, res) => {
    try {
        const citizen = await Citizen.findById(req.citizen.id);
        if (!citizen) {
            return res.status(404).json({ success: false, message: "Citizen not found." });
        }

        const language = ["te-IN", "en-IN"].includes(req.query.lang)
            ? req.query.lang
            : citizen.preferredLanguage || "te-IN";

        const [forms] = await Promise.all([
            ApplicationForm.find({ isActive: true }).select("_id schemeId schemeName formTitle fields").lean()
        ]);
        const formBySchemeId = new Map(forms.map((f) => [f.schemeId, f]));

        const profileObj = buildSchemeProfileFromCitizen(citizen);
        const discovery = discoverSchemes(profileObj, "which government schemes am I eligible for", language);
        const allCatalog = listSchemes().map((scheme) => ({
            ...serializeSchemeForClient(
                { scheme, status: "needs_verification", matchedReasons: [], missingFacts: [] },
                language
            ),
            hasForm: formBySchemeId.has(scheme.id),
            formId: formBySchemeId.get(scheme.id)?._id || null
        }));

        const matched = discovery.matched.map((entry) => ({
            ...serializeSchemeForClient(entry, language),
            hasForm: formBySchemeId.has(entry.scheme.id),
            formId: formBySchemeId.get(entry.scheme.id)?._id || null
        }));

        res.json({
            success: true,
            language,
            profileSummary: profileObj,
            matchedCount: matched.length,
            matchedSchemes: matched,
            allSchemes: allCatalog
        });
    } catch (error) {
        console.error("Eligible schemes error:", error.message);
        res.status(500).json({ success: false, message: "Unable to check eligible schemes." });
    }
});

// ============================================
// CITIZEN DOCUMENTS & OCR EXTRACTION
// ============================================
router.get("/documents", async (req, res) => {
    try {
        const docs = await CitizenDocument.find({ citizenId: req.citizen.id })
            .sort({ createdAt: -1 })
            .lean();

        res.json({
            success: true,
            count: docs.length,
            documents: docs.map(serializeDocument)
        });
    } catch (error) {
        res.status(500).json({ success: false, message: "Unable to load documents." });
    }
});

router.post("/documents/upload", upload.single("document"), async (req, res) => {
    let storedDocInfo = null;
    const tempPath = req.file?.path;

    try {
        if (!req.file) {
            return res.status(400).json({
                success: false,
                message: "Please select a PDF, JPG, or PNG document to upload."
            });
        }

        await validateUploadedFile(req.file);

        const source =
            req.body?.source === "camera_capture"
                ? "camera_capture"
                : req.file.mimetype === "application/pdf"
                    ? "upload_pdf"
                    : "upload_image";

        // Run OCR on the temporary uploaded file before encrypting & removing raw copy
        let rawText = "";
        try {
            rawText = await extractDocumentText(tempPath, req.file.mimetype);
        } catch (ocrErr) {
            console.warn("Citizen OCR warning:", ocrErr.message);
            rawText = "";
        }

        // Encrypt and store privately using existing encryption pipeline
        storedDocInfo = await storeDocument(tempPath);

        const inferredType =
            req.body?.documentType && req.body.documentType !== "auto"
                ? req.body.documentType
                : inferDocumentType(req.file.originalname, rawText);

        const extraction = extractStructuredFields(rawText, inferredType);

        const defaultLabels = {
            aadhaar_mock: "Identity Proof (Demo Masked)",
            ration_card_mock: "Ration / Rice Card (Demo)",
            income_certificate_mock: "Income Certificate (Demo)",
            caste_certificate_mock: "Caste / Community Certificate (Demo)",
            land_record_mock: "Land Record / Pattadar Passbook (Demo)",
            bank_passbook_mock: "Bank Passbook Reference (Demo)",
            school_certificate_mock: "School / College Certificate (Demo)",
            age_proof_mock: "Age / Birth Proof (Demo)",
            other: req.file.originalname
        };

        const label =
            typeof req.body?.label === "string" && req.body.label.trim()
                ? req.body.label.trim()
                : defaultLabels[inferredType] || req.file.originalname;

        const citizenDoc = await CitizenDocument.create({
            citizenId: req.citizen.id,
            documentType: inferredType,
            label,
            originalFileName: req.file.originalname,
            mimeType: req.file.mimetype,
            fileSize: req.file.size,
            source,
            storageType: "encrypted_local",
            documentId: storedDocInfo.documentId,
            encryptionMetadata: storedDocInfo.encryptionMetadata,
            extractedText: extraction.maskedText,
            extractedFields: extraction.extractedFields,
            confidenceNote: extraction.confidenceNote,
            confirmationStatus: "pending_confirmation",
            isMockData: Boolean(req.citizen.isMockData)
        });

        await ActivityLog.create({
            actorRole: "ai_agent",
            actorId: req.citizen.id,
            actorName: "Yojana Mithra AI",
            action: "document_ocr_extracted",
            description: `OCR read ${label} (${source.replace(/_/g, " ")}) with ${Object.keys(extraction.extractedFields).length} extracted field(s) awaiting citizen confirmation.`,
            isMockData: Boolean(req.citizen.isMockData)
        }).catch(() => {});

        res.status(201).json({
            success: true,
            message:
                Object.keys(extraction.extractedFields).length > 0
                    ? "Document uploaded and OCR extracted fields. Please confirm before saving to your profile."
                    : "Document uploaded and encrypted. No structured fields were detected automatically — please review and enter details if needed.",
            document: serializeDocument(citizenDoc)
        });
    } catch (error) {
        if (storedDocInfo?.documentId) {
            await deleteStoredDocument(storedDocInfo.documentId).catch(() => {});
        }
        console.error("Citizen document upload error:", error.message);
        res.status(400).json({
            success: false,
            message: error.message || "Document upload failed."
        });
    } finally {
        if (tempPath) {
            await fs.rm(tempPath, { force: true }).catch(() => {});
        }
    }
});

// Explicit citizen confirmation of OCR-extracted fields before saving to profile
router.post("/documents/:id/confirm", async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(400).json({ success: false, message: "Invalid document ID." });
        }

        const doc = await CitizenDocument.findOne({
            _id: req.params.id,
            citizenId: req.citizen.id
        });

        if (!doc) {
            return res.status(404).json({ success: false, message: "Document not found." });
        }

        const { action = "confirm", correctedFields = {}, saveToProfile = true } = req.body || {};

        if (action === "reject") {
            doc.confirmationStatus = "rejected";
            await doc.save();
            return res.json({
                success: true,
                message: "Extracted values were discarded and not saved to your profile.",
                document: serializeDocument(doc)
            });
        }

        const merged = {
            ...(doc.extractedFields instanceof Map
                ? Object.fromEntries(doc.extractedFields)
                : doc.extractedFields || {})
        };

        for (const [k, v] of Object.entries(correctedFields || {})) {
            if (typeof v === "string" || typeof v === "number") {
                const cleaned = maskSensitiveNumbers(String(v).trim());
                if (cleaned) merged[k] = cleaned;
            }
        }

        doc.extractedFields = merged;
        doc.confirmationStatus = "confirmed";
        doc.confirmedAt = new Date();
        await doc.save();

        let updatedCitizen = null;

        if (saveToProfile) {
            const citizen = await Citizen.findById(req.citizen.id);
            if (citizen) {
                const profile = { ...(citizen.profile?.toObject?.() || citizen.profile || {}) };
                const stringKeys = [
                    "fullName",
                    "fatherName",
                    "dateOfBirth",
                    "gender",
                    "mobileNumber",
                    "address",
                    "district",
                    "mandal",
                    "villageOrWard",
                    "category",
                    "occupation",
                    "rationCardRef",
                    "rationCardType",
                    "idRefMasked"
                ];

                for (const key of stringKeys) {
                    if (merged[key]) {
                        profile[key] = maskSensitiveNumbers(String(merged[key]).trim());
                    }
                }
                if (merged.age && Number.isFinite(Number(merged.age))) {
                    profile.age = Math.round(Number(merged.age));
                }
                if (merged.annualIncome && Number.isFinite(Number(String(merged.annualIncome).replace(/[,₹\s]/g, "")))) {
                    profile.annualIncome = Math.round(Number(String(merged.annualIncome).replace(/[,₹\s]/g, "")));
                }
                if (merged.hasRationCard === "true" || doc.documentType === "ration_card_mock") {
                    profile.hasRationCard = true;
                }
                if (merged.bankLinked === "true" || doc.documentType === "bank_passbook_mock") {
                    profile.bankLinked = true;
                }
                if (profile.fullName) citizen.name = profile.fullName;
                if (profile.mobileNumber) citizen.phone = profile.mobileNumber;

                citizen.profile = profile;
                citizen.profileConfirmedAt = new Date();
                await citizen.save();
                updatedCitizen = sanitizeCitizen(citizen);
            }
        }

        await ActivityLog.create({
            actorRole: "citizen",
            actorId: req.citizen.id,
            actorName: req.citizen.name,
            action: "document_confirmed",
            description: `${req.citizen.name} confirmed extracted fields from ${doc.label}${saveToProfile ? " and saved them to their profile" : ""}.`,
            isMockData: Boolean(req.citizen.isMockData)
        }).catch(() => {});

        res.json({
            success: true,
            message: saveToProfile
                ? "Document confirmed and verified values saved to your profile."
                : "Document marked as confirmed.",
            document: serializeDocument(doc),
            citizen: updatedCitizen
        });
    } catch (error) {
        console.error("Document confirm error:", error.message);
        res.status(500).json({ success: false, message: "Unable to confirm document." });
    }
});

router.delete("/documents/:id", async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(400).json({ success: false, message: "Invalid document ID." });
        }
        const doc = await CitizenDocument.findOneAndDelete({
            _id: req.params.id,
            citizenId: req.citizen.id
        });
        if (!doc) {
            return res.status(404).json({ success: false, message: "Document not found." });
        }
        if (doc.documentId) {
            await deleteStoredDocument(doc.documentId).catch(() => {});
        }
        res.json({ success: true, message: "Document removed." });
    } catch (error) {
        res.status(500).json({ success: false, message: "Unable to delete document." });
    }
});

module.exports = router;
