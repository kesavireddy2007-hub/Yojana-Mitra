
const path = require("path");
require("dotenv").config({
    path: path.join(__dirname, "..", ".env")
});

const mongoose = require("mongoose");
const readline = require("readline");

const Staff = require("../models/Staff");
const { hashPassword } = require("../services/authService");

function ask(question) {
    const rl = readline.createInterface({
        input: process.stdin,
        output: process.stdout
    });

    return new Promise(resolve => {
        rl.question(question, answer => {
            rl.close();
            resolve(answer.trim());
        });
    });
}

function askHidden(question) {
    return new Promise((resolve, reject) => {
        const stdin = process.stdin;

        if (!stdin.isTTY) {
            return reject(new Error("Use an interactive terminal."));
        }

        let password = "";
        process.stdout.write(question);

        stdin.setRawMode(true);
        stdin.resume();
        stdin.setEncoding("utf8");

        function handleInput(char) {
            if (char === "\u0003") {
                stdin.setRawMode(false);
                process.exit(1);
            }

            if (char === "\r" || char === "\n") {
                stdin.removeListener("data", handleInput);
                stdin.setRawMode(false);
                stdin.pause();
                process.stdout.write("\n");
                resolve(password);
                return;
            }

            if (char === "\u007f" || char === "\b") {
                password = password.slice(0, -1);
                return;
            }

            password += char;
        }

        stdin.on("data", handleInput);
    });
}

async function resetAdminPassword() {
    try {
        const email = await ask("Enter admin email: ");
        const newPassword = await askHidden("Enter new password: ");
        const confirmPassword = await askHidden("Confirm new password: ");

        if (newPassword.length < 12) {
            throw new Error("Password must contain at least 12 characters.");
        }

        if (newPassword !== confirmPassword) {
            throw new Error("Passwords do not match.");
        }

        await mongoose.connect(process.env.MONGODB_URI);

        const admin = await Staff.findOne({
            email: email.toLowerCase(),
            role: "admin"
        }).select("+passwordHash");

        if (!admin) {
            throw new Error("Admin account not found.");
        }

        admin.passwordHash = await hashPassword(newPassword);
        await admin.save();

        console.log("Admin password updated successfully!");

    } catch (error) {
        console.error("Password reset failed:", error.message);
        process.exitCode = 1;
    } finally {
        await mongoose.disconnect().catch(() => {});
    }
}

resetAdminPassword();
