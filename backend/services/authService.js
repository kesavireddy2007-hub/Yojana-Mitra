
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET) {
    throw new Error("JWT_SECRET is missing from .env");
}

async function hashPassword(password) {
    if (typeof password !== "string" || password.length < 12) {
        throw new Error("Password must contain at least 12 characters.");
    }

    return bcrypt.hash(password, 12);
}

async function verifyPassword(password, hashedPassword) {
    return bcrypt.compare(password, hashedPassword);
}

function generateToken(staff) {
    return jwt.sign(
        {
            staffId: String(staff._id),
            role: staff.role
        },
        JWT_SECRET,
        {
            expiresIn: "30m",
            issuer: "yojana-mithra",
            audience: "yojana-mithra-staff"
        }
    );
}

function verifyToken(token) {
    return jwt.verify(token, JWT_SECRET, {
        issuer: "yojana-mithra",
        audience: "yojana-mithra-staff"
    });
}

module.exports = {
    hashPassword,
    verifyPassword,
    generateToken,
    verifyToken
};
