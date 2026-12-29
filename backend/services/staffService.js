const Staff = require("../models/Staff");
const { hashPassword } = require("./authService");

async function createStaffAccount({
    name,
    email,
    password,
    role = "staff"
}) {
    if (
        typeof name !== "string" ||
        typeof email !== "string" ||
        typeof password !== "string" ||
        !name.trim() ||
        !email.trim() ||
        !password
    ) {
        throw new Error("Valid name, email and password are required.");
    }

    const normalizedName = name.trim();
    const normalizedEmail = email.trim().toLowerCase();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
        throw new Error("Please enter a valid email address.");
    }

    if (!["staff", "admin"].includes(role)) {
        throw new Error("Invalid staff role.");
    }

    const existingStaff = await Staff.findOne({
        email: normalizedEmail
    });

    if (existingStaff) {
        throw new Error("An account with this email already exists.");
    }

    const passwordHash = await hashPassword(password);

    const staff = await Staff.create({
        name: normalizedName,
        email: normalizedEmail,
        passwordHash,
        role,
        isActive: true
    });

    return {
        id: staff._id,
        name: staff.name,
        email: staff.email,
        role: staff.role
    };
}

module.exports = {
    createStaffAccount
};