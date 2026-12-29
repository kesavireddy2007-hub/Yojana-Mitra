
const fs = require("fs/promises");

const {
    createDecryptedTemporaryFile
} = require("./documentStorageService");

const {
    extractDocumentText
} = require("./ocrService");

// Extract text from an encrypted application form.
async function extractApplicationFormText(applicationForm) {
    if (
        !applicationForm ||
        !applicationForm.documentId ||
        !applicationForm.encryptionMetadata
    ) {
        throw new Error("Invalid application form document.");
    }

    let temporaryPath = null;

    try {
        // Temporarily decrypt the document.
        temporaryPath = await createDecryptedTemporaryFile(
            applicationForm.documentId,
            applicationForm.encryptionMetadata
        );

        // Extract PDF or image text using existing OCR service.
        const extractedText = await extractDocumentText(
            temporaryPath,
            applicationForm.mimeType
        );

        if (!extractedText.trim()) {
            throw new Error(
                "No readable text found in the application form."
            );
        }

        return {
            success: true,
            formId: applicationForm._id,
            formTitle: applicationForm.formTitle,
            extractedText
        };

    } finally {
        // Always delete the temporary decrypted document.
        if (temporaryPath) {
            await fs.rm(temporaryPath, {
                force: true
            }).catch(() => {});
        }
    }
}

module.exports = {
    extractApplicationFormText
};
