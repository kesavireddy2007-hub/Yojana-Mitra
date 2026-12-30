
// ============================================
// YOJANA MITHRA - COMPLETE FRONTEND SCRIPT
// Voice Assistant + Government Applications
// ============================================

// ELEMENTS
const micButton = document.getElementById("micButton");
const micArea = document.getElementById("micArea");
const micStatus = document.getElementById("micStatus");
const tapText = document.getElementById("tapText");
const welcomeTitle = document.getElementById("welcomeTitle");
const welcomeSubtitle = document.getElementById("welcomeSubtitle");
const langTeBtn = document.getElementById("langTeBtn");
const langEnBtn = document.getElementById("langEnBtn");

const conversationPanel = document.getElementById("conversationPanel");
const conversationMessages = document.getElementById("conversationMessages");
const schemeResults = document.getElementById("schemeResults");
const replayBtn = document.getElementById("replayBtn");
const stopBtn = document.getElementById("stopBtn");
const newChatBtn = document.getElementById("newChatBtn");

const typeToggleBtn = document.getElementById("typeToggleBtn");
const typeForm = document.getElementById("typeForm");
const textInput = document.getElementById("textInput");
const textSendBtn = document.getElementById("textSendBtn");

// APPLICATION DASHBOARD ELEMENTS
const applicationsList = document.getElementById("applicationsList");
const refreshApplicationsBtn =
    document.getElementById("refreshApplicationsBtn");

// API
const API_BASE =
    window.location.protocol.startsWith("http") &&
    window.location.port === "3000"
        ? ""
        : "http://localhost:3000";

const APPLICATION_STORAGE_KEY = "yojana_application_ids";

