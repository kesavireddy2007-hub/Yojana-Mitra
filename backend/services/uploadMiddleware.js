
const multer = require("multer");
const path = require("path");
const crypto = require("crypto");
const fs = require("fs/promises");

const TEMP_DIR = path.join(__dirname, "..", "temp_uploads");

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB

const ALLOWED_TYPES = {
    "application/pdf": ".pdf",
    "image/jpeg": ".jpg",
    "image/png": ".png"
};

const storage = multer.diskStorage({
    destination: async function (req, file, callback) {
        try {
            await fs.mkdir(TEMP_DIR, {
                recursive: true
            });

            callback(null, TEMP_DIR);
        } catch (error) {
            callback(error);
        }
    },

    filename: function (req, file, callback) {
        const extension = ALLOWED_TYPES[file.mimetype];

        if (!extension) {
            return callback(
                new Error("Unsupported document format.")
            );
        }

        callback(
            null,
            crypto.randomUUID() + extension
        );
    }
});

const upload = multer({
    storage,

    limits: {
        fileSize: MAX_FILE_SIZE,
        files: 1
    },

    fileFilter: function (req, file, callback) {
        if (!ALLOWED_TYPES[file.mimetype]) {
            return callback(
                new Error("Unsupported document format.")
            );
        }

        callback(null, true);
    }
});

module.exports = upload;
