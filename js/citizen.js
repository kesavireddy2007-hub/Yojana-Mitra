/* ============================================================
   YOJANA MITHRA — CITIZEN PORTAL & AI APPLICATION AUTOMATION
   Preserves Sarvam AI Voice + Telugu/English TTS + OCR + Mock Submit
   ============================================================ */

(function () {
    const {
        API_BASE,
        KEYS,
        getToken,
        clearSession,
        apiFetch,
        escapeHtml,
        statusBadgeClass,
        statusLabel,
        formatDate,
        toast
    } = window.YM;

    // Strict client-side guard: must hold a valid citizen token
    if (!getToken("citizen")) {
        window.location.href = "/login.html?portal=citizen";
        return;
    }

    // State
    let citizen = null;
    let currentLanguage = localStorage.getItem(KEYS.lang) === "en-IN" ? "en-IN" : "te-IN";
    let sessionId = sessionStorage.getItem("yojana_session_id") || `ym-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    sessionStorage.setItem("yojana_session_id", sessionId);

    let allForms = [];
    let myApplications = [];
    let myDocuments = [];
    let lastMatchedSchemes = [];
    let activeApplication = null;
    let pendingApplyIntent = false;
    let pendingOcrDocId = null;

    // Voice state
    let recognition = null;
    let isListening = false;
    let isThinking = false;
    let isSpeaking = false;
    let lastReply = "";
    let lastReplyLanguage = currentLanguage;
    let currentAudio = null;
    let currentAudioUrl = null;
    let activeAbort = null;
    let cameraStream = null;

    const VIEW_TITLES = {
        assistant: "AI Voice Assistant",
        overview: "Dashboard Overview",
        schemes: "Eligible Schemes",
        applied: "Applied Schemes",
        documents: "My Documents & OCR",
        tracking: "Application Tracking",
        profile: "My Profile",
        settings: "Settings"
    };

    const STRINGS = {
        "te-IN": {
            greeting: "Namaskaram!",
            subtitle: "మీకు ఏ ప్రభుత్వ పథకం కావాలి? మాట్లాడండి, టైప్ చేయండి, లేదా పత్రాన్ని స్కాన్ చేయండి.",
            tapSpeak: "మాట్లాడటానికి నొక్కండి",
            tapStop: "ఆపడానికి నొక్కండి",
            listening: "వింటున్నాను...",
            thinking: "ఆలోచిస్తున్నాను...",
            preparingVoice: "వాయిస్ సిద్ధం చేస్తున్నాను...",
            speaking: "మాట్లాడుతున్నాను...",
            micDenied: "దయచేసి మైక్రోఫోన్ అనుమతి ఇవ్వండి.",
            noSpeech: "మాట వినిపించలేదు. మళ్లీ ప్రయత్నించండి.",
            micError: "మైక్రోఫోన్ లోపం. మళ్లీ ప్రయత్నించండి.",
            unsupported: "వాయిస్ కోసం Chrome వాడండి లేదా క్రింద టైప్ చేయండి.",
            placeholder: "పథకం గురించి అడగండి లేదా ఫారమ్ వివరాలు చెప్పండి..."
        },
        "en-IN": {
            greeting: "Namaskaram!",
            subtitle: "Ask which government scheme you qualify for, scan a document, or complete your application by voice.",
            tapSpeak: "Tap to Speak",
            tapStop: "Tap to Stop",
            listening: "Listening...",
            thinking: "Thinking...",
            preparingVoice: "Preparing voice...",
            speaking: "Speaking...",
            micDenied: "Please allow microphone permission.",
            noSpeech: "No speech detected. Please try again.",
            micError: "Microphone error. Please try again.",
            unsupported: "Use Chrome for voice input, or type your message below.",
            placeholder: "Ask about schemes or dictate application answers..."
        }
    };

    function t(key) {
        return (STRINGS[currentLanguage] || STRINGS["te-IN"])[key] || "";
    }

    // Elements
    const sidebar = document.getElementById("sidebar");
    const sidebarBackdrop = document.getElementById("sidebarBackdrop");
    const mobileMenuBtn = document.getElementById("mobileMenuBtn");
    const topbarTitle = document.getElementById("topbarTitle");
    const langTeBtn = document.getElementById("langTeBtn");
    const langEnBtn = document.getElementById("langEnBtn");
    const micArea = document.getElementById("micArea");
    const micButton = document.getElementById("micButton");
    const tapText = document.getElementById("tapText");
    const micStatus = document.getElementById("micStatus");
    const replayBtn = document.getElementById("replayBtn");
    const stopBtn = document.getElementById("stopBtn");
    const newChatBtn = document.getElementById("newChatBtn");
    const typeForm = document.getElementById("typeForm");
    const textInput = document.getElementById("textInput");
    const textSendBtn = document.getElementById("textSendBtn");
    const conversationMessages = document.getElementById("conversationMessages");
    const assistantSchemesList = document.getElementById("assistantSchemesList");
    const hiddenDocInput = document.getElementById("hiddenDocInput");

    // Navigation
    function switchView(viewName, options = {}) {
        if (!VIEW_TITLES[viewName]) viewName = "assistant";
        document.querySelectorAll(".view-panel").forEach((panel) => {
            panel.hidden = panel.id !== `view-${viewName}`;
        });
        document.querySelectorAll(".nav-item[data-view]").forEach((btn) => {
            btn.classList.toggle("active", btn.dataset.view === viewName);
        });
        topbarTitle.textContent = VIEW_TITLES[viewName];
        sidebar.classList.remove("open");
        sidebarBackdrop.classList.remove("open");

        if (viewName === "overview") loadOverview();
        if (viewName === "schemes") loadEligibleSchemes();
        if (viewName === "applied") loadMyApplications();
        if (viewName === "documents") loadDocuments();
        if (viewName === "tracking") loadTrackingView(options.trackId || null);
        if (viewName === "profile") populateProfileForm();
    }

    document.querySelectorAll(".nav-item[data-view]").forEach((btn) => {
        btn.addEventListener("click", () => switchView(btn.dataset.view));
    });
    document.querySelectorAll("[data-goto]").forEach((btn) => {
        btn.addEventListener("click", () => switchView(btn.dataset.goto));
    });
    mobileMenuBtn.addEventListener("click", () => {
        sidebar.classList.add("open");
        sidebarBackdrop.classList.add("open");
    });
    sidebarBackdrop.addEventListener("click", () => {
        sidebar.classList.remove("open");
        sidebarBackdrop.classList.remove("open");
    });

    document.getElementById("logoutBtn").addEventListener("click", () => {
        stopAllVoice();
        clearSession("citizen");
        window.location.href = "/login.html?portal=citizen";
    });

    // Modal close helpers
    document.querySelectorAll("[data-close-modal]").forEach((btn) => {
        btn.addEventListener("click", () => {
            const dlg = document.getElementById(btn.dataset.closeModal);
            if (dlg && dlg.open) dlg.close();
        });
    });

    // Language switcher
    function applyLanguage(lang) {
        currentLanguage = lang === "en-IN" ? "en-IN" : "te-IN";
        localStorage.setItem(KEYS.lang, currentLanguage);
        document.documentElement.lang = currentLanguage === "te-IN" ? "te" : "en";
        langTeBtn.classList.toggle("active", currentLanguage === "te-IN");
        langEnBtn.classList.toggle("active", currentLanguage === "en-IN");
        document.getElementById("assistantGreeting").textContent =
            citizen?.name ? `${t("greeting")} ${citizen.name.split(" ")[0]}` : t("greeting");
        document.getElementById("assistantSubtitle").textContent = t("subtitle");
        textInput.placeholder = t("placeholder");
        if (recognition) recognition.lang = currentLanguage;
        const setLang = document.getElementById("setLang");
        if (setLang) setLang.value = currentLanguage;
        updateVoiceVisuals();
    }

    langTeBtn.addEventListener("click", () => applyLanguage("te-IN"));
    langEnBtn.addEventListener("click", () => applyLanguage("en-IN"));

    // ============================================================
    // VOICE STATE & SARVAM AI TTS
    // ============================================================
    function setMicStatus(msg, isError = false) {
        micStatus.textContent = msg || "";
        micStatus.classList.toggle("error", Boolean(isError));
    }

    function updateVoiceVisuals() {
        micArea.classList.toggle("listening", isListening);
        micArea.classList.toggle("thinking", isThinking);
        micArea.classList.toggle("speaking", isSpeaking);
        const busy = isListening || isThinking || isSpeaking;
        tapText.textContent = busy ? t("tapStop") : t("tapSpeak");
        stopBtn.hidden = !busy;
        replayBtn.hidden = !lastReply || isThinking || isSpeaking;
        textSendBtn.disabled = isThinking;
    }

    function stopPlayback() {
        if (activeAbort) {
            activeAbort.abort();
            activeAbort = null;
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
        updateVoiceVisuals();
    }

    function stopAllVoice() {
        if (recognition && isListening) {
            try { recognition.stop(); } catch (_) {}
            isListening = false;
        }
        stopPlayback();
        setMicStatus("");
    }

    function speakBrowserFallback(message, lang) {
        if (!window.speechSynthesis) {
            isSpeaking = false;
            setMicStatus("");
            updateVoiceVisuals();
            return;
        }
        window.speechSynthesis.cancel();
        const voices = window.speechSynthesis.getVoices();
        const prefix = lang.split("-")[0].toLowerCase();
        const match =
            voices.find((v) => v.lang.toLowerCase() === lang.toLowerCase()) ||
            voices.find((v) => v.lang.toLowerCase().startsWith(prefix));

        const utter = new SpeechSynthesisUtterance(message);
        utter.lang = lang;
        utter.rate = 0.94;
        if (match) utter.voice = match;
        utter.onstart = () => { isSpeaking = true; setMicStatus(t("speaking")); updateVoiceVisuals(); };
        utter.onend = () => { isSpeaking = false; setMicStatus(""); updateVoiceVisuals(); };
        utter.onerror = () => { isSpeaking = false; setMicStatus(""); updateVoiceVisuals(); };
        window.speechSynthesis.speak(utter);
    }

    async function speakResponse(message, lang = currentLanguage) {
        if (!message) return;
        if (citizen && citizen.voiceAutoPlay === false) return;

        isSpeaking = false;
        isThinking = true;
        setMicStatus(t("preparingVoice"));
        updateVoiceVisuals();

        const controller = new AbortController();
        activeAbort = controller;

        try {
            const resp = await fetch(`${API_BASE}/api/tts`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ text: message, language: lang }),
                signal: controller.signal
            });
            const data = await resp.json();
            if (!resp.ok || !data.audioBase64) throw new Error(data.error || "TTS unavailable");
            if (activeAbort !== controller) return;
            activeAbort = null;

            const binary = atob(data.audioBase64);
            const bytes = new Uint8Array(binary.length);
            for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
            const blob = new Blob([bytes], { type: data.mimeType || "audio/wav" });
            currentAudioUrl = URL.createObjectURL(blob);
            currentAudio = new Audio(currentAudioUrl);

            currentAudio.onplay = () => { isThinking = false; isSpeaking = true; setMicStatus(t("speaking")); updateVoiceVisuals(); };
            currentAudio.onended = () => {
                isSpeaking = false;
                setMicStatus("");
                if (currentAudioUrl) { URL.revokeObjectURL(currentAudioUrl); currentAudioUrl = null; }
                currentAudio = null;
                updateVoiceVisuals();
            };
            currentAudio.onerror = () => {
                isThinking = false;
                isSpeaking = false;
                currentAudio = null;
                speakBrowserFallback(message, lang);
            };
            await currentAudio.play();
        } catch (err) {
            if (err.name === "AbortError") return;
            isThinking = false;
            activeAbort = null;
            speakBrowserFallback(message, lang);
        }
    }

    function appendChat(role, text) {
        const bubble = document.createElement("div");
        bubble.className = `chat-msg ${role}`;
        bubble.textContent = text;
        conversationMessages.appendChild(bubble);
        conversationMessages.scrollTop = conversationMessages.scrollHeight;
    }

    // Speech Recognition setup
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRecognition) {
        recognition = new SpeechRecognition();
        recognition.lang = currentLanguage;
        recognition.continuous = false;
        recognition.interimResults = true;
        recognition.maxAlternatives = 1;
        let finalTranscript = "";

        recognition.onstart = () => {
            finalTranscript = "";
            isListening = true;
            setMicStatus(t("listening"));
            updateVoiceVisuals();
        };
        recognition.onresult = (event) => {
            let interim = "";
            for (let i = event.resultIndex; i < event.results.length; i++) {
                const text = event.results[i][0].transcript;
                if (event.results[i].isFinal) finalTranscript += text;
                else interim += text;
            }
            if (interim.trim()) setMicStatus(interim.trim());
            if (finalTranscript.trim()) {
                const q = finalTranscript.trim();
                finalTranscript = "";
                handleUserMessage(q, "voice");
            }
        };
        recognition.onerror = (event) => {
            isListening = false;
            updateVoiceVisuals();
            if (event.error === "aborted") return;
            if (event.error === "not-allowed" || event.error === "service-not-allowed") setMicStatus(t("micDenied"), true);
            else if (event.error === "no-speech") setMicStatus(t("noSpeech"), true);
            else setMicStatus(t("micError"), true);
        };
        recognition.onend = () => {
            isListening = false;
            if (!isThinking && !isSpeaking && micStatus.textContent === t("listening")) setMicStatus("");
            updateVoiceVisuals();
        };
    } else {
        micButton.disabled = true;
        setMicStatus(t("unsupported"), true);
    }

    micButton.addEventListener("click", () => {
        if (isListening || isThinking || isSpeaking) {
            stopAllVoice();
            return;
        }
        if (!recognition) {
            setMicStatus(t("unsupported"), true);
            return;
        }
        recognition.lang = currentLanguage;
        try { recognition.start(); } catch (_) { setMicStatus(t("micError"), true); }
    });

    stopBtn.addEventListener("click", stopAllVoice);
    replayBtn.addEventListener("click", () => {
        if (lastReply) {
            stopPlayback();
            speakResponse(lastReply, lastReplyLanguage);
        }
    });
    newChatBtn.addEventListener("click", async () => {
        stopAllVoice();
        const oldId = sessionId;
        sessionId = `ym-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        sessionStorage.setItem("yojana_session_id", sessionId);
        conversationMessages.innerHTML = `<div class="chat-msg assistant">Started a fresh conversation. Ask about government schemes or pick a form to automate!</div>`;
        assistantSchemesList.innerHTML = "";
        assistantSchemesList.hidden = true;
        lastReply = "";
        updateVoiceVisuals();
        fetch(`${API_BASE}/api/reset`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ sessionId: oldId })
        }).catch(() => {});
    });

    // Helper intent detection (fixes missing functions from legacy script.js!)
    function isApplicationIntent(text) {
        const lower = String(text || "").toLowerCase();
        return /\b(apply|start application|fill form|register for|submit application)\b|దరఖాస్తు|అప్లై/.test(lower);
    }

    function findSelectedScheme(text) {
        const lower = String(text || "").toLowerCase();
        return lastMatchedSchemes.find((s) => {
            const en = (s.nameEn || s.name || "").toLowerCase();
            const firstWord = en.split(/[\s(]/)[0];
            return (en && lower.includes(en)) || (firstWord.length > 3 && lower.includes(firstWord));
        }) || null;
    }

    // Handle user voice or typed message
    async function handleUserMessage(rawText, inputSource = "text") {
        const cleaned = String(rawText || "").trim();
        if (!cleaned) return;

        stopPlayback();
        appendChat("user", cleaned);
        isThinking = true;
        setMicStatus(t("thinking"));
        updateVoiceVisuals();

        // 1. If an application is actively open for filling, treat answer as form automation input
        if (activeApplication && ["draft", "correction_requested", "missing_documents"].includes(activeApplication.status)) {
            if (/^(preview|submit|review)\b|ప్రివ్యూ|సబ్మిట్/i.test(cleaned)) {
                isThinking = false;
                updateVoiceVisuals();
                openSubmitPreviewModal();
                return;
            }
            try {
                const res = await apiFetch(
                    `/api/citizen-applications/${encodeURIComponent(activeApplication.applicationId)}/answer`,
                    {
                        method: "POST",
                        body: JSON.stringify({ answer: cleaned, source: inputSource })
                    },
                    "citizen"
                );
                activeApplication = res;
                renderActiveApplication();
                loadMyApplications();

                if (res.completed) {
                    const doneMsg =
                        currentLanguage === "te-IN"
                            ? "అన్ని అవసరమైన వివరాలు సేవ్ అయ్యాయి! దయచేసి కుడి వైపు ఉన్న అప్లికేషన్ ప్రివ్యూ చూసి నిర్ధారించండి."
                            : "All required details have been filled and saved! Please review the live preview and click Preview & Submit (Demo) to confirm.";
                    appendChat("assistant", doneMsg);
                    lastReply = doneMsg;
                    lastReplyLanguage = currentLanguage;
                    await speakResponse(doneMsg, currentLanguage);
                } else {
                    const nextQ = res.currentQuestion || `Please provide your ${res.nextField?.fieldLabel}.`;
                    const reply = `${res.message || "Saved!"} ${nextQ}`;
                    appendChat("assistant", reply);
                    lastReply = reply;
                    lastReplyLanguage = currentLanguage;
                    await speakResponse(reply, currentLanguage);
                }
            } catch (err) {
                const errMsg = err.message || "Could not save that answer. Please try again.";
                appendChat("assistant", errMsg);
                toast(errMsg, "error");
                isThinking = false;
                setMicStatus(errMsg, true);
                updateVoiceVisuals();
            }
            return;
        }

        // 2. Pending scheme selection
        if (pendingApplyIntent) {
            let selected = findSelectedScheme(cleaned);
            if (!selected && /^\d+$/.test(cleaned)) {
                const idx = Number(cleaned) - 1;
                if (idx >= 0 && idx < lastMatchedSchemes.length) selected = lastMatchedSchemes[idx];
            }
            if (selected) {
                pendingApplyIntent = false;
                isThinking = false;
                await startApplicationForScheme(selected.id || selected.schemeId, null);
                return;
            }
        }

        // 3. Direct voice intent to start applying
        if (isApplicationIntent(cleaned)) {
            const direct = findSelectedScheme(cleaned);
            if (direct) {
                isThinking = false;
                await startApplicationForScheme(direct.id, null);
                return;
            }
            if (lastMatchedSchemes.length === 1) {
                isThinking = false;
                await startApplicationForScheme(lastMatchedSchemes[0].id, null);
                return;
            }
            if (lastMatchedSchemes.length > 1) {
                pendingApplyIntent = true;
                const names = lastMatchedSchemes.map((s, i) => `${i + 1}. ${s.name}`).join("  ");
                const msg =
                    currentLanguage === "te-IN"
                        ? `మీరు ఏ పథకానికి దరఖాస్తు చేయాలనుకుంటున్నారు? ${names}`
                        : `Which scheme would you like to apply for? ${names}`;
                appendChat("assistant", msg);
                lastReply = msg;
                lastReplyLanguage = currentLanguage;
                await speakResponse(msg, currentLanguage);
                return;
            }
        }

        // 4. General Sarvam AI scheme discovery chat
        try {
            const res = await fetch(`${API_BASE}/api/chat`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    message: cleaned,
                    language: currentLanguage,
                    sessionId
                })
            });
            const data = await res.json();
            if (!res.ok || !data.reply) throw new Error(data.error || "Unable to reach AI assistant.");

            if (data.sessionId) {
                sessionId = data.sessionId;
                sessionStorage.setItem("yojana_session_id", sessionId);
            }
            lastReply = data.reply;
            lastReplyLanguage = data.language || currentLanguage;
            appendChat("assistant", data.reply);
            renderAssistantSchemes(data.matchedSchemes || []);
            await speakResponse(data.reply, lastReplyLanguage);
        } catch (err) {
            isThinking = false;
            setMicStatus(err.message || "Chat failed.", true);
            toast(err.message || "Unable to get AI response.", "error");
            updateVoiceVisuals();
        }
    }

    typeForm.addEventListener("submit", (e) => {
        e.preventDefault();
        const val = textInput.value.trim();
        if (!val || isThinking) return;
        textInput.value = "";
        if (isListening && recognition) recognition.stop();
        handleUserMessage(val, "text");
    });

    function renderAssistantSchemes(schemes) {
        lastMatchedSchemes = schemes;
        assistantSchemesList.innerHTML = "";
        if (!schemes.length) {
            assistantSchemesList.hidden = true;
            return;
        }
        assistantSchemesList.hidden = false;
        const formSchemeIds = new Set(allForms.map((f) => f.schemeId));

        schemes.forEach((scheme) => {
            const card = document.createElement("div");
            card.className = "scheme-item";
            card.style.padding = "14px";
            const hasForm = formSchemeIds.has(scheme.id);
            card.innerHTML = `
                <div class="scheme-item-top">
                    <h4>${escapeHtml(scheme.name)}</h4>
                    <span class="badge ${scheme.status === "likely_eligible" ? "badge-teal" : "badge-neutral"}">
                        ${scheme.status === "likely_eligible" ? "Possible Match" : "Check Details"}
                    </span>
                </div>
                <p>${escapeHtml(scheme.benefits || "")}</p>
                <div class="scheme-item-footer">
                    <span class="badge badge-navy">${escapeHtml(scheme.level || "AP")}</span>
                    ${hasForm
                        ? `<button type="button" class="btn btn-teal btn-sm" data-start-scheme="${escapeHtml(scheme.id)}">Start AI Application</button>`
                        : `<span class="form-hint">No demo form uploaded yet</span>`}
                </div>
            `;
            const startBtn = card.querySelector("[data-start-scheme]");
            if (startBtn) {
                startBtn.addEventListener("click", () => startApplicationForScheme(scheme.id, null));
            }
            assistantSchemesList.appendChild(card);
        });
    }

    // ============================================================
    // LIVE APPLICATION AUTOMATION
    // ============================================================
    async function loadForms() {
        try {
            const res = await apiFetch("/api/citizen-applications/forms");
            allForms = res.forms || [];
            const sel = document.getElementById("quickFormSelect");
            sel.innerHTML = `<option value="">Select scheme application form...</option>`;
            allForms.forEach((f) => {
                const opt = document.createElement("option");
                const count = f.fields?.length || 0;
                opt.value = f._id;
                opt.disabled = count === 0;
                opt.textContent = count > 0
                    ? `${f.schemeName} (${count} fields)`
                    : `${f.schemeName} (Needs staff OCR)`;
                sel.appendChild(opt);
            });
        } catch (_) {}
    }

    document.getElementById("quickStartFormBtn").addEventListener("click", async () => {
        const formId = document.getElementById("quickFormSelect").value;
        if (!formId) {
            toast("Please select a scheme form first.", "warn");
            return;
        }
        await startApplicationForScheme(null, formId);
    });

    async function startApplicationForScheme(schemeId, formId) {
        try {
            const res = await apiFetch(
                "/api/citizen-applications/start",
                {
                    method: "POST",
                    body: JSON.stringify({
                        schemeId: schemeId || undefined,
                        formId: formId || undefined,
                        language: currentLanguage,
                        autoFillFromProfile: true
                    })
                },
                "citizen"
            );

            activeApplication = res;
            switchView("assistant");
            renderActiveApplication();
            loadMyApplications();

            const autoCount = res.autoFilledCount || 0;
            const missingCount = res.aiPreparation?.missingFields?.length || 0;
            let msg = "";
            if (currentLanguage === "te-IN") {
                msg = autoCount > 0
                    ? `${res.schemeName} దరఖాస్తు ప్రారంభమైంది. మీ ధృవీకరించిన ప్రొఫైల్ & పత్రాల నుండి ${autoCount} వివరాలు ఆటోమేటిక్‌గా నింపబడ్డాయి.`
                    : `${res.schemeName} దరఖాస్తు ప్రారంభమైంది.`;
                if (missingCount > 0) {
                    msg += ` ఇంకా ${missingCount} వివరాలు అవసరం.`;
                }
                msg += res.currentQuestion
                    ? ` ${res.currentQuestion}`
                    : " అన్ని అవసరమైన వివరాలు పూర్తయ్యాయి! ప్రివ్యూ చూసి నిర్ధారించండి.";
            } else {
                msg = autoCount > 0
                    ? `Started ${res.schemeName}. AI auto-filled ${autoCount} field(s) from your confirmed profile & documents.`
                    : `Started ${res.schemeName}.`;
                if (missingCount > 0) {
                    msg += ` ${missingCount} required field(s) still missing.`;
                }
                msg += res.currentQuestion
                    ? ` ${res.currentQuestion}`
                    : " All required fields are filled! Review the preview and click Preview & Submit (Demo).";
            }

            appendChat("assistant", msg);
            lastReply = msg;
            lastReplyLanguage = currentLanguage;
            await speakResponse(msg, currentLanguage);
        } catch (err) {
            toast(err.message || "Unable to start application.", "error");
        }
    }

    function renderActiveApplication() {
        const noBox = document.getElementById("noActiveAppBox");
        const panel = document.getElementById("activeAppPanel");
        const chip = document.getElementById("activeAppChip");

        if (!activeApplication) {
            noBox.hidden = false;
            panel.hidden = true;
            chip.hidden = true;
            return;
        }

        noBox.hidden = true;
        panel.hidden = false;
        chip.hidden = false;
        chip.textContent = statusLabel(activeApplication.status);

        document.getElementById("activeAppScheme").textContent = activeApplication.schemeName;
        const p = activeApplication.progress || { answered: 0, total: 0, completenessScore: 0 };
        document.getElementById("activeAppMeta").textContent =
            `${p.answered}/${p.total} fields filled${activeApplication.referenceNumber ? ` • Ref: ${activeApplication.referenceNumber}` : " • Draft"}`;
        document.getElementById("activeAppScoreBadge").textContent = `${p.completenessScore || 0}% Ready`;
        document.getElementById("activeAppProgress").style.width = `${p.completenessScore || 0}%`;

        const container = document.getElementById("liveFormFields");
        container.innerHTML = "";
        (activeApplication.fields || []).forEach((f) => {
            const filled = f.value && String(f.value).trim() !== "";
            const row = document.createElement("div");
            row.className = `live-form-field ${filled ? "filled" : f.required ? "missing" : ""}`;
            const sourceBadge = filled
                ? `<span class="badge badge-teal" style="font-size:0.65rem;padding:2px 7px;">${escapeHtml(f.source || "manual")}</span>`
                : f.required
                    ? `<span class="badge badge-warn" style="font-size:0.65rem;padding:2px 7px;">Required</span>`
                    : `<span class="badge badge-neutral" style="font-size:0.65rem;padding:2px 7px;">Optional</span>`;

            row.innerHTML = `
                <div class="live-form-field-head">
                    <span>${escapeHtml(f.fieldLabel)}</span>
                    ${sourceBadge}
                </div>
                <input
                    type="${f.fieldType === "date" ? "date" : "text"}"
                    class="form-input"
                    style="padding:7px 10px; font-size:0.84rem;"
                    data-field-name="${escapeHtml(f.fieldName)}"
                    value="${escapeHtml(f.value || "")}"
                    placeholder="Not provided yet"
                >
            `;
            container.appendChild(row);
        });

        const missingDocs = activeApplication.aiPreparation?.missingDocuments || [];
        const missBox = document.getElementById("activeMissingDocsBox");
        if (missingDocs.length > 0) {
            missBox.hidden = false;
            missBox.innerHTML = `<span><strong>Missing Document References:</strong> ${escapeHtml(missingDocs.join(", "))}. Upload via PDF or Camera to attach.</span>`;
        } else {
            missBox.hidden = true;
        }
    }

    document.getElementById("autoFillNowBtn").addEventListener("click", async () => {
        if (!activeApplication) return;
        try {
            const res = await apiFetch(
                `/api/citizen-applications/${encodeURIComponent(activeApplication.applicationId)}/auto-fill`,
                {
                    method: "POST",
                    body: JSON.stringify({ includeProfile: true, includeDocuments: true })
                },
                "citizen"
            );
            activeApplication = res;
            renderActiveApplication();
            toast(res.message || "Auto-fill completed.", "success");
        } catch (err) {
            toast(err.message, "error");
        }
    });

    async function saveInlineEdits() {
        if (!activeApplication) return false;
        const fields = {};
        document.querySelectorAll("#liveFormFields [data-field-name]").forEach((inp) => {
            fields[inp.dataset.fieldName] = inp.value.trim();
        });
        try {
            const res = await apiFetch(
                `/api/citizen-applications/${encodeURIComponent(activeApplication.applicationId)}/fields`,
                {
                    method: "PUT",
                    body: JSON.stringify({ fields })
                },
                "citizen"
            );
            activeApplication = res;
            renderActiveApplication();
            toast("Application changes saved.", "success");
            return true;
        } catch (err) {
            toast(err.message || "Validation error.", "error");
            return false;
        }
    }

    document.getElementById("saveInlineFieldsBtn").addEventListener("click", saveInlineEdits);

    async function openSubmitPreviewModal() {
        if (!activeApplication) return;
        const ok = await saveInlineEdits();
        if (!ok) return;

        const preview = await apiFetch(
            `/api/citizen-applications/${encodeURIComponent(activeApplication.applicationId)}/preview`,
            {},
            "citizen"
        );
        activeApplication = preview;

        const prep = preview.aiPreparation || {};
        const hasBlockers = (prep.missingFields?.length || 0) > 0 || (prep.invalidFields?.length || 0) > 0;

        const fieldsRows = (preview.fields || [])
            .map(
                (f) => `
                <tr>
                    <td><strong>${escapeHtml(f.fieldLabel)}</strong></td>
                    <td>${f.value ? escapeHtml(f.value) : `<span style="color:var(--danger-fg);font-weight:600;">Missing</span>`}</td>
                    <td><span class="badge badge-neutral">${escapeHtml(f.source || "—")}</span></td>
                </tr>`
            )
            .join("");

        const docsHtml = (preview.documents || []).length
            ? preview.documents.map((d) => `<span class="badge badge-teal">${escapeHtml(d.label)}</span>`).join(" ")
            : `<span class="form-hint">No documents attached yet.</span>`;

        const body = document.getElementById("submitPreviewBody");
        body.innerHTML = `
            <div class="alert alert-warn" style="margin-bottom:14px;">
                <span><strong>MOCK SUBMISSION NOTICE:</strong> Submitting records a simulated demo application inside Yojana Mitra and generates a unique <strong>YM-DEMO</strong> reference number. It does NOT submit to an official government portal.</span>
            </div>
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:14px;">
                <div>
                    <h4 style="color:var(--navy-900); font-size:1.05rem;">${escapeHtml(preview.schemeName)}</h4>
                    <span class="form-hint">${escapeHtml(preview.formTitle)}</span>
                </div>
                <span class="badge ${prep.completenessScore >= 85 ? "badge-success" : "badge-warn"}">AI Completeness: ${prep.completenessScore || 0}%</span>
            </div>
            ${hasBlockers
                ? `<div class="alert alert-danger" style="margin-bottom:14px;"><span>Please complete missing/invalid fields before submitting: ${escapeHtml([...(prep.missingFields || []), ...(prep.invalidFields || [])].join("; "))}</span></div>`
                : `<div class="alert alert-success" style="margin-bottom:14px;"><span>All required fields passed validation and are ready for demo submission.</span></div>`}
            <div class="table-wrap" style="margin-bottom:14px;">
                <table class="data-table" style="min-width:480px;">
                    <thead><tr><th>Field</th><th>Value</th><th>Source</th></tr></thead>
                    <tbody>${fieldsRows}</tbody>
                </table>
            </div>
            <div style="margin-bottom:14px;">
                <strong style="font-size:0.84rem; display:block; margin-bottom:6px; color:var(--navy-900);">Attached Document References:</strong>
                <div style="display:flex; gap:6px; flex-wrap:wrap;">${docsHtml}</div>
            </div>
            <label style="display:flex; align-items:flex-start; gap:9px; padding:12px; background:var(--bg); border-radius:10px; font-size:0.86rem;">
                <input type="checkbox" id="confirmSubmissionCheckbox" style="margin-top:3px;" ${hasBlockers ? "disabled" : ""}>
                <span>I have reviewed all values above and confirm they are accurate for this <strong>Yojana Mitra Demo Submission</strong>.</span>
            </label>
        `;

        document.getElementById("confirmMockSubmitBtn").disabled = hasBlockers;
        document.getElementById("submitPreviewModal").showModal();
    }

    document.getElementById("previewAndSubmitBtn").addEventListener("click", openSubmitPreviewModal);

    document.getElementById("confirmMockSubmitBtn").addEventListener("click", async () => {
        const chk = document.getElementById("confirmSubmissionCheckbox");
        if (!chk || !chk.checked) {
            toast("Please tick the confirmation checkbox before submitting.", "warn");
            return;
        }
        const btn = document.getElementById("confirmMockSubmitBtn");
        btn.disabled = true;
        btn.textContent = "Submitting (Demo)...";

        try {
            const res = await apiFetch(
                `/api/citizen-applications/${encodeURIComponent(activeApplication.applicationId)}/submit`,
                {
                    method: "POST",
                    body: JSON.stringify({ confirmed: true, language: currentLanguage })
                },
                "citizen"
            );

            document.getElementById("submitPreviewModal").close();
            activeApplication = null;
            renderActiveApplication();
            await loadMyApplications();
            await loadOverview();

            const announce =
                currentLanguage === "te-IN"
                    ? res.announcements?.te || res.announcementText
                    : res.announcements?.en || res.announcementText;

            appendChat("assistant", `✅ Reference: ${res.referenceNumber}\n${announce}`);
            toast(`Demo Application Submitted! Ref: ${res.referenceNumber}`, "success");

            lastReply = announce;
            lastReplyLanguage = currentLanguage;
            await speakResponse(announce, currentLanguage);
        } catch (err) {
            toast(err.message || "Submission failed.", "error");
        } finally {
            btn.disabled = false;
            btn.textContent = "Confirm & Submit (Demo)";
        }
    });

    // ============================================================
    // DOCUMENT UPLOAD, CAMERA & OCR CONFIRMATION
    // ============================================================
    function triggerDocUpload() {
        hiddenDocInput.value = "";
        hiddenDocInput.click();
    }
    document.getElementById("btnUploadPdf").addEventListener("click", triggerDocUpload);
    document.getElementById("docViewUploadBtn").addEventListener("click", triggerDocUpload);

    hiddenDocInput.addEventListener("change", async () => {
        const file = hiddenDocInput.files?.[0];
        if (!file) return;
        await uploadDocumentFile(file, file.type === "application/pdf" ? "upload_pdf" : "upload_image");
    });

    async function uploadDocumentFile(file, source) {
        const fd = new FormData();
        fd.append("document", file);
        fd.append("source", source);

        toast("Uploading & running OCR extraction...", "info");
        try {
            const res = await apiFetch(
                "/api/citizen/documents/upload",
                { method: "POST", body: fd },
                "citizen"
            );
            toast("OCR completed! Please confirm extracted details.", "success");
            await loadDocuments();
            openOcrConfirmModal(res.document);
        } catch (err) {
            toast(err.message || "Document upload failed.", "error");
        }
    }

    function openOcrConfirmModal(doc) {
        pendingOcrDocId = doc.id;
        document.getElementById("ocrModalDocTitle").textContent = `${doc.label} (${doc.originalFileName})`;
        document.getElementById("ocrRawTextPreview").textContent = doc.extractedText || "No text extracted.";

        const fieldsBox = document.getElementById("ocrExtractedFieldsForm");
        fieldsBox.innerHTML = "";
        const entries = Object.entries(doc.extractedFields || {});
        if (entries.length === 0) {
            fieldsBox.innerHTML = `<div class="alert alert-info" style="grid-column:1/-1;"><span>No structured fields detected automatically. You can confirm the document reference and fill any remaining details manually.</span></div>`;
        } else {
            entries.forEach(([key, val]) => {
                const grp = document.createElement("div");
                grp.className = "form-group";
                grp.innerHTML = `
                    <label class="form-label">${escapeHtml(key)}</label>
                    <input class="form-input" data-ocr-key="${escapeHtml(key)}" value="${escapeHtml(val)}">
                `;
                fieldsBox.appendChild(grp);
            });
        }
        document.getElementById("ocrConfirmModal").showModal();
    }

    async function submitOcrDecision(action, saveToProfile) {
        if (!pendingOcrDocId) return;
        const correctedFields = {};
        document.querySelectorAll("#ocrExtractedFieldsForm [data-ocr-key]").forEach((inp) => {
            correctedFields[inp.dataset.ocrKey] = inp.value.trim();
        });

        try {
            const res = await apiFetch(
                `/api/citizen/documents/${encodeURIComponent(pendingOcrDocId)}/confirm`,
                {
                    method: "POST",
                    body: JSON.stringify({ action, correctedFields, saveToProfile })
                },
                "citizen"
            );
            document.getElementById("ocrConfirmModal").close();
            if (res.citizen) {
                citizen = res.citizen;
                populateProfileForm();
            }
            toast(res.message, "success");
            await loadDocuments();

            // If an application is active and user confirmed, auto-map OCR data into it!
            if (action === "confirm" && activeApplication) {
                const fillRes = await apiFetch(
                    `/api/citizen-applications/${encodeURIComponent(activeApplication.applicationId)}/auto-fill`,
                    {
                        method: "POST",
                        body: JSON.stringify({ includeProfile: true, includeDocuments: true, documentId: pendingOcrDocId })
                    },
                    "citizen"
                );
                activeApplication = fillRes;
                renderActiveApplication();
                if (fillRes.filledCount > 0) {
                    toast(`Mapped ${fillRes.filledCount} confirmed OCR field(s) to your active application!`, "success");
                }
            }
            pendingOcrDocId = null;
        } catch (err) {
            toast(err.message || "Confirmation failed.", "error");
        }
    }

    document.getElementById("ocrRejectBtn").addEventListener("click", () => submitOcrDecision("reject", false));
    document.getElementById("ocrConfirmOnlyBtn").addEventListener("click", () => submitOcrDecision("confirm", false));
    document.getElementById("ocrConfirmSaveBtn").addEventListener("click", () => submitOcrDecision("confirm", true));

    // Camera capture
    async function openCameraModal() {
        const dlg = document.getElementById("cameraModal");
        const video = document.getElementById("cameraVideo");
        const fallback = document.getElementById("cameraFallbackBox");
        fallback.hidden = true;
        dlg.showModal();

        try {
            cameraStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
            video.srcObject = cameraStream;
            document.getElementById("cameraCaptureBtn").disabled = false;
        } catch (_) {
            fallback.hidden = false;
            document.getElementById("cameraCaptureBtn").disabled = true;
        }
    }

    function stopCameraModal() {
        if (cameraStream) {
            cameraStream.getTracks().forEach((tr) => tr.stop());
            cameraStream = null;
        }
        const dlg = document.getElementById("cameraModal");
        if (dlg.open) dlg.close();
    }

    document.getElementById("btnOpenCamera").addEventListener("click", openCameraModal);
    document.getElementById("docViewCameraBtn").addEventListener("click", openCameraModal);
    document.getElementById("closeCameraBtn").addEventListener("click", stopCameraModal);
    document.getElementById("cameraCancelBtn").addEventListener("click", stopCameraModal);

    document.getElementById("cameraCaptureBtn").addEventListener("click", () => {
        const video = document.getElementById("cameraVideo");
        const canvas = document.getElementById("cameraCanvas");
        canvas.width = video.videoWidth || 1024;
        canvas.height = video.videoHeight || 768;
        canvas.getContext("2d").drawImage(video, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(async (blob) => {
            if (!blob) return;
            const file = new File([blob], `camera-doc-${Date.now()}.png`, { type: "image/png" });
            stopCameraModal();
            await uploadDocumentFile(file, "camera_capture");
        }, "image/png");
    });

    document.getElementById("cameraFileFallback").addEventListener("change", async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        stopCameraModal();
        await uploadDocumentFile(file, "camera_capture");
    });

    // ============================================================
    // LOAD DATA VIEWS
    // ============================================================
    async function loadOverview() {
        try {
            const res = await apiFetch("/api/citizen/overview", {}, "citizen");
            citizen = res.citizen;
            updateUserHeader();

            const s = res.stats;
            document.getElementById("ovEligible").textContent = s.eligibleSchemesCount;
            document.getElementById("ovTotalApps").textContent = s.totalApplications;
            document.getElementById("ovActionReq").textContent = s.actionRequired;
            document.getElementById("ovReviewed").textContent = s.reviewedApplications;
            document.getElementById("ovProfilePct").textContent = `${s.profileCompletion}%`;
            document.getElementById("navEligibleCount").textContent = s.eligibleSchemesCount;
            document.getElementById("navAppliedCount").textContent = s.totalApplications;

            const recentBox = document.getElementById("ovRecentApps");
            if (!res.recentApplications.length) {
                recentBox.innerHTML = `<div class="empty-state">No applications yet. Start one with the AI Voice Assistant!</div>`;
            } else {
                recentBox.innerHTML = `<div class="checklist">${res.recentApplications.map((a) => `
                    <div class="checklist-row">
                        <div class="checklist-row-info">
                            <strong>${escapeHtml(a.schemeName)}</strong>
                            <small>${escapeHtml(a.referenceNumber)} &bull; ${formatDate(a.updatedAt)}</small>
                        </div>
                        <span class="badge ${statusBadgeClass(a.status)}">${escapeHtml(a.statusLabel)}</span>
                    </div>`).join("")}</div>`;
            }

            const eligBox = document.getElementById("ovEligibleList");
            if (!res.eligiblePreview.length) {
                eligBox.innerHTML = `<div class="empty-state">Complete your profile to see matched schemes.</div>`;
            } else {
                eligBox.innerHTML = `<div class="checklist">${res.eligiblePreview.map((sc) => `
                    <div class="checklist-row">
                        <div class="checklist-row-info">
                            <strong>${escapeHtml(sc.name)}</strong>
                            <small>${escapeHtml(sc.level)}</small>
                        </div>
                        ${sc.hasForm
                            ? `<button type="button" class="btn btn-teal btn-sm" data-ov-apply="${escapeHtml(sc.id)}">Apply</button>`
                            : `<span class="badge badge-neutral">Info</span>`}
                    </div>`).join("")}</div>`;
                eligBox.querySelectorAll("[data-ov-apply]").forEach((b) =>
                    b.addEventListener("click", () => startApplicationForScheme(b.dataset.ovApply, null))
                );
            }
        } catch (err) {
            toast(err.message, "error");
        }
    }

    async function loadEligibleSchemes() {
        try {
            const res = await apiFetch(`/api/citizen/eligible-schemes?lang=${currentLanguage}`, {}, "citizen");
            document.getElementById("navEligibleCount").textContent = res.matchedCount || 0;

            const renderCards = (list, targetId) => {
                const el = document.getElementById(targetId);
                if (!list.length) {
                    el.innerHTML = `<div class="empty-state" style="grid-column:1/-1;">No matching schemes yet. Complete your profile or speak with the AI Voice Assistant.</div>`;
                    return;
                }
                el.innerHTML = list.map((sc) => `
                    <article class="scheme-item">
                        <div class="scheme-item-top">
                            <h4>${escapeHtml(sc.name)}</h4>
                            <span class="badge ${sc.status === "likely_eligible" ? "badge-teal" : "badge-neutral"}">${escapeHtml(sc.level)}</span>
                        </div>
                        <p>${escapeHtml(sc.benefits || "")}</p>
                        ${sc.eligibility?.length ? `<ul>${sc.eligibility.slice(0, 3).map((e) => `<li>${escapeHtml(e)}</li>`).join("")}</ul>` : ""}
                        <div class="scheme-item-footer">
                            <span class="form-hint">${sc.documents?.length || 0} docs needed</span>
                            ${sc.hasForm
                                ? `<button type="button" class="btn btn-teal btn-sm" data-scheme-apply="${escapeHtml(sc.id)}">Start AI Application</button>`
                                : `<span class="badge badge-neutral">Catalog Info</span>`}
                        </div>
                    </article>`).join("");
                el.querySelectorAll("[data-scheme-apply]").forEach((b) =>
                    b.addEventListener("click", () => startApplicationForScheme(b.dataset.schemeApply, null))
                );
            };

            renderCards(res.matchedSchemes || [], "schemesMatchedGrid");
            renderCards(res.allSchemes || [], "schemesAllGrid");
        } catch (err) {
            toast(err.message, "error");
        }
    }
    document.getElementById("refreshSchemesBtn").addEventListener("click", loadEligibleSchemes);

    async function loadMyApplications() {
        try {
            const res = await apiFetch("/api/citizen-applications/my", {}, "citizen");
            myApplications = res.applications || [];
            document.getElementById("navAppliedCount").textContent = myApplications.length;

            const tbody = document.getElementById("appliedTableBody");
            if (!myApplications.length) {
                tbody.innerHTML = `<tr><td colspan="6"><div class="empty-state">No applications yet.</div></td></tr>`;
                return;
            }
            tbody.innerHTML = myApplications.map((a) => `
                <tr>
                    <td><strong>${escapeHtml(a.referenceNumber || "DRAFT")}</strong> ${a.isMockData ? `<span class="badge badge-warn" style="font-size:0.62rem;">MOCK</span>` : ""}</td>
                    <td>${escapeHtml(a.schemeName)}</td>
                    <td><span class="badge ${statusBadgeClass(a.status)}">${escapeHtml(a.statusLabel)}</span></td>
                    <td>
                        <div style="min-width:110px;">
                            <small style="font-weight:700;">${a.progress?.completenessScore || 0}%</small>
                            <div class="progress-track" style="height:6px;margin-top:3px;"><div class="progress-fill" style="width:${a.progress?.completenessScore || 0}%"></div></div>
                        </div>
                    </td>
                    <td>${formatDate(a.updatedAt, true)}</td>
                    <td>
                        <div style="display:flex; gap:6px; flex-wrap:wrap;">
                            ${["draft", "correction_requested", "missing_documents"].includes(a.status)
                                ? `<button type="button" class="btn btn-teal btn-sm" data-resume-id="${escapeHtml(a.applicationId)}">${a.status === "draft" ? "Continue" : "Fix & Resubmit"}</button>`
                                : ""}
                            <button type="button" class="btn btn-secondary btn-sm" data-track-id="${escapeHtml(a.applicationId)}">Track</button>
                        </div>
                    </td>
                </tr>`).join("");

            tbody.querySelectorAll("[data-resume-id]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    activeApplication = myApplications.find((a) => String(a.applicationId) === btn.dataset.resumeId);
                    switchView("assistant");
                    renderActiveApplication();
                    toast("Loaded application into AI Form Automation.", "info");
                });
            });
            tbody.querySelectorAll("[data-track-id]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    switchView("tracking", { trackId: btn.dataset.trackId });
                });
            });
        } catch (err) {
            toast(err.message, "error");
        }
    }
    document.getElementById("refreshAppliedBtn").addEventListener("click", loadMyApplications);

    async function loadDocuments() {
        try {
            const res = await apiFetch("/api/citizen/documents", {}, "citizen");
            myDocuments = res.documents || [];
            const grid = document.getElementById("documentsGrid");
            if (!myDocuments.length) {
                grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1;">No documents uploaded yet. Upload a PDF/image or scan with your camera!</div>`;
                return;
            }
            grid.innerHTML = myDocuments.map((d) => `
                <article class="doc-card">
                    <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
                        <h4>${escapeHtml(d.label)}</h4>
                        <span class="badge ${statusBadgeClass(d.confirmationStatus)}">${escapeHtml(statusLabel(d.confirmationStatus))}</span>
                    </div>
                    <span class="form-hint">${escapeHtml(d.originalFileName)} &bull; ${escapeHtml(d.source.replace(/_/g, " "))} ${d.isMockData ? "• MOCK" : ""}</span>
                    <div style="font-size:0.78rem; color:var(--text-secondary);">
                        ${Object.keys(d.extractedFields || {}).length} extracted field(s)
                    </div>
                    <div style="display:flex; gap:6px; margin-top:auto; padding-top:8px; flex-wrap:wrap;">
                        <button type="button" class="btn btn-secondary btn-sm" data-doc-review="${escapeHtml(d.id)}">Review / Confirm</button>
                        <button type="button" class="btn btn-danger btn-sm" data-doc-del="${escapeHtml(d.id)}">Delete</button>
                    </div>
                </article>`).join("");

            grid.querySelectorAll("[data-doc-review]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    const doc = myDocuments.find((d) => String(d.id) === btn.dataset.docReview);
                    if (doc) openOcrConfirmModal(doc);
                });
            });
            grid.querySelectorAll("[data-doc-del]").forEach((btn) => {
                btn.addEventListener("click", async () => {
                    if (!confirm("Remove this document from your account?")) return;
                    try {
                        await apiFetch(`/api/citizen/documents/${btn.dataset.docDel}`, { method: "DELETE" }, "citizen");
                        toast("Document deleted.", "success");
                        loadDocuments();
                    } catch (err) {
                        toast(err.message, "error");
                    }
                });
            });
        } catch (err) {
            toast(err.message, "error");
        }
    }

    async function loadTrackingView(preferredAppId = null) {
        await loadMyApplications();
        const sel = document.getElementById("trackSelect");
        sel.innerHTML = "";
        if (!myApplications.length) {
            document.getElementById("trackingContent").innerHTML = `<div class="empty-state">No applications to track yet.</div>`;
            return;
        }
        myApplications.forEach((a) => {
            const opt = document.createElement("option");
            opt.value = a.applicationId;
            opt.textContent = `${a.referenceNumber || "DRAFT"} — ${a.schemeName} (${a.statusLabel})`;
            sel.appendChild(opt);
        });
        if (preferredAppId && myApplications.some((a) => String(a.applicationId) === String(preferredAppId))) {
            sel.value = preferredAppId;
        }
        renderTrackingDetail(sel.value);
    }
    document.getElementById("trackSelect").addEventListener("change", (e) => renderTrackingDetail(e.target.value));

    async function renderTrackingDetail(appId) {
        const box = document.getElementById("trackingContent");
        if (!appId) {
            box.innerHTML = `<div class="empty-state">Select an application to view its timeline.</div>`;
            return;
        }
        try {
            const tr = await apiFetch(`/api/citizen-applications/${encodeURIComponent(appId)}/track`, {}, "citizen");
            const corr = tr.staffReview?.correctionRequest;
            const history = (tr.statusHistory || []).slice().reverse();

            box.innerHTML = `
                <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:16px;">
                    <div>
                        <h4 style="color:var(--navy-900); font-size:1.08rem;">${escapeHtml(tr.schemeName)}</h4>
                        <span class="form-hint">Reference: <strong>${escapeHtml(tr.referenceNumber || "DRAFT")}</strong> &bull; Simulated Demo Workflow</span>
                    </div>
                    <span class="badge ${statusBadgeClass(tr.status)}">${escapeHtml(tr.statusLabel)}</span>
                </div>
                ${corr?.message && tr.status === "correction_requested"
                    ? `<div class="alert alert-warn" style="margin-bottom:16px;"><span><strong>Staff Correction Request:</strong> ${escapeHtml(corr.message)}</span></div>`
                    : ""}
                <div class="timeline">
                    ${history.length
                        ? history.map((h) => `
                            <div class="timeline-item">
                                <span class="timeline-dot"></span>
                                <strong>${escapeHtml(h.label || statusLabel(h.status))}</strong>
                                <small>${escapeHtml(h.actorName || h.actorRole)} &bull; ${formatDate(h.timestamp, true)}</small>
                                <p>${escapeHtml(h.note || "")}</p>
                            </div>`).join("")
                        : `<p class="form-hint">No status updates recorded yet.</p>`}
                </div>
            `;
        } catch (err) {
            box.innerHTML = `<div class="alert alert-danger">${escapeHtml(err.message)}</div>`;
        }
    }

    function populateProfileForm() {
        if (!citizen) return;
        const p = citizen.profile || {};
        document.getElementById("profFullName").value = p.fullName || citizen.name || "";
        document.getElementById("profFatherName").value = p.fatherName || "";
        document.getElementById("profDob").value = p.dateOfBirth || "";
        document.getElementById("profGender").value = p.gender || "";
        document.getElementById("profMobile").value = p.mobileNumber || citizen.phone || "";
        document.getElementById("profOccupation").value = p.occupation || "";
        document.getElementById("profIncome").value = p.annualIncome ?? "";
        document.getElementById("profCategory").value = p.category || "";
        document.getElementById("profDistrict").value = p.district || "";
        document.getElementById("profMandal").value = p.mandal || "";
        document.getElementById("profVillage").value = p.villageOrWard || "";
        document.getElementById("profAreaType").value = p.areaType || "";
        document.getElementById("profRationRef").value = p.rationCardRef || "";
        document.getElementById("profIdMasked").value = p.idRefMasked || "";
        document.getElementById("profAddress").value = p.address || "";
        document.getElementById("profHasRation").checked = Boolean(p.hasRationCard);
        document.getElementById("profHasChild").checked = Boolean(p.hasSchoolChild);
        document.getElementById("profBankLinked").checked = Boolean(p.bankLinked);
        document.getElementById("profDisability").checked = Boolean(p.hasDisability);

        const badge = document.getElementById("profileConfirmedBadge");
        if (citizen.profileConfirmedAt) {
            badge.className = "badge badge-success";
            badge.textContent = `Confirmed ${formatDate(citizen.profileConfirmedAt)}`;
        } else {
            badge.className = "badge badge-warn";
            badge.textContent = "Please Confirm";
        }
    }

    document.getElementById("profileForm").addEventListener("submit", async (e) => {
        e.preventDefault();
        const payload = {
            fullName: document.getElementById("profFullName").value.trim(),
            fatherName: document.getElementById("profFatherName").value.trim(),
            dateOfBirth: document.getElementById("profDob").value,
            gender: document.getElementById("profGender").value,
            mobileNumber: document.getElementById("profMobile").value.trim(),
            occupation: document.getElementById("profOccupation").value.trim(),
            annualIncome: document.getElementById("profIncome").value,
            category: document.getElementById("profCategory").value,
            district: document.getElementById("profDistrict").value.trim(),
            mandal: document.getElementById("profMandal").value.trim(),
            villageOrWard: document.getElementById("profVillage").value.trim(),
            areaType: document.getElementById("profAreaType").value,
            rationCardRef: document.getElementById("profRationRef").value.trim(),
            idRefMasked: document.getElementById("profIdMasked").value.trim(),
            address: document.getElementById("profAddress").value.trim(),
            hasRationCard: document.getElementById("profHasRation").checked,
            hasSchoolChild: document.getElementById("profHasChild").checked,
            bankLinked: document.getElementById("profBankLinked").checked,
            hasDisability: document.getElementById("profDisability").checked
        };
        try {
            const res = await apiFetch("/api/citizen/profile", { method: "PUT", body: JSON.stringify(payload) }, "citizen");
            citizen = res.citizen;
            updateUserHeader();
            populateProfileForm();
            toast("Profile confirmed and saved! Auto-fill will now use these details.", "success");
        } catch (err) {
            toast(err.message, "error");
        }
    });

    document.getElementById("settingsForm").addEventListener("submit", async (e) => {
        e.preventDefault();
        const preferredLanguage = document.getElementById("setLang").value;
        const voiceAutoPlay = document.getElementById("setVoiceAuto").checked;
        const notificationsEnabled = document.getElementById("setNotif").checked;
        try {
            const res = await apiFetch(
                "/api/citizen/settings",
                { method: "PUT", body: JSON.stringify({ preferredLanguage, voiceAutoPlay, notificationsEnabled }) },
                "citizen"
            );
            citizen = res.citizen;
            applyLanguage(preferredLanguage);
            toast("Settings updated.", "success");
        } catch (err) {
            toast(err.message, "error");
        }
    });

    function updateUserHeader() {
        if (!citizen) return;
        document.getElementById("sidebarUserName").textContent = citizen.name || "Citizen";
        document.getElementById("sidebarUserEmail").textContent = citizen.email || "";
        document.getElementById("sidebarAvatar").textContent = (citizen.name || "C").charAt(0).toUpperCase();
        document.getElementById("setVoiceAuto").checked = citizen.voiceAutoPlay !== false;
        document.getElementById("setNotif").checked = citizen.notificationsEnabled !== false;
        document.getElementById("assistantGreeting").textContent = `${t("greeting")} ${(citizen.name || "").split(" ")[0]}`;
    }

    // Bootstrap
    async function init() {
        try {
            const me = await apiFetch("/api/auth/citizen/me", {}, "citizen");
            citizen = me.citizen;
            currentLanguage = citizen.preferredLanguage || currentLanguage;
            applyLanguage(currentLanguage);
            updateUserHeader();
            await Promise.all([loadForms(), loadOverview(), loadMyApplications()]);
            const urlParams = new URLSearchParams(window.location.search);
            const pendingScheme = urlParams.get("scheme") || sessionStorage.getItem("ym_pending_scheme");
            if (pendingScheme) {
                sessionStorage.removeItem("ym_pending_scheme");
                await startApplicationForScheme(pendingScheme, null);
            }
        } catch (err) {
            console.warn("Init warning:", err.message);
        }
    }

    if (window.speechSynthesis && typeof window.speechSynthesis.onvoiceschanged !== "undefined") {
        window.speechSynthesis.onvoiceschanged = () => window.speechSynthesis.getVoices();
    }

    init();
})();
