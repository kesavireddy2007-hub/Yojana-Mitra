const express = require("express");
const mongoose = require("mongoose");

const ApplicationForm = require("../models/ApplicationForm");
const CitizenApplication = require("../models/CitizenApplication");
const Citizen = require("../models/Citizen");
const CitizenDocument = require("../models/CitizenDocument");
const ActivityLog = require("../models/ActivityLog");

const {
    requireCitizen,
    requireCitizenOrStaff
} = require("../services/authMiddleware");

const {
    getStatusLabel,
    generateReferenceNumber,
    buildCompletionAnnouncement,
    validateFieldValue,
    makeQuestion,
    buildAIPreparation,
    mapSourceDataToFields,
    extractAnswersFromFreeText,
    getNextMissingFieldIndex
} = require("../services/applicationAutomationService");

const router = express.Router();

function serializeApplication(app, form = null) {
    const fields =
        Array.isArray(form?.fields) && form.fields.length > 0
            ? form.fields
            : app.fieldDefinitionsSnapshot || [];

    const answersObj =
        app.answers instanceof Map
            ? Object.fromEntries(app.answers)
            : app.answers || {};

    const sourcesObj =
        app.fieldSources instanceof Map
            ? Object.fromEntries(app.fieldSources)
            : app.fieldSources || {};

    const aiPreparation = app.aiPreparation?.checklist?.length
        ? app.aiPreparation
        : buildAIPreparation(app, fields);

    const nextIdx = getNextMissingFieldIndex(fields, answersObj);
    const nextField = nextIdx < fields.length ? fields[nextIdx] : null;

    return {
        applicationId: app._id,
        referenceNumber: app.referenceNumber || null,
        schemeId: app.schemeId,
        schemeName: app.schemeName,
        formTitle: app.formTitle || form?.formTitle || `${app.schemeName} Application Form`,
        status: app.status,
        statusLabel: getStatusLabel(app.status),
        language: app.language,
        isDemoSubmission: app.isDemoSubmission !== false,
        submissionMode: app.submissionMode || "mock_demo",
        isMockData: Boolean(app.isMockData),
        submittedAt: app.submittedAt,
        citizenConfirmedAt: app.citizenConfirmedAt,
        createdAt: app.createdAt,
        updatedAt: app.updatedAt,
        fields: fields.map((f) => ({
            fieldName: f.fieldName,
            fieldLabel: f.fieldLabel,
            fieldType: f.fieldType || "text",
            required: Boolean(f.required),
            options: f.options || [],
            value: answersObj[f.fieldName] || "",
            source: sourcesObj[f.fieldName] || ""
        })),
        answers: answersObj,
        fieldSources: sourcesObj,
        documents: app.documents || [],
        progress: {
            answered: fields.filter((f) => answersObj[f.fieldName] && String(answersObj[f.fieldName]).trim() !== "").length,
            total: fields.length,
            completenessScore: aiPreparation.completenessScore
        },
        aiPreparation,
        staffReview: app.staffReview || {},
        statusHistory: app.statusHistory || [],
        nextField: nextField
            ? {
                fieldName: nextField.fieldName,
                fieldLabel: nextField.fieldLabel,
                fieldType: nextField.fieldType,
                required: Boolean(nextField.required)
            }
            : null,
        currentQuestion: nextField ? makeQuestion(nextField, app.language) : null
    };
}

function buildProfileSourceMap(citizen) {
    // Never treat unconfirmed profile data as verified personal information
    if (!citizen || !citizen.profileConfirmedAt) {
        return {};
    }
    const p = citizen.profile || {};
    return {
        fullName: p.fullName || citizen.name || "",
        fatherName: p.fatherName || "",
        dateOfBirth: p.dateOfBirth || "",
        age: p.age ? String(p.age) : "",
        gender: p.gender || "",
        mobileNumber: p.mobileNumber || citizen.phone || "",
        address: p.address || "",
        district: p.district || "",
        mandal: p.mandal || "",
        villageOrWard: p.villageOrWard || "",
        areaType: p.areaType || "",
        occupation: p.occupation || "",
        annualIncome: p.annualIncome !== null && p.annualIncome !== undefined ? String(p.annualIncome) : "",
        category: p.category || "",
        rationCardRef: p.rationCardRef || "",
        rationCardType: p.rationCardType || "",
        idRefMasked: p.idRefMasked || "",
        bankLinked: p.bankLinked ? "Linked (Demo)" : "",
        state: p.state || ""
    };
}

