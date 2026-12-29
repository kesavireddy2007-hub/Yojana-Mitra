
const fs = require("fs/promises");
const path = require("path");

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB

const ALLOWED_TYPES = {
    "application/pdf": [".pdf"],
    "image/jpeg": [".jpg", ".jpeg"],
    "image/png": [".png"]
};

async function validateUploadedFile(file) {
    if (!file || !file.path) {
        throw new Error("No document uploaded.");
    }

    if (file.size > MAX_FILE_SIZE) {
        throw new Error("File is too large. Maximum size is 10 MB.");
    }

    const extension = path.extname(file.originalname).toLowerCase();

    const allowedExtensions = ALLOWED_TYPES[file.mimetype];

    if (!allowedExtensions || !allowedExtensions.includes(extension)) {
        throw new Error("Only PDF, JPG, JPEG and PNG files are allowed.");
    }

    const handle = await fs.open(file.path, "r");

    try {
        const buffer = Buffer.alloc(8);
        const { bytesRead } = await handle.read(buffer, 0, 8, 0);
        const header = buffer.subarray(0, bytesRead);

        const isPDF = header.subarray(0, 5).toString() === "%PDF-";

        const isJPEG =
            header[0] === 0xFF &&
            header[1] === 0xD8 &&
            header[2] === 0xFF;

        const isPNG =
            header.length >= 8 &&
            header.subarray(0, 8).equals(
                Buffer.from([
                    0x89, 0x50, 0x4E, 0x47,
                    0x0D, 0x0A, 0x1A, 0x0A
                ])
            );

        const validSignature =
            (file.mimetype === "application/pdf" && isPDF) ||
            (file.mimetype === "image/jpeg" && isJPEG) ||
            (file.mimetype === "image/png" && isPNG);

        if (!validSignature) {
            throw new Error("File content does not match its file type.");
        }
    } finally {
        await handle.close();
    }

    return {
        valid: true,
        message: "Document validation successful."
    };
}

module.exports = {
    validateUploadedFile,
    MAX_FILE_SIZE,
    ALLOWED_TYPES
};
