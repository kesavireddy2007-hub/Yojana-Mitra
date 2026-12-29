
const mongoose = require("mongoose");

const applicationFormSchema = new mongoose.Schema(
    {
        schemeId: {
            type: String,
            required: true,
            trim: true
        },

        schemeName: {
            type: String,
            required: true,
            trim: true
        },

        formTitle: {
            type: String,
            required: true,
            trim: true
        },

        description: {
            type: String,
            default: ""
        },

        originalFileName: {
            type: String,
            required: true
        },

        documentId: {
            type: String,
            required: true,
            unique: true
        },

        encryptionMetadata: {
            iv: {
                type: String,
                required: true
            },
            authTag: {
                type: String,
                required: true
            },
            algorithm: {
                type: String,
                required: true,
                enum: ["aes-256-gcm"]
            }
        },

        mimeType: {
            type: String,
            required: true,
            enum: [
                "application/pdf",
                "image/jpeg",
                "image/png"
            ]
        },

        fileSize: {
            type: Number,
            required: true
        },

        fields: [
            {
                fieldName: {
                    type: String,
                    required: true
                },

                fieldLabel: {
                    type: String,
                    required: true
                },

                fieldType: {
                    type: String,
                    enum: [
                        "text",
                        "number",
                        "date",
                        "email",
                        "select",
                        "checkbox",
                        "document"
                    ],
                    default: "text"
                },

                required: {
                    type: Boolean,
                    default: false
                },

                options: {
                    type: [String],
                    default: []
                }
            }
        ],

        uploadedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Staff",
            required: true
        },

        isActive: {
            type: Boolean,
            default: true
        }
    },
    {
        timestamps: true
    }
);

applicationFormSchema.index({
    schemeId: 1,
    isActive: 1
});

module.exports = mongoose.model(
    "ApplicationForm",
    applicationFormSchema
);