async function generateUniqueRef() {
    for (let attempt = 0; attempt < 8; attempt++) {
        const ref = generateReferenceNumber();
        const exists = await CitizenApplication.exists({ referenceNumber: ref });
        if (!exists) return ref;
    }
    return `YM-DEMO-${Date.now().toString().slice(-8)}`;
}

// ============================================
// LIST ACTIVE APPLICATION FORMS
// ============================================
router.get("/forms", async (req, res) => {
    try {
        const forms = await ApplicationForm.find({
            isActive: true
        })
            .select("_id schemeId schemeName formTitle description fields")
            .sort({ schemeName: 1 })
            .lean();

        res.json({
            success: true,
            forms: forms.map((f) => ({
                ...f,
                isReady: Array.isArray(f.fields) && f.fields.length > 0
            }))
        });
    } catch (error) {
        console.error("Load forms error:", error.message);
        res.status(500).json({
            success: false,
            message: "Unable to load forms."
        });
    }
});

// ============================================
// LIST MY APPLICATIONS (CITIZEN ONLY)
// ============================================
router.get("/my", requireCitizen, async (req, res) => {
    try {
        const apps = await CitizenApplication.find({
            citizenId: req.citizen.id
        })
            .sort({ updatedAt: -1 })
            .lean();

        res.json({
            success: true,
            count: apps.length,
            applications: apps.map((app) => serializeApplication(app))
        });
    } catch (error) {
        console.error("List citizen applications error:", error.message);
        res.status(500).json({
            success: false,
            message: "Unable to load your applications."
        });
    }
});

// ============================================
// START NEW APPLICATION (WITH AI AUTO-FILL)
// ============================================
router.post("/start", requireCitizen, async (req, res) => {
    try {
        const {
            formId,
            schemeId,
            language = "te-IN",
            autoFillFromProfile = true
        } = req.body || {};

        let form = null;
        if (formId && mongoose.isValidObjectId(formId)) {
            form = await ApplicationForm.findOne({ _id: formId, isActive: true });
        } else if (schemeId && typeof schemeId === "string") {
            form = await ApplicationForm.findOne({ schemeId: schemeId.trim(), isActive: true });
        } else {
            return res.status(400).json({
                success: false,
                message: "A valid form ID or scheme ID is required."
            });
        }

        if (!form || !form.fields || form.fields.length === 0) {
            return res.status(400).json({
                success: false,
                message: "No structured form fields found for this scheme yet. Staff must prepare the form first."
            });
        }

        const safeLang = ["te-IN", "en-IN"].includes(language) ? language : "te-IN";

        const [citizen, confirmedDocs] = await Promise.all([
            Citizen.findById(req.citizen.id),
            CitizenDocument.find({
                citizenId: req.citizen.id,
                confirmationStatus: "confirmed"
            }).lean()
        ]);

        const fieldSnapshot = form.fields.map((f) => ({
            fieldName: f.fieldName,
            fieldLabel: f.fieldLabel,
            fieldType: f.fieldType || "text",
            required: Boolean(f.required),
            options: f.options || []
        }));

        const initialAnswers = {};
        const initialSources = {};
        const autoFilledKeys = [];

        if (autoFillFromProfile && citizen) {
            const profileMap = buildProfileSourceMap(citizen);
            const fromProfile = mapSourceDataToFields(fieldSnapshot, profileMap, initialAnswers, "profile");
            Object.assign(initialAnswers, fromProfile.updates);
            Object.assign(initialSources, fromProfile.sources);
            autoFilledKeys.push(...Object.keys(fromProfile.updates));

            // Also map confirmed OCR documents into remaining empty fields
            for (const doc of confirmedDocs) {
                const docFields =
                    doc.extractedFields instanceof Map
                        ? Object.fromEntries(doc.extractedFields)
                        : doc.extractedFields || {};
                const fromDoc = mapSourceDataToFields(fieldSnapshot, docFields, initialAnswers, "ocr");
                Object.assign(initialAnswers, fromDoc.updates);
                Object.assign(initialSources, fromDoc.sources);
                autoFilledKeys.push(...Object.keys(fromDoc.updates));
            }
        }

        const attachedDocs = confirmedDocs.map((d) => ({
            documentId: d._id,
            documentType: d.documentType,
            label: d.label,
            originalFileName: d.originalFileName,
            confirmationStatus: d.confirmationStatus,
            source: d.source
        }));

        const nextIdx = getNextMissingFieldIndex(fieldSnapshot, initialAnswers);

        const application = await CitizenApplication.create({
            citizenId: req.citizen.id,
            applicationFormId: form._id,
            schemeId: form.schemeId,
            schemeName: form.schemeName,
            formTitle: form.formTitle,
            answers: initialAnswers,
            fieldSources: initialSources,
            fieldDefinitionsSnapshot: fieldSnapshot,
            documents: attachedDocs,
            currentFieldIndex: nextIdx,
            status: "draft",
            language: safeLang,
            isDemoSubmission: true,
            submissionMode: "mock_demo",
            isMockData: Boolean(req.citizen.isMockData),
            statusHistory: [
                {
                    status: "draft",
                    label: "Draft Created",
                    actorRole: "ai_agent",
                    actorName: "Yojana Mithra AI",
                    note:
                        autoFilledKeys.length > 0
                            ? `Auto-populated ${autoFilledKeys.length} field(s) from confirmed profile/documents.`
                            : "Application draft started.",
                    timestamp: new Date()
                }
            ]
        });

        application.aiPreparation = buildAIPreparation(application, fieldSnapshot);
        await application.save();

        const serialized = serializeApplication(application, form);

        res.status(201).json({
            success: true,
            ...serialized,
            autoFilledCount: autoFilledKeys.length,
            autoFilledFields: autoFilledKeys,
            completed: !serialized.nextField,
            field: serialized.nextField
        });
    } catch (error) {
        console.error("Start application error:", error.message);
        res.status(500).json({
            success: false,
            message: "Unable to start application."
        });
    }
});

