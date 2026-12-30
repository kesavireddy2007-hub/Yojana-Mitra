const mongoose = require("mongoose");

const citizenDocumentSchema = new mongoose.Schema(
    {
        citizenId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Citizen",
            required: true,
            index: true
        },
        documentType: {
            type: String,
            enum: [
                "aadhaar_mock",
                "ration_card_mock",
                "income_certificate_mock",
                "caste_certificate_mock",
                "land_record_mock",
                "bank_passbook_mock",
                "school_certificate_mock",
                "age_proof_mock",
                "other"
            ],
            default: "other"
        },
        label: {
            type: String,
            required: true,
            trim: true
        },
        originalFileName: {
            type: String,
            required: true,
            trim: true
        },
        mimeType: {
            type: String,
            default: "application/pdf"
        },
        fileSize: {
            type: Number,
            default: 0
        },
        source: {
            type: String,
            enum: ["upload_pdf", "upload_image", "camera_capture", "demo_seed"],
            default: "upload_pdf"
        },
        storageType: {
            type: String,
            enum: ["encrypted_local", "mock_metadata"],
            default: "encrypted_local"
        },
        documentId: {
            type: String,
            default: null
        },
        encryptionMetadata: {
            iv: { type: String, default: null },
            authTag: { type: String, default: null },
            algorithm: { type: String, default: null }
        },
        extractedText: {
            type: String,
            default: ""
        },
        extractedFields: {
            type: Map,
            of: String,
            default: {}
        },
        confidenceNote: {
            type: String,
            default: ""
        },
        confirmationStatus: {
            type: String,
            enum: ["pending_confirmation", "confirmed", "rejected"],
            default: "pending_confirmation"
        },
        confirmedAt: {
            type: Date,
            default: null
        },
        isMockData: {
            type: Boolean,
            default: false
        }
    },
    {
        timestamps: true
    }
);

citizenDocumentSchema.index({ citizenId: 1, createdAt: -1 });

module.exports = mongoose.model("CitizenDocument", citizenDocumentSchema);
