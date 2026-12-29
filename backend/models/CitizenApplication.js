const mongoose = require("mongoose");

const citizenApplicationSchema = new mongoose.Schema(
    {
        applicationFormId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "ApplicationForm",
            required: true
        },

        schemeId: {
            type: String,
            required: true
        },

        schemeName: {
            type: String,
            required: true
        },

        answers: {
            type: Map,
            of: String,
            default: {}
        },

        currentFieldIndex: {
            type: Number,
            default: 0
        },

        status: {
            type: String,
            enum: ["draft", "pending_review", "approved", "rejected"],
            default: "draft"
        },

        language: {
            type: String,
            enum: ["te-IN", "en-IN"],
            default: "te-IN"
        }
    },
    {
        timestamps: true
    }
);

module.exports = mongoose.model(
    "CitizenApplication",
    citizenApplicationSchema
);