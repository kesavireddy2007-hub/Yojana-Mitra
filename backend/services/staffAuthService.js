const Staff = require("../models/Staff");

const {
    verifyPassword,
    generateToken
} = require("./authService");

async function loginStaff(email, password) {
    if (
        typeof email !== "string" ||
        typeof password !== "string" ||
        !email.trim() ||
        !password
    ) {
        throw new Error("Email and password are required.");
    }

    const normalizedEmail = email.trim().toLowerCase();

    const staff = await Staff.findOne({
        email: normalizedEmail
    }).select("+passwordHash");

    if (!staff || !staff.isActive) {
        throw new Error("Invalid email or password.");
    }

    const passwordValid = await verifyPassword(
        password,
        staff.passwordHash
    );

    if (!passwordValid) {
        throw new Error("Invalid email or password.");
    }

    const token = generateToken(staff);

    return {
        token,
        staff: {
            id: staff._id,
            name: staff.name,
            email: staff.email,
            role: staff.role
        }
    };
}

module.exports = {
    loginStaff
};