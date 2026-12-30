/* ============================================================
   YOJANA MITHRA — SHARED API, AUTH & UI UTILITIES
   Zero API keys exposed in frontend. JWT stored per role.
   ============================================================ */

(function () {
    const API_BASE =
        window.location.protocol.startsWith("http") &&
        window.location.port === "3000"
            ? ""
            : "http://localhost:3000";

    const KEYS = {
        citizenToken: "ym_citizen_token",
        citizenUser: "ym_citizen_user",
        staffToken: "ym_staff_token",
        staffUser: "ym_staff_user",
        lang: "yojana_lang"
    };

    function getToken(role) {
        return localStorage.getItem(role === "staff" ? KEYS.staffToken : KEYS.citizenToken) || "";
    }

    function setSession(role, token, user) {
        if (role === "staff") {
            localStorage.setItem(KEYS.staffToken, token);
            localStorage.setItem(KEYS.staffUser, JSON.stringify(user || {}));
        } else {
            localStorage.setItem(KEYS.citizenToken, token);
            localStorage.setItem(KEYS.citizenUser, JSON.stringify(user || {}));
        }
    }

    function clearSession(role) {
        if (role === "staff") {
            localStorage.removeItem(KEYS.staffToken);
            localStorage.removeItem(KEYS.staffUser);
        } else if (role === "citizen") {
            localStorage.removeItem(KEYS.citizenToken);
            localStorage.removeItem(KEYS.citizenUser);
        } else {
            localStorage.removeItem(KEYS.staffToken);
            localStorage.removeItem(KEYS.staffUser);
            localStorage.removeItem(KEYS.citizenToken);
            localStorage.removeItem(KEYS.citizenUser);
        }
    }

    function getStoredUser(role) {
        try {
            const raw = localStorage.getItem(role === "staff" ? KEYS.staffUser : KEYS.citizenUser);
            return raw ? JSON.parse(raw) : null;
        } catch (_) {
            return null;
        }
    }

    async function apiFetch(endpoint, options = {}, role = null) {
        const headers = new Headers(options.headers || {});
        const token = role ? getToken(role) : "";

        if (token && !headers.has("Authorization")) {
            headers.set("Authorization", `Bearer ${token}`);
        }

        const isFormData = options.body instanceof FormData;
        if (!isFormData && options.body && !headers.has("Content-Type")) {
            headers.set("Content-Type", "application/json");
        }

        const response = await fetch(`${API_BASE}${endpoint}`, {
            ...options,
            headers
        });

        let data = {};
        try {
            data = await response.json();
        } catch (_) {
            data = {};
        }

        if (response.status === 401 && role && !options.skipAuthRedirect) {
            clearSession(role);
            window.location.href = `/index.html?portal=${role}&expired=1`;
            throw new Error(data.message || "Session expired. Please sign in again.");
        }

        if (!response.ok) {
            const err = new Error(data.message || data.error || `Request failed (${response.status})`);
            err.status = response.status;
            err.data = data;
            throw err;
        }

        return data;
    }

    function escapeHtml(value) {
        return String(value ?? "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#039;");
    }

    function statusBadgeClass(status) {
        switch (status) {
            case "submitted_demo":
            case "pending_review":
                return "badge-info";
            case "awaiting_verification":
                return "badge-navy";
            case "missing_documents":
            case "rejected":
                return "badge-danger";
            case "correction_requested":
                return "badge-warn";
            case "reviewed_demo":
            case "completed_demo":
            case "approved":
                return "badge-success";
            case "confirmed":
                return "badge-success";
            case "pending_confirmation":
                return "badge-warn";
            default:
                return "badge-neutral";
        }
    }

    function statusLabel(status) {
        const map = {
            draft: "Draft",
            submitted_demo: "Submitted (Demo)",
            awaiting_verification: "Awaiting Verification",
            missing_documents: "Missing Documents",
            correction_requested: "Correction Requested",
            reviewed_demo: "Reviewed (Demo)",
            completed_demo: "Completed Record (Demo)",
            pending_review: "Awaiting Verification",
            approved: "Reviewed (Demo)",
            rejected: "Correction Requested",
            confirmed: "Confirmed",
            pending_confirmation: "Needs Confirmation"
        };
        return map[status] || status || "Unknown";
    }

    function formatDate(dateVal, withTime = false) {
        if (!dateVal) return "—";
        const d = new Date(dateVal);
        if (Number.isNaN(d.getTime())) return "—";
        return withTime
            ? d.toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })
            : d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
    }

    function toast(message, type = "info") {
        let container = document.getElementById("ymToastContainer");
        if (!container) {
            container = document.createElement("div");
            container.id = "ymToastContainer";
            container.className = "toast-container";
            container.setAttribute("aria-live", "polite");
            container.setAttribute("role", "status");
            document.body.appendChild(container);
        }

        const el = document.createElement("div");
        el.className = `toast toast-${type}`;
        el.innerHTML = `<span>${escapeHtml(message)}</span>`;
        container.appendChild(el);

        setTimeout(() => {
            el.style.opacity = "0";
            el.style.transition = "opacity 0.25s ease";
            setTimeout(() => el.remove(), 260);
        }, 4200);
    }

    window.YM = {
        API_BASE,
        KEYS,
        getToken,
        setSession,
        clearSession,
        getStoredUser,
        apiFetch,
        escapeHtml,
        statusBadgeClass,
        statusLabel,
        formatDate,
        toast
    };
})();
