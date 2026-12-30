/**
 * Idempotent Demo Data Seeder for Yojana Mithra (Hackathon Demonstration)
 *
 * IMPORTANT:
 * - ALL records created here are clearly flagged with isMockData: true.
 * - NO real Aadhaar numbers, bank account numbers, or sensitive citizen data are used.
 * - Run with: node backend/scripts/seedDemoData.js
 */

const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });

const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const Staff = require("../models/Staff");
const Citizen = require("../models/Citizen");
const CitizenDocument = require("../models/CitizenDocument");
const ApplicationForm = require("../models/ApplicationForm");
const CitizenApplication = require("../models/CitizenApplication");
const ActivityLog = require("../models/ActivityLog");
const { buildAIPreparation, getStatusLabel } = require("../services/applicationAutomationService");

const STAFF_EMAIL = "staff.demo@yojanamithra.demo";
const STAFF_PASSWORD = "StaffDemo@2026!";

const CITIZEN_PASSWORD = "CitizenDemo@2026!";

const DEMO_CITIZENS = [
    {
        name: "Lakshmi Devi",
        email: "lakshmi.demo@yojanamithra.demo",
        phone: "9848011223",
        preferredLanguage: "te-IN",
        profile: {
            fullName: "Lakshmi Devi",
            fatherName: "Venkateswara Rao",
            dateOfBirth: "1988-06-14",
            age: 38,
            gender: "female",
            mobileNumber: "9848011223",
            address: "D.No 4-12-8, Gandhi Nagar Main Road, Kankipadu",
            district: "Krishna",
            mandal: "Kankipadu",
            villageOrWard: "Kankipadu - Ward 4",
            areaType: "rural",
            occupation: "Farmer",
            occupations: ["farmer"],
            annualIncome: 145000,
            category: "BC-B",
            hasRationCard: true,
            rationCardType: "White Card (DEMO)",
            rationCardRef: "MOCK-RC-AP-2026-0142",
            hasSchoolChild: true,
            isWidow: false,
            isSingleWoman: false,
            hasDisability: false,
            isGovtEmployee: false,
            isTaxPayer: false,
            idRefMasked: "DEMO-XXXX-4821",
            bankLinked: true,
            state: "AP"
        }
    },
    {
        name: "Ravi Kumar",
        email: "ravi.demo@yojanamithra.demo",
        phone: "9440122334",
        preferredLanguage: "en-IN",
        profile: {
            fullName: "Ravi Kumar",
            fatherName: "Srinivasa Rao",
            dateOfBirth: "2005-03-22",
            age: 21,
            gender: "male",
            mobileNumber: "9440122334",
            address: "Flat 2B, Sai Nilayam, Benz Circle, Vijayawada",
            district: "NTR",
            mandal: "Vijayawada Urban",
            villageOrWard: "Ward 12",
            areaType: "urban",
            occupation: "Student",
            occupations: ["student"],
            annualIncome: 185000,
            category: "SC",
            hasRationCard: true,
            rationCardType: "White Card (DEMO)",
            rationCardRef: "MOCK-RC-AP-2026-0819",
            hasSchoolChild: false,
            isWidow: false,
            isSingleWoman: false,
            hasDisability: false,
            isGovtEmployee: false,
            isTaxPayer: false,
            idRefMasked: "DEMO-XXXX-7392",
            bankLinked: true,
            state: "AP"
        }
    },
    {
        name: "Narayana Rao",
        email: "narayana.demo@yojanamithra.demo",
        phone: "9949033445",
        preferredLanguage: "te-IN",
        profile: {
            fullName: "Narayana Rao",
            fatherName: "Subba Rao",
            dateOfBirth: "1960-01-10",
            age: 66,
            gender: "male",
            mobileNumber: "9949033445",
            address: "H.No 2-45, Ramalayam Street, Mangalagiri",
            district: "Guntur",
            mandal: "Mangalagiri",
            villageOrWard: "Ward 7",
            areaType: "rural",
            occupation: "Retired Artisan",
            occupations: ["artisan"],
            annualIncome: 72000,
            category: "OC",
            hasRationCard: true,
            rationCardType: "White Card (DEMO)",
            rationCardRef: "MOCK-RC-AP-2026-0305",
            hasSchoolChild: false,
            isWidow: false,
            isSingleWoman: false,
            hasDisability: false,
            isGovtEmployee: false,
            isTaxPayer: false,
            idRefMasked: "DEMO-XXXX-5510",
            bankLinked: true,
            state: "AP"
        }
    }
];

