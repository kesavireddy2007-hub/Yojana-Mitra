const { getSchemeById } = require("./schemeEngine");
const {
    resolveCanonicalKey,
    extractStructuredFields,
    maskSensitiveNumbers,
    normalizeDateString
} = require("./documentExtractionService");

const STATUS_LABELS = {
    draft: "Draft",
    submitted_demo: "Submitted (Demo)",
    awaiting_verification: "Awaiting Verification",
    missing_documents: "Missing Documents",
    correction_requested: "Correction Requested",
    reviewed_demo: "Reviewed (Demo)",
    completed_demo: "Completed Record (Demo)",
    pending_review: "Awaiting Verification",
    approved: "Reviewed (Demo)",
    rejected: "Correction Requested"
};

function getStatusLabel(status) {
    return STATUS_LABELS[status] || status || "Unknown";
}

function generateReferenceNumber() {
    const year = new Date().getFullYear();
    const randomPart = String(Math.floor(100000 + Math.random() * 900000));
    return `YM-DEMO-${year}-${randomPart}`;
}

function buildCompletionAnnouncement(referenceNumber) {
    return {
        en: `Congratulations! Your application has been successfully submitted in the Yojana Mithra demo system. Your application reference number is ${referenceNumber}. You can track your application from your dashboard.`,
        te: `అభినందనలు! యోజన మిత్ర డెమో సిస్టమ్‌లో మీ దరఖాస్తు విజయవంతంగా సమర్పించబడింది. మీ అప్లికేషన్ రిఫరెన్స్ నంబర్ ${referenceNumber}. మీరు మీ డాష్‌బోర్డ్‌లో అప్లికేషన్ స్థితిని తెలుసుకోవచ్చు.`
    };
}

/**
 * Validates a single field value strictly — never invents data.
 */
function validateFieldValue(field, rawValue) {
    const value = String(rawValue ?? "").trim();

    if (!value) {
        if (field.required) {
            return { valid: false, error: `${field.fieldLabel} is required.` };
        }
        return { valid: true, value: "" };
    }

    const labelLower = `${field.fieldName} ${field.fieldLabel}`.toLowerCase();

    if (/mobile|phone|contact/.test(labelLower)) {
        const digits = value.replace(/[^\d]/g, "");
        const tenDigit = digits.length === 12 && digits.startsWith("91") ? digits.slice(2) : digits;
        if (!/^[6-9]\d{9}$/.test(tenDigit)) {
            return {
                valid: false,
                error: `${field.fieldLabel} must be a valid 10-digit Indian mobile number.`
            };
        }
        return { valid: true, value: tenDigit };
    }

    if (/email/.test(labelLower) || field.fieldType === "email") {
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
            return { valid: false, error: `${field.fieldLabel} must be a valid email address.` };
        }
        return { valid: true, value };
    }

    if (/\bage\b/.test(labelLower)) {
        const num = Number(value);
        if (!Number.isFinite(num) || num < 1 || num > 115) {
            return { valid: false, error: `${field.fieldLabel} must be a valid age between 1 and 115.` };
        }
        return { valid: true, value: String(Math.round(num)) };
    }

    if (/income/.test(labelLower)) {
        const cleaned = value.replace(/[,₹\s]/g, "");
        const num = Number(cleaned);
        if (!Number.isFinite(num) || num < 0 || num > 100000000) {
            return { valid: false, error: `${field.fieldLabel} must be a valid numeric amount.` };
        }
        return { valid: true, value: String(Math.round(num)) };
    }

    if (field.fieldType === "date" || /date of birth|\bdob\b/.test(labelLower)) {
        const normalized = normalizeDateString(value);
        const d = new Date(normalized);
        if (Number.isNaN(d.getTime())) {
            return {
                valid: false,
                error: `${field.fieldLabel} must be a valid date (YYYY-MM-DD or DD/MM/YYYY).`
            };
        }
        return { valid: true, value: normalized.slice(0, 10) };
    }

    // Never store raw 12-digit Aadhaar-like numbers unmasked
    return { valid: true, value: maskSensitiveNumbers(value) };
}

/**
 * Generates a Telugu or English voice prompt for a form field.
 */
