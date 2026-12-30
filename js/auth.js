/* ============================================================
   YOJANA MITHRA — LOGIN SELECTION & AUTHENTICATION PORTAL
   Separate Citizen and Sachivalayam Staff login flows
   ============================================================ */

(function () {
    const { apiFetch, setSession, getToken, toast, escapeHtml } = window.YM;

    const tabCitizen = document.getElementById("tabCitizen");
    const tabStaff = document.getElementById("tabStaff");
    const citizenLoginForm = document.getElementById("citizenLoginForm");
    const citizenRegisterForm = document.getElementById("citizenRegisterForm");
    const staffLoginForm = document.getElementById("staffLoginForm");
    const authCardTitle = document.getElementById("authCardTitle");
    const authCardSubtitle = document.getElementById("authCardSubtitle");
    const authErrorBox = document.getElementById("authErrorBox");
    const demoCredBox = document.getElementById("demoCredBox");
    const demoCredList = document.getElementById("demoCredList");
    const toggleRegisterRow = document.getElementById("toggleRegisterRow");
    const showRegisterBtn = document.getElementById("showRegisterBtn");
    const showLoginBtn = document.getElementById("showLoginBtn");

    let activePortal = "citizen";
    let demoAccounts = null;

    function showError(msg) {
        if (!msg) {
            authErrorBox.hidden = true;
            authErrorBox.textContent = "";
            return;
        }
        authErrorBox.hidden = false;
        authErrorBox.textContent = msg;
    }

    function renderDemoCreds() {
        if (!demoAccounts) {
            demoCredBox.hidden = true;
            return;
        }
        demoCredBox.hidden = false;
        demoCredList.innerHTML = "";

        if (activePortal === "staff" && demoAccounts.staff) {
            const s = demoAccounts.staff;
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "demo-cred-btn";
            btn.innerHTML = `
                <div class="demo-cred-info">
                    <strong>${escapeHtml(s.label)}</strong>
                    <span>${escapeHtml(s.email)} &bull; ${escapeHtml(s.passwordHint)}</span>
                </div>
                <span class="demo-cred-fill">Fill &rarr;</span>
            `;
            btn.addEventListener("click", () => {
                document.getElementById("staffEmail").value = s.email;
                document.getElementById("staffPassword").value = s.passwordHint;
                showError("");
                toast("Demo staff credentials filled.", "success");
            });
            demoCredList.appendChild(btn);
        } else if (activePortal === "citizen" && Array.isArray(demoAccounts.citizens)) {
            demoAccounts.citizens.forEach((c) => {
                const btn = document.createElement("button");
                btn.type = "button";
                btn.className = "demo-cred-btn";
                btn.innerHTML = `
                    <div class="demo-cred-info">
                        <strong>${escapeHtml(c.label)}</strong>
                        <span>${escapeHtml(c.email)} &bull; ${escapeHtml(c.passwordHint)}</span>
                    </div>
                    <span class="demo-cred-fill">Fill &rarr;</span>
                `;
                btn.addEventListener("click", () => {
                    switchCitizenMode("login");
                    document.getElementById("citizenEmail").value = c.email;
                    document.getElementById("citizenPassword").value = c.passwordHint;
                    showError("");
                    toast(`Filled ${c.label.split("—")[0].trim()} demo login.`, "success");
                });
                demoCredList.appendChild(btn);
            });
        }
    }

    function switchCitizenMode(mode) {
        const isReg = mode === "register";
        citizenLoginForm.hidden = isReg;
        citizenRegisterForm.hidden = !isReg;
        toggleRegisterRow.hidden = isReg;
        showError("");

        if (isReg) {
            authCardTitle.textContent = "Create Citizen Account";
            authCardSubtitle.textContent = "Demo account to test voice scheme discovery and AI application filling.";
        } else {
            authCardTitle.textContent = "Citizen Login";
            authCardSubtitle.textContent = "Access your AI Voice Assistant, eligible schemes, documents, and applications.";
        }
    }

    function switchPortal(portal) {
        activePortal = portal === "staff" ? "staff" : "citizen";
        tabCitizen.classList.toggle("active", activePortal === "citizen");
        tabCitizen.setAttribute("aria-selected", String(activePortal === "citizen"));
        tabStaff.classList.toggle("active", activePortal === "staff");
        tabStaff.setAttribute("aria-selected", String(activePortal === "staff"));
        showError("");

        if (activePortal === "staff") {
            citizenLoginForm.hidden = true;
            citizenRegisterForm.hidden = true;
            toggleRegisterRow.hidden = true;
            staffLoginForm.hidden = false;
            authCardTitle.textContent = "Sachivalayam Staff Login";
            authCardSubtitle.textContent = "Review AI-prepared applications, documents, completeness checklists, and verification status.";
        } else {
            staffLoginForm.hidden = true;
            switchCitizenMode("login");
        }
        renderDemoCreds();
    }

    tabCitizen.addEventListener("click", () => switchPortal("citizen"));
    tabStaff.addEventListener("click", () => switchPortal("staff"));
    showRegisterBtn.addEventListener("click", () => switchCitizenMode("register"));
    showLoginBtn.addEventListener("click", () => switchCitizenMode("login"));

    citizenLoginForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        showError("");
        const btn = citizenLoginForm.querySelector("button[type=submit]");
        btn.disabled = true;
        btn.textContent = "Signing in...";

        try {
            const email = document.getElementById("citizenEmail").value.trim();
            const password = document.getElementById("citizenPassword").value;
            const res = await apiFetch("/api/auth/citizen/login", {
                method: "POST",
                body: JSON.stringify({ email, password })
            });

            setSession("citizen", res.token, res.citizen);
            const pendingScheme = new URLSearchParams(window.location.search).get("scheme") || sessionStorage.getItem("ym_pending_scheme");
            window.location.href = pendingScheme ? `/citizen.html?scheme=${encodeURIComponent(pendingScheme)}` : "/citizen.html";
        } catch (err) {
            showError(err.message || "Unable to sign in as citizen.");
            btn.disabled = false;
            btn.textContent = "Sign in to Citizen Portal";
        }
    });

    citizenRegisterForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        showError("");
        const btn = citizenRegisterForm.querySelector("button[type=submit]");
        btn.disabled = true;
        btn.textContent = "Creating account...";

        try {
            const res = await apiFetch("/api/auth/citizen/register", {
                method: "POST",
                body: JSON.stringify({
                    name: document.getElementById("regName").value.trim(),
                    email: document.getElementById("regEmail").value.trim(),
                    phone: document.getElementById("regPhone").value.trim(),
                    password: document.getElementById("regPassword").value,
                    preferredLanguage: document.getElementById("regLang").value
                })
            });

            setSession("citizen", res.token, res.citizen);
            const pendingScheme = new URLSearchParams(window.location.search).get("scheme") || sessionStorage.getItem("ym_pending_scheme");
            window.location.href = pendingScheme ? `/citizen.html?scheme=${encodeURIComponent(pendingScheme)}` : "/citizen.html";
        } catch (err) {
            showError(err.message || "Unable to register account.");
            btn.disabled = false;
            btn.textContent = "Create Demo Citizen Account";
        }
    });

    staffLoginForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        showError("");
        const btn = staffLoginForm.querySelector("button[type=submit]");
        btn.disabled = true;
        btn.textContent = "Verifying staff login...";

        try {
            const email = document.getElementById("staffEmail").value.trim();
            const password = document.getElementById("staffPassword").value;
            const res = await apiFetch("/api/auth/login", {
                method: "POST",
                body: JSON.stringify({ email, password })
            });

            setSession("staff", res.token, res.staff);
            window.location.href = "/staff.html";
        } catch (err) {
            showError(err.message || "Invalid staff email or password.");
            btn.disabled = false;
            btn.textContent = "Sign in to Staff Portal";
        }
    });

    async function loadDemoAccounts() {
        try {
            const res = await apiFetch("/api/auth/demo-accounts");
            if (res.demoMode && res.accounts) {
                demoAccounts = res.accounts;
                renderDemoCreds();
            }
        } catch (_) {
            // Silently ignore if backend is offline
        }
    }

    // Check URL query hints
    const params = new URLSearchParams(window.location.search);
    if (params.get("expired") === "1") {
        toast("Your session expired. Please sign in again.", "warn");
    }
    if (params.get("portal") === "staff") {
        switchPortal("staff");
    } else {
        switchPortal("citizen");
    }

    // Show quick resume banner if already authenticated
    const resumeBar = document.getElementById("resumeSessionBar");
    if (resumeBar) {
        if (getToken("citizen")) {
            resumeBar.hidden = false;
            resumeBar.innerHTML = `Already signed in as Citizen. <a href="/citizen.html" style="color:#5EEAD4;font-weight:700;">Open Citizen Dashboard &rarr;</a>`;
        } else if (getToken("staff")) {
            resumeBar.hidden = false;
            resumeBar.innerHTML = `Already signed in as Sachivalayam Staff. <a href="/staff.html" style="color:#5EEAD4;font-weight:700;">Open Staff Dashboard &rarr;</a>`;
        }
    }

    loadDemoAccounts();
})();
