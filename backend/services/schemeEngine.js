const schemes = require("../data/apSchemes.json");

const AP_TERMS = [
    "andhra pradesh",
    "andhra",
    "andra",
    "ap",
    "amaravati",
    "vijayawada",
    "visakhapatnam",
    "vizag",
    "tirupati",
    "guntur",
    "kurnool",
    "nellore",
    "rajahmundry",
    "kakinada",
    "kadapa",
    "anantapur",
    "ongole",
    "eluru",
    "srikakulam",
    "vizianagaram",
    "chittoor",
    "ఆంధ్ర",
    "ఆంధ్రప్రదేశ్"
];

function includesAny(text, terms) {
    return terms.some((term) => text.includes(term));
}

function parseIndianNumber(raw, unit = "") {
    const num = Number(String(raw).replace(/,/g, ""));
    if (!Number.isFinite(num) || num <= 0) return null;
    const u = String(unit || "").toLowerCase();
    if (/lakh|lac|లక్ష/.test(u)) return Math.round(num * 100000);
    if (/thousand|k|వేల|వేయి/.test(u)) return Math.round(num * 1000);
    return Math.round(num);
}

/**
 * Extracts only minimal scheme-discovery facts from user messages (EN / TE / transliterated).
 * Never stores sensitive IDs like Aadhaar or bank numbers.
 */