function makeQuestion(field, language = "te-IN") {
    const label = field.fieldLabel || field.fieldName;

    if (language === "en-IN") {
        const mapEn = {
            fullName: "What is your full name as shown on your ID proof?",
            fatherName: "What is your father's or guardian's name?",
            dateOfBirth: "What is your date of birth? For example, 1985-04-12.",
            age: "What is your current age?",
            gender: "What is your gender?",
            mobileNumber: "What is your 10-digit mobile number?",
            address: "What is your complete residential address?",
            district: "Which district do you live in?",
            mandal: "Which mandal do you belong to?",
            villageOrWard: "Which village or ward do you live in?",
            annualIncome: "What is your approximate annual family income in rupees?",
            category: "What is your social category (SC, ST, BC, EBC, OC, or Minority)?",
            occupation: "What is your main occupation?",
            rationCardRef: "Do you have a mock/demo White Ration or Rice Card reference number?",
            landExtent: "How much agricultural land do you cultivate (in acres)?",
            course: "Which course or class are you currently studying?",
            institution: "Which school or college are you studying in?",
            idRefMasked: "Please provide a DEMO masked ID reference (e.g., DEMO-XXXX-1234). Do NOT enter a real Aadhaar number."
        };
        const canonical = resolveCanonicalKey(field.fieldName, field.fieldLabel);
        return (canonical && mapEn[canonical]) || `Please provide your ${label}.`;
    }

    const mapTe = {
        fullName: "మీ పూర్తి పేరు చెప్పండి.",
        fatherName: "మీ తండ్రి లేదా సంరక్షకుడి పేరు చెప్పండి.",
        dateOfBirth: "మీ పుట్టిన తేదీ చెప్పండి (ఉదాహరణకు 1985-04-12).",
        age: "మీ వయస్సు ఎంత?",
        gender: "మీ లింగం (మహిళ, పురుషుడు లేదా ఇతర) చెప్పండి.",
        mobileNumber: "మీ 10 అంకెల మొబైల్ నంబర్ చెప్పండి.",
        address: "మీ పూర్తి నివాస చిరునామా చెప్పండి.",
        district: "మీరు ఏ జిల్లాలో నివసిస్తున్నారు?",
        mandal: "మీ మండలం పేరు చెప్పండి.",
        villageOrWard: "మీ గ్రామం లేదా వార్డు పేరు చెప్పండి.",
        annualIncome: "మీ కుటుంబ వార్షిక ఆదాయం రూపాయలలో ఎంత?",
        category: "మీ సామాజిక వర్గం (SC, ST, BC, EBC, OC, మైనారిటీ) చెప్పండి.",
        occupation: "మీ ప్రధాన వృత్తి ఏమిటి?",
        rationCardRef: "మీ డెమో రైస్ / రేషన్ కార్డు రిఫరెన్స్ నంబర్ చెప్పండి.",
        landExtent: "మీకు ఎన్ని ఎకరాల వ్యవసాయ భూమి ఉంది?",
        course: "మీరు ప్రస్తుతం ఏ కోర్సు లేదా తరగతి చదువుతున్నారు?",
        institution: "మీరు ఏ పాఠశాల లేదా కళాశాలలో చదువుతున్నారు?",
        idRefMasked: "దయచేసి డెమో మాస్క్ చేసిన ID రిఫరెన్స్ (ఉదా: DEMO-XXXX-1234) ఇవ్వండి. నిజమైన ఆధార్ నంబర్ ఇవ్వవద్దు."
    };
    const canonical = resolveCanonicalKey(field.fieldName, field.fieldLabel);
    return (canonical && mapTe[canonical]) || `దయచేసి మీ ${label} చెప్పండి.`;
}

/**
 * Matches a scheme's required documents against attached/confirmed citizen documents.
 */