const DEMO_FORMS = [
    {
        schemeId: "annadata-sukhibhava",
        schemeName: "Annadata Sukhibhava (with PM-KISAN)",
        formTitle: "Annadata Sukhibhava Farmer Support Form (DEMO)",
        description: "Demo structured application form for AP farmer welfare & PM-KISAN assistance.",
        documentId: "demo-form-annadata-sukhibhava",
        fields: [
            { fieldName: "fullName", fieldLabel: "Applicant Full Name", fieldType: "text", required: true },
            { fieldName: "fatherName", fieldLabel: "Father / Guardian Name", fieldType: "text", required: true },
            { fieldName: "mobileNumber", fieldLabel: "Mobile Number", fieldType: "number", required: true },
            { fieldName: "district", fieldLabel: "District", fieldType: "text", required: true },
            { fieldName: "mandal", fieldLabel: "Mandal", fieldType: "text", required: true },
            { fieldName: "villageOrWard", fieldLabel: "Village / Ward", fieldType: "text", required: true },
            { fieldName: "landExtent", fieldLabel: "Agricultural Land Extent (Acres)", fieldType: "text", required: true },
            { fieldName: "annualIncome", fieldLabel: "Annual Family Income (INR)", fieldType: "number", required: true },
            { fieldName: "rationCardRef", fieldLabel: "Ration / Rice Card Reference (DEMO)", fieldType: "text", required: true },
            { fieldName: "idRefMasked", fieldLabel: "ID Proof Reference (DEMO Masked)", fieldType: "text", required: true }
        ]
    },
    {
        schemeId: "thalliki-vandanam",
        schemeName: "Thalliki Vandanam",
        formTitle: "Thalliki Vandanam Education Support Form (DEMO)",
        description: "Demo structured form for mothers/guardians of school-going children.",
        documentId: "demo-form-thalliki-vandanam",
        fields: [
            { fieldName: "fullName", fieldLabel: "Mother / Guardian Full Name", fieldType: "text", required: true },
            { fieldName: "mobileNumber", fieldLabel: "Mobile Number", fieldType: "number", required: true },
            { fieldName: "address", fieldLabel: "Residential Address", fieldType: "text", required: true },
            { fieldName: "district", fieldLabel: "District", fieldType: "text", required: true },
            { fieldName: "studentName", fieldLabel: "Student Full Name", fieldType: "text", required: true },
            { fieldName: "course", fieldLabel: "Current Class / Grade", fieldType: "text", required: true },
            { fieldName: "institution", fieldLabel: "School / Junior College Name", fieldType: "text", required: true },
            { fieldName: "annualIncome", fieldLabel: "Annual Family Income (INR)", fieldType: "number", required: true },
            { fieldName: "rationCardRef", fieldLabel: "White Ration Card Reference (DEMO)", fieldType: "text", required: true },
            { fieldName: "idRefMasked", fieldLabel: "ID Proof Reference (DEMO Masked)", fieldType: "text", required: true }
        ]
    },
    {
        schemeId: "ap-post-matric-scholarship",
        schemeName: "AP Post-Matric Scholarships (RTF & MTF - Jnanabhumi)",
        formTitle: "AP Post-Matric Scholarship Form (DEMO)",
        description: "Demo structured form for higher-education fee reimbursement & maintenance allowance.",
        documentId: "demo-form-post-matric-scholarship",
        fields: [
            { fieldName: "fullName", fieldLabel: "Student Full Name", fieldType: "text", required: true },
            { fieldName: "fatherName", fieldLabel: "Father / Guardian Name", fieldType: "text", required: true },
            { fieldName: "dateOfBirth", fieldLabel: "Date of Birth", fieldType: "date", required: true },
            { fieldName: "mobileNumber", fieldLabel: "Mobile Number", fieldType: "number", required: true },
            { fieldName: "category", fieldLabel: "Social Category (SC/ST/BC/EBC/Minority)", fieldType: "select", required: true, options: ["SC", "ST", "BC", "EBC", "Kapu", "Minority", "OC"] },
            { fieldName: "course", fieldLabel: "Course / Program", fieldType: "text", required: true },
            { fieldName: "institution", fieldLabel: "College / University Name", fieldType: "text", required: true },
            { fieldName: "annualIncome", fieldLabel: "Annual Family Income (INR)", fieldType: "number", required: true },
            { fieldName: "district", fieldLabel: "District", fieldType: "text", required: true },
            { fieldName: "idRefMasked", fieldLabel: "ID Proof Reference (DEMO Masked)", fieldType: "text", required: true }
        ]
    },
    {
        schemeId: "ntr-bharosa-pension",
        schemeName: "NTR Bharosa Pension Scheme",
        formTitle: "NTR Bharosa Social Security Pension Form (DEMO)",
        description: "Demo structured form for elderly, widow, disability, and vulnerable worker pensions.",
        documentId: "demo-form-ntr-bharosa-pension",
        fields: [
            { fieldName: "fullName", fieldLabel: "Applicant Full Name", fieldType: "text", required: true },
            { fieldName: "dateOfBirth", fieldLabel: "Date of Birth", fieldType: "date", required: true },
            { fieldName: "age", fieldLabel: "Age", fieldType: "number", required: true },
            { fieldName: "gender", fieldLabel: "Gender", fieldType: "select", required: true, options: ["female", "male", "transgender", "other"] },
            { fieldName: "mobileNumber", fieldLabel: "Mobile Number", fieldType: "number", required: true },
            { fieldName: "pensionCategory", fieldLabel: "Pension Category", fieldType: "select", required: true, options: ["Old Age", "Widow", "Disability", "Weaver", "Fisherman", "Single Woman"] },
            { fieldName: "address", fieldLabel: "Residential Address", fieldType: "text", required: true },
            { fieldName: "district", fieldLabel: "District", fieldType: "text", required: true },
            { fieldName: "rationCardRef", fieldLabel: "White Ration Card Reference (DEMO)", fieldType: "text", required: true },
            { fieldName: "idRefMasked", fieldLabel: "ID Proof Reference (DEMO Masked)", fieldType: "text", required: true }
        ]
    },
    {
        schemeId: "deepam-2",
        schemeName: "Deepam 2.0 Scheme",
        formTitle: "Deepam 2.0 Free LPG Cylinder Form (DEMO)",
        description: "Demo structured form for household clean cooking fuel subsidy.",
        documentId: "demo-form-deepam-2",
        fields: [
            { fieldName: "fullName", fieldLabel: "Applicant Full Name", fieldType: "text", required: true },
            { fieldName: "mobileNumber", fieldLabel: "Mobile Number", fieldType: "number", required: true },
            { fieldName: "address", fieldLabel: "Residential Address", fieldType: "text", required: true },
            { fieldName: "district", fieldLabel: "District", fieldType: "text", required: true },
            { fieldName: "rationCardRef", fieldLabel: "White Ration Card Reference (DEMO)", fieldType: "text", required: true },
            { fieldName: "lpgConsumerRef", fieldLabel: "LPG Consumer Reference (DEMO)", fieldType: "text", required: true },
            { fieldName: "idRefMasked", fieldLabel: "ID Proof Reference (DEMO Masked)", fieldType: "text", required: true }
        ]
    },
    {
        schemeId: "pm-vishwakarma",
        schemeName: "PM Vishwakarma Scheme",
        formTitle: "PM Vishwakarma Artisan Support Form (DEMO)",
        description: "Demo structured form for traditional artisans and craftspeople.",
        documentId: "demo-form-pm-vishwakarma",
        fields: [
            { fieldName: "fullName", fieldLabel: "Applicant Full Name", fieldType: "text", required: true },
            { fieldName: "age", fieldLabel: "Age", fieldType: "number", required: true },
            { fieldName: "mobileNumber", fieldLabel: "Mobile Number", fieldType: "number", required: true },
            { fieldName: "occupation", fieldLabel: "Traditional Trade / Craft", fieldType: "text", required: true },
            { fieldName: "address", fieldLabel: "Residential Address", fieldType: "text", required: true },
            { fieldName: "district", fieldLabel: "District", fieldType: "text", required: true },
            { fieldName: "idRefMasked", fieldLabel: "ID Proof Reference (DEMO Masked)", fieldType: "text", required: true }
        ]
    }
];