// ============================================
// SAVE ANSWER (VOICE / TEXT) WITH VALIDATION
// ============================================
router.post("/:id/answer", requireCitizen, async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(400).json({ success: false, message: "Invalid application ID." });
        }

        const { answer, fieldName, source = "voice" } = req.body || {};

        if (typeof answer !== "string" || !answer.trim() || answer.length > 1000) {
            return res.status(400).json({
                success: false,
                message: "Please provide a valid answer."
            });
        }

        const application = await CitizenApplication.findOne({
            _id: req.params.id,
            citizenId: req.citizen.id
        });

        if (!application) {
            return res.status(404).json({ success: false, message: "Application not found." });
        }

        if (!["draft", "correction_requested", "missing_documents"].includes(application.status)) {
            return res.status(400).json({
                success: false,
                message: "This application has already been submitted and cannot be edited unless staff requests a correction."
            });
        }

        const form = await ApplicationForm.findById(application.applicationFormId);
        const fields = form?.fields?.length
            ? form.fields
            : application.fieldDefinitionsSnapshot || [];

        const answersObj = Object.fromEntries(application.answers || new Map());

        let targetField = null;
        if (fieldName) {
            targetField = fields.find((f) => f.fieldName === fieldName);
        } else {
            const idx = getNextMissingFieldIndex(fields, answersObj);
            targetField = fields[idx] || null;
        }

        if (!targetField) {
            application.aiPreparation = buildAIPreparation(application, fields);
            await application.save();
            return res.json({
                success: true,
                completed: true,
                ...serializeApplication(application, form),
                message: "All form fields have been filled. Please review and confirm before submitting."
            });
        }

        const validation = validateFieldValue(targetField, answer.trim());
        if (!validation.valid) {
            return res.status(400).json({
                success: false,
                validationError: true,
                field: targetField.fieldName,
                message: validation.error
            });
        }

        application.answers.set(targetField.fieldName, validation.value);
        application.fieldSources.set(
            targetField.fieldName,
            ["voice", "text", "ocr", "profile", "manual"].includes(source) ? source : "voice"
        );

        const updatedAnswers = Object.fromEntries(application.answers);
        application.currentFieldIndex = getNextMissingFieldIndex(fields, updatedAnswers);
        application.aiPreparation = buildAIPreparation(application, fields);
        await application.save();

        const serialized = serializeApplication(application, form);

        res.json({
            success: true,
            completed: !serialized.nextField,
            savedField: {
                fieldName: targetField.fieldName,
                fieldLabel: targetField.fieldLabel,
                value: validation.value
            },
            field: serialized.nextField,
            ...serialized,
            message: serialized.nextField
                ? `Saved ${targetField.fieldLabel}.`
                : "All required questions are answered! Please review the application preview before submitting."
        });
    } catch (error) {
        console.error("Save answer error:", error.message);
        res.status(500).json({ success: false, message: "Unable to save answer." });
    }
});

