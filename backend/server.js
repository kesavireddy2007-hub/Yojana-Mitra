
const path = require("path");

require("dotenv").config({
    path: path.join(__dirname, ".env")
});

const crypto = require("crypto");
const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");

const {
    extractProfileFromText,
    discoverSchemes,
    serializeSchemeForClient,
    formatGroundingForPrompt,
    listSchemes,
    getSchemeById
} = require("./services/schemeEngine");

// Authentication and application form routes
const authRoutes = require("./routes/authRoutes");
const citizenRoutes = require("./routes/citizenRoutes");
const staffRoutes = require("./routes/staffRoutes");
const applicationFormRoutes = require("./routes/applicationFormRoutes");
const citizenApplicationRoutes = require("./routes/citizenApplicationRoutes");

const app = express();

// Configuration
const PORT = Number(process.env.PORT) || 3000;

const CHAT_MODEL =
    process.env.SARVAM_CHAT_MODEL || "sarvam-105b-conversations";

const TTS_MODEL =
    process.env.SARVAM_TTS_MODEL || "bulbul:v3";

const TTS_SPEAKER =
    process.env.SARVAM_TTS_SPEAKER || "kavitha";

const SUPPORTED_LANGUAGES = new Set(["te-IN", "en-IN"]);

const MAX_MESSAGE_LENGTH = 1500;
const MAX_TTS_LENGTH = 2400;
const MAX_HISTORY_MESSAGES = 20;
const MAX_SESSIONS = 500;
const SESSION_TTL_MS = 2 * 60 * 60 * 1000;

// MongoDB connection with IPv4 + automatic retry
let mongoConnectPromise = null;
let mongoRetryTimer = null;

async function connectMongoDB() {
    if (!process.env.MONGODB_URI) {
        console.error("MONGODB_URI is missing in backend/.env");
        return false;
    }

    if (mongoose.connection.readyState === 1) {
        return true;
    }

    if (!mongoConnectPromise) {
        mongoConnectPromise = mongoose
            .connect(process.env.MONGODB_URI, {
                serverSelectionTimeoutMS: 5000,
                family: 4
            })
            .then(() => {
                console.log("MongoDB connected successfully!");
                if (mongoRetryTimer) {
                    clearTimeout(mongoRetryTimer);
                    mongoRetryTimer = null;
                }
                return true;
            })
            .catch((error) => {
                console.error("MongoDB connection failed:", error.message);
                if (!mongoRetryTimer) {
                    mongoRetryTimer = setTimeout(() => {
                        mongoRetryTimer = null;
                        connectMongoDB().catch(() => {});
                    }, 15000).unref();
                }
                return false;
            })
            .finally(() => {
                mongoConnectPromise = null;
            });
    }

    return mongoConnectPromise;
}

function requireDatabaseConnection(req, res, next) {
    if (mongoose.connection.readyState === 1) {
        return next();
    }

    connectMongoDB()
        .then((connected) => {
            if (connected && mongoose.connection.readyState === 1) {
                return next();
            }
            return res.status(503).json({
                success: false,
                message:
                    "Database unavailable. Please whitelist your current IP address in MongoDB Atlas (Network Access) and try again."
            });
        })
        .catch(() => {
            return res.status(503).json({
                success: false,
                message:
                    "Database unavailable. Please whitelist your current IP address in MongoDB Atlas (Network Access) and try again."
            });
        });
}

mongoose.connection.on("disconnected", () => {
    console.log("MongoDB disconnected.");
});

mongoose.connection.on("connected", () => {
    console.log("MongoDB connected.");
});

mongoose.connection.on("error", (error) => {
    console.error("MongoDB error:", error.message);
});

// Check Sarvam API key
if (!process.env.SARVAM_API_KEY) {
    console.error("Sarvam API key is missing in backend/.env");
    process.exit(1);
}

// Middleware
const allowedOrigins = process.env.CORS_ORIGINS
    ? process.env.CORS_ORIGINS
        .split(",")
        .map(origin => origin.trim())
        .filter(Boolean)
    : null;

app.use(
    cors({
        origin(origin, callback) {
            if (
                !origin ||
                !allowedOrigins ||
                allowedOrigins.includes(origin)
            ) {
                return callback(null, true);
            }

            return callback(
                new Error("Origin not allowed by CORS")
            );
        }
    })
);

