
const express = require("express");
const mongoose = require("mongoose");

const ApplicationForm = require("../models/ApplicationForm");
const CitizenApplication = require("../models/CitizenApplication");

const router = express.Router();

// ============================================
// GENERATE QUESTIONS
// ============================================

function makeQuestion(field, language) {
    const label = field.fieldLabel || field.fieldName;

    if (language === "en-IN") {
        return `Please enter your ${label}.`;
    }

    const questions = {
        "Applicant Name": "Mee poorthi peru cheppandi.",
        "Full Name": "Mee poorthi peru cheppandi.",
        "Date of Birth": "Mee puttina thedi cheppandi.",
        "Mobile Number": "Mee mobile number cheppandi.",
        "Address": "Mee poorthi address cheppandi.",
        "Annual Income": "Mee vaarshika aadaayam entha?",
        "Father Name": "Mee thandri peru cheppandi."
    };

    return questions[label] || `Mee ${label} cheppandi.`;
}

// ============================================
// LIST ACTIVE APPLICATION FORMS
// ============================================

router.get("/forms", async (req, res) => {
    try {
        const forms = await ApplicationForm.find({
            isActive: true
        })
            .select("_id schemeId schemeName formTitle fields")
            .lean();

        res.json({
            success: true,
            forms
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
// START NEW APPLICATION
// ============================================

router.post("/start", async (req, res) => {
    try {
        const {
            formId,
            language = "te-IN"
        } = req.body;

        if (!mongoose.isValidObjectId(formId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid form ID."
            });
        }

        const form = await ApplicationForm.findOne({
            _id: formId,
            isActive: true
        });

        if (!form || !form.fields || form.fields.length === 0) {
            return res.status(400).json({
                success: false,
                message: "No form fields found. Staff must identify the fields first."
            });
        }

        const application = await CitizenApplication.create({
            applicationFormId: form._id,
            schemeId: form.schemeId,
            schemeName: form.schemeName,
            language: ["te-IN", "en-IN"].includes(language)
                ? language
                : "te-IN"
        });

        const firstField = form.fields[0];

        res.status(201).json({
            success: true,
            applicationId: application._id,
            schemeName: application.schemeName,
            status: application.status,
            createdAt: application.createdAt,
            totalFields: form.fields.length,

            currentQuestion: makeQuestion(
                firstField,
                application.language
            ),

            field: {
                fieldName: firstField.fieldName,
                fieldLabel: firstField.fieldLabel,
                fieldType: firstField.fieldType,
                required: firstField.required
            }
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
// SAVE ANSWER AND GET NEXT QUESTION
// ============================================

router.post("/:id/answer", async (req, res) => {
    try {
        const { answer } = req.body;

        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid application ID."
            });
        }

        if (
            typeof answer !== "string" ||
            !answer.trim() ||
            answer.length > 1000
        ) {
            return res.status(400).json({
                success: false,
                message: "Please provide a valid answer."
            });
        }

        const application = await CitizenApplication.findById(
            req.params.id
        );

        if (!application || application.status !== "draft") {
            return res.status(404).json({
                success: false,
                message: "Draft application not found."
            });
        }

        const form = await ApplicationForm.findById(
            application.applicationFormId
        );

        if (!form || !form.isActive || !form.fields.length) {
            return res.status(400).json({
                success: false,
                message: "Application form is unavailable."
            });
        }

        const field = form.fields[
            application.currentFieldIndex
        ];

        if (!field) {
            return res.json({
                success: true,
                completed: true,
                applicationId: application._id,
                message: "All form fields have been answered."
            });
        }

        application.answers.set(
            field.fieldName,
            answer.trim()
        );

        application.currentFieldIndex += 1;

        const nextField = form.fields[
            application.currentFieldIndex
        ];

        await application.save();

        if (!nextField) {
            return res.json({
                success: true,
                completed: true,
                applicationId: application._id,
                schemeName: application.schemeName,
                status: application.status,
                createdAt: application.createdAt,
                message: "All questions answered. Please review your application."
            });
        }

        res.json({
            success: true,
            completed: false,

            currentQuestion: makeQuestion(
                nextField,
                application.language
            ),

            field: {
                fieldName: nextField.fieldName,
                fieldLabel: nextField.fieldLabel,
                fieldType: nextField.fieldType,
                required: nextField.required
            },

            progress: {
                answered: application.currentFieldIndex,
                total: form.fields.length
            }
        });

    } catch (error) {
        console.error("Save answer error:", error.message);

        res.status(500).json({
            success: false,
            message: "Unable to save answer."
        });
    }
});

// ============================================
// PREVIEW APPLICATION
// ============================================

router.get("/:id/preview", async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid application ID."
            });
        }

        const application = await CitizenApplication.findById(
            req.params.id
        );

        if (!application) {
            return res.status(404).json({
                success: false,
                message: "Application not found."
            });
        }

        const form = await ApplicationForm.findById(
            application.applicationFormId
        );

        if (!form) {
            return res.status(404).json({
                success: false,
                message: "Original form not found."
            });
        }

        res.json({
            success: true,

            applicationId: application._id,
            schemeId: application.schemeId,
            schemeName: application.schemeName,
            formTitle: application.formTitle || form.formTitle,

            // Application details
            status: application.status,
            createdAt: application.createdAt,
            updatedAt: application.updatedAt,

            // Saved answers
            answers: Object.fromEntries(
                application.answers
            ),

            // Application progress
            progress: {
                answered: application.currentFieldIndex,
                total: form.fields.length
            }
        });

    } catch (error) {
        console.error("Preview application error:", error.message);

        res.status(500).json({
            success: false,
            message: "Unable to load preview."
        });
    }
});

// ============================================
// EXPORT ROUTER
// ============================================

module.exports = router;
