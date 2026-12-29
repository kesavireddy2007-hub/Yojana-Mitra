
const path = require("path");

require("dotenv").config({
    path: path.join(__dirname, "..", ".env")
});

const readline = require("readline");
const { PDFDocument } = require("pdf-lib");

const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
});

function ask(question) {
    return new Promise(resolve => {
        rl.question(question, resolve);
    });
}

function askHidden(question) {
    return new Promise(resolve => {
        process.stdout.write(question);

        const stdin = process.stdin;
        let password = "";

        function onData(char) {
            const key = char.toString();

            if (key === "\r" || key === "\n") {
                stdin.setRawMode(false);
                stdin.pause();
                stdin.removeListener("data", onData);
                process.stdout.write("\n");
                resolve(password);
                return;
            }

            if (key === "\u0003") {
                process.stdout.write("\n");
                process.exit(1);
            }

            if (key === "\u007f" || key === "\b") {
                password = password.slice(0, -1);
                return;
            }

            if (key >= " " && key !== "\u007f") {
                password += key;
            }
        }

        stdin.setRawMode(true);
        stdin.resume();
        stdin.setEncoding("utf8");
        stdin.on("data", onData);
    });
}

async function main() {
    let password = "";
    let token = "";

    try {
        const email = await ask("Staff email: ");

        password = await askHidden("Staff password: ");

        console.log("\nLogging in...");

        const loginResponse = await fetch(
            "http://localhost:3000/api/auth/login",
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    email,
                    password
                })
            }
        );

        const loginData = await loginResponse.json();

        if (!loginResponse.ok || !loginData.success) {
            throw new Error("Staff login failed. Check local credentials.");
        }

        token = loginData.token;

        console.log("Staff login successful.");

        // Create a temporary PDF in memory.
        const pdf = await PDFDocument.create();
        const page = pdf.addPage();

        page.drawText("YOJANA MITHRA - TEST APPLICATION FORM");

        const pdfBytes = await pdf.save();

        // Prepare multipart form data.
        const formData = new FormData();

        formData.append("schemeId", "TEST_SCHEME_001");
        formData.append("schemeName", "Test Government Scheme");
        formData.append("formTitle", "Test Application Form");
        formData.append(
            "description",
            "Temporary upload test document"
        );

        formData.append(
            "document",
            new Blob(
                [pdfBytes],
                { type: "application/pdf" }
            ),
            "test-application-form.pdf"
        );

        console.log("Uploading test PDF...");

        const uploadResponse = await fetch(
            "http://localhost:3000/api/application-forms/upload",
            {
                method: "POST",
                headers: {
                    Authorization: `Bearer ${token}`
                },
                body: formData
            }
        );

        const uploadData = await uploadResponse.json();

        console.log("\nUpload HTTP status:", uploadResponse.status);
        console.log("Upload result:", uploadData.success);
        console.log("Message:", uploadData.message);

        if (uploadData.success && uploadData.form) {
            console.log("MongoDB form ID:", uploadData.form.id);
            console.log(
                "Original filename:",
                uploadData.form.originalFileName
            );
            console.log("Encrypted upload test successful!");
        }

    } catch (error) {
        console.error("\nTest failed:", error.message);

    } finally {
        password = "";
        token = "";
        rl.close();
    }
}

main();