app.use(express.json({ limit: "1mb" }));

// Auth, Citizen, Staff, and Application Form APIs (fail fast if DB is disconnected)
app.use("/api/auth", requireDatabaseConnection, authRoutes);
app.use("/api/citizen", requireDatabaseConnection, citizenRoutes);
app.use("/api/staff", requireDatabaseConnection, staffRoutes);

app.use(
    "/api/citizen-applications",
    requireDatabaseConnection,
    citizenApplicationRoutes
);

// Application form management API
app.use("/api/application-forms", (req, res, next) => {
    console.log(
        "APPLICATION FORM REQUEST:",
        req.method,
        req.originalUrl
    );

    next();
});

app.use("/api/application-forms", requireDatabaseConnection, applicationFormRoutes);

console.log(
    "DEBUG - Application form routes:",
    applicationFormRoutes.stack.map(layer => ({
        path: layer.route?.path,
        methods: layer.route?.methods
    }))
);

console.log("Staff authentication routes mounted.");

console.log(
    "Application form routes mounted at /api/application-forms"
);

// Serve frontend files
const ROOT_DIR = path.resolve(__dirname, "..");

const PUBLIC_FILES = new Map([
    ["/", path.join(ROOT_DIR, "login.html")],
    ["/index.html", path.join(ROOT_DIR, "index.html")],
    ["/voice", path.join(ROOT_DIR, "index.html")],
    ["/login", path.join(ROOT_DIR, "login.html")],
    ["/login.html", path.join(ROOT_DIR, "login.html")],
    ["/citizen", path.join(ROOT_DIR, "citizen.html")],
    ["/citizen.html", path.join(ROOT_DIR, "citizen.html")],
    ["/staff", path.join(ROOT_DIR, "staff.html")],
    ["/staff.html", path.join(ROOT_DIR, "staff.html")],
    ["/style.css", path.join(ROOT_DIR, "style.css")],
    ["/script.js", path.join(ROOT_DIR, "script.js")]
]);

for (const [route, filePath] of PUBLIC_FILES.entries()) {
    app.get(route, (req, res) => {
        res.sendFile(filePath);
    });
}

app.use("/styles", express.static(path.join(ROOT_DIR, "styles")));
app.use("/js", express.static(path.join(ROOT_DIR, "js")));

// Sarvam SDK
let sarvamClient;

async function getSarvamClient() {
    if (!sarvamClient) {
        const { SarvamAIClient } = await import("sarvamai");

        sarvamClient = new SarvamAIClient({
            apiSubscriptionKey: process.env.SARVAM_API_KEY
        });
    }

    return sarvamClient;
}

// Conversation store
const sessions = new Map();

function cleanupSessions() {
    const now = Date.now();

    for (const [id, session] of sessions.entries()) {
        if (now - session.updatedAt > SESSION_TTL_MS) {
            sessions.delete(id);
        }
    }

    while (sessions.size > MAX_SESSIONS) {
        const oldestKey = sessions.keys().next().value;
        sessions.delete(oldestKey);
    }
}

setInterval(cleanupSessions, 15 * 60 * 1000).unref();

function normalizeSessionId(rawId) {
    if (typeof rawId === "string") {
        const cleaned = rawId
            .trim()
            .replace(/[^a-zA-Z0-9_-]/g, "");

        if (cleaned.length >= 6 && cleaned.length <= 80) {
            return cleaned;
        }
    }

    return crypto.randomUUID();
}

// Language detection
function normalizeLanguage(rawLang, textSample = "") {
    if (
        typeof rawLang === "string" &&
        SUPPORTED_LANGUAGES.has(rawLang)
    ) {
        return rawLang;
    }

    if (/[\u0C00-\u0C7F]/.test(textSample)) {
        return "te-IN";
    }

    return "en-IN";
}

function detectReplyLanguage(userMessage, selectedLanguage) {
    const hasTeluguScript =
        /[\u0C00-\u0C7F]/.test(userMessage);

    const hasLatinLetters =
        /[a-zA-Z]{2,}/.test(userMessage);

    if (hasTeluguScript && !hasLatinLetters) {
        return "te-IN";
    }

    if (
        !hasTeluguScript &&
        hasLatinLetters &&
        selectedLanguage === "en-IN"
    ) {
        return "en-IN";
    }

    return selectedLanguage;
}