function checkDocumentRequirements(schemeId, attachedDocs = []) {
    const scheme = getSchemeById(schemeId);
    const requiredList = scheme?.documentsEn || [
        "Identity Proof (Demo Masked Reference)",
        "Residence / Ration Card Reference"
    ];

    const docText = attachedDocs
        .map((d) => `${d.documentType} ${d.label} ${d.originalFileName}`.toLowerCase())
        .join(" | ");

    const docTypeKeywords = [
        { match: /aadhaar|photo id|identity/, check: /aadhaar_mock|aadhaar|id_proof|identity/ },
        { match: /ration|rice card/, check: /ration_card_mock|ration|rice/ },
        { match: /income/, check: /income_certificate_mock|income/ },
        { match: /caste|community/, check: /caste_certificate_mock|caste|community/ },
        { match: /land|pattadar|cultivator/, check: /land_record_mock|land|pattadar/ },
        { match: /bank|passbook/, check: /bank_passbook_mock|bank|passbook/ },
        { match: /school|college|bonafide|admission|study|enrollment/, check: /school_certificate_mock|school|college|bonafide/ },
        { match: /age proof|birth|sadarem|death/, check: /age_proof_mock|age|birth|sadarem|death/ }
    ];

    const missingDocuments = [];
    const checklistItems = [];

    for (const reqDoc of requiredList) {
        const reqLower = reqDoc.toLowerCase();
        // Mobile number or "approach desk" items are informational, not file uploads
        if (/active mobile|mobile number|approach the/.test(reqLower)) {
            continue;
        }

        let satisfied = false;
        for (const rule of docTypeKeywords) {
            if (rule.match.test(reqLower) && rule.check.test(docText)) {
                satisfied = true;
                break;
            }
        }

        checklistItems.push({
            label: reqDoc,
            category: "document",
            status: satisfied ? "complete" : "missing",
            note: satisfied
                ? "Reference document attached"
                : "Upload or attach demo document reference"
        });

        if (!satisfied) {
            missingDocuments.push(reqDoc);
        }
    }

    return { missingDocuments, checklistItems };
}

/**
 * Builds the AI-generated preparation packet & completeness checklist for BOTH citizen preview & staff review.
 */
function buildAIPreparation(application, formFields = null) {
    const fields =
        Array.isArray(formFields) && formFields.length > 0
            ? formFields
            : application.fieldDefinitionsSnapshot || [];

    const answersObj =
        application.answers instanceof Map
            ? Object.fromEntries(application.answers)
            : application.answers || {};

    const sourcesObj =
        application.fieldSources instanceof Map
            ? Object.fromEntries(application.fieldSources)
            : application.fieldSources || {};

    const missingFields = [];
    const invalidFields = [];
    const checklist = [];
    let totalRequired = 0;
    let filledRequired = 0;

    for (const field of fields) {
        const raw = answersObj[field.fieldName];
        const hasValue = raw !== undefined && raw !== null && String(raw).trim() !== "";
        if (field.required) totalRequired++;

        if (!hasValue) {
            if (field.required) {
                missingFields.push(field.fieldLabel || field.fieldName);
                checklist.push({
                    label: field.fieldLabel || field.fieldName,
                    category: "field",
                    status: "missing",
                    note: "Required field not yet provided"
                });
            }
            continue;
        }

        const validation = validateFieldValue(field, raw);
        if (!validation.valid) {
            invalidFields.push(`${field.fieldLabel}: ${validation.error}`);
            checklist.push({
                label: field.fieldLabel || field.fieldName,
                category: "validation",
                status: "invalid",
                note: validation.error
            });
            continue;
        }

        if (field.required) filledRequired++;

        const source = sourcesObj[field.fieldName] || "manual";
        checklist.push({
            label: field.fieldLabel || field.fieldName,
            category: "field",
            status: "complete",
            note: `Populated from ${source.replace(/_/g, " ")}`
        });
    }

    const { missingDocuments, checklistItems: docChecklist } = checkDocumentRequirements(
        application.schemeId,
        application.documents || []
    );
    checklist.push(...docChecklist);

    const fieldScore = totalRequired > 0 ? (filledRequired / totalRequired) * 75 : 75;
    const totalDocChecks = docChecklist.length;
    const completedDocs = docChecklist.filter((d) => d.status === "complete").length;
    const docScore = totalDocChecks > 0 ? (completedDocs / totalDocChecks) * 25 : 25;
    const completenessScore = Math.round(Math.min(100, fieldScore + docScore));

    const summaryParts = [];
    if (missingFields.length === 0 && invalidFields.length === 0) {
        summaryParts.push(`All ${totalRequired} required fields are completed and validated.`);
    } else {
        if (missingFields.length > 0) {
            summaryParts.push(`${missingFields.length} required field(s) missing.`);
        }
        if (invalidFields.length > 0) {
            summaryParts.push(`${invalidFields.length} field(s) need correction.`);
        }
    }
    if (missingDocuments.length > 0) {
        summaryParts.push(`${missingDocuments.length} supporting document reference(s) missing.`);
    } else if (totalDocChecks > 0) {
        summaryParts.push("All checked supporting document references are attached.");
    }

    return {
        completenessScore,
        filledRequired,
        totalRequired,
        missingFields,
        invalidFields,
        missingDocuments,
        checklist,
        summary: summaryParts.join(" "),
        preparedAt: new Date()
    };
}

