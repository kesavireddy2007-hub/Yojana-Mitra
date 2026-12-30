const mongoose = require("mongoose");

const citizenProfileSchema = new mongoose.Schema(
    {
        fullName: { type: String, default: "", trim: true },
        fatherName: { type: String, default: "", trim: true },
        dateOfBirth: { type: String, default: "", trim: true },
        age: { type: Number, default: null },
        gender: {
            type: String,
            enum: ["", "female", "male", "transgender", "other"],
            default: ""
        },
        mobileNumber: { type: String, default: "", trim: true },
        address: { type: String, default: "", trim: true },
        district: { type: String, default: "", trim: true },
        mandal: { type: String, default: "", trim: true },
        villageOrWard: { type: String, default: "", trim: true },
        areaType: {
            type: String,
            enum: ["", "rural", "urban"],
            default: ""
        },
        occupation: { type: String, default: "", trim: true },
        occupations: { type: [String], default: [] },
        annualIncome: { type: Number, default: null },
        category: { type: String, default: "", trim: true },
        hasRationCard: { type: Boolean, default: undefined },
        rationCardType: { type: String, default: "", trim: true },
        rationCardRef: { type: String, default: "", trim: true }, // Mock reference only
        hasSchoolChild: { type: Boolean, default: false },
        isWidow: { type: Boolean, default: false },
        isSingleWoman: { type: Boolean, default: false },
        hasDisability: { type: Boolean, default: false },
        isGovtEmployee: { type: Boolean, default: false },
        isTaxPayer: { type: Boolean, default: false },
        idRefMasked: { type: String, default: "", trim: true }, // Demo masked ref only, never real Aadhaar
        bankLinked: { type: Boolean, default: false },
        state: { type: String, default: "AP", trim: true }
    },
    { _id: false }
);

const citizenSchema = new mongoose.Schema(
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
        phone: {
            type: String,
            default: "",
            trim: true
        },
        passwordHash: {
            type: String,
            required: true,
            select: false
        },
        role: {
            type: String,
            enum: ["citizen"],
            default: "citizen",
            required: true
        },
        preferredLanguage: {
            type: String,
            enum: ["te-IN", "en-IN"],
            default: "te-IN"
        },
        notificationsEnabled: {
            type: Boolean,
            default: true
        },
        voiceAutoPlay: {
            type: Boolean,
            default: true
        },
        profile: {
            type: citizenProfileSchema,
            default: () => ({})
        },
        profileConfirmedAt: {
            type: Date,
            default: null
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

module.exports = mongoose.model("Citizen", citizenSchema);