// ============================================
// AI AUTO-FILL FROM PROFILE, CONFIRMED DOCS, OR VOICE/TEXT
// ============================================
router.post("/:id/auto-fill", requireCitizen, async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(400).json({ success: false, message: "Invalid application ID." });
        }

        const application = await CitizenApplication.findOne({
            _id: req.params.id,
            citizenId: req.citizen.id
        });

        if (!application) {
            return res.status(404).json({ success: false, message: "Application not found." });
        }

        if (!["draft", "correction_requested", "missing_documents"].includes(application.status)) {
            return res.status(400).json({
                success: false,
                message: "Cannot auto-fill a submitted application."
            });
        }

        const form = await ApplicationForm.findById(application.applicationFormId);
        const fields = form?.fields?.length ? form.fields : application.fieldDefinitionsSnapshot || [];
        const answersObj = Object.fromEntries(application.answers || new Map());
        const sourcesObj = Object.fromEntries(application.fieldSources || new Map());

        const { text = "", includeProfile = true, includeDocuments = true, documentId = null } = req.body || {};
        const filled = {};

        if (includeProfile) {
            const citizen = await Citizen.findById(req.citizen.id);
            const fromProfile = mapSourceDataToFields(
                fields,
                buildProfileSourceMap(citizen),
                answersObj,
                "profile"
            );
            Object.assign(answersObj, fromProfile.updates);
            Object.assign(sourcesObj, fromProfile.sources);
            Object.assign(filled, fromProfile.updates);
        }

        if (includeDocuments) {
            const docQuery = { citizenId: req.citizen.id, confirmationStatus: "confirmed" };
            if (documentId && mongoose.isValidObjectId(documentId)) {
                docQuery._id = documentId;
            }
            const docs = await CitizenDocument.find(docQuery).lean();
            for (const doc of docs) {
                const docMap =
                    doc.extractedFields instanceof Map
                        ? Object.fromEntries(doc.extractedFields)
                        : doc.extractedFields || {};
                const fromDoc = mapSourceDataToFields(fields, docMap, answersObj, "ocr");
                Object.assign(answersObj, fromDoc.updates);
                Object.assign(sourcesObj, fromDoc.sources);
                Object.assign(filled, fromDoc.updates);

                // Attach document reference if not already attached
                const alreadyAttached = application.documents.some(
                    (ad) => String(ad.documentId) === String(doc._id)
                );
                if (!alreadyAttached) {
                    application.documents.push({
                        documentId: doc._id,
                        documentType: doc.documentType,
                        label: doc.label,
                        originalFileName: doc.originalFileName,
                        confirmationStatus: doc.confirmationStatus,
                        source: doc.source
                    });
                }
            }
        }

        if (typeof text === "string" && text.trim()) {
            const fromText = extractAnswersFromFreeText(text, fields, answersObj);
            Object.assign(answersObj, fromText.updates);
            Object.assign(sourcesObj, fromText.sources);
            Object.assign(filled, fromText.updates);
        }

        for (const [k, v] of Object.entries(answersObj)) {
            application.answers.set(k, v);
        }
        for (const [k, v] of Object.entries(sourcesObj)) {
            application.fieldSources.set(k, v);
        }

        application.currentFieldIndex = getNextMissingFieldIndex(fields, answersObj);
        application.aiPreparation = buildAIPreparation(application, fields);
        await application.save();

        const serialized = serializeApplication(application, form);

        res.json({
            success: true,
            filledCount: Object.keys(filled).length,
            filledFields: filled,
            message:
                Object.keys(filled).length > 0
                    ? `AI auto-filled ${Object.keys(filled).length} field(s) from verified data.`
                    : "No new matching empty fields were found. Please answer the next missing question.",
            ...serialized
        });
    } catch (error) {
        console.error("Auto-fill error:", error.message);
        res.status(500).json({ success: false, message: "Unable to auto-fill application." });
    }
});