// LANGUAGE STRINGS
const LANGUAGE_STRINGS = {
    "te-IN": {
        htmlLang: "te",
        welcomeTitle: "Namaskaram!",
        welcomeSubtitle: "మీకు ఏ ప్రభుత్వ పథకం గురించి తెలుసుకోవాలి?",
        tapSpeak: "మాట్లాడటానికి నొక్కండి",
        tapStop: "ఆపడానికి నొక్కండి",
        listening: "వింటున్నాను...",
        thinking: "ఆలోచిస్తున్నాను...",
        preparingVoice: "వాయిస్ సిద్ధం చేస్తున్నాను...",
        speaking: "మాట్లాడుతున్నాను...",
        micDenied: "దయచేసి మైక్రోఫోన్ అనుమతి ఇవ్వండి.",
        noSpeech: "మాట వినిపించలేదు. మళ్లీ ప్రయత్నించండి.",
        micError: "దయచేసి మళ్లీ ప్రయత్నించండి.",
        micNetworkError: "వాయిస్ సేవకు కనెక్ట్ కాలేకపోయాము. దయచేసి టైప్ చేయండి లేదా Google Chrome వాడండి.",
        micLangUnsupported: "ఈ బ్రౌజర్‌లో తెలుగు వాయిస్ ఇన్‌పుట్ సపోర్ట్ లేదు. దయచేసి టైప్ చేయండి లేదా ఇంగ్లీష్ వాడండి.",
        micAudioCapture: "మైక్రోఫోన్ కనుగొనబడలేదు. దయచేసి మైక్రోఫోన్ కనెక్షన్ చూడండి.",
        unsupportedBrowser: "వాయిస్ కోసం Google Chrome వాడండి లేదా టైప్ చేయండి.",
        networkError: "సర్వర్‌తో కనెక్ట్ కాలేకపోయాము. Backend రన్ అవుతుందో చూడండి.",
        replyError: "సమాధానం పొందలేకపోయాము. మళ్లీ ప్రయత్నించండి.",
        noTeluguVoice: "ఈ డివైస్‌లో తెలుగు వాయిస్ లేదు.",
        typeToggleShow: "టైప్ చేసి అడగండి",
        typeToggleHide: "టైప్ బాక్స్ దాచండి",
        inputPlaceholder: "ప్రభుత్వ పథకం గురించి అడగండి...",
        sendLabel: "అడగండి",
        replayLabel: "మళ్లీ వినండి",
        stopLabel: "ఆపండి",
        newChatLabel: "కొత్త సంభాషణ",
        chatCleared: "కొత్త సంభాషణ ప్రారంభమైంది.",
        matchedSchemesHeading: "ధృవీకరించబడిన పథకాలు",
        possibleMatchLabel: "అవకాశం ఉంది",
        checkDetailsLabel: "వివరాలు చూడండి",
        benefitsLabel: "లాభాలు",
        eligibilityLabel: "అర్హత",
        documentsLabel: "అవసరమైన పత్రాలు",
        officialPortalLabel: "అధికారిక పోర్టల్",
        verifiedOnLabel: "ధృవీకరించిన తేదీ",
        tapReplayHint: "వాయిస్ వినడానికి మళ్లీ వినండి నొక్కండి.",
        applyLabel: "దరఖాస్తు ప్రారంభించండి",
        applicationStarted: "దరఖాస్తు ప్రారంభమైంది.",
        applicationError: "దరఖాస్తు ప్రారంభించలేకపోయాము.",
        applicationCompleted: "అన్ని ప్రశ్నలకు సమాధానాలు సేవ్ అయ్యాయి. మీ దరఖాస్తు డ్రాఫ్ట్‌లో ఉంది."
    },

    "en-IN": {
        htmlLang: "en",
        welcomeTitle: "Namaskaram!",
        welcomeSubtitle: "Which government scheme would you like to know about?",
        tapSpeak: "Tap to Speak",
        tapStop: "Tap to Stop",
        listening: "Listening...",
        thinking: "Thinking...",
        preparingVoice: "Preparing voice...",
        speaking: "Speaking...",
        micDenied: "Please allow microphone permission.",
        noSpeech: "I did not hear anything. Please try again.",
        micError: "Please try again.",
        micNetworkError: "Voice recognition service is unavailable on this browser/network. Please type below or use Google Chrome.",
        micLangUnsupported: "Telugu voice input is not supported in this browser. Please type below or switch to English.",
        micAudioCapture: "No microphone was detected. Please check your microphone device.",
        unsupportedBrowser: "Use Google Chrome for voice recognition, or type below.",
        networkError: "Cannot reach the server. Please make sure the backend is running.",
        replyError: "Unable to get an answer. Please try again.",
        noTeluguVoice: "No Telugu voice is available on this device.",
        typeToggleShow: "Type instead",
        typeToggleHide: "Hide text box",
        inputPlaceholder: "Ask about a government scheme...",
        sendLabel: "Ask",
        replayLabel: "Replay",
        stopLabel: "Stop",
        newChatLabel: "New Chat",
        chatCleared: "Started a new conversation.",
        matchedSchemesHeading: "Verified Schemes",
        possibleMatchLabel: "Possible Eligibility",
        checkDetailsLabel: "Check Details",
        benefitsLabel: "Benefits",
        eligibilityLabel: "Eligibility",
        documentsLabel: "Required Documents",
        officialPortalLabel: "Official Portal",
        verifiedOnLabel: "Verified",
        tapReplayHint: "Tap Replay to hear the voice answer.",
        applyLabel: "Start Application",
        applicationStarted: "Your application has started.",
        applicationError: "Unable to start your application.",
        applicationCompleted: "All answers have been saved. Your application is currently a draft."
    }
};

// STATE
let currentLanguage =
    localStorage.getItem("yojana_lang") === "en-IN"
        ? "en-IN"
        : "te-IN";

let sessionId = loadOrCreateSessionId();
let recognition = null;
let isListening = false;
let isThinking = false;
let isSpeaking = false;
let lastReply = "";
let lastReplyLanguage = currentLanguage;
let currentAudio = null;
let currentAudioUrl = null;
let activeRequestController = null;

// Active application being completed through voice or typing
let activeApplicationId = null;

