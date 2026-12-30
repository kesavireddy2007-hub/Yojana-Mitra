/**
 * Safely extracts structured personal/household fields from OCR text.
 * Never persists full Aadhaar numbers or full bank account numbers —
 * any 12-digit ID-like pattern is masked to last 4 digits only.
 */

function maskSensitiveNumbers(text) {
    let sanitized = String(text || "");
    // Mask 12-digit Aadhaar-like numbers (with optional spaces/dashes)
    sanitized = sanitized.replace(
        /\b(\d{4})[\s-]?(\d{4})[\s-]?(\d{4})\b/g,
        "XXXX-XXXX-$3"
    );
    // Mask long bank account numbers (11–18 digits)
    sanitized = sanitized.replace(
        /\b(\d{7,14})(\d{4})\b/g,
        (_, __, last4) => `XXXX-XXXX-${last4}`
    );
    return sanitized;
}

function cleanValue(raw) {
    return String(raw || "")
        .replace(/^[\s:;,\-–—|]+/, "")
        .replace(/[\s|]+$/, "")
        .replace(/\s{2,}/g, " ")
        .trim();
}

function normalizeDateString(raw) {
    const cleaned = cleanValue(raw);
    // DD/MM/YYYY or DD-MM-YYYY -> YYYY-MM-DD
    const dmy = cleaned.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
    if (dmy) {
        const d = dmy[1].padStart(2, "0");
        const m = dmy[2].padStart(2, "0");
        const y = dmy[3];
        if (Number(m) >= 1 && Number(m) <= 12 && Number(d) >= 1 && Number(d) <= 31) {
            return `${y}-${m}-${d}`;
        }
    }
    const ymd = cleaned.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})$/);
    if (ymd) {
        return `${ymd[1]}-${ymd[2].padStart(2, "0")}-${ymd[3].padStart(2, "0")}`;
    }
    return cleaned;
}

function computeAgeFromDob(dobStr) {
    if (!dobStr) return null;
    const d = new Date(dobStr);
    if (Number.isNaN(d.getTime())) return null;
    const now = new Date();
    let age = now.getFullYear() - d.getFullYear();
    const m = now.getMonth() - d.getMonth();
    if (m < 0 || (m === 0 && now.getDate() < d.getDate())) {
        age--;
    }
    return age >= 0 && age <= 120 ? age : null;
}

function inferDocumentType(fileName = "", text = "") {
    const combined = `${fileName} ${text}`.toLowerCase();
    if (/aadhaar|aadhar|uidai|demo-id/.test(combined)) return "aadhaar_mock";
    if (/ration|rice card|food security|pds|bpl/.test(combined)) return "ration_card_mock";
    if (/income\s*cert|annual\s*income|meeseva.*income/.test(combined)) return "income_certificate_mock";
    if (/caste\s*cert|community\s*cert|sc\/st|obc|bc/.test(combined)) return "caste_certificate_mock";
    if (/pattadar|land\s*record|adangal|1b|passbook.*land|survey\s*no/.test(combined)) return "land_record_mock";
    if (/bank|ifsc|account\s*no|passbook/.test(combined)) return "bank_passbook_mock";
    if (/bonafide|school|college|admission|study\s*cert/.test(combined)) return "school_certificate_mock";
    if (/birth\s*cert|age\s*proof|ssc/.test(combined)) return "age_proof_mock";
    return "other";
}