// ============================================
// INLINE EDIT / CORRECT FORM FIELDS
// ============================================
router.put("/:id/fields", requireCitizen, async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(400).json({ success: false, message: "Invalid application ID." });
        }

        const application = await CitizenApplication.findOne({
            _id: req.params.id,
            citizenId: req.citizen.id
        });

        if (!application) {
            return res.status(404).json({ success: false, message: "Application not found." });
        }

        if (!["draft", "correction_requested", "missing_documents"].includes(application.status)) {
            return res.status(400).json({
                success: false,
                message: "Submitted applications cannot be modified unless staff requests a correction."
            });
        }

        const form = await ApplicationForm.findById(application.applicationFormId);
        const fields = form?.fields?.length ? form.fields : application.fieldDefinitionsSnapshot || [];
        const updates = req.body?.fields || {};
        const errors = [];

        for (const field of fields) {
            if (!Object.prototype.hasOwnProperty.call(updates, field.fieldName)) continue;
            const val = updates[field.fieldName];
            const validation = validateFieldValue(field, val);
            if (!validation.valid) {
                errors.push({ fieldName: field.fieldName, error: validation.error });
            } else {
                application.answers.set(field.fieldName, validation.value);
                application.fieldSources.set(field.fieldName, "manual");
            }
        }

        if (errors.length > 0) {
            return res.status(400).json({
                success: false,
                message: errors[0].error,
                errors
            });
        }

        const answersObj = Object.fromEntries(application.answers);
        application.currentFieldIndex = getNextMissingFieldIndex(fields, answersObj);
        application.aiPreparation = buildAIPreparation(application, fields);
        await application.save();

        res.json({
            success: true,
            message: "Application fields updated.",
            ...serializeApplication(application, form)
        });
    } catch (error) {
        console.error("Update fields error:", error.message);
        res.status(500).json({ success: false, message: "Unable to update application fields." });
    }
});

// ============================================
// ATTACH DOCUMENT TO APPLICATION
// ============================================
router.post("/:id/attach-document", requireCitizen, async (req, res) => {
    try {
        const { documentId } = req.body || {};
        if (!mongoose.isValidObjectId(req.params.id) || !mongoose.isValidObjectId(documentId)) {
            return res.status(400).json({ success: false, message: "Invalid application or document ID." });
        }

        const [application, doc] = await Promise.all([
            CitizenApplication.findOne({ _id: req.params.id, citizenId: req.citizen.id }),
            CitizenDocument.findOne({ _id: documentId, citizenId: req.citizen.id })
        ]);

        if (!application || !doc) {
            return res.status(404).json({ success: false, message: "Application or document not found." });
        }

        const exists = application.documents.some((d) => String(d.documentId) === String(doc._id));
        if (!exists) {
            application.documents.push({
                documentId: doc._id,
                documentType: doc.documentType,
                label: doc.label,
                originalFileName: doc.originalFileName,
                confirmationStatus: doc.confirmationStatus,
                source: doc.source
            });
        }

        const form = await ApplicationForm.findById(application.applicationFormId);
        application.aiPreparation = buildAIPreparation(application, form?.fields);
        await application.save();

        res.json({
            success: true,
            message: `${doc.label} attached to application.`,
            ...serializeApplication(application, form)
        });
    } catch (error) {
        res.status(500).json({ success: false, message: "Unable to attach document." });
    }
});

// ============================================
// PREVIEW APPLICATION (OWNER CITIZEN OR STAFF)
// ============================================
router.get("/:id/preview", requireCitizenOrStaff, async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(400).json({ success: false, message: "Invalid application ID." });
        }

        const application = await CitizenApplication.findById(req.params.id);

        if (!application) {
            return res.status(404).json({ success: false, message: "Application not found." });
        }

        // Strict RBAC: citizens can ONLY access their own applications!
        if (
            req.userRole === "citizen" &&
            String(application.citizenId) !== String(req.citizen.id)
        ) {
            return res.status(403).json({
                success: false,
                message: "Access denied. You can only view your own applications."
            });
        }

        const form = await ApplicationForm.findById(application.applicationFormId);
        res.json({
            success: true,
            ...serializeApplication(application, form)
        });
    } catch (error) {
        console.error("Preview application error:", error.message);
        res.status(500).json({ success: false, message: "Unable to load preview." });
    }
});