// HELPERS
function createId() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") {
        return window.crypto.randomUUID();
    }

    return `ym-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function loadOrCreateSessionId() {
    const existing = sessionStorage.getItem("yojana_session_id");

    if (existing && existing.length >= 6) {
        return existing;
    }

    const fresh = createId();
    sessionStorage.setItem("yojana_session_id", fresh);
    return fresh;
}

function t(key) {
    return (LANGUAGE_STRINGS[currentLanguage] ||
        LANGUAGE_STRINGS["te-IN"])[key] || "";
}

function setStatus(message, isError = false) {
    micStatus.textContent = message || "";
    micStatus.classList.toggle("error", Boolean(isError));
}

function updateVisualState() {
    micArea.classList.toggle("listening", isListening);
    micArea.classList.toggle("thinking", isThinking);
    micArea.classList.toggle("speaking", isSpeaking);

    const busy = isListening || isThinking || isSpeaking;

    tapText.textContent = busy ? t("tapStop") : t("tapSpeak");

    micButton.setAttribute(
        "aria-label",
        busy ? t("tapStop") : t("tapSpeak")
    );

    stopBtn.hidden = !busy;
    replayBtn.hidden = !lastReply || isThinking || isSpeaking;
    textSendBtn.disabled = isThinking;
}

function applyLanguage(lang) {
    currentLanguage = lang === "en-IN" ? "en-IN" : "te-IN";

    localStorage.setItem("yojana_lang", currentLanguage);
    document.documentElement.lang = t("htmlLang");

    const telugu = currentLanguage === "te-IN";

    langTeBtn.classList.toggle("active", telugu);
    langTeBtn.setAttribute("aria-pressed", String(telugu));

    langEnBtn.classList.toggle("active", !telugu);
    langEnBtn.setAttribute("aria-pressed", String(!telugu));

    welcomeTitle.textContent = t("welcomeTitle");
    welcomeSubtitle.textContent = t("welcomeSubtitle");
    textInput.placeholder = t("inputPlaceholder");
    textSendBtn.textContent = t("sendLabel");
    replayBtn.textContent = t("replayLabel");
    stopBtn.textContent = t("stopLabel");
    newChatBtn.textContent = t("newChatLabel");

    typeToggleBtn.textContent = typeForm.hidden
        ? t("typeToggleShow")
        : t("typeToggleHide");

    if (recognition) {
        recognition.lang = currentLanguage;
    }

    updateVisualState();
}

function appendMessage(role, message) {
    conversationPanel.hidden = false;

    const bubble = document.createElement("div");

    bubble.className =
        role === "user" ? "msg msg-user" : "msg msg-assistant";

    bubble.textContent = message;

    conversationMessages.appendChild(bubble);
    conversationMessages.scrollTop = conversationMessages.scrollHeight;
}

// ============================================
function getCitizenToken() {
    return localStorage.getItem("ym_citizen_token") || "";
}

function getStaffToken() {
    return localStorage.getItem("ym_staff_token") || "";
}

function syncPortalHeaderLinks() {
    const citizenLink = document.getElementById("citizenPortalLink");
    const staffLink = document.getElementById("staffPortalLink");
    if (citizenLink) {
        if (getCitizenToken()) {
            citizenLink.href = "/citizen.html";
            citizenLink.textContent = "My Dashboard";
        } else {
            citizenLink.href = "/login.html?portal=citizen";
            citizenLink.textContent = "Citizen Login";
        }
    }
    if (staffLink) {
        if (getStaffToken()) {
            staffLink.href = "/staff.html";
            staffLink.textContent = "Staff Dashboard";
        } else {
            staffLink.href = "/login.html?portal=staff";
            staffLink.textContent = "Staff Portal";
        }
    }
}

syncPortalHeaderLinks();

// APPLICATION STORAGE
// ============================================

function getSavedApplicationIds() {
    try {
        const ids = JSON.parse(
            localStorage.getItem(APPLICATION_STORAGE_KEY) || "[]"
        );

        return Array.isArray(ids) ? ids : [];
    } catch (error) {
        console.error("Application storage error:", error);
        return [];
    }
}

function saveApplicationId(id) {
    if (!id) return;

    const ids = getSavedApplicationIds();

    if (!ids.includes(String(id))) {
        ids.push(String(id));

        localStorage.setItem(
            APPLICATION_STORAGE_KEY,
            JSON.stringify(ids)
        );
    }

    loadMyApplications();
}

// ============================================
// MY APPLICATIONS DASHBOARD
// ============================================

async function loadMyApplications() {
    if (!applicationsList) return;

    applicationsList.innerHTML = "<p>Loading applications...</p>";

    const ids = getSavedApplicationIds();

    if (ids.length === 0) {
        applicationsList.innerHTML =
            '<p id="applicationsEmpty">No applications saved yet.</p>';
        return;
    }

    applicationsList.innerHTML = "";

    for (const id of ids) {
        try {
            const token = getCitizenToken();
            if (!token) break;
            const response = await fetch(
                `${API_BASE}/api/citizen-applications/${encodeURIComponent(id)}/preview`,
                {
                    headers: {
                        Authorization: `Bearer ${token}`
                    }
                }
            );

            const result = await response.json();

            if (!response.ok || !result.success) {
                continue;
            }

            const card = document.createElement("div");
            card.className = "application-card";

            const title = document.createElement("h3");
            title.textContent = result.schemeName || "Government Scheme";

            const applicationId = document.createElement("p");
            applicationId.textContent =
                `Application ID: ${result.applicationId || id}`;

            const savedDate = document.createElement("p");

            savedDate.textContent = result.createdAt
                ? `Saved: ${new Date(result.createdAt).toLocaleDateString()}`
                : "Saved date: Not available";

            const progress = document.createElement("p");

            if (result.progress) {
                progress.textContent =
                    `Progress: ${result.progress.answered}/${result.progress.total} questions`;
            }

            const status = document.createElement("span");
            status.className = "application-status";

            const statusNames = {
                draft: "Draft",
                pending_review: "Pending Review",
                approved: "Approved",
                rejected: "Rejected"
            };

            status.textContent =
                statusNames[result.status] || result.status || "Unknown";

            card.append(title, applicationId, savedDate);

            if (result.progress) {
                card.appendChild(progress);
            }

            card.appendChild(status);
            applicationsList.appendChild(card);

        } catch (error) {
            console.error("Unable to load application:", id, error);
        }
    }

    if (!applicationsList.children.length) {
        applicationsList.innerHTML =
            '<p id="applicationsEmpty">No valid applications found.</p>';
    }
}

if (refreshApplicationsBtn) {
    refreshApplicationsBtn.addEventListener(
        "click",
        loadMyApplications
    );
}

// ============================================
// SCHEME RESULTS AND APPLY BUTTONS
// ============================================

async function getMatchingForm(scheme) {
    const response = await fetch(
        `${API_BASE}/api/citizen-applications/forms`
    );

    const data = await response.json();

    if (!response.ok || !data.success || !Array.isArray(data.forms)) {
        throw new Error("Unable to load application forms.");
    }

    const schemeName = String(
        scheme.name || scheme.nameEn || ""
    ).trim().toLowerCase();

    const schemeId = String(scheme.schemeId || scheme.id || "");

    return data.forms.find(form => {
        const formName = String(form.schemeName || "")
            .trim()
            .toLowerCase();

        const sameId =
            schemeId &&
            String(form.schemeId || "") === schemeId;

        const sameName =
            schemeName &&
            formName &&
            schemeName === formName;

        return sameId || sameName;
    });
}

async function startSchemeApplication(scheme, button) {
    const citizenToken = getCitizenToken();
    const schemeId = String(scheme.schemeId || scheme.id || "");
    if (!citizenToken) {
        if (schemeId) {
            sessionStorage.setItem("ym_pending_scheme", schemeId);
        }
        window.location.href = `/login.html?portal=citizen${schemeId ? `&scheme=${encodeURIComponent(schemeId)}` : ""}`;
        return;
    }

    try {
        button.disabled = true;
        button.textContent = "Starting...";

        const form = await getMatchingForm(scheme);

        if (!form) {
            throw new Error(
                "No application form is available for this scheme yet."
            );
        }

        const response = await fetch(
            `${API_BASE}/api/citizen-applications/start`,
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${citizenToken}`
                },
                body: JSON.stringify({
                    formId: form._id,
                    schemeId: form.schemeId,
                    language: currentLanguage,
                    autoFillFromProfile: true
                })
            }
        );

        const result = await response.json();

        if (!response.ok || !result.success || !result.applicationId) {
            throw new Error(result.message || t("applicationError"));
        }

        activeApplicationId = String(result.applicationId);

        saveApplicationId(activeApplicationId);

        const autoCount = result.autoFilledCount || 0;
        const startNote = autoCount > 0
            ? `${t("applicationStarted")} (${autoCount} field(s) auto-filled from your verified profile.)`
            : t("applicationStarted");
        appendMessage("assistant", startNote);

        if (result.currentQuestion) {
            appendMessage("assistant", result.currentQuestion);

            lastReply = result.currentQuestion;
            lastReplyLanguage = currentLanguage;

            await speakResponse(
                result.currentQuestion,
                currentLanguage
            );
        }

        button.textContent = "Application Started";

    } catch (error) {
        console.error("Start application error:", error);

        appendMessage(
            "assistant",
            error.message || t("applicationError")
        );

        button.disabled = false;
        button.textContent = t("applyLabel");
    }
}

