/* ============================================================
   YOJANA MITHRA — SACHIVALAYAM STAFF PORTAL
   KPI Dashboard, Search/Filter Queue, AI Checklist & Review Actions
   ============================================================ */

(function () {
    const {
        getToken,
        clearSession,
        apiFetch,
        escapeHtml,
        statusBadgeClass,
        statusLabel,
        formatDate,
        toast
    } = window.YM;

    // Strict guard: only staff/admin tokens allowed
    if (!getToken("staff")) {
        window.location.href = "/index.html?portal=staff";
        return;
    }

    let staffUser = null;
    let activeReviewAppId = null;

    const VIEW_TITLES = {
        overview: "Sachivalayam Staff Dashboard",
        applications: "Applications Queue",
        missing: "Applications with Missing Documents",
        completed: "Completed Application Records (Demo)",
        forms: "Scheme Forms & OCR Management",
        activity: "Recent Activity Log"
    };

    const sidebar = document.getElementById("sidebar");
    const sidebarBackdrop = document.getElementById("sidebarBackdrop");
    const topbarTitle = document.getElementById("topbarTitle");

    function switchView(view) {
        if (!VIEW_TITLES[view]) view = "overview";
        document.querySelectorAll(".view-panel").forEach((p) => {
            p.hidden = p.id !== `view-${view}`;
        });
        document.querySelectorAll(".nav-item[data-view]").forEach((btn) => {
            btn.classList.toggle("active", btn.dataset.view === view);
        });
        topbarTitle.textContent = VIEW_TITLES[view];
        sidebar.classList.remove("open");
        sidebarBackdrop.classList.remove("open");

        if (view === "overview") loadDashboard();
        if (view === "applications") loadQueue();
        if (view === "missing") loadMissingQueue();
        if (view === "completed") loadCompletedQueue();
        if (view === "forms") loadStaffForms();
        if (view === "activity") loadActivityLog();
    }

    document.querySelectorAll(".nav-item[data-view]").forEach((btn) =>
        btn.addEventListener("click", () => switchView(btn.dataset.view))
    );
    document.querySelectorAll("[data-goto]").forEach((btn) =>
        btn.addEventListener("click", () => switchView(btn.dataset.goto))
    );
    document.getElementById("mobileMenuBtn").addEventListener("click", () => {
        sidebar.classList.add("open");
        sidebarBackdrop.classList.add("open");
    });
    sidebarBackdrop.addEventListener("click", () => {
        sidebar.classList.remove("open");
        sidebarBackdrop.classList.remove("open");
    });
    document.querySelectorAll("[data-close-modal]").forEach((btn) => {
        btn.addEventListener("click", () => {
            const dlg = document.getElementById(btn.dataset.closeModal);
            if (dlg && dlg.open) dlg.close();
        });
    });

    document.getElementById("logoutBtn").addEventListener("click", () => {
        clearSession("staff");
        window.location.href = "/index.html?portal=staff";
    });

    document.getElementById("globalRefreshBtn").addEventListener("click", () => {
        const activeBtn = document.querySelector(".nav-item.active[data-view]");
        switchView(activeBtn ? activeBtn.dataset.view : "overview");
        toast("Dashboard refreshed.", "info");
    });

    // ============================================================
    // DASHBOARD OVERVIEW
    // ============================================================
    async function loadDashboard() {
        try {
            const [dash, appsRes] = await Promise.all([
                apiFetch("/api/staff/dashboard", {}, "staff"),
                apiFetch("/api/staff/applications", {}, "staff")
            ]);

            staffUser = dash.staff;
            document.getElementById("staffUserName").textContent = staffUser.name || "Staff Officer";
            document.getElementById("staffWardName").textContent = staffUser.sachivalayamName || "Sachivalayam (DEMO)";
            document.getElementById("staffAvatar").textContent = (staffUser.name || "S").charAt(0).toUpperCase();

            const k = dash.kpis || {};
            document.getElementById("kpiTotal").textContent = k.totalApplications || 0;
            document.getElementById("kpiNew").textContent = k.newlyReceived || 0;
            document.getElementById("kpiAwaiting").textContent = k.awaitingVerification || 0;
            document.getElementById("kpiMissing").textContent = k.missingDocuments || 0;
            document.getElementById("kpiCompleted").textContent = k.completedRecords || 0;
            document.getElementById("navQueueCount").textContent = k.totalApplications || 0;
            document.getElementById("navMissingCount").textContent = k.missingDocuments || 0;

            // Scheme breakdown
            const sb = document.getElementById("schemeBreakdownBox");
            if (!dash.schemeBreakdown?.length) {
                sb.innerHTML = `<div class="empty-state">No submitted applications yet.</div>`;
            } else {
                sb.innerHTML = dash.schemeBreakdown
                    .map(
                        (item) => `
                        <div class="checklist-row">
                            <div class="checklist-row-info"><strong>${escapeHtml(item.schemeName)}</strong></div>
                            <span class="badge badge-navy">${item.count} app(s)</span>
                        </div>`
                    )
                    .join("");
            }

            // Recent activity
            renderActivityTimeline(dash.recentActivity?.slice(0, 6) || [], "overviewActivityBox");

            // Latest apps table
            const apps = appsRes.applications || [];
            renderSchemeFilterOptions(apps);
            const body = document.getElementById("overviewAppsBody");
            if (!apps.length) {
                body.innerHTML = `<tr><td colspan="7"><div class="empty-state">No submitted applications available yet.</div></td></tr>`;
            } else {
                body.innerHTML = apps.slice(0, 8).map(appRowHtmlOverview).join("");
                bindReviewButtons(body);
            }
        } catch (err) {
            toast(err.message, "error");
        }
    }

    function appRowHtmlOverview(a) {
        return `
            <tr>
                <td><strong>${escapeHtml(a.referenceNumber)}</strong> ${a.isMockData ? `<span class="badge badge-warn" style="font-size:0.62rem;">MOCK</span>` : ""}</td>
                <td>${escapeHtml(a.citizenName)}<br><small class="form-hint">${escapeHtml(a.citizenPhone || a.citizenEmail)}</small></td>
                <td>${escapeHtml(a.schemeName)}</td>
                <td>
                    <div style="min-width:105px;">
                        <small style="font-weight:700;">${a.completenessScore}%</small>
                        <div class="progress-track" style="height:6px;margin-top:3px;"><div class="progress-fill" style="width:${a.completenessScore}%"></div></div>
                    </div>
                </td>
                <td><span class="badge ${statusBadgeClass(a.status)}">${escapeHtml(a.statusLabel)}</span></td>
                <td>${formatDate(a.submittedAt)}</td>
                <td><button type="button" class="btn btn-teal btn-sm" data-review-id="${escapeHtml(a.applicationId)}">Review</button></td>
            </tr>
        `;
    }

    function renderSchemeFilterOptions(apps) {
        const sel = document.getElementById("filterScheme");
        const existing = new Set(Array.from(sel.options).map((o) => o.value));
        apps.forEach((a) => {
            if (!existing.has(a.schemeId)) {
                const opt = document.createElement("option");
                opt.value = a.schemeId;
                opt.textContent = a.schemeName;
                sel.appendChild(opt);
                existing.add(a.schemeId);
            }
        });
    }

    function bindReviewButtons(container) {
        container.querySelectorAll("[data-review-id]").forEach((btn) => {
            btn.addEventListener("click", () => openReviewModal(btn.dataset.reviewId));
        });
    }

    // ============================================================
    // QUEUE, MISSING DOCS & COMPLETED RECORDS
    // ============================================================
    async function loadQueue() {
        const search = document.getElementById("filterSearch").value.trim();
        const status = document.getElementById("filterStatus").value;
        const schemeId = document.getElementById("filterScheme").value;
        const qs = new URLSearchParams();
        if (search) qs.set("search", search);
        if (status && status !== "all") qs.set("status", status);
        if (schemeId && schemeId !== "all") qs.set("schemeId", schemeId);

        try {
            const res = await apiFetch(`/api/staff/applications?${qs.toString()}`, {}, "staff");
            const apps = res.applications || [];
            renderSchemeFilterOptions(apps);
            const body = document.getElementById("queueTableBody");
            if (!apps.length) {
                body.innerHTML = `<tr><td colspan="8"><div class="empty-state">No applications match your filter.</div></td></tr>`;
                return;
            }
            body.innerHTML = apps.map((a) => `
                <tr>
                    <td><strong>${escapeHtml(a.referenceNumber)}</strong> ${a.isMockData ? `<span class="badge badge-warn" style="font-size:0.62rem;">MOCK</span>` : ""}</td>
                    <td>${escapeHtml(a.citizenName)}<br><small class="form-hint">${escapeHtml(a.citizenEmail)}</small></td>
                    <td>${escapeHtml(a.schemeName)}</td>
                    <td><strong>${a.completenessScore}%</strong></td>
                    <td>${a.missingDocumentsCount > 0 ? `<span class="badge badge-danger">${a.missingDocumentsCount} missing</span>` : `<span class="badge badge-success">Complete</span>`}</td>
                    <td><span class="badge ${statusBadgeClass(a.status)}">${escapeHtml(a.statusLabel)}</span></td>
                    <td>${formatDate(a.submittedAt)}</td>
                    <td><button type="button" class="btn btn-teal btn-sm" data-review-id="${escapeHtml(a.applicationId)}">Review</button></td>
                </tr>`).join("");
            bindReviewButtons(body);
        } catch (err) {
            toast(err.message, "error");
        }
    }

    document.getElementById("applyFiltersBtn").addEventListener("click", loadQueue);
    document.getElementById("filterSearch").addEventListener("keydown", (e) => {
        if (e.key === "Enter") loadQueue();
    });

    async function loadMissingQueue() {
        try {
            const res = await apiFetch("/api/staff/applications?missingDocs=true", {}, "staff");
            const apps = res.applications || [];
            const body = document.getElementById("missingTableBody");
            if (!apps.length) {
                body.innerHTML = `<tr><td colspan="7"><div class="empty-state">No applications currently have missing documents!</div></td></tr>`;
                return;
            }
            body.innerHTML = apps.map((a) => `
                <tr>
                    <td><strong>${escapeHtml(a.referenceNumber)}</strong></td>
                    <td>${escapeHtml(a.citizenName)}</td>
                    <td>${escapeHtml(a.schemeName)}</td>
                    <td><span class="badge badge-danger">${a.missingDocumentsCount} missing</span></td>
                    <td>${a.completenessScore}%</td>
                    <td><span class="badge ${statusBadgeClass(a.status)}">${escapeHtml(a.statusLabel)}</span></td>
                    <td><button type="button" class="btn btn-teal btn-sm" data-review-id="${escapeHtml(a.applicationId)}">Inspect</button></td>
                </tr>`).join("");
            bindReviewButtons(body);
        } catch (err) {
            toast(err.message, "error");
        }
    }

    async function loadCompletedQueue() {
        try {
            const res = await apiFetch("/api/staff/applications?status=completed", {}, "staff");
            const apps = res.applications || [];
            const body = document.getElementById("completedTableBody");
            if (!apps.length) {
                body.innerHTML = `<tr><td colspan="7"><div class="empty-state">No completed demo records yet.</div></td></tr>`;
                return;
            }
            body.innerHTML = apps.map((a) => `
                <tr>
                    <td><strong>${escapeHtml(a.referenceNumber)}</strong></td>
                    <td>${escapeHtml(a.citizenName)}</td>
                    <td>${escapeHtml(a.schemeName)}</td>
                    <td>${escapeHtml(a.reviewedByName || "—")}</td>
                    <td><span class="badge ${statusBadgeClass(a.status)}">${escapeHtml(a.statusLabel)}</span></td>
                    <td>${formatDate(a.reviewedAt || a.updatedAt, true)}</td>
                    <td><button type="button" class="btn btn-secondary btn-sm" data-review-id="${escapeHtml(a.applicationId)}">View</button></td>
                </tr>`).join("");
            bindReviewButtons(body);
        } catch (err) {
            toast(err.message, "error");
        }
    }

    // ============================================================
    // APPLICATION REVIEW MODAL & PERSISTED STAFF ACTIONS
    // ============================================================
    async function openReviewModal(appId) {
        activeReviewAppId = appId;
        const body = document.getElementById("reviewModalBody");
        body.innerHTML = `<p class="form-hint">Loading AI-prepared application packet...</p>`;
        document.getElementById("reviewModal").showModal();

        try {
            const res = await apiFetch(`/api/staff/applications/${encodeURIComponent(appId)}`, {}, "staff");
            const app = res.application;
            const cit = res.citizen || {};
            const prep = app.aiPreparation || {};

            document.getElementById("reviewModalTitle").textContent = app.schemeName;
            document.getElementById("reviewModalRef").textContent =
                `Ref: ${app.referenceNumber} • Submitted: ${formatDate(app.submittedAt, true)}${app.isMockData ? " • MOCK DATA" : ""}`;

            const fieldsRows = (app.fields || []).map((f) => `
                <tr>
                    <td><strong>${escapeHtml(f.fieldLabel)}</strong></td>
                    <td>${f.value ? escapeHtml(f.value) : `<span style="color:var(--danger-fg);font-weight:700;">Missing</span>`}</td>
                    <td><span class="badge badge-neutral">${escapeHtml(f.source || "unknown")}</span></td>
                </tr>`).join("");

            const checklistRows = (prep.checklist || []).map((c) => `
                <div class="checklist-row">
                    <div class="checklist-row-info">
                        <strong>${escapeHtml(c.label)}</strong>
                        <small>${escapeHtml(c.category)} &bull; ${escapeHtml(c.note || "")}</small>
                    </div>
                    <span class="badge ${c.status === "complete" ? "badge-success" : c.status === "missing" ? "badge-danger" : "badge-warn"}">${escapeHtml(c.status)}</span>
                </div>`).join("");

            const docsList = (app.documents || []).length
                ? app.documents.map((d) => `<span class="badge badge-teal">${escapeHtml(d.label)} (${escapeHtml(d.source)})</span>`).join(" ")
                : `<span class="form-hint">No documents attached.</span>`;

            const history = (app.statusHistory || []).slice().reverse().map((h) => `
                <div class="timeline-item">
                    <span class="timeline-dot"></span>
                    <strong>${escapeHtml(h.label || statusLabel(h.status))}</strong>
                    <small>${escapeHtml(h.actorName || h.actorRole)} &bull; ${formatDate(h.timestamp, true)}</small>
                    <p>${escapeHtml(h.note || "")}</p>
                </div>`).join("");

            body.innerHTML = `
                <div class="alert alert-info" style="margin-bottom:14px;">
                    <span>${escapeHtml(res.demoNotice)}</span>
                </div>

                <div class="grid-2" style="margin-bottom:16px;">
                    <div style="padding:14px; background:var(--bg); border-radius:12px;">
                        <h4 style="font-size:0.86rem; text-transform:uppercase; color:var(--text-muted); margin-bottom:8px;">Citizen Profile</h4>
                        <p><strong>${escapeHtml(cit.name || "Demo Applicant")}</strong> ${cit.isMockData ? `<span class="badge badge-warn">MOCK</span>` : ""}</p>
                        <p class="form-hint">Phone: ${escapeHtml(cit.phone || "—")} &bull; Email: ${escapeHtml(cit.email || "—")}</p>
                        <p class="form-hint">District: ${escapeHtml(cit.profile?.district || "—")} &bull; ID Ref: ${escapeHtml(cit.profile?.idRefMasked || "—")}</p>
                    </div>
                    <div style="padding:14px; background:var(--bg); border-radius:12px;">
                        <h4 style="font-size:0.86rem; text-transform:uppercase; color:var(--text-muted); margin-bottom:8px;">Verification Status</h4>
                        <span class="badge ${statusBadgeClass(app.status)}" style="margin-bottom:8px;">${escapeHtml(app.statusLabel)}</span>
                        <p class="form-hint"><strong>AI Completeness:</strong> ${prep.completenessScore || 0}% (${prep.filledRequired || 0}/${prep.totalRequired || 0} required fields)</p>
                        <p class="form-hint">${escapeHtml(prep.summary || "")}</p>
                    </div>
                </div>

                <h4 style="margin-bottom:8px; color:var(--navy-900);">Filled Application Form (with AI Source)</h4>
                <div class="table-wrap" style="margin-bottom:16px;">
                    <table class="data-table" style="min-width:480px;">
                        <thead><tr><th>Field</th><th>Value</th><th>Source</th></tr></thead>
                        <tbody>${fieldsRows}</tbody>
                    </table>
                </div>

                <h4 style="margin-bottom:8px; color:var(--navy-900);">Attached Documents</h4>
                <div style="display:flex; gap:6px; flex-wrap:wrap; margin-bottom:16px;">${docsList}</div>

                <h4 style="margin-bottom:8px; color:var(--navy-900);">AI-Generated Completeness Checklist</h4>
                <div class="checklist" style="margin-bottom:16px;">${checklistRows}</div>

                <div style="padding:14px; background:#F5F9FC; border:1px solid var(--border); border-radius:12px; margin-bottom:16px;">
                    <h4 style="margin-bottom:10px; color:var(--navy-900);">Staff Review Notes &amp; Status Update</h4>
                    <div class="form-grid" style="margin-bottom:10px;">
                        <div class="form-group">
                            <label class="form-label" for="staffUpdateStatus">Update Verification Status</label>
                            <select id="staffUpdateStatus" class="form-select">
                                <option value="submitted_demo" ${app.status === "submitted_demo" ? "selected" : ""}>Submitted (Demo)</option>
                                <option value="awaiting_verification" ${app.status === "awaiting_verification" ? "selected" : ""}>Awaiting Verification</option>
                                <option value="missing_documents" ${app.status === "missing_documents" ? "selected" : ""}>Missing Documents</option>
                                <option value="correction_requested" ${app.status === "correction_requested" ? "selected" : ""}>Correction Requested</option>
                                <option value="reviewed_demo" ${app.status === "reviewed_demo" ? "selected" : ""}>Reviewed (Demo)</option>
                                <option value="completed_demo" ${app.status === "completed_demo" ? "selected" : ""}>Completed Record (Demo)</option>
                            </select>
                        </div>
                        <div class="form-group" style="justify-content:flex-end;">
                            <button type="button" id="btnApplyStatusChange" class="btn btn-secondary btn-sm">Update Status</button>
                        </div>
                    </div>
                    <div class="form-group">
                        <label class="form-label" for="staffNotesInput">Review Note / Correction Instructions</label>
                        <textarea id="staffNotesInput" class="form-textarea" placeholder="Enter verification remarks or specify missing/incorrect details for the citizen...">${escapeHtml(app.staffReview?.notes || "")}</textarea>
                    </div>
                </div>

                <h4 style="margin-bottom:8px; color:var(--navy-900);">Audit &amp; Status Timeline</h4>
                <div class="timeline">${history}</div>
            `;

            document.getElementById("btnApplyStatusChange").addEventListener("click", async () => {
                const newStatus = document.getElementById("staffUpdateStatus").value;
                const notes = document.getElementById("staffNotesInput").value.trim();
                try {
                    const r = await apiFetch(
                        `/api/staff/applications/${encodeURIComponent(activeReviewAppId)}/status`,
                        { method: "PATCH", body: JSON.stringify({ status: newStatus, notes }) },
                        "staff"
                    );
                    toast(r.message, "success");
                    await openReviewModal(activeReviewAppId);
                    refreshCurrentTab();
                } catch (err) {
                    toast(err.message, "error");
                }
            });
        } catch (err) {
            body.innerHTML = `<div class="alert alert-danger">${escapeHtml(err.message)}</div>`;
        }
    }

    function refreshCurrentTab() {
        const activeBtn = document.querySelector(".nav-item.active[data-view]");
        const view = activeBtn ? activeBtn.dataset.view : "overview";
        if (view === "overview") loadDashboard();
        if (view === "applications") loadQueue();
        if (view === "missing") loadMissingQueue();
        if (view === "completed") loadCompletedQueue();
    }

    document.getElementById("btnMarkReviewed").addEventListener("click", async () => {
        if (!activeReviewAppId) return;
        const notes = document.getElementById("staffNotesInput")?.value.trim() || "";
        try {
            const res = await apiFetch(
                `/api/staff/applications/${encodeURIComponent(activeReviewAppId)}/review`,
                { method: "POST", body: JSON.stringify({ notes, markCompleted: false }) },
                "staff"
            );
            toast(res.message, "success");
            document.getElementById("reviewModal").close();
            refreshCurrentTab();
        } catch (err) {
            toast(err.message, "error");
        }
    });

    document.getElementById("btnMarkCompleted").addEventListener("click", async () => {
        if (!activeReviewAppId) return;
        const notes = document.getElementById("staffNotesInput")?.value.trim() || "";
        try {
            const res = await apiFetch(
                `/api/staff/applications/${encodeURIComponent(activeReviewAppId)}/review`,
                { method: "POST", body: JSON.stringify({ notes, markCompleted: true }) },
                "staff"
            );
            toast(res.message, "success");
            document.getElementById("reviewModal").close();
            refreshCurrentTab();
        } catch (err) {
            toast(err.message, "error");
        }
    });

    document.getElementById("btnRequestCorrection").addEventListener("click", async () => {
        if (!activeReviewAppId) return;
        const message = document.getElementById("staffNotesInput")?.value.trim();
        if (!message) {
            toast("Please write correction details in the Review Note box first.", "warn");
            document.getElementById("staffNotesInput")?.focus();
            return;
        }
        try {
            const res = await apiFetch(
                `/api/staff/applications/${encodeURIComponent(activeReviewAppId)}/request-correction`,
                { method: "POST", body: JSON.stringify({ message, fields: [] }) },
                "staff"
            );
            toast(res.message, "success");
            document.getElementById("reviewModal").close();
            refreshCurrentTab();
        } catch (err) {
            toast(err.message, "error");
        }
    });

    // ============================================================
    // PRESERVED ENCRYPTED APPLICATION FORM UPLOAD & OCR DETECTION
    // ============================================================
    async function loadStaffForms() {
        try {
            const res = await apiFetch("/api/application-forms/list", {}, "staff");
            const list = res.forms || [];
            const box = document.getElementById("staffFormsList");
            if (!list.length) {
                box.innerHTML = `<div class="empty-state" style="grid-column:1/-1;">No application forms uploaded yet.</div>`;
                return;
            }
            box.innerHTML = list.map((f) => {
                const fields = Array.isArray(f.fields) ? f.fields : [];
                const previewPills = fields.slice(0, 8)
                    .map((fld) => `<span class="badge ${fld.required ? "badge-teal" : "badge-neutral"}" style="font-size:0.68rem;">${escapeHtml(fld.fieldLabel)}</span>`)
                    .join(" ");
                const moreCount = fields.length > 8 ? `<span class="form-hint">+${fields.length - 8} more</span>` : "";

                return `
                <article class="doc-card">
                    <h4>${escapeHtml(f.formTitle)}</h4>
                    <span class="badge badge-navy" style="width:fit-content;">${escapeHtml(f.schemeName)}</span>
                    <span class="form-hint">${fields.length} structured field(s) &bull; ${escapeHtml(f.originalFileName)}</span>
                    ${fields.length > 0
                        ? `<div style="display:flex; gap:4px; flex-wrap:wrap; margin-top:4px;">${previewPills}${moreCount}</div>`
                        : `<span class="form-hint" style="color:var(--warn-fg);">Run OCR Field Detection to prepare this form for citizens.</span>`}
                    <div style="margin-top:auto; padding-top:8px;">
                        <button type="button" class="btn btn-secondary btn-sm" data-extract-id="${escapeHtml(f._id)}">Run OCR Field Detection</button>
                    </div>
                </article>`;
            }).join("");

            box.querySelectorAll("[data-extract-id]").forEach((btn) => {
                btn.addEventListener("click", async () => {
                    btn.disabled = true;
                    btn.textContent = "Extracting...";
                    try {
                        const r = await apiFetch(`/api/application-forms/${btn.dataset.extractId}/extract-text`, {}, "staff");
                        toast(r.message || `Detected ${r.detectedFieldCount} fields.`, "success");
                        loadStaffForms();
                    } catch (err) {
                        toast(err.message, "error");
                    } finally {
                        btn.disabled = false;
                        btn.textContent = "Run OCR Field Detection";
                    }
                });
            });
        } catch (err) {
            toast(err.message, "error");
        }
    }

    document.getElementById("staffFormUpload").addEventListener("submit", async (e) => {
        e.preventDefault();
        const file = document.getElementById("ufFile").files?.[0];
        if (!file) return;
        const fd = new FormData();
        fd.append("schemeId", document.getElementById("ufSchemeId").value.trim());
        fd.append("schemeName", document.getElementById("ufSchemeName").value.trim());
        fd.append("formTitle", document.getElementById("ufFormTitle").value.trim());
        fd.append("document", file);

        try {
            const res = await apiFetch("/api/application-forms/upload", { method: "POST", body: fd }, "staff");
            toast(res.message || "Form uploaded & encrypted!", "success");
            e.target.reset();
            loadStaffForms();
        } catch (err) {
            toast(err.message, "error");
        }
    });

    // ============================================================
    // ACTIVITY LOG
    // ============================================================
    function renderActivityTimeline(logs, targetId) {
        const el = document.getElementById(targetId);
        if (!logs.length) {
            el.innerHTML = `<p class="form-hint">No activity logged yet.</p>`;
            return;
        }
        el.innerHTML = logs.map((log) => `
            <div class="timeline-item">
                <span class="timeline-dot"></span>
                <strong>${escapeHtml(log.actorName || log.actorRole)} ${log.isMockData ? `<span class="badge badge-warn" style="font-size:0.62rem;">MOCK</span>` : ""}</strong>
                <small>${escapeHtml(log.action)} &bull; ${formatDate(log.createdAt, true)}</small>
                <p>${escapeHtml(log.description)}</p>
            </div>`).join("");
    }

    async function loadActivityLog() {
        try {
            const res = await apiFetch("/api/staff/activity?limit=50", {}, "staff");
            renderActivityTimeline(res.activity || [], "fullActivityList");
        } catch (err) {
            toast(err.message, "error");
        }
    }

    // Bootstrap
    async function init() {
        try {
            await apiFetch("/api/auth/me", {}, "staff");
            await loadDashboard();
        } catch (err) {
            console.warn("Staff init warning:", err.message);
        }
    }

    init();
})();
