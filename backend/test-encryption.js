
const fs = require("fs");
const path = require("path");

const {
    encryptFile,
    decryptFile
} = require("./services/encryptionService");

async function testEncryption() {
    const original = path.join(__dirname, "dummy-original.txt");
    const encrypted = path.join(__dirname, "dummy-encrypted.bin");
    const decrypted = path.join(__dirname, "dummy-decrypted.txt");

    const sampleText = "YOJANA MITHRA - ENCRYPTION TEST";

    try {
        fs.writeFileSync(original, sampleText);

        console.log("Original file created.");

        const metadata = await encryptFile(original, encrypted);

        console.log("Encryption successful.");

        await decryptFile(encrypted, decrypted, metadata);

        console.log("Decryption successful.");

        const result = fs.readFileSync(decrypted, "utf8");

        console.log("Recovered text:", result);

        console.log(
            "Test result:",
            result === sampleText ? "PASSED" : "FAILED"
        );

    } catch (error) {
        console.error("Encryption test failed:", error.message);

    } finally {
        for (const file of [original, encrypted, decrypted]) {
            if (fs.existsSync(file)) {
                fs.unlinkSync(file);
            }
        }
    }
}

testEncryption();