function renderMatchedSchemes(matchedSchemes) {
    if (!schemeResults) return;

    schemeResults.innerHTML = "";

    if (!Array.isArray(matchedSchemes) || matchedSchemes.length === 0) {
        schemeResults.hidden = true;
        return;
    }

    const heading = document.createElement("p");
    heading.className = "scheme-results-heading";
    heading.textContent = t("matchedSchemesHeading");

    schemeResults.appendChild(heading);

    matchedSchemes.forEach((scheme, idx) => {
        const card = document.createElement("details");
        card.className = "scheme-card";

        if (idx === 0) card.open = true;

        const summary = document.createElement("summary");

        const title = document.createElement("span");
        title.className = "scheme-card-title";
        title.textContent = scheme.name || scheme.nameEn || "";

        const badges = document.createElement("span");
        badges.className = "scheme-badges";

        const levelBadge = document.createElement("span");
        levelBadge.className = "scheme-badge";
        levelBadge.textContent = scheme.level || "AP";

        const statusBadge = document.createElement("span");

        statusBadge.className =
            "scheme-badge " +
            (scheme.status === "likely_eligible"
                ? "scheme-badge-likely"
                : "scheme-badge-check");

        statusBadge.textContent =
            scheme.status === "likely_eligible"
                ? t("possibleMatchLabel")
                : t("checkDetailsLabel");

        badges.append(levelBadge, statusBadge);
        summary.append(title, badges);
        card.appendChild(summary);

        const body = document.createElement("div");
        body.className = "scheme-card-body";

        if (scheme.benefits) {
            const p = document.createElement("p");
            const strong = document.createElement("strong");

            strong.textContent = `${t("benefitsLabel")}: `;

            p.append(strong, document.createTextNode(scheme.benefits));
            body.appendChild(p);
        }

        if (Array.isArray(scheme.eligibility) &&
            scheme.eligibility.length > 0) {

            const label = document.createElement("strong");
            label.textContent = `${t("eligibilityLabel")}:`;

            const ul = document.createElement("ul");
            ul.className = "scheme-card-list";

            scheme.eligibility.forEach(item => {
                const li = document.createElement("li");
                li.textContent = item;
                ul.appendChild(li);
            });

            body.append(label, ul);
        }

        if (Array.isArray(scheme.documents) &&
            scheme.documents.length > 0) {

            const label = document.createElement("strong");
            label.textContent = `${t("documentsLabel")}:`;

            const ul = document.createElement("ul");
            ul.className = "scheme-card-list";

            scheme.documents.forEach(doc => {
                const li = document.createElement("li");
                li.textContent = doc;
                ul.appendChild(li);
            });

            body.append(label, ul);
        }

        const meta = document.createElement("div");
        meta.className = "scheme-card-meta";

        if (scheme.officialPortal &&
            /^https?:\/\//i.test(scheme.officialPortal)) {

            const link = document.createElement("a");

            link.className = "scheme-portal-link";
            link.href = scheme.officialPortal;
            link.target = "_blank";
            link.rel = "noopener noreferrer";
            link.textContent = t("officialPortalLabel");

            meta.appendChild(link);
        }

        if (scheme.lastVerified) {
            const verified = document.createElement("span");

            verified.textContent =
                `${t("verifiedOnLabel")}: ${scheme.lastVerified}`;

            meta.appendChild(verified);
        }

        body.appendChild(meta);

        if (scheme.disclaimer) {
            const disc = document.createElement("p");
            disc.className = "scheme-disclaimer";
            disc.textContent = scheme.disclaimer;
            body.appendChild(disc);
        }

        // APPLY BUTTON
        const applyButton = document.createElement("button");

        applyButton.type = "button";
        applyButton.className = "scheme-apply-button";
        applyButton.textContent = t("applyLabel");

        applyButton.addEventListener("click", () => {
            startSchemeApplication(scheme, applyButton);
        });

        body.appendChild(applyButton);

        card.appendChild(body);
        schemeResults.appendChild(card);
    });

    schemeResults.hidden = false;
}

