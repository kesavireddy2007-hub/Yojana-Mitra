const mongoose = require("mongoose");

const fieldSnapshotSchema = new mongoose.Schema(
    {
        fieldName: { type: String, required: true },
        fieldLabel: { type: String, required: true },
        fieldType: { type: String, default: "text" },
        required: { type: Boolean, default: false },
        options: { type: [String], default: [] }
    },
    { _id: false }
);

const attachedDocumentSchema = new mongoose.Schema(
    {
        documentId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "CitizenDocument",
            default: null
        },
        documentType: { type: String, default: "other" },
        label: { type: String, default: "" },
        originalFileName: { type: String, default: "" },
        confirmationStatus: { type: String, default: "confirmed" },
        source: { type: String, default: "upload_pdf" }
    },
    { _id: false }
);

const checklistItemSchema = new mongoose.Schema(
    {
        label: { type: String, required: true },
        category: {
            type: String,
            enum: ["field", "document", "validation"],
            default: "field"
        },
        status: {
            type: String,
            enum: ["complete", "missing", "invalid", "review"],
            default: "missing"
        },
        note: { type: String, default: "" }
    },
    { _id: false }
);

const statusHistoryItemSchema = new mongoose.Schema(
    {
        status: { type: String, required: true },
        label: { type: String, required: true },
        actorRole: {
            type: String,
            enum: ["citizen", "staff", "admin", "ai_agent", "system"],
            default: "system"
        },
        actorName: { type: String, default: "System" },
        note: { type: String, default: "" },
        timestamp: { type: Date, default: Date.now }
    },
    { _id: false }
);

const citizenApplicationSchema = new mongoose.Schema(
    {
        citizenId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Citizen",
            default: null,
            index: true
        },

        applicationFormId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "ApplicationForm",
            required: true
        },

        schemeId: {
            type: String,
            required: true,
            index: true
        },

        schemeName: {
            type: String,
            required: true
        },

        formTitle: {
            type: String,
            default: ""
        },

        referenceNumber: {
            type: String,
            unique: true,
            sparse: true,
            trim: true
        },

        answers: {
            type: Map,
            of: String,
            default: {}
        },

        fieldSources: {
            type: Map,
            of: String,
            default: {}
        },

        fieldDefinitionsSnapshot: {
            type: [fieldSnapshotSchema],
            default: []
        },

        documents: {
            type: [attachedDocumentSchema],
            default: []
        },

        currentFieldIndex: {
            type: Number,
            default: 0
        },

        status: {
            type: String,
            enum: [
                "draft",
                "submitted_demo",
                "awaiting_verification",
                "missing_documents",
                "correction_requested",
                "reviewed_demo",
                "completed_demo",
                "pending_review",
                "approved",
                "rejected"
            ],
            default: "draft",
            index: true
        },

        isDemoSubmission: {
            type: Boolean,
            default: true
        },

        submissionMode: {
            type: String,
            enum: ["mock_demo"],
            default: "mock_demo"
        },

        isMockData: {
            type: Boolean,
            default: false,
            index: true
        },

        submittedAt: {
            type: Date,
            default: null
        },

        citizenConfirmedAt: {
            type: Date,
            default: null
        },

        language: {
            type: String,
            enum: ["te-IN", "en-IN"],
            default: "te-IN"
        },

        aiPreparation: {
            completenessScore: { type: Number, default: 0 },
            filledRequired: { type: Number, default: 0 },
            totalRequired: { type: Number, default: 0 },
            missingFields: { type: [String], default: [] },
            invalidFields: { type: [String], default: [] },
            missingDocuments: { type: [String], default: [] },
            checklist: { type: [checklistItemSchema], default: [] },
            summary: { type: String, default: "" },
            preparedAt: { type: Date, default: null }
        },

        staffReview: {
            reviewedBy: {
                type: mongoose.Schema.Types.ObjectId,
                ref: "Staff",
                default: null
            },
            reviewedByName: { type: String, default: "" },
            reviewedAt: { type: Date, default: null },
            verificationStatus: { type: String, default: "" },
            notes: { type: String, default: "" },
            correctionRequest: {
                message: { type: String, default: "" },
                fields: { type: [String], default: [] },
                requestedAt: { type: Date, default: null },
                resolvedAt: { type: Date, default: null }
            }
        },

        statusHistory: {
            type: [statusHistoryItemSchema],
            default: []
        }
    },
    {
        timestamps: true
    }
);

citizenApplicationSchema.index({ citizenId: 1, createdAt: -1 });
citizenApplicationSchema.index({ status: 1, submittedAt: -1 });

module.exports = mongoose.model(
    "CitizenApplication",
    citizenApplicationSchema
);
