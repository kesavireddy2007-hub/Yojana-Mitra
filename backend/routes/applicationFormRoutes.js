
const express = require("express");
const fs = require("fs/promises");

const router = express.Router();

const requireStaff = require("../services/authMiddleware");
const upload = require("../services/uploadMiddleware");
const { validateUploadedFile } = require("../services/uploadService");

const {
    storeDocument,
    deleteStoredDocument
} = require("../services/documentStorageService");

const ApplicationForm = require("../models/ApplicationForm");

const {
    extractApplicationFormText
} = require("../services/applicationFormOCRService");

const {
    detectFormFields
} = require("../services/formFieldDetectionService");

// GET: View all active application forms.
router.get(["/", "/list"], requireStaff, async (req, res) => {
    try {
        const forms = await ApplicationForm.find({
            isActive: true
        })
            .select(
                "schemeId schemeName formTitle description originalFileName mimeType fileSize fields uploadedBy createdAt"
            )
            .sort({ createdAt: -1 })
            .lean();

        return res.status(200).json({
            success: true,
            count: forms.length,
            forms
        });

    } catch (error) {
        console.error("Application form listing error:", error.message);

        return res.status(500).json({
            success: false,
            message: "Unable to retrieve application forms."
        });
    }
});

// POST: Upload and encrypt application form.
router.post(
    "/upload",
    requireStaff,
    upload.single("document"),
    async (req, res) => {
        let storedDocumentId = null;

        try {
            if (!req.file) {
                return res.status(400).json({
                    success: false,
                    message: "Please upload an application form."
                });
            }

            const {
                schemeId,
                schemeName,
                formTitle,
                description
            } = req.body || {};

            if (
                typeof schemeId !== "string" ||
                typeof schemeName !== "string" ||
                typeof formTitle !== "string" ||
                !schemeId.trim() ||
                !schemeName.trim() ||
                !formTitle.trim()
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Scheme ID, scheme name and form title are required."
                });
            }

            await validateUploadedFile(req.file);

            const storedDocument = await storeDocument(req.file.path);
            storedDocumentId = storedDocument.documentId;

            const applicationForm = await ApplicationForm.create({
                schemeId: schemeId.trim(),
                schemeName: schemeName.trim(),
                formTitle: formTitle.trim(),
                description:
                    typeof description === "string"
                        ? description.trim()
                        : "",
                originalFileName: req.file.originalname,
                documentId: storedDocument.documentId,
                encryptionMetadata: storedDocument.encryptionMetadata,
                mimeType: req.file.mimetype,
                fileSize: req.file.size,
                uploadedBy: req.staff.id
            });

            return res.status(201).json({
                success: true,
                message: "Application form uploaded and encrypted successfully.",
                form: {
                    id: applicationForm._id,
                    schemeId: applicationForm.schemeId,
                    schemeName: applicationForm.schemeName,
                    formTitle: applicationForm.formTitle,
                    originalFileName: applicationForm.originalFileName,
                    mimeType: applicationForm.mimeType,
                    fileSize: applicationForm.fileSize,
                    uploadedBy: applicationForm.uploadedBy,
                    createdAt: applicationForm.createdAt
                }
            });

        } catch (error) {
            if (storedDocumentId) {
                await deleteStoredDocument(storedDocumentId).catch(() => {});
            }

            console.error("Application form upload error:", error.message);

            return res.status(400).json({
                success: false,
                message: error.message || "Application form upload failed."
            });

        } finally {
            if (req.file?.path) {
                await fs.rm(req.file.path, { force: true }).catch(() => {});
            }
        }
    }
);

// GET: Extract text, detect fields and save them in MongoDB.
router.get("/:id/extract-text", requireStaff, async (req, res) => {
    try {
        const applicationForm = await ApplicationForm.findOne({
            _id: req.params.id,
            isActive: true
        });

        if (!applicationForm) {
            return res.status(404).json({
                success: false,
                message: "Application form not found."
            });
        }

        // Step 1: Extract text using OCR.
        const result = await extractApplicationFormText(applicationForm);

        // Step 2: Detect fields from extracted text.
        const detectedFields = detectFormFields(result.extractedText);

        // Step 3: Do not overwrite fields if OCR detects nothing.
        if (detectedFields.length === 0) {
            return res.status(200).json({
                success: true,
                message: "Text extracted, but no form fields were detected. Staff review is required.",
                formId: result.formId,
                formTitle: result.formTitle,
                detectedFieldCount: 0,
                fields: [],
                extractedText: result.extractedText
            });
        }

        // Step 4: Save detected fields in MongoDB.
        applicationForm.fields = detectedFields;
        await applicationForm.save();

        // Step 5: Return detected fields.
        return res.status(200).json({
            success: true,
            message: "Form text extracted and detected fields saved successfully.",
            formId: result.formId,
            formTitle: result.formTitle,
            detectedFieldCount: detectedFields.length,
            fields: detectedFields,
            extractedText: result.extractedText
        });

    } catch (error) {
        console.error("Application form field detection error:", error.message);

        return res.status(500).json({
            success: false,
            message: error.message || "Unable to extract and detect application form fields."
        });
    }
});

// PUT: Update structured fields for an application form (Staff review/adjustment).
router.put("/:id/fields", requireStaff, async (req, res) => {
    try {
        const { fields } = req.body || {};
        if (!Array.isArray(fields) || fields.length === 0) {
            return res.status(400).json({
                success: false,
                message: "A non-empty fields array is required."
            });
        }

        const applicationForm = await ApplicationForm.findOne({
            _id: req.params.id,
            isActive: true
        });

        if (!applicationForm) {
            return res.status(404).json({
                success: false,
                message: "Application form not found."
            });
        }

        const allowedTypes = new Set(["text", "number", "date", "email", "select", "checkbox", "document"]);
        const sanitizedFields = [];
        const seen = new Set();

        for (const f of fields) {
            const fieldName = String(f?.fieldName || "").trim();
            const fieldLabel = String(f?.fieldLabel || "").trim();
            if (!fieldName || !fieldLabel || seen.has(fieldName)) continue;
            seen.add(fieldName);

            sanitizedFields.push({
                fieldName,
                fieldLabel,
                fieldType: allowedTypes.has(f.fieldType) ? f.fieldType : "text",
                required: Boolean(f.required),
                options: Array.isArray(f.options)
                    ? f.options.map((o) => String(o).trim()).filter(Boolean)
                    : []
            });
        }

        if (sanitizedFields.length === 0) {
            return res.status(400).json({
                success: false,
                message: "No valid fields provided."
            });
        }

        applicationForm.fields = sanitizedFields;
        await applicationForm.save();

        return res.status(200).json({
            success: true,
            message: "Application form fields updated successfully.",
            formId: applicationForm._id,
            fields: applicationForm.fields
        });
    } catch (error) {
        console.error("Update application form fields error:", error.message);
        return res.status(500).json({
            success: false,
            message: "Unable to update application form fields."
        });
    }
});

module.exports = router;