function extractStructuredFields(rawText, documentType = "other") {
    const maskedText = maskSensitiveNumbers(rawText);
    const fields = {};

    const patterns = [
        {
            key: "fullName",
            regex: /(?:applicant\s*name|full\s*name|beneficiary\s*name|student\s*name|holder\s*name|name)\s*[:\-]\s*([A-Za-z\u0C00-\u0C7F][A-Za-z\u0C00-\u0C7F\s.]{2,60}?)(?=\s*(?:\r?\n|,|father|mother|dob|date|gender|mobile|phone|age|address|income|district|id|card|$))/i
        },
        {
            key: "fatherName",
            regex: /(?:father(?:'s)?\s*name|husband(?:'s)?\s*name|s\/o|d\/o|w\/o|guardian(?:\s*name)?)\s*[:\-]?\s*([A-Za-z\u0C00-\u0C7F][A-Za-z\u0C00-\u0C7F\s.]{2,60}?)(?=\s*(?:\r?\n|,|dob|date|gender|mobile|phone|age|address|income|district|$))/i
        },
        {
            key: "dateOfBirth",
            regex: /(?:date\s*of\s*birth|dob|birth\s*date)\s*[:\-]?\s*(\d{1,4}[\/\-]\d{1,2}[\/\-]\d{1,4})/i
        },
        {
            key: "age",
            regex: /\bage\s*[:\-]\s*(\d{1,3})\b/i
        },
        {
            key: "gender",
            regex: /(?:gender|sex)\s*[:\-]\s*(male|female|transgender|other)/i
        },
        {
            key: "mobileNumber",
            regex: /(?:mobile(?:\s*number|\s*no)?|phone(?:\s*number|\s*no)?|contact(?:\s*no)?)\s*[:\-]?\s*(?:\+91[\s\-]?)?([6-9]\d{9})\b/i
        },
        {
            key: "annualIncome",
            regex: /(?:annual\s*(?:family\s*)?income|yearly\s*income|income)\s*[:\-]?\s*(?:rs\.?|inr|₹)?\s*([\d,]{4,10})/i
        },
        {
            key: "address",
            regex: /(?:residential\s*address|permanent\s*address|address)\s*[:\-]\s*([^\r\n]{6,140})/i
        },
        {
            key: "district",
            regex: /district\s*[:\-]\s*([A-Za-z\s]{3,40}?)(?=\s*(?:\r?\n|,|mandal|pin|state|village|ward|$))/i
        },
        {
            key: "mandal",
            regex: /mandal\s*[:\-]\s*([A-Za-z\s]{3,40}?)(?=\s*(?:\r?\n|,|district|pin|state|village|ward|$))/i
        },
        {
            key: "villageOrWard",
            regex: /(?:village|ward|sachivalayam)\s*[:\-]\s*([A-Za-z0-9\s\-]{2,40}?)(?=\s*(?:\r?\n|,|mandal|district|pin|state|$))/i
        },
        {
            key: "category",
            regex: /(?:category|caste|community)\s*[:\-]\s*(SC|ST|BC[\-\s]?[A-E]?|EBC|OC|Kapu|Minority|General)/i
        },
        {
            key: "occupation",
            regex: /(?:occupation|profession|trade)\s*[:\-]\s*([A-Za-z\s]{3,40}?)(?=\s*(?:\r?\n|,|income|address|district|$))/i
        },
        {
            key: "rationCardRef",
            regex: /(?:ration\s*card(?:\s*no|\s*number)?|rice\s*card(?:\s*no|\s*number)?)\s*[:\-]\s*([A-Z0-9\-]{5,24})/i
        },
        {
            key: "rationCardType",
            regex: /(white|pink|bpl|apl)\s*(?:ration|rice)?\s*card/i
        },
        {
            key: "landExtent",
            regex: /(?:land\s*(?:area|extent)|total\s*acres)\s*[:\-]\s*([\d.]+\s*(?:acres?|ac|cents?|hectares?)?)/i
        },
        {
            key: "course",
            regex: /(?:course|class|program|degree)\s*[:\-]\s*([A-Za-z0-9.\s\-]{2,40}?)(?=\s*(?:\r?\n|,|college|school|year|income|$))/i
        },
        {
            key: "institution",
            regex: /(?:college|school|institution)\s*[:\-]\s*([A-Za-z0-9.,\s\-]{3,70}?)(?=\s*(?:\r?\n|course|class|year|district|$))/i
        }
    ];

    for (const { key, regex } of patterns) {
        const match = maskedText.match(regex);
        if (match && match[1]) {
            let val = cleanValue(match[1]);
            if (key === "dateOfBirth") {
                val = normalizeDateString(val);
            } else if (key === "annualIncome") {
                val = val.replace(/,/g, "");
            } else if (key === "gender") {
                val = val.toLowerCase();
            } else if (key === "rationCardType") {
                val = val.charAt(0).toUpperCase() + val.slice(1).toLowerCase() + " Card";
            }
            if (val) {
                fields[key] = val;
            }
        }
    }

    // Extract ONLY masked last-4 reference (never full Aadhaar/bank number)
    const maskedIdMatch = maskedText.match(/XXXX-XXXX-(\d{4})/);
    if (maskedIdMatch) {
        fields.idRefMasked = `DEMO-XXXX-${maskedIdMatch[1]}`;
    }

    if (!fields.age && fields.dateOfBirth) {
        const age = computeAgeFromDob(fields.dateOfBirth);
        if (age !== null) {
            fields.age = String(age);
        }
    }

    if (documentType === "ration_card_mock" && fields.rationCardRef && !fields.hasRationCard) {
        fields.hasRationCard = "true";
    }

    if (documentType === "bank_passbook_mock" && /ifsc|bank|passbook/i.test(maskedText)) {
        fields.bankLinked = "true";
    }

    return {
        maskedText: maskedText.slice(0, 4000),
        extractedFields: fields,
        confidenceNote:
            Object.keys(fields).length > 0
                ? "Please review and confirm every extracted value before saving."
                : "Text was read, but no structured fields were auto-matched. You can enter or correct values manually."
    };
}