// ============================================
// VOICE PLAYBACK
// ============================================

function stopPlayback() {
    if (activeRequestController) {
        activeRequestController.abort();
        activeRequestController = null;
    }

    if (currentAudio) {
        currentAudio.pause();
        currentAudio.currentTime = 0;
        currentAudio = null;
    }

    if (currentAudioUrl) {
        URL.revokeObjectURL(currentAudioUrl);
        currentAudioUrl = null;
    }

    if (window.speechSynthesis) {
        window.speechSynthesis.cancel();
    }

    isSpeaking = false;
    isThinking = false;

    updateVisualState();
}

function stopAll() {
    if (recognition && isListening) {
        try {
            recognition.stop();
        } catch (error) {
            console.warn("Recognition stop warning:", error);
        }

        isListening = false;
    }

    stopPlayback();
    setStatus("");
    updateVisualState();
}

function base64ToBlob(base64, mimeType) {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);

    for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
    }

    return new Blob([bytes], { type: mimeType });
}

function speakWithBrowserFallback(message, language) {
    if (!window.speechSynthesis) {
        isSpeaking = false;
        setStatus("");
        updateVisualState();
        return;
    }

    window.speechSynthesis.cancel();

    const voices = window.speechSynthesis.getVoices();
    const prefix = language.split("-")[0].toLowerCase();

    const matchingVoice =
        voices.find(v => v.lang.toLowerCase() === language.toLowerCase()) ||
        voices.find(v => v.lang.toLowerCase().startsWith(prefix));

    if (language === "te-IN" && !matchingVoice) {
        isSpeaking = false;
        setStatus(t("noTeluguVoice"));
        updateVisualState();
        return;
    }

    const utterance = new SpeechSynthesisUtterance(message);

    utterance.lang = language;
    utterance.rate = 0.92;
    utterance.pitch = 1;

    if (matchingVoice) {
        utterance.voice = matchingVoice;
    }

    utterance.onstart = () => {
        isSpeaking = true;
        setStatus(t("speaking"));
        updateVisualState();
    };

    utterance.onend = () => {
        isSpeaking = false;
        setStatus("");
        updateVisualState();
    };

    utterance.onerror = () => {
        isSpeaking = false;
        setStatus("");
        updateVisualState();
    };

    window.speechSynthesis.speak(utterance);
}

