
const fs = require("fs");
const path = require("path");

const {
    storeDocument,
    createDecryptedTemporaryFile,
    deleteStoredDocument
} = require("./services/documentStorageService");

async function testStorage() {
    const originalPath = path.join(__dirname, "dummy-storage.txt");

    let storedDocument = null;
    let decryptedPath = null;

    try {
        fs.writeFileSync(
            originalPath,
            "YOJANA MITHRA PRIVATE STORAGE TEST"
        );

        console.log("Dummy document created.");

        // Encrypt and store the document.
        storedDocument = await storeDocument(originalPath);

        console.log("Encrypted storage successful.");
        console.log("Document ID:", storedDocument.documentId);

        // Decrypt for authorised backend processing.
        decryptedPath = await createDecryptedTemporaryFile(
            storedDocument.documentId,
            storedDocument.encryptionMetadata
        );

        const recoveredText = fs.readFileSync(
            decryptedPath,
            "utf8"
        );

        console.log("Recovered text:", recoveredText);

        console.log(
            "Storage test:",
            recoveredText === "YOJANA MITHRA PRIVATE STORAGE TEST"
                ? "PASSED"
                : "FAILED"
        );

    } catch (error) {
        console.error("Storage test failed:", error.message);

    } finally {
        if (decryptedPath && fs.existsSync(decryptedPath)) {
            fs.unlinkSync(decryptedPath);
        }

        if (storedDocument) {
            await deleteStoredDocument(storedDocument.documentId);
        }

        if (fs.existsSync(originalPath)) {
            fs.unlinkSync(originalPath);
        }
    }
}

testStorage();