/**
 * Extracts structured values from confirmed profile, confirmed documents, or natural-language text
 * and maps ONLY known values to empty form fields (never invents guesses).
 */
function mapSourceDataToFields(fields, sourceMap, existingAnswers = {}, sourceTag = "profile") {
    const updates = {};
    const sources = {};
    const hasSeparateFullName = fields.some((f) => f.fieldName === "fullName");

    for (const field of fields) {
        const currentVal = existingAnswers[field.fieldName];
        if (currentVal !== undefined && currentVal !== null && String(currentVal).trim() !== "") {
            continue;
        }

        // Do not overwrite a separate studentName field with the parent's fullName
        if (field.fieldName === "studentName" && hasSeparateFullName && !sourceMap.studentName) {
            continue;
        }

        const canonical = resolveCanonicalKey(field.fieldName, field.fieldLabel);
        let candidate = undefined;

        if (sourceMap[field.fieldName] !== undefined && String(sourceMap[field.fieldName]).trim() !== "") {
            candidate = sourceMap[field.fieldName];
        } else if (canonical && sourceMap[canonical] !== undefined && String(sourceMap[canonical]).trim() !== "") {
            candidate = sourceMap[canonical];
        }

        if (candidate !== undefined && candidate !== null && String(candidate).trim() !== "") {
            const valStr = maskSensitiveNumbers(String(candidate).trim());
            updates[field.fieldName] = valStr;
            sources[field.fieldName] = sourceTag;
        }
    }

    return { updates, sources };
}

function extractAnswersFromFreeText(text, fields, existingAnswers = {}) {
    const { extractedFields } = extractStructuredFields(text);
    const dynamic = { ...extractedFields };

    // Additional conversational patterns ("my name is ...", "I live in ...", "income is 1.5 lakh")
    const raw = String(text || "").trim();

    const nameMatch = raw.match(/(?:my name is|i am|నా పేరు)\s+([A-Za-z\u0C00-\u0C7F][A-Za-z\u0C00-\u0C7F\s.]{2,45}?)(?=[.,;\n]|and\b|my\b|from\b|age\b|income\b|mobile\b|$)/i);
    if (nameMatch && !dynamic.fullName) {
        dynamic.fullName = nameMatch[1].trim();
    }

    const phoneMatch = raw.match(/(?:^|[^\d])([6-9]\d{9})(?:[^\d]|$)/);
    if (phoneMatch && !dynamic.mobileNumber) {
        dynamic.mobileNumber = phoneMatch[1];
    }

    const ageMatch = raw.match(/\b(?:age|aged|i am|i'm)\s+(\d{1,2})\b(?:\s*(?:years?|yrs?|old))?/i);
    if (ageMatch && !dynamic.age) {
        dynamic.age = ageMatch[1];
    }

    const incomeLakhMatch = raw.match(/(?:income|earning|salary)[^\d]{0,16}(\d+(?:\.\d+)?)\s*(lakhs?|lacs?|k|thousand)?/i);
    if (incomeLakhMatch && !dynamic.annualIncome) {
        let num = Number(incomeLakhMatch[1]);
        const unit = (incomeLakhMatch[2] || "").toLowerCase();
        if (/lakh|lac/.test(unit)) num *= 100000;
        else if (/k|thousand/.test(unit)) num *= 1000;
        if (Number.isFinite(num) && num >= 1000) {
            dynamic.annualIncome = String(Math.round(num));
        }
    }

    const districtMatch = raw.match(/(?:live in|from|district is)\s+([A-Za-z\s]{3,25}?)(?=[.,;\n]|mandal|and\b|my\b|district\b|$)/i);
    if (districtMatch && !dynamic.district) {
        dynamic.district = districtMatch[1].trim();
    }

    return mapSourceDataToFields(fields, dynamic, existingAnswers, "voice");
}

function getNextMissingFieldIndex(fields, answersObj = {}) {
    for (let i = 0; i < fields.length; i++) {
        const val = answersObj[fields[i].fieldName];
        if (val === undefined || val === null || String(val).trim() === "") {
            return i;
        }
    }
    return fields.length;
}

module.exports = {
    STATUS_LABELS,
    getStatusLabel,
    generateReferenceNumber,
    buildCompletionAnnouncement,
    validateFieldValue,
    makeQuestion,
    checkDocumentRequirements,
    buildAIPreparation,
    mapSourceDataToFields,
    extractAnswersFromFreeText,
    getNextMissingFieldIndex
};
