const mongoose = require("mongoose");

const staffSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
            trim: true
        },

        email: {
            type: String,
            required: true,
            unique: true,
            lowercase: true,
            trim: true
        },

        passwordHash: {
            type: String,
            required: true,
            select: false
        },

        role: {
            type: String,
            enum: ["staff", "admin"],
            default: "staff",
            required: true
        },

        sachivalayamName: {
            type: String,
            default: "Grama/Ward Sachivalayam (Demo)",
            trim: true
        },

        employeeCode: {
            type: String,
            default: "",
            trim: true
        },

        isMockData: {
            type: Boolean,
            default: false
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

module.exports = mongoose.model("Staff", staffSchema);
