const Citizen = require("../models/Citizen");
const {
    hashPassword,
    verifyPassword,
    generateCitizenToken
} = require("./authService");

function sanitizeCitizen(citizen) {
    return {
        id: citizen._id,
        name: citizen.name,
        email: citizen.email,
        phone: citizen.phone || "",
        role: "citizen",
        preferredLanguage: citizen.preferredLanguage || "te-IN",
        notificationsEnabled: citizen.notificationsEnabled !== false,
        voiceAutoPlay: citizen.voiceAutoPlay !== false,
        profile: citizen.profile || {},
        profileConfirmedAt: citizen.profileConfirmedAt || null,
        isMockData: Boolean(citizen.isMockData)
    };
}

async function loginCitizen(email, password) {
    if (
        typeof email !== "string" ||
        typeof password !== "string" ||
        !email.trim() ||
        !password
    ) {
        throw new Error("Email and password are required.");
    }

    const normalizedEmail = email.trim().toLowerCase();

    const citizen = await Citizen.findOne({
        email: normalizedEmail
    }).select("+passwordHash");

    if (!citizen || !citizen.isActive) {
        throw new Error("Invalid email or password.");
    }

    const passwordValid = await verifyPassword(password, citizen.passwordHash);

    if (!passwordValid) {
        throw new Error("Invalid email or password.");
    }

    const token = generateCitizenToken(citizen);

    return {
        token,
        citizen: sanitizeCitizen(citizen)
    };
}

async function registerCitizen({
    name,
    email,
    password,
    phone = "",
    preferredLanguage = "te-IN"
}) {
    if (
        typeof name !== "string" ||
        typeof email !== "string" ||
        typeof password !== "string" ||
        !name.trim() ||
        !email.trim() ||
        !password
    ) {
        throw new Error("Name, email, and password are required.");
    }

    const normalizedEmail = email.trim().toLowerCase();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
        throw new Error("Please enter a valid email address.");
    }

    const existing = await Citizen.findOne({ email: normalizedEmail });
    if (existing) {
        throw new Error("A citizen account with this email already exists.");
    }

    const passwordHash = await hashPassword(password, 8);
    const cleanPhone = String(phone || "").trim();

    const citizen = await Citizen.create({
        name: name.trim(),
        email: normalizedEmail,
        phone: cleanPhone,
        passwordHash,
        role: "citizen",
        preferredLanguage: ["te-IN", "en-IN"].includes(preferredLanguage)
            ? preferredLanguage
            : "te-IN",
        profile: {
            fullName: name.trim(),
            mobileNumber: cleanPhone,
            state: "AP"
        },
        isMockData: false,
        isActive: true
    });

    const token = generateCitizenToken(citizen);

    return {
        token,
        citizen: sanitizeCitizen(citizen)
    };
}

module.exports = {
    loginCitizen,
    registerCitizen,
    sanitizeCitizen
};