async function speakResponse(message, language) {
    if (!message) return;

    const lang = language || currentLanguage;

    isSpeaking = false;
    isThinking = true;

    setStatus(t("preparingVoice"));
    updateVisualState();

    const controller = new AbortController();
    activeRequestController = controller;

    try {
        const response = await fetch(`${API_BASE}/api/tts`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                text: message,
                language: lang
            }),
            signal: controller.signal
        });

        const data = await response.json();

        if (!response.ok || !data.audioBase64) {
            throw new Error(data.error || "TTS failed");
        }

        if (activeRequestController !== controller) return;

        activeRequestController = null;

        const blob = base64ToBlob(
            data.audioBase64,
            data.mimeType || "audio/wav"
        );

        currentAudioUrl = URL.createObjectURL(blob);
        currentAudio = new Audio(currentAudioUrl);

        currentAudio.onplay = () => {
            isThinking = false;
            isSpeaking = true;

            setStatus(t("speaking"));
            updateVisualState();
        };

        currentAudio.onended = () => {
            isSpeaking = false;
            setStatus("");

            if (currentAudioUrl) {
                URL.revokeObjectURL(currentAudioUrl);
                currentAudioUrl = null;
            }

            currentAudio = null;
            updateVisualState();
        };

        currentAudio.onerror = () => {
            isThinking = false;
            isSpeaking = false;

            if (currentAudioUrl) {
                URL.revokeObjectURL(currentAudioUrl);
                currentAudioUrl = null;
            }

            currentAudio = null;
            speakWithBrowserFallback(message, lang);
        };

        await currentAudio.play();

    } catch (error) {
        if (error.name === "AbortError") return;

        if (error.name === "NotAllowedError") {
            isThinking = false;
            isSpeaking = false;
            activeRequestController = null;

            setStatus(t("tapReplayHint"));
            updateVisualState();
            return;
        }

        console.warn("TTS fallback:", error.message);

        isThinking = false;
        activeRequestController = null;

        speakWithBrowserFallback(message, lang);
    }
}

// ============================================
// ANSWER APPLICATION QUESTIONS
// ============================================

