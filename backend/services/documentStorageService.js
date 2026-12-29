
const fs = require("fs/promises");
const path = require("path");
const crypto = require("crypto");
const os = require("os");

const {
    encryptFile,
    decryptFile
} = require("./encryptionService");

// Private storage outside the project directory.
const STORAGE_DIR = path.join(
    process.env.LOCALAPPDATA || os.homedir(),
    "YojanaMithra",
    "private_uploads"
);

async function initializeStorage() {
    await fs.mkdir(STORAGE_DIR, {
        recursive: true,
        mode: 0o700
    });
}

// Encrypt and permanently store a document.
async function storeDocument(temporaryUploadPath) {
    await initializeStorage();

    const documentId = crypto.randomUUID();
    const encryptedPath = path.join(
        STORAGE_DIR,
        `${documentId}.enc`
    );

    try {
        const encryptionMetadata = await encryptFile(
            temporaryUploadPath,
            encryptedPath
        );

        // Remove the original unencrypted upload.
        await fs.rm(temporaryUploadPath, { force: true });

        return {
            documentId,
            encryptedPath,
            encryptionMetadata
        };

    } catch (error) {
        await fs.rm(encryptedPath, { force: true });
        throw error;
    }
}

// Decrypt only when authorised backend processing is needed.
// The caller MUST delete the temporary decrypted file afterwards.
async function createDecryptedTemporaryFile(
    documentId,
    encryptionMetadata
) {
    if (
        typeof documentId !== "string" ||
        !/^[0-9a-f-]{36}$/i.test(documentId)
    ) {
        throw new Error("Invalid document ID.");
    }

    await initializeStorage();

    const encryptedPath = path.join(
        STORAGE_DIR,
        `${documentId}.enc`
    );

    const temporaryPath = path.join(
        STORAGE_DIR,
        `${documentId}-${crypto.randomUUID()}.tmp`
    );

    try {
        await decryptFile(
            encryptedPath,
            temporaryPath,
            encryptionMetadata
        );

        return temporaryPath;

    } catch (error) {
        await fs.rm(temporaryPath, { force: true });
        throw error;
    }
}

// Delete a stored encrypted document.
async function deleteStoredDocument(documentId) {
    if (
        typeof documentId !== "string" ||
        !/^[0-9a-f-]{36}$/i.test(documentId)
    ) {
        throw new Error("Invalid document ID.");
    }

    const encryptedPath = path.join(
        STORAGE_DIR,
        `${documentId}.enc`
    );

    await fs.rm(encryptedPath, { force: true });
}

module.exports = {
    initializeStorage,
    storeDocument,
    createDecryptedTemporaryFile,
    deleteStoredDocument
};