function getOrCreateSession(sessionId, language) {
    let session = sessions.get(sessionId);

    if (!session) {
        cleanupSessions();

        session = {
            messages: [],
            profile: {},
            language,
            updatedAt: Date.now()
        };

        sessions.set(sessionId, session);
    } else {
        session.language = language;
        session.updatedAt = Date.now();
    }

    return session;
}

// AI system prompt
function buildSystemPrompt(language) {
    const languageInstruction =
        language === "te-IN"
            ? "Respond in natural, respectful, simple Telugu script. If the user clearly speaks English, reply in simple English."
            : "Respond in clear, simple, friendly Indian English. If the user clearly speaks Telugu, reply in natural Telugu script.";

    return [
        "You are Yojana Mithra, a voice-based Indian government scheme discovery and application assistant.",
        languageInstruction,
        "Remember the earlier messages in this conversation and answer follow-up questions using that context.",
        "Respond dynamically to each question based on its exact meaning. Never repeat a fixed or generic answer.",
        "Speak naturally for audio output: keep answers concise (2 to 4 short sentences unless the user asks for more details).",
        "Do NOT use markdown formatting such as bold, italics, headings, backticks, or bullet symbols. Write plain spoken text.",
        "When a user asks which government schemes may be available to them, politely ask only 1 or 2 relevant personal or household questions at a time.",
        "Never invent government scheme names, benefit amounts, deadlines, or eligibility criteria.",
        "If you are unsure about current official scheme details or amounts, clearly say so and advise checking at the local Grama/Ward Sachivalayam or official government portal.",
        "Always distinguish possible eligibility from official government approval."
    ].join("\n");
}

