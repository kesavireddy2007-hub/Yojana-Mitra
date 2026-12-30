const mongoose = require("mongoose");

const activityLogSchema = new mongoose.Schema(
    {
        actorRole: {
            type: String,
            enum: ["citizen", "staff", "admin", "ai_agent", "system"],
            required: true
        },
        actorId: {
            type: mongoose.Schema.Types.ObjectId,
            default: null
        },
        actorName: {
            type: String,
            default: "System",
            trim: true
        },
        action: {
            type: String,
            required: true,
            trim: true
        },
        description: {
            type: String,
            required: true,
            trim: true
        },
        applicationId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "CitizenApplication",
            default: null
        },
        referenceNumber: {
            type: String,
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

activityLogSchema.index({ createdAt: -1 });
activityLogSchema.index({ applicationId: 1, createdAt: -1 });

module.exports = mongoose.model("ActivityLog", activityLogSchema);
