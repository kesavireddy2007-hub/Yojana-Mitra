
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
require("dotenv").config({
    path: path.join(__dirname, "..", ".env")
});

const algorithm = "aes-256-gcm";

function getEncryptionKey() {
    const keyHex = process.env.DOCUMENT_ENCRYPTION_KEY;

    if (!keyHex || !/^[0-9a-fA-F]{64}$/.test(keyHex)) {
        throw new Error(
            "DOCUMENT_ENCRYPTION_KEY must contain exactly 64 hexadecimal characters."
        );
    }

    return Buffer.from(keyHex, "hex");
}

// Encrypt a document and save it privately.
async function encryptFile(inputPath, outputPath) {
    const key = getEncryptionKey();
    const iv = crypto.randomBytes(12);

    return new Promise((resolve, reject) => {
        const cipher = crypto.createCipheriv(algorithm, key, iv);

        const input = fs.createReadStream(inputPath);
        const output = fs.createWriteStream(outputPath, {
            flags: "wx",
            mode: 0o600
        });

        input.on("error", reject);
        output.on("error", reject);

        output.on("finish", () => {
            try {
                const authTag = cipher.getAuthTag();

                resolve({
                    iv: iv.toString("hex"),
                    authTag: authTag.toString("hex"),
                    algorithm
                });
            } catch (error) {
                reject(error);
            }
        });

        input.pipe(cipher).pipe(output);
    });
}

// Decrypt a document when authorised backend processing is needed.
async function decryptFile(inputPath, outputPath, metadata) {
    const key = getEncryptionKey();

    if (
        !metadata ||
        metadata.algorithm !== algorithm ||
        !/^[0-9a-f]{24}$/i.test(metadata.iv || "") ||
        !/^[0-9a-f]{32}$/i.test(metadata.authTag || "")
    ) {
        throw new Error("Invalid encryption metadata.");
    }

    const iv = Buffer.from(metadata.iv, "hex");
    const authTag = Buffer.from(metadata.authTag, "hex");

    return new Promise((resolve, reject) => {
        const decipher = crypto.createDecipheriv(algorithm, key, iv);
        decipher.setAuthTag(authTag);

        const input = fs.createReadStream(inputPath);
        const output = fs.createWriteStream(outputPath, {
            flags: "wx",
            mode: 0o600
        });

        let settled = false;

        function fail(error) {
            if (settled) return;
            settled = true;
            input.destroy();
            output.destroy();
            fs.rm(outputPath, { force: true }, () => {});
            reject(error);
        }

        input.on("error", fail);
        output.on("error", fail);
        decipher.on("error", fail);

        output.on("finish", () => {
            if (settled) return;
            settled = true;
            resolve();
        });

        input.pipe(decipher).pipe(output);
    });
}

module.exports = {
    encryptFile,
    decryptFile
};