async function seed() {
    if (!process.env.MONGODB_URI) {
        throw new Error("MONGODB_URI is missing in backend/.env");
    }

    await mongoose.connect(process.env.MONGODB_URI);
    console.log("Connected to MongoDB for demo seeding...");

    // 1. Seed Staff Demo Account
    let staff = await Staff.findOne({ email: STAFF_EMAIL });
    if (!staff) {
        const staffHash = await bcrypt.hash(STAFF_PASSWORD, 12);
        staff = await Staff.create({
            name: "Anitha Reddy (Demo Staff)",
            email: STAFF_EMAIL,
            passwordHash: staffHash,
            role: "staff",
            sachivalayamName: "Ward 12 Sachivalayam, Vijayawada (DEMO)",
            employeeCode: "SACH-DEMO-012",
            isMockData: true,
            isActive: true
        });
        console.log("Created demo staff account:", STAFF_EMAIL);
    } else {
        console.log("Demo staff account already exists:", STAFF_EMAIL);
    }

    // 2. Seed Citizen Demo Accounts
    const citizenHash = await bcrypt.hash(CITIZEN_PASSWORD, 12);
    const citizenMap = new Map();

    for (const data of DEMO_CITIZENS) {
        let citizen = await Citizen.findOne({ email: data.email });
        if (!citizen) {
            citizen = await Citizen.create({
                name: data.name,
                email: data.email,
                phone: data.phone,
                passwordHash: citizenHash,
                role: "citizen",
                preferredLanguage: data.preferredLanguage,
                profile: data.profile,
                profileConfirmedAt: new Date(Date.now() - 86400000 * 3),
                isMockData: true,
                isActive: true
            });
            console.log("Created demo citizen:", data.email);
        } else {
            console.log("Demo citizen already exists:", data.email);
        }
        citizenMap.set(data.email, citizen);
    }

    // 3. Seed Structured Demo Application Forms
    const formMap = new Map();
    for (const f of DEMO_FORMS) {
        let form = await ApplicationForm.findOne({ documentId: f.documentId });
        if (!form) {
            form = await ApplicationForm.create({
                schemeId: f.schemeId,
                schemeName: f.schemeName,
                formTitle: f.formTitle,
                description: f.description,
                originalFileName: `${f.schemeId}-demo-form.pdf`,
                documentId: f.documentId,
                encryptionMetadata: {
                    iv: "000000000000000000000000",
                    authTag: "00000000000000000000000000000000",
                    algorithm: "aes-256-gcm"
                },
                mimeType: "application/pdf",
                fileSize: 2048,
                fields: f.fields,
                uploadedBy: staff._id,
                isActive: true
            });
            console.log("Created demo form:", f.schemeId);
        } else {
            form.fields = f.fields;
            form.isActive = true;
            await form.save();
        }
        formMap.set(f.schemeId, form);
    }

    // 4. Seed Sample Mock Documents (metadata only — NO real sensitive data!)
    const lakshmi = citizenMap.get("lakshmi.demo@yojanamithra.demo");
    const ravi = citizenMap.get("ravi.demo@yojanamithra.demo");
    const narayana = citizenMap.get("narayana.demo@yojanamithra.demo");

    async function ensureMockDoc(citizen, docData) {
        const existing = await CitizenDocument.findOne({
            citizenId: citizen._id,
            originalFileName: docData.originalFileName
        });
        if (existing) return existing;
        return CitizenDocument.create({
            citizenId: citizen._id,
            storageType: "mock_metadata",
            source: "demo_seed",
            confirmationStatus: "confirmed",
            confirmedAt: new Date(Date.now() - 86400000 * 2),
            isMockData: true,
            ...docData
        });
    }

    const lakshmiDocs = [
        await ensureMockDoc(lakshmi, {
            documentType: "aadhaar_mock",
            label: "Identity Proof (DEMO Masked)",
            originalFileName: "lakshmi_demo_id_masked.pdf",
            mimeType: "application/pdf",
            fileSize: 12450,
            extractedFields: { fullName: "Lakshmi Devi", dateOfBirth: "1988-06-14", gender: "female", idRefMasked: "DEMO-XXXX-4821" },
            confidenceNote: "MOCK DATA — Pre-confirmed demo reference only."
        }),
        await ensureMockDoc(lakshmi, {
            documentType: "ration_card_mock",
            label: "White Ration / Rice Card (DEMO)",
            originalFileName: "lakshmi_demo_ration_card.pdf",
            mimeType: "application/pdf",
            fileSize: 15800,
            extractedFields: { rationCardRef: "MOCK-RC-AP-2026-0142", rationCardType: "White Card (DEMO)", district: "Krishna" },
            confidenceNote: "MOCK DATA — Pre-confirmed demo reference only."
        }),
        await ensureMockDoc(lakshmi, {
            documentType: "land_record_mock",
            label: "Pattadar Land Passbook (DEMO)",
            originalFileName: "lakshmi_demo_land_record.pdf",
            mimeType: "application/pdf",
            fileSize: 22100,
            extractedFields: { fullName: "Lakshmi Devi", landExtent: "2.4 acres", mandal: "Kankipadu", district: "Krishna" },
            confidenceNote: "MOCK DATA — Pre-confirmed demo reference only."
        }),
        await ensureMockDoc(lakshmi, {
            documentType: "bank_passbook_mock",
            label: "Bank Passbook Reference (DEMO)",
            originalFileName: "lakshmi_demo_bank_ref.png",
            mimeType: "image/png",
            fileSize: 8400,
            extractedFields: { fullName: "Lakshmi Devi", bankLinked: "true" },
            confidenceNote: "MOCK DATA — No real bank account number stored."
        })
    ];

    const raviDocs = [
        await ensureMockDoc(ravi, {
            documentType: "aadhaar_mock",
            label: "Identity Proof (DEMO Masked)",
            originalFileName: "ravi_demo_id_masked.pdf",
            mimeType: "application/pdf",
            fileSize: 11200,
            extractedFields: { fullName: "Ravi Kumar", dateOfBirth: "2005-03-22", gender: "male", idRefMasked: "DEMO-XXXX-7392" },
            confidenceNote: "MOCK DATA — Pre-confirmed demo reference only."
        }),
        await ensureMockDoc(ravi, {
            documentType: "income_certificate_mock",
            label: "Income Certificate (DEMO)",
            originalFileName: "ravi_demo_income_cert.pdf",
            mimeType: "application/pdf",
            fileSize: 14100,
            extractedFields: { fullName: "Ravi Kumar", annualIncome: "185000", district: "NTR" },
            confidenceNote: "MOCK DATA — Pre-confirmed demo reference only."
        }),
        await ensureMockDoc(ravi, {
            documentType: "school_certificate_mock",
            label: "College Bonafide Certificate (DEMO)",
            originalFileName: "ravi_demo_college_bonafide.pdf",
            mimeType: "application/pdf",
            fileSize: 18600,
            extractedFields: { fullName: "Ravi Kumar", course: "B.Tech CSE (3rd Year)", institution: "AP Demo Engineering College" },
            confidenceNote: "MOCK DATA — Pre-confirmed demo reference only."
        })
    ];

    const narayanaDocs = [
        await ensureMockDoc(narayana, {
            documentType: "aadhaar_mock",
            label: "Identity Proof (DEMO Masked)",
            originalFileName: "narayana_demo_id_masked.pdf",
            mimeType: "application/pdf",
            fileSize: 10900,
            extractedFields: { fullName: "Narayana Rao", dateOfBirth: "1960-01-10", age: "66", idRefMasked: "DEMO-XXXX-5510" },
            confidenceNote: "MOCK DATA — Pre-confirmed demo reference only."
        }),
        await ensureMockDoc(narayana, {
            documentType: "age_proof_mock",
            label: "Age Proof Record (DEMO)",
            originalFileName: "narayana_demo_age_proof.pdf",
            mimeType: "application/pdf",
            fileSize: 9800,
            extractedFields: { dateOfBirth: "1960-01-10", age: "66" },
            confidenceNote: "MOCK DATA — Pre-confirmed demo reference only."
        })
    ];

    // 5. Seed Sample Applications Across Realistic Demo Statuses
    const sampleApps = [
        {
            referenceNumber: "YM-DEMO-2026-100101",
            citizen: lakshmi,
            schemeId: "annadata-sukhibhava",
            status: "submitted_demo",
            daysAgo: 0.2,
            answers: {
                fullName: "Lakshmi Devi",
                fatherName: "Venkateswara Rao",
                mobileNumber: "9848011223",
                district: "Krishna",
                mandal: "Kankipadu",
                villageOrWard: "Kankipadu - Ward 4",
                landExtent: "2.4 acres",
                annualIncome: "145000",
                rationCardRef: "MOCK-RC-AP-2026-0142",
                idRefMasked: "DEMO-XXXX-4821"
            },
            fieldSources: {
                fullName: "profile",
                fatherName: "profile",
                mobileNumber: "profile",
                district: "ocr",
                mandal: "ocr",
                villageOrWard: "profile",
                landExtent: "ocr",
                annualIncome: "voice",
                rationCardRef: "ocr",
                idRefMasked: "ocr"
            },
            docs: lakshmiDocs
        },
        {
            referenceNumber: "YM-DEMO-2026-100102",
            citizen: ravi,
            schemeId: "ap-post-matric-scholarship",
            status: "awaiting_verification",
            daysAgo: 1,
            answers: {
                fullName: "Ravi Kumar",
                fatherName: "Srinivasa Rao",
                dateOfBirth: "2005-03-22",
                mobileNumber: "9440122334",
                category: "SC",
                course: "B.Tech CSE (3rd Year)",
                institution: "AP Demo Engineering College",
                annualIncome: "185000",
                district: "NTR",
                idRefMasked: "DEMO-XXXX-7392"
            },
            fieldSources: {
                fullName: "profile",
                fatherName: "profile",
                dateOfBirth: "ocr",
                mobileNumber: "profile",
                category: "profile",
                course: "ocr",
                institution: "ocr",
                annualIncome: "ocr",
                district: "profile",
                idRefMasked: "ocr"
            },
            docs: raviDocs,
            staffNote: "Initial AI completeness check passed. Queued for demo verification."
        },
        {
            referenceNumber: "YM-DEMO-2026-100103",
            citizen: lakshmi,
            schemeId: "thalliki-vandanam",
            status: "missing_documents",
            daysAgo: 2,
            answers: {
                fullName: "Lakshmi Devi",
                mobileNumber: "9848011223",
                address: "D.No 4-12-8, Gandhi Nagar Main Road, Kankipadu",
                district: "Krishna",
                studentName: "Kavya Sri",
                course: "Class 8",
                institution: "ZPH School Kankipadu (DEMO)",
                annualIncome: "145000",
                rationCardRef: "MOCK-RC-AP-2026-0142",
                idRefMasked: "DEMO-XXXX-4821"
            },
            fieldSources: {
                fullName: "profile",
                mobileNumber: "profile",
                address: "profile",
                district: "profile",
                studentName: "voice",
                course: "voice",
                institution: "voice",
                annualIncome: "profile",
                rationCardRef: "ocr",
                idRefMasked: "ocr"
            },
            docs: [lakshmiDocs[0], lakshmiDocs[1]]
        },
        {
            referenceNumber: "YM-DEMO-2026-100104",
            citizen: narayana,
            schemeId: "ntr-bharosa-pension",
            status: "correction_requested",
            daysAgo: 3,
            answers: {
                fullName: "Narayana Rao",
                dateOfBirth: "1960-01-10",
                age: "66",
                gender: "male",
                mobileNumber: "9949033445",
                pensionCategory: "Old Age",
                address: "H.No 2-45, Ramalayam Street, Mangalagiri",
                district: "Guntur",
                rationCardRef: "MOCK-RC-AP-2026-0305",
                idRefMasked: "DEMO-XXXX-5510"
            },
            fieldSources: {
                fullName: "profile",
                dateOfBirth: "ocr",
                age: "ocr",
                gender: "profile",
                mobileNumber: "profile",
                pensionCategory: "voice",
                address: "profile",
                district: "profile",
                rationCardRef: "profile",
                idRefMasked: "ocr"
            },
            docs: narayanaDocs,
            correctionMessage: "Please upload your White Ration Card demo document reference to complete the pension checklist."
        },
        {
            referenceNumber: "YM-DEMO-2026-100105",
            citizen: lakshmi,
            schemeId: "deepam-2",
            status: "reviewed_demo",
            daysAgo: 4,
            answers: {
                fullName: "Lakshmi Devi",
                mobileNumber: "9848011223",
                address: "D.No 4-12-8, Gandhi Nagar Main Road, Kankipadu",
                district: "Krishna",
                rationCardRef: "MOCK-RC-AP-2026-0142",
                lpgConsumerRef: "MOCK-LPG-KR-8821",
                idRefMasked: "DEMO-XXXX-4821"
            },
            fieldSources: {
                fullName: "profile",
                mobileNumber: "profile",
                address: "profile",
                district: "profile",
                rationCardRef: "ocr",
                lpgConsumerRef: "voice",
                idRefMasked: "ocr"
            },
            docs: [lakshmiDocs[0], lakshmiDocs[1], lakshmiDocs[3]],
            staffNote: "Reviewed demo fields & attached references. (Demo record only — not official government approval.)"
        },
        {
            referenceNumber: "YM-DEMO-2026-100106",
            citizen: narayana,
            schemeId: "pm-vishwakarma",
            status: "completed_demo",
            daysAgo: 6,
            answers: {
                fullName: "Narayana Rao",
                age: "66",
                mobileNumber: "9949033445",
                occupation: "Carpenter (Traditional Artisan)",
                address: "H.No 2-45, Ramalayam Street, Mangalagiri",
                district: "Guntur",
                idRefMasked: "DEMO-XXXX-5510"
            },
            fieldSources: {
                fullName: "profile",
                age: "ocr",
                mobileNumber: "profile",
                occupation: "voice",
                address: "profile",
                district: "profile",
                idRefMasked: "ocr"
            },
            docs: [narayanaDocs[0]],
            staffNote: "Completed demo application record archived for hackathon demonstration."
        }
    ];

    for (const item of sampleApps) {
        const exists = await CitizenApplication.findOne({ referenceNumber: item.referenceNumber });
        if (exists) {
            console.log("Demo application already exists:", item.referenceNumber);
            continue;
        }

        const form = formMap.get(item.schemeId);
        const submittedDate = new Date(Date.now() - item.daysAgo * 86400000);
        const attachedDocs = item.docs.map((d) => ({
            documentId: d._id,
            documentType: d.documentType,
            label: d.label,
            originalFileName: d.originalFileName,
            confirmationStatus: d.confirmationStatus,
            source: d.source
        }));

        const history = [
            {
                status: "draft",
                label: "Draft Created (AI Auto-Fill)",
                actorRole: "ai_agent",
                actorName: "Yojana Mithra AI",
                note: "Auto-filled fields from confirmed citizen profile and OCR demo documents.",
                timestamp: new Date(submittedDate.getTime() - 3600000)
            },
            {
                status: "submitted_demo",
                label: "Submitted (Demo)",
                actorRole: "citizen",
                actorName: item.citizen.name,
                note: `Submitted in Yojana Mithra demo system (Ref: ${item.referenceNumber}).`,
                timestamp: submittedDate
            }
        ];

        const staffReview = {};
        if (item.status === "correction_requested") {
            history.push({
                status: "correction_requested",
                label: "Correction Requested",
                actorRole: "staff",
                actorName: staff.name,
                note: item.correctionMessage,
                timestamp: new Date(submittedDate.getTime() + 7200000)
            });
            staffReview.reviewedBy = staff._id;
            staffReview.reviewedByName = staff.name;
            staffReview.reviewedAt = new Date(submittedDate.getTime() + 7200000);
            staffReview.verificationStatus = "correction_requested";
            staffReview.notes = item.correctionMessage;
            staffReview.correctionRequest = {
                message: item.correctionMessage,
                fields: ["Ration Card Document"],
                requestedAt: new Date(submittedDate.getTime() + 7200000),
                resolvedAt: null
            };
        } else if (["reviewed_demo", "completed_demo"].includes(item.status)) {
            history.push({
                status: item.status,
                label: getStatusLabel(item.status),
                actorRole: "staff",
                actorName: staff.name,
                note: item.staffNote,
                timestamp: new Date(submittedDate.getTime() + 10800000)
            });
            staffReview.reviewedBy = staff._id;
            staffReview.reviewedByName = staff.name;
            staffReview.reviewedAt = new Date(submittedDate.getTime() + 10800000);
            staffReview.verificationStatus = item.status;
            staffReview.notes = item.staffNote;
        } else if (item.status === "awaiting_verification") {
            history.push({
                status: "awaiting_verification",
                label: "Awaiting Verification",
                actorRole: "ai_agent",
                actorName: "Yojana Mithra AI",
                note: item.staffNote,
                timestamp: new Date(submittedDate.getTime() + 1800000)
            });
        }

        const appDoc = new CitizenApplication({
            citizenId: item.citizen._id,
            applicationFormId: form._id,
            schemeId: form.schemeId,
            schemeName: form.schemeName,
            formTitle: form.formTitle,
            referenceNumber: item.referenceNumber,
            answers: item.answers,
            fieldSources: item.fieldSources,
            fieldDefinitionsSnapshot: form.fields,
            documents: attachedDocs,
            currentFieldIndex: form.fields.length,
            status: item.status,
            language: item.citizen.preferredLanguage,
            isDemoSubmission: true,
            submissionMode: "mock_demo",
            isMockData: true,
            submittedAt: submittedDate,
            citizenConfirmedAt: submittedDate,
            staffReview,
            statusHistory: history
        });

        appDoc.aiPreparation = buildAIPreparation(appDoc, form.fields);
        await appDoc.save();

        await ActivityLog.create({
            actorRole: "citizen",
            actorId: item.citizen._id,
            actorName: item.citizen.name,
            action: "demo_seed_application",
            description: `[MOCK DATA] ${item.citizen.name} — ${form.schemeName} (${getStatusLabel(item.status)}, Ref: ${item.referenceNumber})`,
            applicationId: appDoc._id,
            referenceNumber: item.referenceNumber,
            isMockData: true,
            createdAt: submittedDate
        });

        console.log("Seeded demo application:", item.referenceNumber, item.status);
    }

    console.log("\n=== SEED COMPLETE (MOCK DATA ONLY) ===");
    console.log("Staff Demo Login:    ", STAFF_EMAIL, "/", STAFF_PASSWORD);
    console.log("Citizen Demo Logins: ");
    for (const c of DEMO_CITIZENS) {
        console.log("  -", c.email, "/", CITIZEN_PASSWORD, `(${c.name})`);
    }
    await mongoose.disconnect();
}

seed().catch(async (err) => {
    console.error("Seed error:", err.message);
    await mongoose.disconnect().catch(() => {});
    process.exit(1);
});