async function sendApplicationAnswer(answer) {
    const citizenToken = getCitizenToken();
    const response = await fetch(
        `${API_BASE}/api/citizen-applications/${encodeURIComponent(activeApplicationId)}/answer`,
        {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                ...(citizenToken ? { Authorization: `Bearer ${citizenToken}` } : {})
            },
            body: JSON.stringify({
                answer,
                source: "voice"
            })
        }
    );

    const result = await response.json();

    if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to save answer.");
    }

    if (result.completed) {
        const completedId = activeApplicationId;

        activeApplicationId = null;

        saveApplicationId(completedId);

        const message = t("applicationCompleted");

        appendMessage("assistant", message);

        lastReply = message;
        lastReplyLanguage = currentLanguage;

        await speakResponse(message, currentLanguage);
        return;
    }

    if (result.currentQuestion) {
        appendMessage("assistant", result.currentQuestion);

        lastReply = result.currentQuestion;
        lastReplyLanguage = currentLanguage;

        await speakResponse(
            result.currentQuestion,
            currentLanguage
        );
    }
}

// ============================================
// SEND QUESTION TO BACKEND
// ============================================

async function sendQuestion(questionText) {
    const cleaned = String(questionText || "").trim();

    if (!cleaned) return;

    stopPlayback();

    appendMessage("user", cleaned);

    isThinking = true;
    setStatus(t("thinking"));
    updateVisualState();

    // If an application is active, save this answer
    if (activeApplicationId) {
        try {
            await sendApplicationAnswer(cleaned);
        } catch (error) {
            console.error("Application answer error:", error);

            isThinking = false;
            setStatus(error.message || t("replyError"), true);
            updateVisualState();
        }

        return;
    }

    const controller = new AbortController();
    activeRequestController = controller;

    try {
        const response = await fetch(`${API_BASE}/api/chat`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                message: cleaned,
                language: currentLanguage,
                sessionId
            }),
            signal: controller.signal
        });

        let data = {};

        try {
            data = await response.json();
        } catch (_) {
            data = {};
        }

        if (!response.ok) {
            throw new Error(data.error || t("replyError"));
        }

        if (!data.reply) {
            throw new Error(t("replyError"));
        }

        if (data.sessionId && data.sessionId !== sessionId) {
            sessionId = data.sessionId;
            sessionStorage.setItem("yojana_session_id", sessionId);
        }

        activeRequestController = null;

        lastReply = data.reply;
        lastReplyLanguage = data.language || currentLanguage;

        appendMessage("assistant", data.reply);

        renderMatchedSchemes(data.matchedSchemes);

        await speakResponse(data.reply, lastReplyLanguage);

    } catch (error) {
        if (error.name === "AbortError") return;

        console.error("Chat error:", error);

        activeRequestController = null;
        isThinking = false;

        const fetchFailure = error instanceof TypeError;

        setStatus(
            fetchFailure
                ? t("networkError")
                : error.message || t("replyError"),
            true
        );

        updateVisualState();
    }
}

// ============================================
// SPEECH RECOGNITION
// ============================================

const SpeechRecognition =
    window.SpeechRecognition ||
    window.webkitSpeechRecognition;

let retriedFallbackLang = false;

function revealTypeFallback() {
    if (typeForm) {
        typeForm.hidden = false;
        if (typeToggleBtn) {
            typeToggleBtn.textContent = t("typeToggleHide");
        }
    }
}

