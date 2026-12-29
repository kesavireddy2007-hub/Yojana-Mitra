
require("dotenv").config({
    path: require("path").join(__dirname, "..", ".env")
});

const mongoose = require("mongoose");
const readline = require("readline");
const { createStaffAccount } = require("../services/staffService");

const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
});

function ask(question) {
    return new Promise(resolve => rl.question(question, resolve));
}

function askPassword(question) {
    return new Promise((resolve, reject) => {
        const stdin = process.stdin;

        if (!stdin.isTTY) {
            return reject(new Error("Use the VS Code interactive terminal."));
        }

        rl.pause();
        process.stdout.write(question);
        stdin.setRawMode(true);
        stdin.resume();

        let password = "";

        function onData(data) {
            const key = data.toString("utf8");

            if (key === "\u0003") {
                stdin.setRawMode(false);
                stdin.removeListener("data", onData);
                reject(new Error("Password entry cancelled."));
                return;
            }

            if (key === "\r" || key === "\n") {
                stdin.setRawMode(false);
                stdin.removeListener("data", onData);
                stdin.pause();
                process.stdout.write("\n");
                resolve(password);
                return;
            }

            if (key === "\u007f" || key === "\b") {
                password = password.slice(0, -1);
                return;
            }

            if (key.length === 1 && key >= " ") {
                password += key;
            }
        }

        stdin.on("data", onData);
    });
}

async function main() {
    try {
        if (!process.env.MONGODB_URI) {
            throw new Error("MONGODB_URI is missing from .env");
        }

        await mongoose.connect(process.env.MONGODB_URI);
        console.log("Connected to MongoDB.");

        const name = await ask("Admin name: ");
        const email = await ask("Admin email: ");
        const password = await askPassword("Admin password (minimum 12 characters): ");

        const admin = await createStaffAccount({
            name: name.trim(),
            email: email.trim(),
            password,
            role: "admin"
        });

        console.log("Admin account created successfully!");
        console.log("Admin email:", admin.email);

    } catch (error) {
        console.error("Admin creation failed:", error.message);
        process.exitCode = 1;
    } finally {
        rl.close();
        await mongoose.disconnect().catch(() => {});
    }
}

main();