/**
 * Canonical synonym table mapping citizen profile / OCR keys to arbitrary form fieldNames/labels.
 */
const FIELD_SYNONYMS = {
    fullName: ["fullname", "full_name", "applicantname", "applicant_name", "name", "beneficiaryname", "beneficiary_name", "studentname", "student_name", "mothername"],
    fatherName: ["fathername", "father_name", "fatherorhusbandname", "guardianname", "guardian_name", "husbandname", "spousename"],
    dateOfBirth: ["dateofbirth", "date_of_birth", "dob", "birthdate", "birth_date"],
    age: ["age", "applicantage", "applicant_age"],
    gender: ["gender", "sex"],
    mobileNumber: ["mobilenumber", "mobile_number", "mobile", "phone", "phonenumber", "phone_number", "contactnumber", "contact_number"],
    address: ["address", "residentialaddress", "residential_address", "permanentaddress", "permanent_address", "homeaddress"],
    district: ["district", "districtname"],
    mandal: ["mandal", "mandalname"],
    villageOrWard: ["village", "ward", "villageorward", "sachivalayam", "village_ward"],
    areaType: ["areatype", "area_type", "ruralorurban", "locationtype"],
    occupation: ["occupation", "profession", "trade", "worktype", "traditionaltrade"],
    annualIncome: ["annualincome", "annual_income", "familyincome", "family_income", "income", "yearlyincome"],
    category: ["category", "caste", "community", "socialcategory"],
    rationCardRef: ["rationcard", "rationcardnumber", "ration_card_number", "ricecardnumber", "rationcardref", "ration_card_ref"],
    idRefMasked: ["aadhaar", "aadhar", "aadhaarref", "aadhaarnumber", "idproof", "idnumber", "idrefmasked", "identityref"],
    landExtent: ["landextent", "landarea", "land_extent", "land_records", "acres", "surveynumber"],
    course: ["course", "class", "studylevel", "courseandcollege"],
    institution: ["institution", "college", "school", "collegename", "schoolname"],
    bankLinked: ["banklinked", "bank_linked", "bankaccountstatus", "bankdetails"]
};

function normalizeKey(value) {
    return String(value || "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

function resolveCanonicalKey(fieldName, fieldLabel = "") {
    const candidates = [normalizeKey(fieldName), normalizeKey(fieldLabel)];
    for (const [canonical, synonyms] of Object.entries(FIELD_SYNONYMS)) {
        if (candidates.some((c) => c && (synonyms.includes(c) || c === normalizeKey(canonical)))) {
            return canonical;
        }
    }
    // Partial match fallback for descriptive labels
    const combined = `${fieldName} ${fieldLabel}`.toLowerCase();
    if (/father|husband|guardian/.test(combined)) return "fatherName";
    if (/date of birth|\bdob\b|birth date/.test(combined)) return "dateOfBirth";
    if (/mobile|phone|contact/.test(combined)) return "mobileNumber";
    if (/annual.*income|family.*income|\bincome\b/.test(combined)) return "annualIncome";
    if (/ration.*card|rice.*card/.test(combined)) return "rationCardRef";
    if (/aadhaar|aadhar|identity.*ref/.test(combined)) return "idRefMasked";
    if (/address/.test(combined)) return "address";
    if (/district/.test(combined)) return "district";
    if (/mandal/.test(combined)) return "mandal";
    if (/village|ward/.test(combined)) return "villageOrWard";
    if (/gender|sex/.test(combined)) return "gender";
    if (/caste|community|category/.test(combined)) return "category";
    if (/occupation|trade|profession/.test(combined)) return "occupation";
    if (/land|acre|pattadar/.test(combined)) return "landExtent";
    if (/college|school|institution/.test(combined)) return "institution";
    if (/course|class|grade/.test(combined)) return "course";
    if (/\bage\b/.test(combined)) return "age";
    if (/applicant.*name|full.*name|beneficiary.*name|\bname\b/.test(combined)) return "fullName";
    return null;
}

module.exports = {
    maskSensitiveNumbers,
    inferDocumentType,
    extractStructuredFields,
    resolveCanonicalKey,
    computeAgeFromDob,
    normalizeDateString
};