// Clean text before sending it to voice service
function cleanTextForVoice(text) {
    return String(text || "")
        .replace(/```[\s\S]*?```/g, "")
        .replace(/\*\*([^*]+)\*\*/g, "$1")
        .replace(/\*([^*]+)\*/g, "$1")
        .replace(/^#+\s*/gm, "")
        .replace(/^\s*[-\u2022*]\s+/gm, "")
        .replace(/`/g, "")
        .replace(/\n{3,}/g, "\n\n")
        .trim();
}

// Limit TTS text length
function truncateForTts(text) {
    const cleaned = cleanTextForVoice(text);

    if (cleaned.length <= MAX_TTS_LENGTH) {
        return cleaned;
    }

    const slice = cleaned.slice(0, MAX_TTS_LENGTH);

    const lastStop = Math.max(
        slice.lastIndexOf("."),
        slice.lastIndexOf("?"),
        slice.lastIndexOf("!"),
        slice.lastIndexOf("\u0964")
    );

    if (lastStop > MAX_TTS_LENGTH * 0.5) {
        return slice.slice(0, lastStop + 1).trim();
    }

    return slice.trim();
}

// Improved Sarvam API error handling and debugging
function mapSarvamError(error, contextLabel) {
    const status =
        error?.statusCode ||
        error?.status ||
        error?.response?.status;

    console.error(
        `[${contextLabel}] Sarvam error details:`,
        {
            name: error?.name,
            status: status,
            message: error?.message,
            responseData: error?.response?.data,
            responseBody: error?.response?.body,
            body: error?.body,
            errorDetails: error?.error,
            issues: error?.issues,
            cause: error?.cause?.message,
            availableProperties: Object.keys(error || {})
        }
    );

    if (status === 401 || status === 403) {
        return {
            httpStatus: 502,
            message: "AI service authentication failed. Please check the server API key."
        };
    }

    if (status === 402) {
        return {
            httpStatus: 502,
            message: "AI service credits are exhausted. Please check your Sarvam AI billing."
        };
    }

    if (status === 429) {
        return {
            httpStatus: 429,
            message: "Too many requests right now. Please wait a moment and try again."
        };
    }

    if (status === 400 || status === 422) {
        return {
            httpStatus: 400,
            message: "The AI request could not be processed. Please rephrase and try again."
        };
    }

    if (
        error?.name === "TimeoutError" ||
        error?.name === "SarvamAITimeoutError"
    ) {
        return {
            httpStatus: 504,
            message: "The AI service took too long to respond. Please try again."
        };
    }

    return {
        httpStatus: 500,
        message: "Unable to complete the AI request right now. Please try again."
    };
}

// Health check
app.get("/api/health", (req, res) => {
    const mongoStates = {
        0: "disconnected",
        1: "connected",
        2: "connecting",
        3: "disconnecting"
    };

    const currentDatabaseStatus =
        mongoStates[mongoose.connection.readyState] || "unknown";

    res.status(200).json({
        status: "ok",
        service: "Yojana Mithra Backend",
        sarvamConfigured: Boolean(process.env.SARVAM_API_KEY),
        chatModel: CHAT_MODEL,
        ttsModel: TTS_MODEL,
        activeSessions: sessions.size,
        databaseStatus: currentDatabaseStatus
    });
});

// Voice AI chat API
app.post("/api/chat", async (req, res) => {
    try {
        const rawMessage = req.body?.message;

        if (
            typeof rawMessage !== "string" ||
            !rawMessage.trim()
        ) {
            return res.status(400).json({
                error: "Please provide a valid question."
            });
        }

        const userMessage = rawMessage.trim();

        if (userMessage.length > MAX_MESSAGE_LENGTH) {
            return res.status(400).json({
                error: `Question is too long. Please keep it under ${MAX_MESSAGE_LENGTH} characters.`
            });
        }

        const sessionId = normalizeSessionId(
            req.body?.sessionId
        );

        const requestedLanguage = normalizeLanguage(
            req.body?.language,
            userMessage
        );

        const replyLanguage = detectReplyLanguage(
            userMessage,
            requestedLanguage
        );

        const session = getOrCreateSession(
            sessionId,
            replyLanguage
        );

        session.profile = extractProfileFromText(
            userMessage,
            session.profile
        );

        const discovery = discoverSchemes(
            session.profile,
            userMessage,
            replyLanguage
        );

        const groundingBlock = formatGroundingForPrompt(
            session.profile,
            discovery.matched,
            discovery.missingQuestions
        );

        console.log(
            `[Chat] session=${sessionId.slice(0, 8)} lang=${replyLanguage} msgLen=${userMessage.length} matched=${discovery.matched.length}`
        );

        const conversationMessages = [
            {
                role: "system",
                content: `${buildSystemPrompt(replyLanguage)}\n\n${groundingBlock}`
            },
            ...session.messages.map(({ role, content }) => ({
                role,
                content
            })),
            {
                role: "user",
                content: userMessage
            }
        ];

        const client = await getSarvamClient();

        const response = await client.chat.completionsV2(
            {
                "x-session-affinity": sessionId,
                model: CHAT_MODEL,
                messages: conversationMessages,
                max_tokens: 450,
                temperature: 0.6
            },
            { timeoutInSeconds: 30 }
        );

        const rawReply =
            response?.choices?.[0]?.message?.content;

        const reply = cleanTextForVoice(rawReply);

        if (!reply) {
            throw new Error("Empty response from Sarvam AI");
        }

        const timestamp = new Date().toISOString();

        session.messages.push(
            {
                role: "user",
                content: userMessage,
                timestamp
            },
            {
                role: "assistant",
                content: reply,
                timestamp
            }
        );

        if (session.messages.length > MAX_HISTORY_MESSAGES) {
            session.messages = session.messages.slice(
                -MAX_HISTORY_MESSAGES
            );
        }

        session.updatedAt = Date.now();

        return res.json({
            reply,
            sessionId,
            language: replyLanguage,
            turnCount: Math.floor(
                session.messages.length / 2
            ),

            matchedSchemes: discovery.matched.map(entry =>
                serializeSchemeForClient(
                    entry,
                    replyLanguage
                )
            ),

            profile: session.profile,
            missingQuestions: discovery.missingQuestions
        });

    } catch (error) {
        const mapped = mapSarvamError(error, "Chat");

        return res.status(mapped.httpStatus).json({
            error: mapped.message
        });
    }
});

// Text-to-Speech API
app.post("/api/tts", async (req, res) => {
    try {
        const rawText = req.body?.text;

        if (
            typeof rawText !== "string" ||
            !rawText.trim()
        ) {
            return res.status(400).json({
                error: "Please provide text to convert into speech."
            });
        }

        const text = truncateForTts(rawText);

        if (!text) {
            return res.status(400).json({
                error: "No speakable text provided."
            });
        }

        const language = normalizeLanguage(
            req.body?.language,
            text
        );

        // TTS debugging information
        console.log("[TTS] Request received:", {
            language,
            model: TTS_MODEL,
            speaker: TTS_SPEAKER,
            textLength: text.length,
            containsTelugu: /[\u0C00-\u0C7F]/.test(text)
        });

        const client = await getSarvamClient();

        const ttsResponse =
            await client.textToSpeech.convert(
                {
                    text,
                    language_code: language,
                    model: TTS_MODEL,
                    speaker: TTS_SPEAKER,
                    pace: 0.95,
                    enable_preprocessing: true,
                    output_audio_codec: "wav"
                },
                { timeoutInSeconds: 30 }
            );

        const audioBase64 = ttsResponse?.audios?.[0];

        if (!audioBase64) {
            throw new Error("Empty audio response from Sarvam TTS");
        }

        console.log("[TTS] Audio generated successfully:", {
            language,
            audioLength: audioBase64.length
        });

        return res.json({
            audioBase64,
            mimeType: "audio/wav",
            language
        });

    } catch (error) {
        const mapped = mapSarvamError(error, "TTS");

        return res.status(mapped.httpStatus).json({
            error: mapped.message
        });
    }
});

// Scheme catalog
app.get("/api/schemes", (req, res) => {
    const language = normalizeLanguage(req.query?.lang);

    const items = listSchemes({
        category: req.query?.category,
        q: req.query?.q
    }).map(scheme =>
        serializeSchemeForClient(
            {
                scheme,
                status: "needs_verification",
                matchedReasons: [],
                missingFacts: []
            },
            language
        )
    );

    return res.json({
        count: items.length,
        schemes: items
    });
});

// Individual scheme details
app.get("/api/schemes/:id", (req, res) => {
    const scheme = getSchemeById(req.params.id);

    if (!scheme) {
        return res.status(404).json({
            error: "Scheme not found in verified database."
        });
    }

    const language = normalizeLanguage(req.query?.lang);

    return res.json({
        scheme: serializeSchemeForClient(
            {
                scheme,
                status: "needs_verification",
                matchedReasons: [],
                missingFacts: []
            },
            language
        )
    });
});

// Reset conversation
app.post("/api/reset", (req, res) => {
    const sessionId = normalizeSessionId(
        req.body?.sessionId
    );

    sessions.delete(sessionId);

    return res.json({
        ok: true,
        sessionId
    });
});

// Conversation history
app.get("/api/history/:sessionId", (req, res) => {
    const rawId = req.params.sessionId;

    if (
        typeof rawId !== "string" ||
        !rawId.trim()
    ) {
        return res.status(400).json({
            error: "Invalid session ID."
        });
    }

    const session = sessions.get(rawId.trim());

    return res.json({
        sessionId: rawId.trim(),
        messages: session ? session.messages : []
    });
});

// Error handling
app.use((err, req, res, next) => {
    // Invalid JSON
    if (
        err instanceof SyntaxError &&
        err.status === 400 &&
        "body" in err
    ) {
        return res.status(400).json({
            success: false,
            message: "Invalid JSON payload."
        });
    }

    // CORS error
    if (err?.message === "Origin not allowed by CORS") {
        return res.status(403).json({
            success: false,
            message: "Origin not allowed."
        });
    }

    // Multer file upload errors
    if (err?.name === "MulterError") {
        return res.status(400).json({
            success: false,
            message: err.code === "LIMIT_FILE_SIZE"
                ? "File is too large. Maximum size is 10 MB."
                : "Document upload error: " + err.message
        });
    }

    // Other upload validation errors
    if (
        err?.message === "Unsupported document format." ||
        err?.message === "Only PDF, JPG and PNG files are allowed."
    ) {
        return res.status(400).json({
            success: false,
            message: err.message
        });
    }

    console.error(
        "Unhandled server error:",
        err.message
    );

    return res.status(500).json({
        success: false,
        message: "An unexpected server error occurred."
    });
});

// Unknown routes
app.use((req, res) => {
    res.status(404).json({
        success: false,
        error: "Endpoint not found.",
        requestedMethod: req.method,
        requestedPath: req.originalUrl
    });
});

// Start backend after attempting MongoDB connection
async function startServer() {
    await connectMongoDB();

    app.listen(PORT, () => {
        console.log(
            `Yojana Mithra server running at http://localhost:${PORT}`
        );
    });
}

startServer();