function createRecognitionInstance(langCode) {
    if (!SpeechRecognition) return null;

    const rec = new SpeechRecognition();
    rec.lang = langCode || currentLanguage;
    rec.continuous = false;
    rec.interimResults = true;
    rec.maxAlternatives = 1;

    let finalTranscript = "";

    rec.onstart = () => {
        finalTranscript = "";
        isListening = true;
        setStatus(t("listening"));
        updateVisualState();
    };

    rec.onresult = event => {
        let interimTranscript = "";

        for (let i = event.resultIndex; i < event.results.length; i++) {
            const transcript = event.results[i][0].transcript;

            if (event.results[i].isFinal) {
                finalTranscript += transcript;
            } else {
                interimTranscript += transcript;
            }
        }

        if (interimTranscript.trim()) {
            setStatus(interimTranscript.trim());
        }

        if (finalTranscript.trim()) {
            const question = finalTranscript.trim();
            finalTranscript = "";
            sendQuestion(question);
        }
    };

    rec.onerror = event => {
        console.warn("Speech recognition error:", event.error, event.message || "");
        isListening = false;
        updateVisualState();

        if (event.error === "aborted") return;

        if (
            event.error === "language-not-supported" &&
            rec.lang === "te-IN" &&
            !retriedFallbackLang
        ) {
            retriedFallbackLang = true;
            try {
                recognition = createRecognitionInstance("en-IN");
                recognition.start();
                return;
            } catch (_) {
                // Fall through to clear user message
            }
        }

        if (
            event.error === "not-allowed" ||
            event.error === "service-not-allowed"
        ) {
            setStatus(t("micDenied"), true);
        } else if (event.error === "no-speech") {
            setStatus(t("noSpeech"), true);
        } else if (event.error === "language-not-supported") {
            setStatus(t("micLangUnsupported"), true);
            revealTypeFallback();
        } else if (event.error === "network") {
            setStatus(t("micNetworkError"), true);
            revealTypeFallback();
        } else if (event.error === "audio-capture") {
            setStatus(t("micAudioCapture"), true);
            revealTypeFallback();
        } else {
            setStatus(t("micError"), true);
        }
    };

    rec.onend = () => {
        isListening = false;

        if (
            !isThinking &&
            !isSpeaking &&
            micStatus.textContent === t("listening")
        ) {
            setStatus("");
        }

        updateVisualState();
    };

    return rec;
}

if (SpeechRecognition) {
    recognition = createRecognitionInstance(currentLanguage);
} else {
    micButton.disabled = true;
    typeForm.hidden = false;
    setStatus(t("unsupportedBrowser"), true);
}

// ============================================
// MICROPHONE BUTTON
// ============================================

function handleMicClick() {
    if (isListening || isThinking || isSpeaking) {
        stopAll();
        return;
    }

    if (!SpeechRecognition) {
        setStatus(t("unsupportedBrowser"), true);
        revealTypeFallback();
        return;
    }

    setStatus("");
    retriedFallbackLang = false;

    try {
        if (recognition) {
            try {
                recognition.abort();
            } catch (_) {}
        }
        recognition = createRecognitionInstance(currentLanguage);
        recognition.start();
    } catch (error) {
        console.warn("Recognition start error:", error);
        setStatus(t("micError"), true);
        revealTypeFallback();
    }
}

// ============================================
// EVENT LISTENERS
// ============================================

micButton.addEventListener("click", handleMicClick);

langTeBtn.addEventListener("click", () => {
    applyLanguage("te-IN");
});

langEnBtn.addEventListener("click", () => {
    applyLanguage("en-IN");
});

stopBtn.addEventListener("click", stopAll);

replayBtn.addEventListener("click", () => {
    if (lastReply) {
        stopPlayback();
        speakResponse(lastReply, lastReplyLanguage);
    }
});

newChatBtn.addEventListener("click", async () => {
    stopAll();

    const oldSessionId = sessionId;

    sessionId = createId();

    sessionStorage.setItem("yojana_session_id", sessionId);

    lastReply = "";

    conversationMessages.innerHTML = "";

    if (schemeResults) {
        schemeResults.innerHTML = "";
        schemeResults.hidden = true;
    }

    conversationPanel.hidden = true;

    setStatus(t("chatCleared"));
    updateVisualState();

    try {
        await fetch(`${API_BASE}/api/reset`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                sessionId: oldSessionId
            })
        });
    } catch (_) {
        // Local conversation reset is already complete
    }
});

typeToggleBtn.addEventListener("click", () => {
    const showForm = typeForm.hidden;

    typeForm.hidden = !showForm;

    typeToggleBtn.textContent = showForm
        ? t("typeToggleHide")
        : t("typeToggleShow");

    if (showForm) {
        textInput.focus();
    }
});

typeForm.addEventListener("submit", event => {
    event.preventDefault();

    const value = textInput.value.trim();

    if (!value || isThinking) return;

    textInput.value = "";

    if (isListening && recognition) {
        recognition.stop();
    }

    sendQuestion(value);
});

// PRELOAD BROWSER VOICES
if (
    window.speechSynthesis &&
    typeof window.speechSynthesis.onvoiceschanged !== "undefined"
) {
    window.speechSynthesis.onvoiceschanged = () => {
        window.speechSynthesis.getVoices();
    };
}

// INITIALIZE
applyLanguage(currentLanguage);
loadMyApplications();
