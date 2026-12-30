
const FIELD_RULES = [
    {
        keywords: ["name", "applicant name", "full name"],
        type: "text"
    },
    {
        keywords: ["date of birth", "dob", "birth date"],
        type: "date"
    },
    {
        keywords: ["mobile number", "phone number", "contact number"],
        type: "number"
    },
    {
        keywords: ["email", "email address"],
        type: "email"
    },
    {
        keywords: ["address", "residential address"],
        type: "text"
    },
    {
        keywords: ["age"],
        type: "number"
    },
    {
        keywords: ["gender", "category", "caste"],
        type: "select"
    },
    {
        keywords: ["income", "annual income"],
        type: "number"
    },
    {
        keywords: ["aadhaar", "aadhar"],
        type: "text"
    },
    {
        keywords: ["document", "certificate", "proof"],
        type: "document"
    },
    {
        keywords: ["signature", "declaration"],
        type: "checkbox"
    }
];

function createFieldName(label) {
    return label
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_|_$/g, "")
        .slice(0, 60);
}

function detectFieldType(label) {
    const normalized = label.toLowerCase();

    for (const rule of FIELD_RULES) {
        if (
            rule.keywords.some(keyword =>
                normalized.includes(keyword)
            )
        ) {
            return rule.type;
        }
    }

    return "text";
}

function detectFormFields(extractedText) {
    if (typeof extractedText !== "string") {
        throw new Error("Valid extracted form text is required.");
    }

    const lines = extractedText
        .split(/\r?\n/)
        .map(line => line.trim())
        .filter(Boolean);

    const detectedFields = [];
    const seen = new Set();

    for (const line of lines) {
        // Ignore page headings and very long paragraphs.
        if (
            line.length < 2 ||
            line.length > 100 ||
            /^page\s+\d+:/i.test(line)
        ) {
            continue;
        }

        // Remove leading numbering and common form punctuation/blank lines.
        const label = line
            .replace(/^\(?\d+[.)]\s*/, "")
            .replace(/[._]{2,}/g, "")
            .replace(/[*:：\s]+$/g, "")
            .trim();

        if (!label || label.length > 60) {
            continue;
        }

        // Only accept likely field labels.
        const looksLikeField =
            /[:：]$/.test(line) ||
            /_{2,}/.test(line) ||
            /\.{3,}/.test(line) ||
            /\b(required|mandatory)\b/i.test(line);

        if (!looksLikeField) {
            continue;
        }

        let fieldName = createFieldName(label);
        if (!fieldName) {
            fieldName = `field_${detectedFields.length + 1}`;
        }

        if (seen.has(fieldName)) {
            continue;
        }

        seen.add(fieldName);

        detectedFields.push({
            fieldName,
            fieldLabel: label,
            fieldType: detectFieldType(label),
            required: /\*|required|mandatory/i.test(line),
            options: []
        });
    }

    return detectedFields;
}

module.exports = {
    detectFormFields
};
