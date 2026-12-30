const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET) {
    throw new Error("JWT_SECRET is missing from .env");
}

const ISSUER = "yojana-mithra";
const STAFF_AUDIENCE = "yojana-mithra-staff";
const CITIZEN_AUDIENCE = "yojana-mithra-citizen";

async function hashPassword(password, minLength = 8) {
    if (typeof password !== "string" || password.length < minLength) {
        throw new Error(`Password must contain at least ${minLength} characters.`);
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
            role: staff.role,
            userType: "staff"
        },
        JWT_SECRET,
        {
            expiresIn: "4h",
            issuer: ISSUER,
            audience: STAFF_AUDIENCE
        }
    );
}

function verifyToken(token) {
    return jwt.verify(token, JWT_SECRET, {
        issuer: ISSUER,
        audience: STAFF_AUDIENCE
    });
}

function generateCitizenToken(citizen) {
    return jwt.sign(
        {
            citizenId: String(citizen._id),
            role: "citizen",
            userType: "citizen"
        },
        JWT_SECRET,
        {
            expiresIn: "8h",
            issuer: ISSUER,
            audience: CITIZEN_AUDIENCE
        }
    );
}

function verifyCitizenToken(token) {
    return jwt.verify(token, JWT_SECRET, {
        issuer: ISSUER,
        audience: CITIZEN_AUDIENCE
    });
}

module.exports = {
    hashPassword,
    verifyPassword,
    generateToken,
    verifyToken,
    generateCitizenToken,
    verifyCitizenToken,
    STAFF_AUDIENCE,
    CITIZEN_AUDIENCE
};