// ============================================
// MOCK SUBMISSION & COMPLETION ANNOUNCEMENT
// ============================================
router.post("/:id/submit", requireCitizen, async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(400).json({ success: false, message: "Invalid application ID." });
        }

        const { confirmed = false, language } = req.body || {};

        if (!confirmed) {
            return res.status(400).json({
                success: false,
                message: "Explicit citizen confirmation is required before submitting the demo application."
            });
        }

        const application = await CitizenApplication.findOne({
            _id: req.params.id,
            citizenId: req.citizen.id
        });

        if (!application) {
            return res.status(404).json({ success: false, message: "Application not found." });
        }

        if (!["draft", "correction_requested", "missing_documents"].includes(application.status)) {
            const announcements = buildCompletionAnnouncement(application.referenceNumber || "DEMO");
            return res.status(400).json({
                success: false,
                message: "This application has already been submitted in the demo system.",
                referenceNumber: application.referenceNumber,
                announcements
            });
        }

        const form = await ApplicationForm.findById(application.applicationFormId);
        const fields = form?.fields?.length ? form.fields : application.fieldDefinitionsSnapshot || [];

        // Validate all required fields before submission
        const preparation = buildAIPreparation(application, fields);

        if (preparation.missingFields.length > 0 || preparation.invalidFields.length > 0) {
            return res.status(400).json({
                success: false,
                message: "Please complete all required fields and fix invalid answers before submitting.",
                missingFields: preparation.missingFields,
                invalidFields: preparation.invalidFields,
                aiPreparation: preparation
            });
        }

        // Generate unique reference number if first submission (keep existing ref on resubmission after correction)
        const refNumber = application.referenceNumber || (await generateUniqueRef());
        const now = new Date();
        const isResubmission = application.status === "correction_requested" || application.status === "missing_documents";

        if (isResubmission && application.staffReview?.correctionRequest) {
            application.staffReview.correctionRequest.resolvedAt = now;
        }

        application.referenceNumber = refNumber;
        application.status = "submitted_demo";
        application.isDemoSubmission = true;
        application.submissionMode = "mock_demo";
        application.submittedAt = now;
        application.citizenConfirmedAt = now;
        application.aiPreparation = preparation;
        application.statusHistory.push({
            status: "submitted_demo",
            label: isResubmission ? "Resubmitted (Demo)" : "Submitted (Demo)",
            actorRole: "citizen",
            actorName: req.citizen.name,
            note: isResubmission
                ? `Citizen resubmitted corrected application in Yojana Mithra demo system (Ref: ${refNumber}). NOT submitted to an official government portal.`
                : `Citizen confirmed and submitted simulated demo application (Ref: ${refNumber}). NOT submitted to an official government portal.`,
            timestamp: now
        });

        await application.save();

        await ActivityLog.create({
            actorRole: "citizen",
            actorId: req.citizen.id,
            actorName: req.citizen.name,
            action: isResubmission ? "application_resubmitted_demo" : "application_submitted_demo",
            description: `${req.citizen.name} ${isResubmission ? "resubmitted" : "submitted"} ${application.schemeName} (Ref: ${refNumber}) in Demo Mode. AI Completeness: ${preparation.completenessScore}%.`,
            applicationId: application._id,
            referenceNumber: refNumber,
            isMockData: Boolean(application.isMockData)
        }).catch(() => {});

        const announcements = buildCompletionAnnouncement(refNumber);
        const preferredLang = ["te-IN", "en-IN"].includes(language)
            ? language
            : application.language || req.citizen.preferredLanguage || "te-IN";

        res.json({
            success: true,
            demoNotice: "MOCK SUBMISSION — Simulated inside Yojana Mithra for hackathon demonstration. Not submitted to a real government portal.",
            referenceNumber: refNumber,
            announcements,
            announcementText: preferredLang === "te-IN" ? announcements.te : announcements.en,
            announcementLanguage: preferredLang,
            ...serializeApplication(application, form)
        });
    } catch (error) {
        console.error("Submit application error:", error.message);
        res.status(500).json({ success: false, message: "Unable to submit demo application." });
    }
});

// ============================================
// TRACK APPLICATION TIMELINE (OWNER ONLY)
// ============================================
router.get("/:id/track", requireCitizen, async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(400).json({ success: false, message: "Invalid application ID." });
        }
        const application = await CitizenApplication.findOne({
            _id: req.params.id,
            citizenId: req.citizen.id
        }).lean();

        if (!application) {
            return res.status(404).json({ success: false, message: "Application not found." });
        }

        res.json({
            success: true,
            applicationId: application._id,
            referenceNumber: application.referenceNumber,
            schemeName: application.schemeName,
            status: application.status,
            statusLabel: getStatusLabel(application.status),
            isDemoSubmission: true,
            submittedAt: application.submittedAt,
            staffReview: application.staffReview || {},
            aiPreparation: application.aiPreparation || {},
            statusHistory: application.statusHistory || []
        });
    } catch (error) {
        res.status(500).json({ success: false, message: "Unable to track application." });
    }
});

module.exports = router;