function extractProfileFromText(message, currentProfile = {}) {
    const text = String(message || "").trim();
    const lower = text.toLowerCase();
    const profile = { ...currentProfile };

    // State (default hint handled softly in discovery; set explicitly if mentioned)
    if (includesAny(lower, AP_TERMS)) {
        profile.state = "AP";
    }

    // Age extraction (e.g. "I am 65 years old", "age 22", "65 ఏళ్లు", "నా వయసు 62")
    const agePatterns = [
        /\b(?:i am|i'm|age|aged)\s+(\d{1,2})\b(?:\s*(?:years?|yrs?|old))?/i,
        /\b(\d{1,2})\s*(?:years?\s*old|yrs?\s*old)\b/i,
        /(?:వయస్సు|వయసు)\s*(\d{1,2})/,
        /(\d{1,2})\s*(?:ఏళ్లు|సంవత్సరాలు|ఏండ్లు)/
    ];
    for (const pattern of agePatterns) {
        const match = text.match(pattern);
        if (match) {
            const age = Number(match[1]);
            if (age >= 1 && age <= 110) {
                profile.age = age;
                break;
            }
        }
    }

    // Annual income extraction (e.g. "income 1.5 lakh", "income is 80000", "ఆదాయం 2 లక్షలు")
    const incomePatterns = [
        /(?:income|earning|salary|family income)[^\d]{0,18}(\d+(?:[.,]\d+)?)\s*(lakhs?|lacs?|k|thousand)?/i,
        /(\d+(?:[.,]\d+)?)\s*(lakhs?|lacs?)\s*(?:per year|annual|yearly|income)?/i,
        /(?:ఆదాయం|సంపాదన)[^\d]{0,15}(\d+(?:[.,]\d+)?)\s*(లక్షలు|లక్ష|వేలు|వేల)?/,
        /(\d+(?:[.,]\d+)?)\s*(లక్షలు|లక్ష)\s*(?:ఆదాయం)?/
    ];
    for (const pattern of incomePatterns) {
        const match = text.match(pattern);
        if (match) {
            const value = parseIndianNumber(match[1], match[2]);
            if (value && value >= 5000 && value <= 50000000) {
                profile.annualIncome = value;
                break;
            }
        }
    }

    // Monthly income fallback (e.g., "10000 per month")
    if (!profile.annualIncome) {
        const monthlyMatch = text.match(/(\d{4,6})\s*(?:per month|monthly|\/month|నెలకు)/i);
        if (monthlyMatch) {
            const monthly = Number(monthlyMatch[1]);
            if (monthly >= 500 && monthly <= 500000) {
                profile.annualIncome = monthly * 12;
            }
        }
    }

    // Occupation detection
    const occupations = new Set(Array.isArray(profile.occupations) ? profile.occupations : []);
    if (includesAny(lower, ["farmer", "farming", "agriculture", "cultivator", "rythu", "raitu", "kisan", "రైతు", "రైతులు", "వ్యవసాయం", "పంట"])) {
        occupations.add("farmer");
    }
    if (includesAny(lower, ["student", "studying", "college", "degree", "btech", "polytechnic", "iti", "diploma", "pg", "విద్యార్థి", "చదువుతున్నాను", "కళాశాల", "డిగ్రీ"])) {
        occupations.add("student");
    }
    if (includesAny(lower, ["carpenter", "blacksmith", "potter", "tailor", "cobbler", "weaver", "mason", "goldsmith", "barber", "artisan", "craftsman", "sculptor", "basket", "వడ్రంగి", "కమ్మరి", "కుమ్మరి", "దర్జీ", "చేతివృత్తి", "మేస్త్రీ", "చేనేత", "స్వర్ణకారుడు"])) {
        occupations.add("artisan");
    }
    if (includesAny(lower, ["street vendor", "vendor", "hawker", "pushcart", "roadside", "tea stall", "vegetable seller", "వీధి వ్యాపారి", "తోపుడు బండి", "చిరు వ్యాపారి"])) {
        occupations.add("street_vendor");
    }
    if (includesAny(lower, ["fisherman", "fisherfolk", "fishing", "మత్స్యకార", "చేపల"])) {
        occupations.add("fisherman");
    }
    if (includesAny(lower, ["toddy tapper", "గీత కార్మిక"])) {
        occupations.add("toddy_tapper");
    }
    if (occupations.size > 0) {
        profile.occupations = Array.from(occupations);
    }

    // Gender / woman-specific cues
    if (includesAny(lower, ["woman", "female", "i am a girl", "lady", "mother", "housewife", "widow", "single woman", "మహిళ", "ఆడవారు", "తల్లి", "వితంతు", "ఒంటరి మహిళ", "గృహిణి"])) {
        profile.gender = "female";
    } else if (includesAny(lower, ["transgender", "ట్రాన్స్‌జెండర్"])) {
        profile.gender = "transgender";
    } else if (includesAny(lower, ["i am a man", "male", "పురుషుడు"])) {
        profile.gender = "male";
    }

    // Household & special category cues
    if (includesAny(lower, ["widow", "వితంతు"])) {
        profile.isWidow = true;
    }
    if (includesAny(lower, ["single woman", "single mother", "ఒంటరి మహిళ"])) {
        profile.isSingleWoman = true;
    }
    if (includesAny(lower, ["disabled", "disability", "handicapped", "divyang", "దివ్యాంగ", "వికలాంగ"])) {
        profile.hasDisability = true;
    }
    if (includesAny(lower, ["school going", "school-going", "child in school", "son in school", "daughter in school", "my child studies", "kids in school", "my children", "పాఠశాల", "పిల్లలు చదువుతున్నారు", "స్కూల్"])) {
        profile.hasSchoolChild = true;
    }
    if (includesAny(lower, ["white ration", "rice card", "bpl", "ration card", "వైట్ రేషన్", "రైస్ కార్డు", "రేషన్ కార్డు", "బిపిఎల్"])) {
        profile.hasRationCard = true;
    }
    if (includesAny(lower, ["no ration card", "don't have ration card", "రేషన్ కార్డు లేదు"])) {
        profile.hasRationCard = false;
    }

    // Area type
    if (includesAny(lower, ["village", "rural", "grama", "mandal", "kutcha", "గ్రామం", "పల్లె", "గ్రామీణ"])) {
        profile.areaType = "rural";
    } else if (includesAny(lower, ["city", "town", "urban", "ward", "municipal", "పట్టణం", "నగరం", "వార్డు"])) {
        profile.areaType = "urban";
    }

    // Exclusions
    if (includesAny(lower, ["not a government employee", "no government job", "no govt job", "ప్రభుత్వ ఉద్యోగం లేదు"])) {
        profile.isGovtEmployee = false;
    } else if (includesAny(lower, ["government employee", "govt employee", "govt job", "ప్రభుత్వ ఉద్యోగి"])) {
        profile.isGovtEmployee = true;
    }

    if (includesAny(lower, ["don't pay tax", "do not pay tax", "no income tax", "not a tax payer", "పన్ను చెల్లించను", "ఇన్కమ్ టాక్స్ లేదు"])) {
        profile.isTaxPayer = false;
    } else if (includesAny(lower, ["income tax payer", "i pay income tax", "taxpayer", "ఆదాయపు పన్ను చెల్లిస్తాను"])) {
        profile.isTaxPayer = true;
    }

    return profile;
}

/**
 * Direct keyword lookup when a user names a scheme or topic.
 */
function matchSchemesByQuery(queryText) {
    const lower = String(queryText || "").toLowerCase().trim();
    if (!lower) return [];

    const scored = schemes
        .map((scheme) => {
            let score = 0;
            const nameLower = scheme.name.toLowerCase();
            if (lower.includes(nameLower)) score += 10;

            for (const kw of scheme.keywords) {
                const kwLower = kw.toLowerCase();
                if (lower.includes(kwLower)) {
                    score += kwLower.length >= 6 ? 4 : 2;
                }
            }
            return { scheme, score };
        })
        .filter((item) => item.score > 0)
        .sort((a, b) => b.score - a.score);

    return scored.map((item) => item.scheme);
}

/**
 * Deterministic rule evaluation against verified eligibility rules.
 */
function evaluateEligibility(scheme, profile = {}) {
    const rules = scheme.rules || {};
    const matchedReasons = [];
    const missingFacts = [];
    let hardMismatch = false;

    const userOccupations = Array.isArray(profile.occupations) ? profile.occupations : [];

    // State check (default target is Andhra Pradesh for this project)
    if (rules.state === "AP") {
        if (profile.state && profile.state !== "AP") {
            hardMismatch = true;
        } else if (profile.state === "AP") {
            matchedReasons.push("Andhra Pradesh resident");
        } else {
            missingFacts.push("Confirm AP residency");
        }
    }

    // Exclusions
    if (rules.excludeGovtEmployee && profile.isGovtEmployee === true) {
        hardMismatch = true;
    }
    if (rules.excludeTaxPayer && profile.isTaxPayer === true) {
        hardMismatch = true;
    }

    // Senior top-up override for PM-JAY
    if (rules.seniorTopUpAge && profile.age >= rules.seniorTopUpAge) {
        matchedReasons.push(`Age ${profile.age} qualifies for Ayushman Vay Vandana (70+)`);
        return {
            status: hardMismatch ? "not_eligible" : "likely_eligible",
            score: 8,
            matchedReasons,
            missingFacts
        };
    }

    // Age rules
    if (typeof rules.minAge === "number") {
        if (typeof profile.age === "number") {
            if (profile.age < rules.minAge) hardMismatch = true;
            else matchedReasons.push(`Age ${profile.age} meets minimum (${rules.minAge}+)`);
        } else {
            missingFacts.push("Age");
        }
    }

    // Occupation rules
    if (Array.isArray(rules.occupations) && rules.occupations.length > 0) {
        const overlap = rules.occupations.filter((occ) => userOccupations.includes(occ));
        if (overlap.length > 0) {
            matchedReasons.push(`Occupation matches (${overlap.join(", ")})`);
        } else if (userOccupations.length > 0 && !rules.hasSchoolChild) {
            hardMismatch = true;
        } else {
            missingFacts.push("Occupation");
        }
    }

    // Gender rules (e.g. Stree Shakti)
    if (Array.isArray(rules.genders) && rules.genders.length > 0) {
        if (profile.gender) {
            if (rules.genders.includes(profile.gender)) {
                matchedReasons.push(`Matches ${profile.gender} eligibility`);
            } else {
                hardMismatch = true;
            }
        } else {
            missingFacts.push("Confirm eligibility group");
        }
    }

    // Income ceiling
    if (typeof rules.maxAnnualIncome === "number") {
        if (typeof profile.annualIncome === "number") {
            if (profile.annualIncome <= rules.maxAnnualIncome) {
                matchedReasons.push(`Income ₹${profile.annualIncome.toLocaleString("en-IN")} within ₹${rules.maxAnnualIncome.toLocaleString("en-IN")}`);
            } else {
                hardMismatch = true;
            }
        } else {
            missingFacts.push("Annual family income");
        }
    }

    // School-going child rule (Thalliki Vandanam)
    if (rules.hasSchoolChild) {
        if (profile.hasSchoolChild === true) {
            matchedReasons.push("School-going child in family");
        } else if (profile.hasSchoolChild === false) {
            hardMismatch = true;
        } else {
            missingFacts.push("School-going child (Class 1–12)");
        }
    }

    // Ration card rule (Deepam 2.0)
    if (rules.hasRationCardRequired) {
        if (profile.hasRationCard === true) {
            matchedReasons.push("Has White Ration / Rice Card");
        } else if (profile.hasRationCard === false) {
            hardMismatch = true;
        } else {
            missingFacts.push("White Ration / Rice Card status");
        }
    }

    // Area type rule (PMAY-G)
    if (Array.isArray(rules.areaTypes) && rules.areaTypes.length > 0) {
        if (profile.areaType) {
            if (rules.areaTypes.includes(profile.areaType)) {
                matchedReasons.push(`Lives in ${profile.areaType} area`);
            } else {
                hardMismatch = true;
            }
        } else {
            missingFacts.push("Rural or urban residence");
        }
    }

    // Special pension categories (NTR Bharosa)
    if (rules.specialPensionEligible) {
        const pensionCue =
            (typeof profile.age === "number" && profile.age >= 60) ||
            profile.isWidow === true ||
            profile.isSingleWoman === true ||
            profile.hasDisability === true ||
            userOccupations.includes("fisherman") ||
            userOccupations.includes("toddy_tapper");

        if (pensionCue) {
            matchedReasons.push("Matches NTR Bharosa pension category");
        } else {
            missingFacts.push("Age (60+) or pension category");
        }
    }

    if (hardMismatch) {
        return { status: "not_eligible", score: 0, matchedReasons, missingFacts };
    }

    const specificMatches = matchedReasons.filter((r) => r !== "Andhra Pradesh resident");
    const score = specificMatches.length * 4 + (matchedReasons.length - specificMatches.length) - missingFacts.length * 0.5;
    const status =
        specificMatches.length >= 1 && missingFacts.length <= 1
            ? "likely_eligible"
            : "needs_verification";

    return { status, score, matchedReasons, missingFacts };
}

function isDiscoveryRequest(text) {
    const lower = String(text || "").toLowerCase();
    return includesAny(lower, [
        "which scheme",
        "what scheme",
        "any scheme",
        "available scheme",
        "eligible",
        "schemes for me",
        "government scheme",
        "govt scheme",
        "yojana",
        "benefit",
        "help for me",
        "పథకాలు",
        "పథకం",
        "అర్హత",
        "ప్రభుత్వ పథకం",
        "నాకు ఏ",
        "సహాయం"
    ]);
}

function getNextDiscoveryQuestions(profile, language) {
    const questions = [];
    if (!profile.occupations?.length && !profile.hasSchoolChild && !profile.isWidow && !profile.hasDisability && !(profile.age >= 60)) {
        questions.push(
            language === "te-IN"
                ? "మీ ప్రధాన వృత్తి ఏమిటి (రైతు, విద్యార్థి, చేతివృత్తి, వీధి వ్యాపారి మొదలైనవి)?"
                : "What is your main occupation (farmer, student, artisan, street vendor, or household)?"
        );
    }
    if (typeof profile.age !== "number") {
        questions.push(
            language === "te-IN"
                ? "మీ వయస్సు ఎంత?"
                : "How old are you?"
        );
    }
    if (typeof profile.annualIncome !== "number" && questions.length < 2) {
        questions.push(
            language === "te-IN"
                ? "మీ కుటుంబ వార్షిక ఆదాయం సుమారు ఎంత?"
                : "What is your approximate annual family income?"
        );
    }
    if (profile.hasRationCard === undefined && questions.length < 2) {
        questions.push(
            language === "te-IN"
                ? "మీకు వైట్ రేషన్ / రైస్ కార్డు ఉందా?"
                : "Do you have a White Ration / Rice Card?"
        );
    }
    return questions.slice(0, 2);
}

/**
 * Combines direct query lookup + deterministic profile matching.
 */
function discoverSchemes(profile = {}, queryText = "", language = "te-IN") {
    const directMatches = matchSchemesByQuery(queryText);
    const discoveryIntent = isDiscoveryRequest(queryText);
    const hasProfileFacts = Boolean(
        profile.age ||
        profile.annualIncome ||
        profile.occupations?.length ||
        profile.gender ||
        profile.isWidow ||
        profile.isSingleWoman ||
        profile.hasDisability ||
        profile.hasSchoolChild ||
        profile.hasRationCard !== undefined ||
        profile.areaType
    );

    const results = new Map();

    // 1. Direct scheme matches always come first
    for (const scheme of directMatches.slice(0, 4)) {
        const evalResult = evaluateEligibility(scheme, profile);
        results.set(scheme.id, { scheme, ...evalResult, matchType: "direct" });
    }

    // 2. If user is discovering schemes or provided profile facts, run deterministic matcher
    if (discoveryIntent || hasProfileFacts) {
        const ranked = schemes
            .map((scheme) => ({ scheme, ...evaluateEligibility(scheme, profile), matchType: "profile" }))
            .filter((item) => {
                if (item.status === "not_eligible") return false;
                const specificMatches = item.matchedReasons.filter((r) => r !== "Andhra Pradesh resident");
                return specificMatches.length > 0;
            })
            .sort((a, b) => b.score - a.score);

        for (const item of ranked.slice(0, 5)) {
            if (!results.has(item.scheme.id)) {
                results.set(item.scheme.id, item);
            }
        }
    }

    const matched = Array.from(results.values()).slice(0, 5);
    const missingQuestions =
        discoveryIntent && matched.length === 0
            ? getNextDiscoveryQuestions(profile, language)
            : (discoveryIntent ? getNextDiscoveryQuestions(profile, language).slice(0, 1) : []);

    return {
        matched,
        discoveryIntent,
        missingQuestions
    };
}

function serializeSchemeForClient(entry, language) {
    const { scheme, status, matchedReasons, missingFacts } = entry;
    const isTe = language === "te-IN";

    return {
        id: scheme.id,
        name: isTe ? scheme.nameTe : scheme.name,
        nameEn: scheme.name,
        level: scheme.level,
        category: scheme.category,
        status,
        benefits: isTe ? scheme.benefitsTe : scheme.benefitsEn,
        eligibility: isTe ? scheme.eligibilityTe : scheme.eligibilityEn,
        documents: isTe ? scheme.documentsTe : scheme.documentsEn,
        officialPortal: scheme.officialPortal,
        applicationChannel: scheme.applicationChannel,
        lastVerified: scheme.lastVerified,
        matchedReasons,
        missingFacts,
        disclaimer: isTe
            ? "ఇది ప్రాథమిక అర్హత సమాచారం మాత్రమే — తుది ఆమోదం ప్రభుత్వం / గ్రామ-వార్డు సచివాలయం ద్వారా నిర్ణయించబడుతుంది."
            : "Possible eligibility only — official approval is decided by the government / Grama-Ward Sachivalayam."
    };
}

function formatGroundingForPrompt(profile, matchedEntries, missingQuestions) {
    const profileLines = [];
    if (profile.state) profileLines.push(`State: ${profile.state}`);
    if (profile.age) profileLines.push(`Age: ${profile.age}`);
    if (profile.gender) profileLines.push(`Gender: ${profile.gender}`);
    if (profile.occupations?.length) profileLines.push(`Occupations: ${profile.occupations.join(", ")}`);
    if (profile.annualIncome) profileLines.push(`Annual family income: ₹${profile.annualIncome}`);
    if (profile.areaType) profileLines.push(`Area: ${profile.areaType}`);
    if (profile.hasRationCard !== undefined) profileLines.push(`White Ration Card: ${profile.hasRationCard ? "Yes" : "No"}`);
    if (profile.hasSchoolChild) profileLines.push("School-going child: Yes");
    if (profile.isWidow) profileLines.push("Widow: Yes");
    if (profile.hasDisability) profileLines.push("Person with disability: Yes");
    if (profile.isGovtEmployee !== undefined) profileLines.push(`Govt employee: ${profile.isGovtEmployee ? "Yes" : "No"}`);
    if (profile.isTaxPayer !== undefined) profileLines.push(`Income tax payer: ${profile.isTaxPayer ? "Yes" : "No"}`);

    const schemeBlocks = matchedEntries.map(({ scheme, status, matchedReasons, missingFacts }) => {
        const statusText =
            status === "likely_eligible"
                ? "Possible match (not official approval)"
                : status === "not_eligible"
                    ? "May not meet verified rules"
                    : "Needs more details to check";

        return [
            `- Scheme: ${scheme.name} (${scheme.level})`,
            `  Status: ${statusText}`,
            `  Benefits: ${scheme.benefitsEn}`,
            `  Eligibility: ${scheme.eligibilityEn.join("; ")}`,
            `  Required documents: ${scheme.documentsEn.join(", ")}`,
            `  Official portal: ${scheme.officialPortal}`,
            `  Application channel: ${scheme.applicationChannel}`,
            `  Last verified: ${scheme.lastVerified}`,
            matchedReasons.length ? `  Matched facts: ${matchedReasons.join(", ")}` : null,
            missingFacts.length ? `  Details still needed: ${missingFacts.join(", ")}` : null
        ]
            .filter(Boolean)
            .join("\n");
    });

    return [
        "=== VERIFIED KNOWLEDGE BASE (ANDHRA PRADESH & CENTRAL SCHEMES) ===",
        profileLines.length
            ? `Known user profile:\n${profileLines.join("\n")}`
            : "Known user profile: none collected yet.",
        schemeBlocks.length
            ? `Matched verified schemes:\n${schemeBlocks.join("\n\n")}`
            : "Matched verified schemes: NONE matched in the verified database for this message.",
        missingQuestions.length
            ? `Suggested follow-up question(s) to ask politely:\n- ${missingQuestions.join("\n- ")}`
            : null,
        "STRICT GROUNDING RULES:",
        "1. Use ONLY the verified scheme facts above when stating benefit amounts, eligibility limits, or document lists.",
        "2. Do NOT invent scheme names, amounts, dates, or eligibility rules that are not listed above.",
        "3. If no verified scheme matches a specific scheme the user asked about, clearly state that you do not have verified information for that scheme yet and advise checking the local Grama/Ward Sachivalayam or official portal.",
        "4. Always distinguish possible eligibility from official approval.",
        "5. Never ask for sensitive IDs like Aadhaar number or bank account number during scheme discovery."
    ]
        .filter(Boolean)
        .join("\n\n");
}

function listSchemes({ category, q } = {}) {
    let result = schemes;
    if (category) {
        result = result.filter((s) => s.category === String(category).toLowerCase());
    }
    if (q) {
        result = matchSchemesByQuery(q);
    }
    return result;
}

function getSchemeById(id) {
    return schemes.find((s) => s.id === id) || null;
}

module.exports = {
    extractProfileFromText,
    discoverSchemes,
    serializeSchemeForClient,
    formatGroundingForPrompt,
    listSchemes,
    getSchemeById
};
