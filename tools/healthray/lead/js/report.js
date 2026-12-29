document.addEventListener("DOMContentLoaded", () => {

    /* ═══ STATE ═══ */
    let originalRows = [];     // current-period rows, +92 test data already excluded
    let pk92Rows = [];         // current-period +92 (Pakistan/test) rows - own group, excluded from all analytics
    let allColumns = [];
    let defaultShowCols = [];
    let filteredRows = [];
    let allRows = [];          // every API row in server order, +92 included - drives the table display only
    let displayRows = [];      // what the table/cards show: filteredRows + matching +92 rows (highlighted, not counted)
    let dupMeta = new Map();   // row -> { email, phone, time, groups } (see analyseDuplicates)
    let visibleCols = new Set();
    const DUP_TYPES = ["email", "phone", "time"];   // the three duplicate checks, in display order

    /* Active filters - all stack together */
    let activeDupFilters = new Set();  // subset of 'email' | 'phone' | 'time' - OR combined
    let activeCampaignFilter = null;  // exact string | null
    let activeSourceFilter = null;  // exact string | null
    let activeDateFilter = null;  // exact string | null
    let activePageFilter = new Set();  // multi-select - a row matches ANY selected page
    let activeAdtypeFilter = null;  // 'Organic' | 'Ads' | null
    let activeLeadtypeFilter = null;  // 'Demo Request' | 'Email Signup' | null (Botphonic only)
    let activeIntlFilter = false;  // true = show only non +91 (outside India) numbers
    let activeBigBedFilter = false;  // true = show only 100+ bed leads (Healthray only)
    let activeCountryFilter = null;  // country name from the phone dial code ("Myanmar") | null - set by the Outside India chips

    /* Accordion open state - persisted across re-renders */
    const breakdownOpen = { campaign: false, source: false, date: false, page: false, adtype: false, leadtype: false };

    /* Yesterday's leads, fetched only when the range starts today - for the Today card's "by this time yesterday" */
    let yesterdayRows = null;          // null = not needed / not loaded (+92 test data excluded)
    let yesterdayRequestId = 0;        // guards against stale async responses

    /* Live updates: silent reload every AUTO_REFRESH_MS while today is in range (see autoRefreshTick) */
    const AUTO_REFRESH_MS = 2 * 60 * 1000;
    let freshRows = new Set();         // rows that arrived with the last auto-refresh - highlighted briefly
    let unseenNew = 0;                 // new leads that arrived while the tab was hidden - shown in the tab title
    let loading = false;               // a loadData() request is in flight
    const BASE_TITLE = document.title;

    /* Active data source ('landing' = Healthray, 'botphonic' = Botphonic), in its own localStorage key */
    const DB_KEY = "reportDb";
    const VALID_DBS = ["landing", "botphonic"];
    let activeDb = "landing";
    try {
        const stored = localStorage.getItem(DB_KEY);
        if (VALID_DBS.includes(stored)) activeDb = stored;
    } catch (e) { /* ignore */ }

    /* ═══ HEALTHRAY FORMS ═══ Form ID → what its "bed_size" field asks (unlisted forms ask for beds) */
    const HR_FORM_ANSWERS = {
        82182: "Software",    // PPC - Pharmacy: current software (Marg, Excel / paper, new store)
        82204: "Hospitals",   // PPC - Partner: hospitals already worked with
        82598: "Lab",         // PPC - Lab: lab type
        82617: "Doctor",      // PPC - Clinic: doctor / speciality
        82660: "Scans",       // PPC - Diagnostic centre: scans offered
    };
    const HR_PARTNER_FORM = 82204;   // v1 sent partner type in "speciality" and hospital count in "bed_size"
    function hrNormalize(row) {
        const id = Number(row["form_id"]);
        if (id === HR_PARTNER_FORM) {
            if (isEmptyValue(row["partner_type"]) && !isEmptyValue(row["speciality"])) row["partner_type"] = row["speciality"];
            if (isEmptyValue(row["hospitals_count"]) && !isEmptyValue(row["bed_size"])) row["hospitals_count"] = row["bed_size"];
            delete row["speciality"];   // not a medical speciality on this form - keep it out of the Speciality column
            delete row["bed_size"];
        }
        /* One "Size / Type" answer per lead, e.g. "Beds: 31 – 100 beds", "Software: Marg" */
        const bed = Array.isArray(row["bed_size"]) ? row["bed_size"].join(", ") : String(row["bed_size"] ?? "").trim();
        if (bed) row["qualifier"] = `${HR_FORM_ANSWERS[id] || "Beds"}: ${bed}`;
        else if (id === HR_PARTNER_FORM && !isEmptyValue(row["hospitals_count"])) row["qualifier"] = `Hospitals: ${row["hospitals_count"]}`;
        /* Ad click ids: own fields since Dec 2026, older leads only have them on the landing URL */
        ["gclid", "fbclid"].forEach(key => {
            if (!isEmptyValue(row[key])) return;
            const m = String(row["handl_url_cf7-264"] ?? "").match(new RegExp(`[?&]${key}=([^&#]+)`, "i"));
            if (!m) return;
            try { row[key] = decodeURIComponent(m[1]); } catch (e) { row[key] = m[1]; }
        });
        /* One "Click ID" column, e.g. "Google: Cj0K…", "Facebook: IwAR…" */
        const clickIds = [["Google", row["gclid"]], ["Facebook", row["fbclid"]]].filter(([, v]) => !isEmptyValue(v));
        if (clickIds.length) row["click_id"] = clickIds.map(([k, v]) => `${k}: ${v}`).join(" · ");
        /* Short page path, same value as the Page Name card ("/ppc/hms-google/", "(home)") */
        const page = getPageName(row);
        row["page"] = page === "(unknown)" ? "" : page;
    }
    /* 100+ Beds reads bed-count forms only */
    function asksBeds(row) { return !HR_FORM_ANSWERS[Number(row["form_id"])]; }

    /* ═══ PER-SITE FIELD PROFILES ═══ Every site-specific field name lives here */
    const SITE_PROFILES = {
        landing: {
            phoneCol: "your-number",
            bedCol: "bed_size",     // these get the 100+ Beds highlight (bed-count forms only)
            pageKeys: ["page-name", "handl_url_cf7-264"],
            adsHint: "Ads = a utm_campaign value, a paid utm_medium (cpc / ppc / paid) or *Ads utm_source, a /ppc/ landing page (ads-only pages) or an ad click id (Google gclid, Facebook / Instagram fbclid) - so an ad click whose UTM tags were lost still counts · Organic = everything else",
            /* Unfilled Meta {{campaign.name}} or source/medium-only Google Ads clicks still count as paid; so does a
               /ppc/ page (only ads link there) or an ad click id. fbclid counts too (team decision, 2026-12-16):
               Healthray doesn't post site links from its Facebook page, so a Facebook / Instagram click is an ad */
            isAds: row => hasUtmCampaign(row) || hasPaidUtm(row) || isPpcLanding(row) || hasAdClickId(row),
            normalize: hrNormalize,
            /* "qualifier" replaces raw "bed_size", "click_id" replaces gclid / fbclid; form_id is internal (only read by hrNormalize) */
            dropCols: ["form_id", "lead_id", "bed_size", "gclid", "fbclid"],
            columnOrder: ["your-name", "qualifier", "your-number", "your-email", "your-city", "utm_campaign", "utm_source", "utm_medium", "page", "submit_time", "click_id"],
            /* Standard view: Page, then Submit Time; phone / email stay in Full, Compact and the popup */
            defaultShow: ["your-name", "qualifier", "your-city", "utm_campaign", "utm_source", "utm_medium", "page", "submit_time"],
            compactCols: ["your-name", "your-email", "your-number", "submit_time"],
            colLabels: { qualifier: "Size / Type", page: "Page", "your-text": "Message", click_id: "Click ID" },
            mobileFields: ["your-email", "your-number", "qualifier", "partner_type", "your-college", "your-role", "utm_source", "utm_medium", "utm_campaign", "your-city", "your-country", "submit_time"],
            copyFields: ["Your Name", "Your Number", "Your Email", "Your City", "Your Business", "Your Business Other", "Size / Type", "Speciality", "Your Speciality Other", "Your Lab Type", "Partner Type", "Hospitals Count", "Your College", "Your Role", "Message", "Page Name", "Utm Campaign", "Utm Source", "Utm Medium", "Submit Time", "User Ip"],
            pk92Cols: [["Name", "your-name"], ["Email", "your-email"], ["Phone", "your-number"], ["City", "your-city"], ["Submit Time", "submit_time"]],
            pk92ExportCols: ["your-name", "your-email", "your-number", "your-city", "your-country", "submit_time"],
            leadType: false,
        },
        botphonic: {
            /* normalize() picks a usable "phone" from "your-number" (no country code) / "full_phone" */
            phoneCol: "phone",
            bedCol: null,           // no bed size on Botphonic forms
            pageKeys: ["full_url", "handl_ref", "handl_url_base_cf7"],
            adsHint: "Ads = Google click id (gclid), a paid utm_medium (cpc / Lead-search) or an *Ads utm_source · Organic = everything else, incl. utm_campaign \"seo\"",
            isAds: row => !!(row["gclid"] || row["gclid_cf7"]) || hasPaidUtm(row),
            normalize: row => {
                /* Botphonic submit_time is UTC (Healthray's is IST) - convert to IST */
                row["submit_time"] = utcToIst(row["submit_time"]);
                const full = String(row["full_phone"] || "").trim();
                row["phone"] = full.replace(/\D/g, "").length >= 8 ? full : (row["your-number"] || full || "");
                row["lead-type"] = (row["your-name"] || row["your-number"] || row["submit"]) ? "Demo Request" : "Email Signup";
                /* Full submitted-from URL: full_url (contact form) or handl_url_base_cf7 (footer form) */
                row["form-url"] = row["full_url"] || row["handl_url_base_cf7"] || row["handl_ref"] || "";
                const page = getPageName(row);
                row["page"] = page === "(unknown)" ? "" : page;
            },
            /* API already aliases UTM "_cf7" keys and folds "submit" into "lead-type" */
            dropCols: ["utm_campaign_cf7", "utm_source_cf7", "utm_medium_cf7", "gclid_cf7", "submit", "form_id", "lead_id"],
            columnOrder: ["your-name", "your-email", "phone", "lead-type", "company-website", "use-case", "employees", "call-minutes", "your-message", "form-url", "page", "utm_source", "utm_medium", "utm_campaign", "submit_time"],
            defaultShow: ["your-name", "your-email", "phone", "lead-type", "use-case", "employees", "form-url", "utm_source", "utm_medium", "utm_campaign", "submit_time"],
            compactCols: ["your-name", "your-email", "phone", "lead-type", "submit_time"],
            mobileFields: ["your-email", "phone", "lead-type", "use-case", "form-url", "utm_source", "utm_medium", "submit_time"],
            copyFields: ["Your Name", "Phone", "Your Email", "Company Website", "Use Case", "Employees", "Call Minutes", "Your Message", "Form Url", "Submit Time", "User Ip"],
            pk92Cols: [["Name", "your-name"], ["Email", "your-email"], ["Phone", "phone"], ["Company", "company-website"], ["Submit Time", "submit_time"]],
            pk92ExportCols: ["your-name", "your-email", "phone", "company-website", "use-case", "submit_time"],
            leadType: true,
        },
    };
    /* "YYYY-MM-DD HH:MM:SS" UTC → same format in IST (+05:30); anything else is left as-is */
    function utcToIst(v) {
        const m = String(v || "").match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})$/);
        if (!m) return v;
        const d = new Date(Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6]) + 330 * 60000);
        return d.toISOString().slice(0, 19).replace("T", " ");
    }
    function site() { return SITE_PROFILES[activeDb] || SITE_PROFILES.landing; }
    function getPhone(row) { return row[site().phoneCol]; }
    function normalizeRows(rows) {
        const fn = site().normalize;
        if (fn) rows.forEach(fn);
        return rows;
    }
    function siteColumns(cols, rows) {
        const p = site();
        let out = cols.filter(c => !p.dropCols.includes(c));
        /* Columns added by normalize(), from every row (forms differ) */
        if (p.normalize && rows.length) {
            const seen = new Set(out);
            rows.forEach(r => Object.keys(r).forEach(c => {
                if (!seen.has(c) && !p.dropCols.includes(c)) { seen.add(c); out.push(c); }
            }));
        }
        /* Keep the name column: it opens the lead modal */
        if (p.normalize && !out.includes("your-name")) out.unshift("your-name");
        if (p.columnOrder) {
            const first = p.columnOrder.filter(c => out.includes(c));
            out = [...first, ...out.filter(c => !first.includes(c))];
        }
        return out;
    }

    /* Table sort state - persists across filter changes */
    let sortState = { col: null, dir: 1 };  // dir: 1 = asc, -1 = desc

    /* ═══ DATE DEFAULTS ═══ */
    /* Default range = last 3 days, recomputed on Reset */
    function setDefaultRange() {
        const today = new Date();
        const fromDate = new Date();
        fromDate.setDate(today.getDate() - 2);
        document.getElementById("from").value = fmt(fromDate);
        document.getElementById("to").value = fmt(today);
    }
    setDefaultRange();
    /* Local (IST) calendar date - toISOString() is UTC */
    function fmt(d) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; }
    /* "2026-10-27" → "27 Oct 2026" for display; anything unparseable is shown as-is */
    /* "Today · 2 Nov" / "Yesterday · 1 Nov" / "Sat · 31 Oct" for the Date Wise card */
    function dayLabel(v) {
        const m = String(v || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
        if (!m) return v || "";
        const d = new Date(+m[1], m[2] - 1, +m[3]);
        const t = new Date(); t.setHours(0, 0, 0, 0);
        const diff = Math.round((t - d) / 86400000);
        const name = diff === 0 ? "Today" : diff === 1 ? "Yesterday" : ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d.getDay()];
        return `${name} · ${+m[3]} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][m[2] - 1]}${d.getFullYear() !== t.getFullYear() ? " " + m[1] : ""}`;
    }

    function prettyDate(v) {
        const m = String(v || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
        if (!m) return v || "";
        return `${+m[3]} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][m[2] - 1]} ${m[1]}`;
    }

    /* ═══ DOM REFS ═══ */
    const RENDER_CHUNK = 150;        // rows / cards added per step - see appendRows()
    let renderedCount = 0;
    const cardsMq = matchMedia("(max-width: 1099px)");   // same breakpoint as .mobile-cards in report.css
    const mobileCardsEl = document.getElementById("mobileCards");
    const moreBar = document.getElementById("tableMore");
    const moreBtn = document.getElementById("tableMoreBtn");
    const loaderWrap = document.getElementById("loaderWrap");
    const tableHead = document.getElementById("tableHead");
    const tableBody = document.getElementById("tableBody");
    const tableSearch = document.getElementById("tableSearch");
    const emptyState = document.getElementById("emptyState");
    const mainTable = document.getElementById("mainTable");
    const pageEl = document.querySelector("main.page");
    const loadErrorEl = document.getElementById("loadError");
    let loadSeq = 0;           // see loadData()
    let loadAbort = null;
    const statusBadge = document.getElementById("statusBadge");
    const colPills = document.getElementById("colPills");
    const colSelectorHdr = document.getElementById("colSelectorHdr");
    const filterStrip = document.getElementById("filterStrip");
    const filterChips = document.getElementById("filterChips");
    const presetBtns = document.querySelectorAll(".preset-btn");

    /* ═══ COLUMN SELECTOR ═══ */
    /* "Columns" button in the table toolbar opens the panel (presets + pills) below it */
    const colPanel = document.getElementById("colPanel");
    colSelectorHdr.addEventListener("click", e => {
        if (e.target.closest("#colSelectorActions")) return;
        const open = colSelectorHdr.classList.toggle("open");
        colPills.classList.toggle("visible", open);
        colPanel.classList.toggle("visible", open);
        colSelectorHdr.setAttribute("aria-expanded", open ? "true" : "false");
    });

    /* ═══ BREAKDOWNS SECTION - collapsible, remembered per browser ═══ */
    const INSIGHTS_KEY = "reportInsightsCollapsed";
    const insights = document.getElementById("insights");
    const insightsToggle = document.getElementById("insightsToggle");
    function setInsightsCollapsed(collapsed) {
        insights.classList.toggle("collapsed", collapsed);
        insightsToggle.setAttribute("aria-expanded", collapsed ? "false" : "true");
    }
    try { setInsightsCollapsed(localStorage.getItem(INSIGHTS_KEY) === "1"); } catch (e) { /* ignore */ }
    insightsToggle.addEventListener("click", () => {
        const collapsed = !insights.classList.contains("collapsed");
        setInsightsCollapsed(collapsed);
        try { localStorage.setItem(INSIGHTS_KEY, collapsed ? "1" : "0"); } catch (e) { /* ignore */ }
    });
    document.getElementById("btnShowAll").addEventListener("click", e => {
        e.stopPropagation();
        allColumns.forEach(c => visibleCols.add(c));
        applyVisibility();
    });
    document.getElementById("btnHideAll").addEventListener("click", e => {
        e.stopPropagation();
        visibleCols.clear();
        if (allColumns.includes("your-name")) visibleCols.add("your-name");   // keep a way to open each lead
        applyVisibility();
    });
    document.getElementById("btnReset").addEventListener("click", e => {
        e.stopPropagation();
        visibleCols = new Set(defaultShowCols);
        applyVisibility();
    });
    document.getElementById("btnCompact").addEventListener("click", e => {
        e.stopPropagation();
        const compactCols = site().compactCols.filter(c => allColumns.includes(c));
        visibleCols = new Set(compactCols.length ? compactCols : defaultShowCols);
        applyVisibility();
    });

    /* ═══ DATA SOURCE SWITCH (Healthray / Botphonic) ═══ */
    const dbSwitch = document.getElementById("dbSwitch");

    function setActiveDbButton(db) {
        dbSwitch.querySelectorAll(".db-switch-btn").forEach(btn => {
            const isActive = btn.dataset.db === db;
            btn.classList.toggle("active", isActive);
            btn.setAttribute("aria-selected", isActive ? "true" : "false");
        });
    }
    /* Site-specific chrome: Lead Type card (Botphonic only) + the Organic/Ads rule hint */
    function applySiteLayout() {
        const p = site();
        document.getElementById("bc-leadtype").hidden = !p.leadType;
        document.getElementById("cardBigBed").hidden = !p.bedCol;
        document.querySelector(".breakdown-bar").classList.toggle("six", p.leadType);
        document.querySelector("#bc-adtype .breakdown-hdr-text strong").title = p.adsHint;
    }
    applySiteLayout();

    setActiveDbButton(activeDb); // reflect a restored (non-default) selection before the first load

    dbSwitch.addEventListener("click", e => {
        const btn = e.target.closest(".db-switch-btn");
        if (!btn || btn.dataset.db === activeDb) return;

        activeDb = btn.dataset.db;
        try { localStorage.setItem(DB_KEY, activeDb); } catch (e) { /* ignore */ }
        setActiveDbButton(activeDb);

        /* Switching source fully reloads - never mix two DBs' rows */
        yesterdayRows = null;
        visibleCols = new Set();
        sortState = { col: null, dir: 1 };
        clearAllFilters();
        applySiteLayout();
        loadData();
    });

    /* ═══ FORM / SEARCH ═══ */
    document.getElementById("filterForm").addEventListener("submit", e => {
        e.preventDefault();
        closeAllDropdowns();
        loadData();
    });
    document.getElementById("resetBtn").addEventListener("click", () => {
        setDefaultRange();
        tableSearch.value = "";
        clearAllFilters();
        setActivePreset(null);
        closeAllDropdowns();
        loadData();
    });
    let searchTimer;
    tableSearch.addEventListener("input", () => { clearTimeout(searchTimer); searchTimer = setTimeout(applyFilters, 150); });

    /* Search shortcut: "/" or Ctrl/Cmd+K; Esc clears */
    document.addEventListener("keydown", e => {
        const typing = e.target.closest("input, textarea, select, [contenteditable]");
        const isCtrlK = (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k";
        if (isCtrlK || (e.key === "/" && !typing)) {
            e.preventDefault();
            tableSearch.focus();
            tableSearch.select();
        }
    });
    document.addEventListener("keydown", e => {
        if (e.key === "Escape" && document.querySelector(".dropdown-menu.open")) closeAllDropdowns();
    });
    tableSearch.addEventListener("keydown", e => {
        if (e.key !== "Escape") return;
        if (tableSearch.value) { tableSearch.value = ""; applyFilters(); }
        tableSearch.blur();
    });

    /* ═══ DATE RANGE PRESETS ═══ */
    presetBtns.forEach(btn => {
        btn.addEventListener("click", () => {
            const days = parseInt(btn.dataset.days, 10);
            const offset = parseInt(btn.dataset.offset || "0", 10);   // days back the range ends - "Yesterday" = 1
            const toD = new Date();
            toD.setDate(toD.getDate() - offset);
            const fromD = new Date(toD);
            fromD.setDate(toD.getDate() - (days - 1));
            document.getElementById("from").value = fmt(fromD);
            document.getElementById("to").value = fmt(toD);
            setActivePreset(btn);
            closeAllDropdowns();
            loadData();
        });
    });
    /* Manually editing From/To no longer matches any preset */
    ["from", "to"].forEach(id =>
        document.getElementById(id).addEventListener("input", () => setActivePreset(null))
    );
    function setActivePreset(activeBtn) {
        presetBtns.forEach(b => b.classList.toggle("active", b === activeBtn));
    }
    /* Date button label, set from refreshStats so it follows the loaded data */
    function updateDateToggle() {
        const from = document.getElementById("from").value, to = document.getElementById("to").value;
        const active = [...presetBtns].find(b => b.classList.contains("active"));
        document.getElementById("dateTogglePreset").textContent = active ? active.textContent : "";
        document.getElementById("dateToggleRange").textContent = from === to ? prettyDate(from) : `${prettyDate(from)} – ${prettyDate(to)}`;
    }

    /* ═══ DUP FILTER CARDS ═══ */
    document.getElementById("cardDupEmail").addEventListener("click", () => toggleDupFilter("email"));
    document.getElementById("cardDupPhone").addEventListener("click", () => toggleDupFilter("phone"));
    document.getElementById("cardDupTime").addEventListener("click", () => toggleDupFilter("time"));
    document.getElementById("cardOutsideIndia").addEventListener("click", toggleIntlFilter);
    /* A country chip filters to that country (click again to clear) - it must not also toggle the card's Outside India filter */
    document.getElementById("statIntlCountries").addEventListener("click", e => {
        const chip = e.target.closest("[data-country]");
        if (!chip) return;
        e.stopPropagation();
        setCountryFilter(activeCountryFilter === chip.dataset.country ? null : chip.dataset.country);
    });
    document.getElementById("cardBigBed").addEventListener("click", toggleBigBedFilter);
    document.getElementById("clearDupFilter").addEventListener("click", () => { clearAllFilters(); applyFilters(); });

    /* +92 (Pakistan/test) has its own panel, separate from the dup filters */
    document.getElementById("cardDupPk92").addEventListener("click", () => {
        document.getElementById("pk92Panel").classList.toggle("open");
    });
    document.getElementById("pk92PanelClose").addEventListener("click", () => {
        document.getElementById("pk92Panel").classList.remove("open");
    });

    /* ═══ DROPDOWN COMPONENT ═══ */
    initDropdowns();

    function initDropdowns() {
        const dropdowns = document.querySelectorAll(".dropdown");
        dropdowns.forEach(dropdown => {
            const toggle = dropdown.querySelector(".dropdown-toggle");
            const menu = dropdown.querySelector(".dropdown-menu");
            if (!toggle || !menu) return;

            toggle.addEventListener("click", e => {
                e.stopPropagation();
                const wasOpen = menu.classList.contains("open");
                closeAllDropdowns();
                if (!wasOpen && menu.querySelector("#exportScope")) updateExportScope();
                menu.classList.toggle("open", !wasOpen);
            });

            menu.addEventListener("click", e => e.stopPropagation());
        });

        document.addEventListener("click", closeAllDropdowns);
    }

    function closeAllDropdowns() {
        document.querySelectorAll(".dropdown-menu.open").forEach(menu => menu.classList.remove("open"));
    }

    document.getElementById("exportCSV").addEventListener("click", () => {
        closeAllDropdowns(); doExportCSV(filteredRows, false);
    });
    document.getElementById("exportJSON").addEventListener("click", () => {
        closeAllDropdowns(); doExportJSON(filteredRows);
    });
    document.getElementById("exportDupCSV").addEventListener("click", () => {
        closeAllDropdowns();
        const dupRows = originalRows.filter(r => { const m = dupMeta.get(r); return m && (m.email || m.phone || m.time); });
        if (!dupRows.length) { showToast("No duplicate rows found", "error"); return; }
        doExportCSV(dupRows, true);
    });
    document.getElementById("exportPk92CSV").addEventListener("click", () => {
        closeAllDropdowns();
        if (!pk92Rows.length) { showToast("No Pakistan/Test rows found", "error"); return; }
        doExportPk92CSV();
    });

    /* INITIAL LOAD */
    loadData();

    /* Status pill: data-state drives the dot (live / loading / truncated / error) */
    function setStatus(state, label) {
        statusBadge.dataset.state = state;
        document.getElementById("statusText").textContent = label;
    }

    /* "Updated x min ago" next to refresh */
    let lastLoadedAt = null;
    const lastUpdatedEl = document.getElementById("lastUpdated");
    function updateLastUpdated() {
        if (lastLoadedAt) lastUpdatedEl.textContent = ` · ${relativeTime(lastLoadedAt)}`;
    }
    document.getElementById("refreshBtn").addEventListener("click", loadData);

    /* FETCH */
    /* Only the newest request may render. opts.silent = background auto-refresh: no loader, no dimming,
       no "Loaded" toast - only a "N new leads" note, and a failed attempt just waits for the next one */
    async function loadData(opts = {}) {
        const silent = !!opts.silent;
        const mySeq = ++loadSeq;
        yesterdayRequestId++;                     // a yesterday fetch still in flight belongs to the old range / DB
        if (loadAbort) loadAbort.abort();
        loadAbort = new AbortController();
        loading = true;
        document.getElementById("refreshBtn").classList.add("spinning");
        if (!silent) {
            showLoader(true);
            showLoadError(null);
            pageEl.classList.add("is-loading");  // previous range's numbers stay visible but dimmed
            setStatus("loading", "Loading…");
        }
        /* What was on screen before, to spot new leads after a silent reload */
        const prevKeys = silent ? new Set(originalRows.map(leadKey)) : null;
        try {
            const res = await fetch("./../api/get_report.php", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                signal: loadAbort.signal,
                body: JSON.stringify({
                    db: activeDb,
                    from: document.getElementById("from").value,
                    to: document.getElementById("to").value,
                })
            });
            const data = await readJson(res);
            if (mySeq !== loadSeq) return;
            if (data.status !== "success") throw new Error(data.error || "API returned an error");
            pageEl.classList.remove("is-loading", "is-stale");
            showLoadError(null);
            const leadsBefore = originalRows.length;
            const keepScroll = silent ? tableWrapEl.scrollTop : 0;
            renderAll(data, { prevKeys });
            if (silent) tableWrapEl.scrollTop = keepScroll;
            lastLoadedAt = Date.now();
            updateLastUpdated();
            loadYesterday();
            const n = originalRows.length, t = pk92Rows.length;
            if (data.truncated) {
                showToast(`Only the newest ${data.limit.toLocaleString()} rows were loaded - pick a shorter date range to see all`, "error");
                setStatus("truncated", "Truncated");
            } else if (data.skipped > 0) {
                showToast(`${data.skipped} submission${data.skipped === 1 ? " was" : "s were"} stored in an unreadable format and could not be shown`, "error");
                setStatus("live", "Live");
            } else if (silent) {
                const added = freshRows.size;
                if (added > 0) {
                    showToast(`${added} new lead${added === 1 ? "" : "s"}`, "success");
                    if (document.hidden) { unseenNew += added; updateTitle(); }
                } else if (n < leadsBefore) {
                    /* Rows removed on the server (e.g. a test-lead cleanup) - the numbers simply follow */
                }
                setStatus("live", "Live");
            } else {
                /* Same count as Real Leads; Pakistan / Test rows named separately */
                showToast(`Loaded ${n} lead${n === 1 ? "" : "s"}` + (t ? ` + ${t} test` : ""), "success");
                setStatus("live", "Live");
            }
        } catch (err) {
            if (mySeq !== loadSeq) return;        // superseded (incl. aborted) - the newer request owns the UI
            console.error(err);
            if (silent) {
                /* Keep what's on screen; the next tick tries again */
                setStatus("error", "Offline");
                return;
            }
            /* Keep the previous range's cards dimmed and locked */
            pageEl.classList.remove("is-loading");
            pageEl.classList.add("is-stale");
            showLoadError(err.message);
            showToast(err.message, "error");
            setStatus("error", "Error");
        } finally {
            if (mySeq === loadSeq) {
                loading = false;
                if (!silent) showLoader(false);
                document.getElementById("refreshBtn").classList.remove("spinning");
            }
        }
    }

    /* Identity of a lead across reloads: the log row id (lead_id), or its contents if an old API sent none */
    function leadKey(r) {
        if (r["lead_id"]) return "id:" + r["lead_id"];
        return [r["submit_time"], r["your-name"], r["your-email"], getPhone(r)].map(v => String(v ?? "")).join("\u0001");
    }

    /* ═══ LIVE AUTO-REFRESH ═══ Silent reload while today is in range - never while someone is mid-task */
    function autoRefreshTick() {
        if (document.hidden || loading || !lastLoadedAt) return;
        if (Date.now() - lastLoadedAt < AUTO_REFRESH_MS - 5000) return;
        const toVal = document.getElementById("to").value;
        if (toVal < fmt(new Date())) return;                                   // a past range doesn't change
        if (leadModal.classList.contains("visible")) return;                   // reading a lead
        if (document.querySelector(".dropdown-menu.open")) return;             // picking dates / exporting
        if (renderedCount > RENDER_CHUNK || tableWrapEl.scrollTop > 400) return; // scrolled deep into the table
        loadData({ silent: true });
    }
    setInterval(autoRefreshTick, 30000);
    document.addEventListener("visibilitychange", () => {
        if (document.hidden) return;
        unseenNew = 0;
        updateTitle();
        autoRefreshTick();
    });
    function updateTitle() {
        document.title = unseenNew > 0 ? `(${unseenNew}) ${BASE_TITLE}` : BASE_TITLE;
    }

    /* Parse get_report.php; PHP warnings / proxy pages become a readable error */
    async function readJson(res) {
        const text = await res.text();
        try {
            return JSON.parse(text);
        } catch (e) {
            throw new Error(res.ok ? "The server sent an unreadable response - try again" : `Server error (HTTP ${res.status}) - try again in a moment`);
        }
    }

    function showLoadError(msg) {
        loadErrorEl.hidden = !msg;
        if (msg) {
            document.getElementById("loadErrorMsg").textContent = msg;
            mainTable.style.visibility = "hidden";
            emptyState.classList.remove("visible");
        }
    }
    document.getElementById("loadErrorRetry").addEventListener("click", loadData);

    /* ═══ YESTERDAY (Today card) ═══ Fetched only when the range starts today, so "N by this time yesterday" still works.
       (The old full previous-period download fed the removed vs-previous badges.) */
    async function loadYesterday() {
        const fromVal = document.getElementById("from").value, toVal = document.getElementById("to").value;
        const t = new Date(), y = new Date(); y.setDate(t.getDate() - 1);
        const todayStr = fmt(t), yStr = fmt(y);
        const myRequestId = ++yesterdayRequestId;
        yesterdayRows = null;
        const todayIn = todayStr >= fromVal && todayStr <= toVal;
        const yesterdayIn = yStr >= fromVal && yStr <= toVal;
        if (!todayIn || yesterdayIn) return;
        try {
            const res = await fetch("./../api/get_report.php", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ db: activeDb, from: yStr, to: yStr })
            });
            const data = await readJson(res);
            if (myRequestId !== yesterdayRequestId) return;   // a newer load superseded this one
            if (data.status !== "success") throw new Error(data.error || "API returned an error");
            yesterdayRows = normalizeRows(data.rows || []).filter(r => !isTestLead(r));
        } catch (err) {
            console.error("Yesterday fetch failed", err);
            if (myRequestId !== yesterdayRequestId) return;
            yesterdayRows = null;
        }
        refreshTodayCard();
    }

    /* ═══ +92 / PAKISTAN-TEST DETECTION ═══ Removed from all analytics, shown in its own panel */
    /* Same reading as phoneKey(): "+92…" / "0092…" is Pakistan, but "+9212345678" (an Indian mobile missing 91) is not */
    function isPk92Number(v) {
        const k = phoneKey(v);
        return k != null && k.startsWith("92");
    }
    /* Real leads that look like test data - never treated as Pakistan / Test. Keyed by log row id (lead_id) per site */
    const REAL_LEAD_IDS = {
        landing: new Set([26289]),   // "Dr. viral test" (23 Nov 2026) - a real lead, confirmed by the team
    };
    /* "Test" inside a business name is a real lead: "Tru Test Diagnostic", "… and test tube baby centre".
       Needs a word before "test" and a lab / centre word after it, so "Test Hospital" and "Ketan test" stay test data */
    const TEST_BUSINESS_NAME = /[a-z0-9][\s.&-]+test[\s-]+(?:diagnos|path|lab|tube|cent(?:er|re))/i;
    /* Pakistan / Test = +92 number, @bigscal.com email, or "test" in the name (not in a business name) */
    function isTestLead(row) {
        if (REAL_LEAD_IDS[activeDb]?.has(Number(row["lead_id"]))) return false;
        if (isPk92Number(getPhone(row))) return true;
        if (/@bigscal\.com\s*$/i.test(String(row["your-email"] ?? ""))) return true;
        const name = String(row["your-name"] ?? "");
        return /\btest\b/i.test(name) && !TEST_BUSINESS_NAME.test(name);
    }

    /* "Outside India" = not +91 / 0091; a filter lens, still counted in analytics */
    function isNonIndiaNumber(v) {
        const k = phoneKey(v);
        return k != null && !k.startsWith("91");
    }

    /* Country from the phone dial code (longest match: 3, 2, then 1 digit). The form's own country field is rarely filled */
    const DIAL_COUNTRIES = {
        1: "USA / Canada", 7: "Russia", 77: "Kazakhstan",
        20: "Egypt", 27: "South Africa", 30: "Greece", 31: "Netherlands", 32: "Belgium", 33: "France", 34: "Spain",
        36: "Hungary", 39: "Italy", 40: "Romania", 41: "Switzerland", 43: "Austria", 44: "UK", 45: "Denmark",
        46: "Sweden", 47: "Norway", 48: "Poland", 49: "Germany", 51: "Peru", 52: "Mexico", 53: "Cuba",
        54: "Argentina", 55: "Brazil", 56: "Chile", 57: "Colombia", 58: "Venezuela", 60: "Malaysia",
        61: "Australia", 62: "Indonesia", 63: "Philippines", 64: "New Zealand", 65: "Singapore", 66: "Thailand",
        81: "Japan", 82: "South Korea", 84: "Vietnam", 86: "China", 90: "Turkey", 92: "Pakistan",
        93: "Afghanistan", 94: "Sri Lanka", 95: "Myanmar", 98: "Iran",
        211: "South Sudan", 212: "Morocco", 213: "Algeria", 216: "Tunisia", 218: "Libya", 220: "Gambia",
        221: "Senegal", 223: "Mali", 224: "Guinea", 225: "Côte d’Ivoire", 226: "Burkina Faso", 227: "Niger",
        228: "Togo", 229: "Benin", 230: "Mauritius", 231: "Liberia", 232: "Sierra Leone", 233: "Ghana",
        234: "Nigeria", 235: "Chad", 237: "Cameroon", 238: "Cape Verde", 241: "Gabon", 242: "Congo",
        243: "DR Congo", 244: "Angola", 248: "Seychelles", 249: "Sudan", 250: "Rwanda", 251: "Ethiopia",
        252: "Somalia", 253: "Djibouti", 254: "Kenya", 255: "Tanzania", 256: "Uganda", 257: "Burundi",
        258: "Mozambique", 260: "Zambia", 261: "Madagascar", 263: "Zimbabwe", 264: "Namibia", 265: "Malawi",
        266: "Lesotho", 267: "Botswana", 268: "Eswatini", 291: "Eritrea",
        351: "Portugal", 352: "Luxembourg", 353: "Ireland", 354: "Iceland", 355: "Albania", 356: "Malta",
        357: "Cyprus", 358: "Finland", 359: "Bulgaria", 370: "Lithuania", 371: "Latvia", 372: "Estonia",
        373: "Moldova", 374: "Armenia", 375: "Belarus", 380: "Ukraine", 381: "Serbia", 385: "Croatia",
        386: "Slovenia", 420: "Czechia", 421: "Slovakia", 673: "Brunei", 675: "Papua New Guinea", 679: "Fiji",
        852: "Hong Kong", 855: "Cambodia", 856: "Laos", 880: "Bangladesh", 886: "Taiwan",
        960: "Maldives", 961: "Lebanon", 962: "Jordan", 963: "Syria", 964: "Iraq", 965: "Kuwait",
        966: "Saudi Arabia", 967: "Yemen", 968: "Oman", 970: "Palestine", 971: "UAE", 972: "Israel",
        973: "Bahrain", 974: "Qatar", 975: "Bhutan", 976: "Mongolia", 977: "Nepal", 992: "Tajikistan",
        993: "Turkmenistan", 994: "Azerbaijan", 995: "Georgia", 996: "Kyrgyzstan", 998: "Uzbekistan",
    };
    function phoneCountry(v) {
        const k = phoneKey(v);
        if (k == null) return "Other";
        for (const len of [3, 2, 1]) {
            const name = DIAL_COUNTRIES[k.slice(0, len)];
            if (name) return name;
        }
        return "Other";
    }

    /* 100+ beds = "101 – 300" or "300+ / group", matched loosely. Healthray only */
    function bedTier(row) {
        const col = site().bedCol;
        if (!col) return null;
        if (activeDb === "landing" && !asksBeds(row)) return null;   // that form's "bed_size" answers another question
        const v = String(row[col] ?? "");
        if (/group/i.test(v)) return "xl";
        const nums = (v.match(/\d+/g) || []).map(Number);
        const max = nums.length ? Math.max(...nums) : 0;
        if (max > 300 || (max === 300 && /\+/.test(v))) return "xl";
        if (max > 100) return "lg";
        return null;
    }
    function isBigBedLead(row) { return D(row).bed !== null; }

    const BED_TIER = {
        lg: { icon: "★", label: "101–300 Beds" },
        xl: { icon: "♛", label: "300+ / Group" },
    };
    function bigBedBadge(tier, row) {
        const t = BED_TIER[tier];
        return `<span class="bigbed-badge ${tier}" title="High-value lead · ${esc(rawValue(site().bedCol, row))}"><span class="bb-ico" aria-hidden="true">${t.icon}</span>${t.label}</span>`;
    }

    /* DUPLICATE ANALYSIS - email / phone / time flags plus each row's group (oldest first) */
    /* ═══ PER-ROW CACHE ═══ Values filters/search read, computed once per row (WeakMap) */
    const derivedCache = new WeakMap();
    function D(row) {
        let d = derivedCache.get(row);
        if (!d) {
            d = {
                source: extractUtmVal(row["utm_source"], "utm_source").trim() || "(none)",
                campaign: extractUtmVal(row["utm_campaign"], "utm_campaign").trim() || "(none)",
                date: getRowDate(row),
                page: getPageName(row),
                adtype: getAdType(row),
                intl: isNonIndiaNumber(getPhone(row)),
                country: phoneCountry(getPhone(row)),
                bed: bedTier(row),
                hay: null,       // search text, built on first search
            };
            derivedCache.set(row, d);
        }
        return d;
    }
    /* All values lower-cased, \u0001-separated so search never spans two fields */
    function haystack(row) {
        const d = D(row);
        if (d.hay === null) d.hay = Object.values(row).map(v => String(v ?? "").toLowerCase()).join("\u0001");
        return d.hay;
    }
    /* Position in allRows - the id the table / cards / dup buttons use to find a row again */
    let allRowIndex = new Map();
    function rowIndex(row) { const i = allRowIndex.get(row); return i === undefined ? -1 : i; }

    /* Unique people: rows sharing an email or phone (chains included) = one person. Union-find */
    function countUniquePeople(rows) {
        const parent = rows.map((_, i) => i);
        const find = i => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
        const firstSeen = new Map();
        rows.forEach((r, i) => {
            const e = norm(r["your-email"]), p = phoneKey(getPhone(r));
            [e && "e:" + e, p && "p:" + p].forEach(k => {
                if (!k) return;
                if (!firstSeen.has(k)) { firstSeen.set(k, i); return; }
                const a = find(i), b = find(firstSeen.get(k));
                if (a !== b) parent[a] = b;
            });
        });
        let n = 0;
        rows.forEach((_, i) => { if (find(i) === i) n++; });
        return n;
    }

    function dupKey(type, row) {
        if (type === "email") return norm(row["your-email"]);
        if (type === "phone") return phoneKey(getPhone(row));
        return norm(row["submit_time"]);
    }
    function analyseDuplicates(rows) {
        const byType = {};
        DUP_TYPES.forEach(type => {
            const map = new Map();
            rows.forEach(r => {
                const k = dupKey(type, r);
                if (!k) return;
                if (!map.has(k)) map.set(k, []);
                map.get(k).push(r);
            });
            map.forEach(list => { if (list.length > 1) list.sort(bySubmitTime); });
            byType[type] = map;
        });
        const meta = new Map();
        rows.forEach(row => {
            const m = { email: false, phone: false, time: false, groups: {} };
            DUP_TYPES.forEach(type => {
                const k = dupKey(type, row);
                const list = k ? byType[type].get(k) : null;
                if (list && list.length > 1) { m[type] = true; m.groups[type] = list; }
            });
            meta.set(row, m);
        });
        return meta;
    }
    /* Oldest first; rows without a readable submit time go last */
    function bySubmitTime(a, b) {
        const da = parseSubmitTime(a["submit_time"]), db = parseSubmitTime(b["submit_time"]);
        const x = da ? da.getTime() : Infinity, y = db ? db.getTime() : Infinity;
        return x === y ? 0 : x < y ? -1 : 1;
    }
    /* This row's group for one check, oldest first; [] if not a duplicate */
    function dupGroup(row, type) {
        const m = dupMeta.get(row);
        return (m && m.groups[type]) || [];
    }
    /* Rows sharing email, phone or exact time with this one, oldest first; [] if none */
    function dupFamily(row) {
        const m = dupMeta.get(row);
        if (!m) return [];
        const set = new Set();
        DUP_TYPES.forEach(t => (m.groups[t] || []).forEach(r => set.add(r)));
        return set.size > 1 ? [...set].sort(bySubmitTime) : [];
    }

    const DUP_WHAT = { email: "email", phone: "phone number", time: "submit time" };
    const DUP_MATCH_LABEL = { email: "Same email", phone: "Same phone", time: "Same time" };
    /* "DUP (3) ›" button: opens the lead with its duplicates list */
    function dupTagHtml(row, type, group) {
        const lines = group.map((r, i) => {
            const label = type === "time" ? (r["your-name"] || r["your-email"] || "(no name)") : whenFull(r);
            return `${i + 1}. ${label}${r === row ? "  (this lead)" : ""}`;
        });
        const tip = `Same ${DUP_WHAT[type]} - ${group.length} submissions in the selected dates:\n${lines.join("\n")}\nClick to open and compare them`;
        return `<button type="button" class="dup-tag ${type}" data-dup-row="${rowIndex(row)}" title="${esc(tip)}">${type === "time" ? "same" : "dup"} (${group.length})<span class="dup-go" aria-hidden="true">›</span></button>`;
    }
    /* "also 12 Nov 09:10 · Yesterday 18:04" - when the other submissions came in */
    function dupAlsoHtml(row, group) {
        const others = group.filter(r => r !== row);
        if (!others.length) return "";
        return `<span class="dup-also" title="${esc("Also submitted: " + others.map(whenFull).join(", "))}">also ${esc(others.map(whenShort).join(" · "))}</span>`;
    }
    function whenShort(row) { const p = submitTimeParts(row["submit_time"]); return p ? p.short : (row["submit_time"] || "unknown time"); }
    function whenFull(row) { const p = submitTimeParts(row["submit_time"]); return p ? p.abs : (row["submit_time"] || "unknown time"); }
    /* Digits only, so "+44 7828 735346" and "+447828735346" count as the same number */
    /* Canonicalise Indian numbers: +91 / 0 / bare 10 digits = one number */
    function phoneKey(v) {
        const raw = String(v ?? "").trim();
        let d = raw.replace(/\D/g, "");
        if (d.length < 6) return null;
        if (!raw.startsWith("+")) {
            if (d.startsWith("00")) d = d.slice(2);                                // 0091… / 0044…
            else if (d.length === 11 && d[0] === "0") d = "91" + d.slice(1);       // 098765 43210
            else if (d.length === 10) d = "91" + d;                                // 9876543210
        } else if (d.length === 10 && /^[6-9]/.test(d) && !/^6[05]/.test(d)) {
            /* "+9584550985" = an Indian mobile typed with "+" but no 91 - not Myanmar (+95). Real 10-digit
               foreign numbers that start 6-9 (Singapore +65, Malaysia +60) are left alone */
            d = "91" + d;
        }
        return d;
    }
    function norm(v) { return (v == null || v === "") ? null : String(v).trim().toLowerCase(); }

    /* BREAKDOWN HELPERS */
    function extractUtmVal(raw, colName) {
        if (raw == null || raw === "") return "";
        try {
            const url = new URL(String(raw));
            const param = url.searchParams.get(colName);
            return param != null ? param : String(raw);
        } catch { return String(raw); }
    }

    function getRowDate(row) {
        const t = row["submit_time"] || row["submitted_from"] || "";
        if (!t) return "(unknown)";
        const m = String(t).match(/\d{4}-\d{2}-\d{2}/);
        return m ? m[0] : String(t).slice(0, 10) || "(unknown)";
    }

    /* Page path the form was submitted from (site-specific keys, with fallbacks) */
    function getPageName(row) {
        const key = site().pageKeys.find(k => row[k]);
        const raw = key ? row[key] : "";
        if (!raw) return "(unknown)";
        try {
            const path = new URL(String(raw)).pathname;
            return path === "" || path === "/" ? "(home)" : path;
        } catch { return String(raw); }
    }

    /* Organic vs Ads by utm_campaign (resolved like the UTM Campaign card) */
    const EMPTY_CAMPAIGN_VALUES = new Set(["", "(none)", "(not set)", "not set", "(direct)", "none", "null", "undefined", "-", "n/a", "na"]);
    function hasUtmCampaign(row) {
        const val = extractUtmVal(row["utm_campaign"], "utm_campaign").trim().toLowerCase();
        if (EMPTY_CAMPAIGN_VALUES.has(val)) return false;
        if (/^\{.*\}$/.test(val)) return false;   // unreplaced macro, e.g. {campaign}
        return true;
    }
    /* Paid by UTM alone: paid utm_medium or an ad-network utm_source */
    function hasPaidUtm(row) {
        const medium = extractUtmVal(row["utm_medium"], "utm_medium").toLowerCase();
        const source = extractUtmVal(row["utm_source"], "utm_source").toLowerCase();
        return /cpc|ppc|paid|lead-search/.test(medium) || /ads$|adwords/.test(source);
    }
    /* Healthray /ppc/... pages are built for ad campaigns only */
    function isPpcLanding(row) { return /^\/ppc\//i.test(getPageName(row)); }
    /* Ad click id - Google (gclid / gbraid / wbraid) or Facebook / Instagram (fbclid), in its own field or on the landing URL */
    function hasAdClickId(row) {
        if (String(row["gclid"] ?? "").trim() || String(row["fbclid"] ?? "").trim()) return true;
        return /[?&](gclid|gbraid|wbraid|fbclid)=/i.test(site().pageKeys.map(k => row[k] || "").join(" "));
    }
    function getAdType(row) {
        return site().isAds(row) ? "Ads" : "Organic";
    }

    /* Build [{ value, count }] from a set of rows for a given dimension */
    function buildBreakdown(rows, dimension) {
        const map = {};
        rows.forEach(row => {
            const d = D(row);
            let key;
            if (dimension === "date") key = d.date;
            else if (dimension === "page") key = d.page;
            else if (dimension === "adtype") key = d.adtype;
            else if (dimension === "leadtype") key = row["lead-type"] || "(unknown)";
            else if (dimension === "utm_campaign") key = d.campaign;
            else if (dimension === "utm_source") key = d.source;
            else key = extractUtmVal(row[dimension], dimension).trim() || "(none)";
            map[key] = (map[key] || 0) + 1;
        });

        const entries = Object.entries(map).map(([value, count]) => ({ value, count }));

        if (dimension === "date") {
            // Sort newest first
            entries.sort((a, b) => (b.value > a.value ? 1 : b.value < a.value ? -1 : 0));
        } else if (dimension === "page") {
            // A → Z so a page is easy to find when ticking several; "(unknown)" goes last
            entries.sort((a, b) => (a.value === "(unknown)") - (b.value === "(unknown)") || a.value.localeCompare(b.value, undefined, { sensitivity: "base", numeric: true }));
        } else {
            entries.sort((a, b) => b.count - a.count);
        }
        return entries;
    }

    /* RENDER ALL  (called once per loadData) */
    function renderAll(data, opts = {}) {
        allRows = normalizeRows(data.rows || []);
        allRowIndex = new Map(allRows.map((r, i) => [r, i]));
        allColumns = siteColumns(data.allColumns || [], allRows);

        /* Split off +92 rows first - everything downstream sees originalRows only */
        pk92Rows = allRows.filter(r => isTestLead(r));
        originalRows = allRows.filter(r => !isTestLead(r));

        defaultShowCols = site().defaultShow ? site().defaultShow.filter(c => allColumns.includes(c)) : (data.defaultShow || allColumns);
        dupMeta = analyseDuplicates(originalRows);

        if (visibleCols.size === 0) visibleCols = new Set(defaultShowCols);

        /* New since the last silent reload - highlighted for a few seconds */
        freshRows = opts.prevKeys ? new Set(originalRows.filter(r => !opts.prevKeys.has(leadKey(r)))) : new Set();

        buildPills();
        updateActivePreset();
        renderHead();
        /* Filters, search and sort stay on across reloads and date changes - apply them to the new rows.
           A Date filter for a day outside the new range would show nothing, so it is dropped */
        const fromVal = document.getElementById("from").value, toVal = document.getElementById("to").value;
        if (activeDateFilter && (activeDateFilter < fromVal || activeDateFilter > toVal)) { activeDateFilter = null; updateFilterStrip(); }
        filteredRows = sortRows(computeFilteredRows(originalRows, dupMeta, getActiveFilterState()));
        renderBody();
        renderPk92Panel();
        refreshStats();          // stat cards + breakdown cards
        updatePagination();
    }

    /* ═══ +92 / PAKISTAN-TEST PANEL ═══ Never counted anywhere */
    function renderPk92Panel() {
        document.getElementById("statDupPk92").textContent = pk92Rows.length;
        document.getElementById("pk92PanelCount").textContent =
            `${pk92Rows.length} record${pk92Rows.length === 1 ? "" : "s"}`;

        const body = document.getElementById("pk92PanelBody");
        if (pk92Rows.length === 0) {
            body.innerHTML = `<div class="pk92-empty">No Pakistan / test records in this date range.</div>`;
            return;
        }

        body.innerHTML = `<table class="pk92-table"><thead><tr>
                ${site().pk92Cols.map(([label]) => `<th>${label}</th>`).join("")}<th>Page</th>
            </tr></thead><tbody>` +
            pk92Rows.map(row => `<tr>
                ${site().pk92Cols.map(([, col]) => `<td>${esc(rawValue(col, row) || "-")}</td>`).join("")}
                <td>${esc(getPageName(row))}</td>
            </tr>`).join("") +
            `</tbody></table>`;
    }

    /* ═══ ACTIVE FILTER STATE + UNIFIED FILTERING ═══ Same filter for both periods */
    function hasActiveFilters(state) {
        return !!(state.keyword || (state.dupFilters && state.dupFilters.size) || state.source || state.campaign || state.date || state.page || state.adtype || state.leadtype || state.intl || state.bigBed || state.country);
    }

    function getActiveFilterState() {
        return {
            keyword: tableSearch.value.toLowerCase().trim(),
            dupFilters: activeDupFilters,
            source: activeSourceFilter,
            campaign: activeCampaignFilter,
            date: activeDateFilter,
            page: activePageFilter.size ? new Set(activePageFilter) : null,
            adtype: activeAdtypeFilter,
            leadtype: activeLeadtypeFilter,
            intl: activeIntlFilter,
            bigBed: activeBigBedFilter,
            country: activeCountryFilter,
        };
    }

    /* Apply every filter in `state` to `rows`; `meta` holds the dup flags */
    function computeFilteredRows(rows, meta, state) {
        let out = [...rows];

        if (state.keyword) {
            out = out.filter(row => haystack(row).includes(state.keyword));
        }

        if (state.dupFilters && state.dupFilters.size > 0) {
            out = out.filter(row => {
                const m = meta.get(row);
                if (!m) return false;
                for (const t of state.dupFilters) if (m[t]) return true;
                return false;
            });
        }

        if (state.source) {
            out = out.filter(row => D(row).source === state.source);
        }
        if (state.campaign) {
            out = out.filter(row => D(row).campaign === state.campaign);
        }
        if (state.date) {
            out = out.filter(row => D(row).date === state.date);
        }
        if (state.page) {
            out = out.filter(row => state.page.has(D(row).page));
        }
        if (state.adtype) {
            out = out.filter(row => D(row).adtype === state.adtype);
        }
        if (state.leadtype) {
            out = out.filter(row => row["lead-type"] === state.leadtype);
        }
        if (state.intl) {
            out = out.filter(row => D(row).intl);
        }
        if (state.bigBed) {
            out = out.filter(isBigBedLead);
        }
        if (state.country) {
            out = out.filter(row => D(row).intl && D(row).country === state.country);
        }
        return out;
    }

    /* ═══ REFRESH STATS ═══ After every filter change / comparison load */
    function refreshStats() {
        const fromVal = document.getElementById("from").value;
        const toVal = document.getElementById("to").value;
        updateDateToggle();
        document.getElementById("tableHdrMeta").textContent = fromVal === toVal ? prettyDate(fromVal) : `${prettyDate(fromVal)} → ${prettyDate(toVal)}`;

        const state = getActiveFilterState();

        document.getElementById("statTotal").textContent = filteredRows.length;
        const uniqueCount = countUniquePeople(filteredRows);
        const repeats = filteredRows.length - uniqueCount;
        document.getElementById("statUniqueVal").textContent = uniqueCount;
        /* Only shown when some leads are repeats - "209 unique people" under 209 says nothing */
        const uniqueEl = document.getElementById("statUnique");
        uniqueEl.hidden = repeats <= 0;
        uniqueEl.title = `${filteredRows.length} submissions from ${uniqueCount} people - ${repeats} ${repeats === 1 ? "is a repeat" : "are repeats"} (same email or phone in these dates)`;
        refreshTodayCard();
        document.getElementById("tableHdrCount").textContent = filteredRows.length;

        /* Dup counts use every other filter, not the dup toggles */
        const nonDupState = { ...state, dupFilters: new Set() };
        const scopedRows = computeFilteredRows(originalRows, dupMeta, nonDupState);
        const dupEmailCount = scopedRows.filter(row => dupMeta.get(row)?.email).length;
        const dupPhoneCount = scopedRows.filter(row => dupMeta.get(row)?.phone).length;
        const dupTimeCount = scopedRows.filter(row => dupMeta.get(row)?.time).length;
        document.getElementById("statDupEmail").textContent = dupEmailCount;
        document.getElementById("statDupPhone").textContent = dupPhoneCount;
        document.getElementById("statDupTime").textContent = dupTimeCount;
        /* Dropdown button shows rows flagged by ANY of the three */
        const dupAnyCount = scopedRows.filter(row => { const m = dupMeta.get(row); return m && (m.email || m.phone || m.time); }).length;
        document.getElementById("statDupAny").textContent = dupAnyCount;
        document.getElementById("dupDdToggle").classList.toggle("has-dups", dupAnyCount > 0);

        /* Outside India count: every other filter applies */
        const nonIntlState = { ...state, intl: false, country: null };
        const scopedForIntl = computeFilteredRows(originalRows, dupMeta, nonIntlState);
        const intlRows = scopedForIntl.filter(row => D(row).intl);
        const intlCount = intlRows.length;
        document.getElementById("statOutsideIndia").textContent = intlCount;
        renderIntlCountries(intlRows);

        /* 100+ Beds count: same scoping as Outside India */
        const nonBigBedState = { ...state, bigBed: false };
        const bigBedRows = computeFilteredRows(originalRows, dupMeta, nonBigBedState).filter(isBigBedLead);
        const bigBedCount = bigBedRows.length;
        const xlCount = bigBedRows.filter(r => bedTier(r) === "xl").length;
        document.getElementById("statBigBed").textContent = bigBedCount;
        document.getElementById("statBigBedLg").textContent = bigBedCount - xlCount;
        document.getElementById("statBigBedXl").textContent = xlCount;
        document.getElementById("cardBigBed").classList.toggle("has-leads", bigBedCount > 0);

        /* Breakdown cards from filteredRows */
        refreshBreakdownCard("bc-campaign", "utm_campaign", "campaign", activeCampaignFilter);
        refreshBreakdownCard("bc-source", "utm_source", "source", activeSourceFilter);
        refreshBreakdownCard("bc-date", "date", "date", activeDateFilter);
        refreshBreakdownCard("bc-page", "page", "page", activePageFilter, true);
        refreshBreakdownCard("bc-adtype", "adtype", "adtype", activeAdtypeFilter);
        if (site().leadType) refreshBreakdownCard("bc-leadtype", "leadtype", "leadtype", activeLeadtypeFilter);
    }

    /* Outside India card: every country as a chip */
    function renderIntlCountries(rows) {
        const wrap = document.getElementById("statIntlCountries");
        const hint = document.getElementById("statIntlHint");
        const counts = {};
        rows.forEach(r => { const c = phoneCountry(getPhone(r)); counts[c] = (counts[c] || 0) + 1; });
        /* Every country, most leads first; "Other" (unknown code) always last */
        const list = Object.entries(counts).sort((a, b) => (a[0] === "Other") - (b[0] === "Other") || b[1] - a[1] || a[0].localeCompare(b[0]));
        wrap.hidden = !list.length;
        hint.hidden = !!list.length;
        wrap.innerHTML = list.map(([c, n]) => {
            const on = c === activeCountryFilter;
            return `<button type="button" class="ic-chip${on ? " active" : ""}" data-country="${esc(c)}" aria-pressed="${on}" title="${on ? "Showing only " + esc(c) + " - click to show all" : "Show only leads from " + esc(c)}">${esc(c)} <b>${n}</b></button>`;
        }).join("");
        wrap.title = list.length ? "Country from the phone dial code · click a country to see its leads" : "";
    }

    /* ═══ TODAY CARD ═══ Today vs yesterday up to the same time */
    function refreshTodayCard() {
        const valEl = document.getElementById("statToday");
        const hintEl = document.getElementById("statTodayHint");
        const now = new Date();
        const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
        const todayStr = ymd(now);
        const y = new Date(now); y.setDate(now.getDate() - 1);
        const yStr = ymd(y);
        const from = document.getElementById("from").value, to = document.getElementById("to").value;

        if (todayStr < from || todayStr > to) {
            valEl.textContent = "-";
            hintEl.textContent = "Today is outside the selected dates";
            return;
        }
        const pool = yesterdayRows ? originalRows.concat(yesterdayRows) : originalRows;
        const todayCount = pool.filter(r => D(r).date === todayStr).length;
        valEl.textContent = todayCount;

        /* Yesterday is known if it's in the loaded range or loadYesterday() fetched it */
        const haveYesterday = yStr >= from || !!yesterdayRows;
        if (!haveYesterday) { hintEl.textContent = "Leads since midnight"; return; }
        const cutoff = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
        const yCount = pool.filter(r => {
            if (D(r).date !== yStr) return false;
            const d = parseSubmitTime(r["submit_time"]);
            return d && d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds() <= cutoff;
        }).length;
        hintEl.textContent = `${yCount} by this time yesterday`;
    }

    /* ═══ REFRESH BREAKDOWN CARD ═══ Items + counts (no vs-previous badges - removed 2026-12-16) */
    /* multi: counts ignore the card's own filter, so several can be picked */
    function refreshBreakdownCard(cardId, dimension, filterKey, activeVal, multi = false) {
        const card = document.getElementById(cardId);
        const list = card.querySelector(".breakdown-list");
        const uniq = card.querySelector(".breakdown-unique");

        let curRows = filteredRows;
        if (multi) {
            const scope = { ...getActiveFilterState(), [filterKey]: null };
            curRows = computeFilteredRows(originalRows, dupMeta, scope);
        }

        const items = buildBreakdown(curRows, dimension);
        uniq.textContent = multi && activeVal.size ? `${activeVal.size} selected · ${items.length} unique` : `${items.length} unique`;

        const isDate = dimension === "date";
        const maxCount = Math.max(1, ...items.map(i => i.count));
        list.innerHTML = items.map(({ value, count }) => {
            const isNone = value === "(none)" || value === "(unknown)";
            const isAct = multi ? activeVal.has(value) : value === activeVal;
            /* Date Wise rows get a volume bar */
            const barHtml = isDate
                ? `<span class="bi-bar" aria-hidden="true"><i style="width:${Math.round(count / maxCount * 100)}%"></i></span>`
                : "";
            const label = isNone ? `<em>${value}</em>` : isDate ? esc(dayLabel(value)) : esc(value);

            return `<div class="breakdown-item${isAct ? " active" : ""}"
                         data-filter-key="${filterKey}"
                         data-value="${esc(value)}">
                        <span class="bi-label">${label}</span>
                        ${barHtml}
                        <span class="bi-count">${count}</span>
                    </div>`;
        }).join("");

        list.querySelectorAll(".breakdown-item").forEach(item => {
            item.addEventListener("click", () => onBreakdownItemClick(item, filterKey, list));
        });

        list.classList.toggle("open", breakdownOpen[filterKey]);
    }

    /* Single click handler for breakdown list items */
    function onBreakdownItemClick(item, filterKey, list) {
        const val = item.dataset.value;

        /* Toggle the filter for this key */
        if (filterKey === "campaign") activeCampaignFilter = activeCampaignFilter === val ? null : val;
        if (filterKey === "source") activeSourceFilter = activeSourceFilter === val ? null : val;
        if (filterKey === "date") activeDateFilter = activeDateFilter === val ? null : val;
        if (filterKey === "page") { if (activePageFilter.has(val)) activePageFilter.delete(val); else activePageFilter.add(val); }
        if (filterKey === "adtype") activeAdtypeFilter = activeAdtypeFilter === val ? null : val;
        if (filterKey === "leadtype") activeLeadtypeFilter = activeLeadtypeFilter === val ? null : val;

        updateFilterStrip();

        /* Rebuild filteredRows, then refresh all cards */
        applyFilters();
    }

    /* ═══ FILTER STRIP ═══ */
    const dupLabels = { email: "Dup Email", phone: "Dup Phone", time: "Same Time" };

    function updateFilterStrip() {
        /* Each chip removes only its own filter */
        const chips = [];
        activeDupFilters.forEach(t => chips.push({ label: dupLabels[t], onRemove: () => toggleDupFilter(t) }));
        if (activeCampaignFilter) chips.push({ label: `Campaign: ${activeCampaignFilter}`, onRemove: () => { activeCampaignFilter = null; updateFilterStrip(); applyFilters(); } });
        if (activeSourceFilter) chips.push({ label: `Source: ${activeSourceFilter}`, onRemove: () => { activeSourceFilter = null; updateFilterStrip(); applyFilters(); } });
        if (activeDateFilter) chips.push({ label: `Date: ${dayLabel(activeDateFilter)}`, onRemove: () => { activeDateFilter = null; updateFilterStrip(); applyFilters(); } });
        activePageFilter.forEach(p => chips.push({ label: `Page: ${p}`, onRemove: () => { activePageFilter.delete(p); updateFilterStrip(); applyFilters(); } }));
        if (activeAdtypeFilter) chips.push({ label: `Type: ${activeAdtypeFilter}`, onRemove: () => { activeAdtypeFilter = null; updateFilterStrip(); applyFilters(); } });
        if (activeLeadtypeFilter) chips.push({ label: `Lead: ${activeLeadtypeFilter}`, onRemove: () => { activeLeadtypeFilter = null; updateFilterStrip(); applyFilters(); } });
        if (activeIntlFilter) chips.push({ label: "Outside India", onRemove: () => toggleIntlFilter() });
        if (activeBigBedFilter) chips.push({ label: "100+ Beds", onRemove: () => toggleBigBedFilter() });
        if (activeCountryFilter) chips.push({ label: `Country: ${activeCountryFilter}`, onRemove: () => setCountryFilter(null) });

        if (chips.length === 0) {
            filterStrip.classList.remove("visible");
            filterChips.innerHTML = "";
            return;
        }

        filterStrip.classList.add("visible");
        filterChips.innerHTML = chips.map((c, i) =>
            `<span class="filter-chip" data-idx="${i}">${esc(c.label)}<button type="button" aria-label="Remove filter">✕</button></span>`
        ).join("");
        filterChips.querySelectorAll(".filter-chip").forEach((el, i) => {
            el.querySelector("button").addEventListener("click", () => chips[i].onRemove());
        });
    }

    /* ═══ DUP FILTER TOGGLE ═══ Email / Phone / Same Time combine with OR */
    function toggleDupFilter(type) {
        if (activeDupFilters.has(type)) activeDupFilters.delete(type);
        else activeDupFilters.add(type);
        ["email", "phone", "time"].forEach(t =>
            document.getElementById(`cardDup${cap(t)}`).classList.toggle("active-filter", activeDupFilters.has(t))
        );
        document.getElementById("dupDdToggle").classList.toggle("active", activeDupFilters.size > 0);
        updateFilterStrip();
        applyFilters();
    }

    /* Outside India: plain AND filter, not part of the dup OR-set */
    function toggleIntlFilter() {
        activeIntlFilter = !activeIntlFilter;
        document.getElementById("cardOutsideIndia").classList.toggle("active-filter", activeIntlFilter);
        updateFilterStrip();
        applyFilters();
    }

    /* 100+ Beds toggle - plain AND filter, same as Outside India */
    function toggleBigBedFilter() {
        activeBigBedFilter = !activeBigBedFilter;
        document.getElementById("cardBigBed").classList.toggle("active-filter", activeBigBedFilter);
        updateFilterStrip();
        applyFilters();
    }

    /* Country chip filter - plain AND filter like Outside India */
    function setCountryFilter(country) {
        activeCountryFilter = country;
        updateFilterStrip();
        applyFilters();
    }

    function clearAllFilters() {
        activeDupFilters.clear();
        activeCampaignFilter = null;
        activeSourceFilter = null;
        activeDateFilter = null;
        activePageFilter.clear();
        activeAdtypeFilter = null;
        activeLeadtypeFilter = null;
        activeIntlFilter = false;
        activeBigBedFilter = false;
        activeCountryFilter = null;
        ["email", "phone", "time"].forEach(t =>
            document.getElementById(`cardDup${cap(t)}`).classList.remove("active-filter")
        );
        document.getElementById("dupDdToggle").classList.remove("active");
        document.getElementById("cardOutsideIndia").classList.remove("active-filter");
        document.getElementById("cardBigBed").classList.remove("active-filter");
        updateFilterStrip();
    }

    function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

    /* ═══ APPLY ALL FILTERS ═══ Same state for current and previous period */
    function applyFilters() {
        const state = getActiveFilterState();
        filteredRows = sortRows(computeFilteredRows(originalRows, dupMeta, state));

        renderBody();
        refreshStats();
        updatePagination();
    }

    /* ═══ COLUMN PILLS ═══ */
    function buildPills() {
        colPills.innerHTML = allColumns.map(col => `
            <span class="col-pill ${visibleCols.has(col) ? "active" : ""}" data-col="${esc(col)}">
                ${esc(formatCol(col))}
            </span>`).join("");

        colPills.querySelectorAll(".col-pill").forEach(pill => {
            pill.addEventListener("click", () => {
                const col = pill.dataset.col;
                if (visibleCols.has(col)) visibleCols.delete(col);
                else visibleCols.add(col);
                applyVisibility();
            });
        });
    }

    /* ═══ APPLY VISIBILITY ═══ */
    /* Up to WIDE_COL_LIMIT columns fit the card; more → natural widths + horizontal scroll */
    const WIDE_COL_LIMIT = 11;
    function updateTableMode() {
        const wide = getVisibleCols().length > WIDE_COL_LIMIT;
        mainTable.classList.toggle("wide", wide);
        mainTable.classList.toggle("bed-shown", !!site().bedCol && visibleCols.has(site().bedCol));
        mainTable.closest(".table-wrap").classList.toggle("wide", wide);
    }

    /* Highlight the preset matching the visible columns */
    function updateActivePreset() {
        const compactCols = site().compactCols.filter(c => allColumns.includes(c));
        const presets = {
            btnCompact: compactCols.length ? compactCols : defaultShowCols,
            btnReset: defaultShowCols,
            btnShowAll: allColumns,
            btnHideAll: [],
        };
        let matched = false;
        Object.entries(presets).forEach(([id, cols]) => {
            const isMatch = !matched && cols.length === visibleCols.size && cols.every(c => visibleCols.has(c));
            if (isMatch) matched = true;
            document.getElementById(id).classList.toggle("active", isMatch);
        });
    }

    function applyVisibility() {
        updateTableMode();
        updateActivePreset();
        colPills.querySelectorAll(".col-pill").forEach(pill => {
            pill.classList.toggle("active", visibleCols.has(pill.dataset.col));
        });
        tableHead.querySelectorAll("th[data-col]").forEach(th => {
            th.style.display = visibleCols.has(th.dataset.col) ? "" : "none";
        });
        tableBody.querySelectorAll("td[data-col]").forEach(td => {
            td.style.display = visibleCols.has(td.dataset.col) ? "" : "none";
        });
    }

    /* ═══ RENDER HEAD (all columns sortable - click cycles asc/desc) ═══ */
    function renderHead() {
        updateTableMode();
        tableHead.innerHTML = "<tr>" +
            allColumns.map(col => {
                const isSortCol = sortState.col === col;
                const dirCls = isSortCol ? (sortState.dir === 1 ? " sort-asc" : " sort-desc") : "";
                const ind = isSortCol ? (sortState.dir === 1 ? "▲" : "▼") : "⇅";
                return `<th data-col="${esc(col)}" class="sortable${dirCls}" style="${visibleCols.has(col) ? "" : "display:none"}">${esc(formatCol(col))}<span class="sort-ind">${ind}</span></th>`;
            }).join("") + "</tr>";

        tableHead.querySelectorAll("th[data-col]").forEach(th => {
            th.addEventListener("click", () => onSortClick(th.dataset.col));
        });
    }

    function onSortClick(col) {
        if (sortState.col === col) sortState.dir = -sortState.dir;
        else { sortState.col = col; sortState.dir = 1; }
        filteredRows = sortRows(filteredRows);
        renderHead();
        renderBody();
    }

    /* Numeric compare when both parse as numbers, else case-insensitive text */
    const collator = new Intl.Collator(undefined, { sensitivity: "base" });
    function sortRows(rows) {
        if (!sortState.col) return rows;
        const col = sortState.col, dir = sortState.dir;
        return [...rows].sort((a, b) => {
            const av = a[col] == null ? "" : a[col];
            const bv = b[col] == null ? "" : b[col];
            const an = Number(av), bn = Number(bv);
            const bothNumeric = av !== "" && bv !== "" && !isNaN(an) && !isNaN(bn);
            const cmp = bothNumeric ? (an - bn) : collator.compare(String(av), String(bv));
            return cmp * dir;
        });
    }

    /* ═══ RENDER BODY ═══ */
    /* +92 rows show inline, highlighted, but never counted */
    function buildDisplayRows() {
        const pkShown = new Set(computeFilteredRows(pk92Rows, new Map(), getActiveFilterState()));
        const counted = new Set(filteredRows);
        displayRows = sortRows(allRows.filter(r => counted.has(r) || pkShown.has(r)));
    }

    function renderBody() {
        buildDisplayRows();
        renderedCount = 0;
        tableBody.innerHTML = "";
        mobileCardsEl.innerHTML = "";
        if (displayRows.length === 0) {
            mainTable.style.display = "none";
            emptyState.classList.add("visible");
            moreBar.hidden = true;
            return;
        }
        mainTable.style.display = "";
        emptyState.classList.remove("visible");
        appendRows();
    }

    /* ═══ PROGRESSIVE RENDERING ═══ RENDER_CHUNK rows at a time, more on scroll or "Show more" */
    function appendRows() {
        if (renderedCount >= displayRows.length) return;
        const next = displayRows.slice(renderedCount, renderedCount + RENDER_CHUNK);
        if (cardsMq.matches) mobileCardsEl.insertAdjacentHTML("beforeend", next.map(cardHtml).join(""));
        else tableBody.insertAdjacentHTML("beforeend", next.map(rowHtml).join(""));
        renderedCount += next.length;
        const left = displayRows.length - renderedCount;
        moreBar.hidden = left <= 0;
        if (left > 0) moreBtn.textContent = `Show ${Math.min(RENDER_CHUNK, left)} more · ${left.toLocaleString()} left`;
    }

    function rowHtml(row) {
        const rowIdx = rowIndex(row);
        const isPk = isTestLead(row);
        const dup = dupMeta.get(row) || {};
        const bigBed = isPk ? null : bedTier(row);
        const rowCls = isPk ? "dup-pk92" : bigBed ? `big-bed ${bigBed}` : dup.email ? "dup-email" : dup.phone ? "dup-phone" : dup.time ? "dup-time" : "";

        const cells = allColumns.map(col => {
            const hidden = !visibleCols.has(col);
            const isName = col === "your-name";
            const isEmailCol = col === "your-email";
            const isPhoneCol = col === site().phoneCol;
            const isTimeCol = col === "submit_time";
            const isBedCol = col === site().bedCol;

            let cellDupCls = "", dupTag = "", cellHtml = null;
            /* Duplicate email / phone: value on line 1, "DUP (3)" + other times on line 2 */
            const dupType = isEmailCol && dup.email ? "email" : isPhoneCol && dup.phone ? "phone" : null;
            if (dupType) {
                const group = dup.groups[dupType];
                cellDupCls = `dup-cell-${dupType}`;
                cellHtml = `<span class="dup-val">${formatCell(col, row[col])}</span><span class="dup-meta">${dupTagHtml(row, dupType, group)}${dupAlsoHtml(row, group)}</span>`;
            }
            if (isTimeCol && dup.time) { cellDupCls = "dup-cell-time"; dupTag = dupTagHtml(row, "time", dup.groups.time); }
            if (isBedCol && bigBed) { cellDupCls = "bigbed-cell"; cellHtml = `<span class="bed-pill ${bigBed}">${esc(rawValue(col, row))}</span>`; }
            /* bed_size also holds billing-software answers ("Marg") - tag them */
            if (isBedCol && !bigBed && isSoftwareAnswer(rawValue(col, row))) cellHtml = `${esc(rawValue(col, row))}<span class="soft-tag">Software</span>`;
            /* Name badge - CSS shows it only while the Bed Size column is hidden */
            /* Name + badge in one flex row: name ellipsises, badge never clips */
            if (isName && bigBed) cellHtml = `<span class="nm-wrap">${formatCell(col, row[col])}${bigBedBadge(bigBed, row)}</span>`;
            if (isPhoneCol && isPk) { cellDupCls = "dup-cell-pk92"; dupTag = `<span class="dup-tag pk92" title="Pakistan / Test - not counted in totals or analytics">PK/Test</span>`; }

            const cls = [tdClass(col), cellDupCls, isName ? "lead-name-link" : ""].filter(Boolean).join(" ");
            const rowAttr = isName ? ` data-row="${rowIdx}"` : "";
            return `<td data-col="${esc(col)}"${rowAttr} class="${cls}" title="${esc(rawValue(col, row))}" style="${hidden ? "display:none" : ""}">${cellHtml ?? formatCell(col, row[col])}${dupTag}</td>`;
        }).join("");

        return `<tr class="${rowCls}${freshRows.has(row) ? " is-new" : ""}">${cells}</tr>`;
    }

    /* ═══ MOBILE CARD-PER-ROW VIEW ═══ Same data as the table; CSS picks which shows */

    function cardHtml(row) {
        const rowIdx = rowIndex(row);
        const isPk = isTestLead(row);
        const dup = dupMeta.get(row) || {};
        const bigBed = isPk ? null : bedTier(row);
        const rowCls = isPk ? "dup-pk92" : bigBed ? `big-bed ${bigBed}` : dup.email ? "dup-email" : dup.phone ? "dup-phone" : dup.time ? "dup-time" : "";
        const tags = [
            isPk ? `<span class="dup-tag pk92">PK/Test</span>` : "",
            bigBed ? bigBedBadge(bigBed, row) : "",
            ...DUP_TYPES.map(t => dup[t] ? dupTagHtml(row, t, dup.groups[t]) : ""),
        ].join("");
        const rowsHtml = site().mobileFields.filter(c => allColumns.includes(c)).map(c => {
            const dupType = c === "your-email" ? "email" : c === site().phoneCol ? "phone" : null;
            const also = dupType && dup[dupType] ? dupAlsoHtml(row, dup.groups[dupType]) : "";
            return `<div class="m-card-row"><span class="k">${esc(formatCol(c))}</span><span class="v">${formatValue(c, row[c])}${also}</span></div>`;
        }).join("");

        return `<div class="m-card ${rowCls}${freshRows.has(row) ? " is-new" : ""}">
            <div class="m-card-hdr">
                <span class="m-card-name" data-row="${rowIdx}">${esc(row["your-name"] || row["your-email"] || "(no name)")}</span>
                <div class="m-card-tags">${tags}</div>
            </div>
            ${rowsHtml}
        </div>`;
    }

    moreBtn.addEventListener("click", appendRows);
    /* Desktop: add the next chunk before the table's end */
    const tableWrapEl = mainTable.closest(".table-wrap");
    tableWrapEl.addEventListener("scroll", () => {
        if (!cardsMq.matches && tableWrapEl.scrollTop + tableWrapEl.clientHeight > tableWrapEl.scrollHeight - 600) appendRows();
    }, { passive: true });
    /* Cards: add the next chunk when "Show more" nears the screen */
    new IntersectionObserver(entries => {
        if (cardsMq.matches && entries.some(en => en.isIntersecting)) appendRows();
    }, { rootMargin: "600px 0px" }).observe(moreBar);
    cardsMq.addEventListener("change", () => { if (allRows.length) renderBody(); });

    document.getElementById("mobileCards").addEventListener("click", e => {
        if (openFromDupTag(e)) return;
        const el = e.target.closest(".m-card-name");
        if (!el) return;
        const idx = Number(el.dataset.row);
        const row = allRows[idx];
        if (row) openLeadModal(row);
    });

    /* ═══ LEAD DETAIL MODAL ═══ */
    const leadModal = document.getElementById("leadModal");
    const leadModalBox = leadModal.querySelector(".modal");
    const leadModalBody = document.getElementById("leadModalBody");
    const leadModalSub = document.getElementById("leadModalSub");

    /* "DUP (3)" buttons → lead details with duplicates highlighted */
    function openFromDupTag(e) {
        const btn = e.target.closest("[data-dup-row]");
        if (!btn) return false;
        const row = allRows[Number(btn.dataset.dupRow)];
        if (row) openLeadModal(row, { flashDups: true });
        return true;
    }

    tableBody.addEventListener("click", function (e) {
        if (openFromDupTag(e)) return;
        const cell = e.target.closest('td[data-col="your-name"]');
        if (!cell) return;
        const idx = Number(cell.dataset.row);
        const row = allRows[idx];
        if (row) openLeadModal(row);
    });

    document.getElementById("leadModalClose").addEventListener("click", closeLeadModal);
    leadModal.addEventListener("click", e => { if (e.target === leadModal) closeLeadModal(); });
    document.addEventListener("keydown", e => {
        if (!leadModal.classList.contains("visible")) return;
        if (e.key === "Escape") closeLeadModal();
        else if (e.key === "ArrowLeft") stepLead(-1);
        else if (e.key === "ArrowRight") stepLead(1);
    });
    document.getElementById("leadModalPrev").addEventListener("click", () => stepLead(-1));
    document.getElementById("leadModalNext").addEventListener("click", () => stepLead(1));
    document.getElementById("leadModalEmptyToggle").addEventListener("click", () => {
        showEmptyFields = !showEmptyFields;
        if (currentLeadRow) openLeadModal(currentLeadRow);
    });

    const leadModalCopy = document.getElementById("leadModalCopy");
    let currentLeadRow = null;

    leadModalCopy.addEventListener("click", () => {
        if (!currentLeadRow) return;
        copyText(leadToText(currentLeadRow)).then(ok => {
            if (!ok) { showToast("Could not copy to clipboard", "error"); return; }
            showToast("Lead details copied. Paste into Teams / Slack", "success");
            leadModalCopy.classList.add("copied");
            leadModalCopy.querySelector("span").textContent = "Copied";
            setTimeout(() => {
                leadModalCopy.classList.remove("copied");
                leadModalCopy.querySelector("span").textContent = "Copy";
            }, 1800);
        });
    });

    // Shared fields in order, matched by label (so your-name / your_name both work)

    // Plain "Label: value" lines (empty fields skipped) - pastes cleanly into Teams and Slack.
    function leadToText(row) {
        const lines = site().copyFields
            .map(label => allColumns.find(c => formatCol(c).toLowerCase() === label.toLowerCase()))
            .filter(Boolean)
            .map(col => [formatCol(col), col === site().phoneCol ? formatPhone(rawValue(col, row)) : rawValue(col, row)])
            .filter(([, v]) => v !== "")
            .map(([k, v]) => `${k}: ${v}`);
        return ["Lead Details", "------------", ...lines].join("\n");
    }

    function copyText(text) {
        if (navigator.clipboard && window.isSecureContext) {
            return navigator.clipboard.writeText(text).then(() => true, () => legacyCopy(text));
        }
        return Promise.resolve(legacyCopy(text));
    }

    // Fallback when navigator.clipboard is unavailable (plain HTTP / LAN IP)
    function legacyCopy(text) {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.setAttribute("readonly", "");
        ta.style.cssText = "position:fixed;top:0;left:0;opacity:0;";
        document.body.appendChild(ta);
        ta.select();
        let ok = false;
        try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
        document.body.removeChild(ta);
        return ok;
    }

    /* Field groups, checked in order ("page-name" → Source, not Contact) */
    const LEAD_GROUPS = [["contact", "Contact"], ["org", "Organisation"], ["source", "Source & Campaign"], ["meta", "Submission"]];
    function fieldGroup(col) {
        if (/^utm_|url|page|handl|gclid|fbclid|click_id|matchtype|ref$/i.test(col)) return "source";
        if (/business|bed|qualifier|speciality|lab|partner|hospitals|college|role|website|company|use-case|employees|minutes|message|text|lead-type/i.test(col)) return "org";
        if (/name|number|phone|email|city|state|country/i.test(col)) return "contact";
        return "meta";
    }
    let showEmptyFields = false;

    /* Gmail compose - mailto: fails without a desktop mail app */
    function gmailCompose(to) { return `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(String(to).trim())}`; }

    function isEmptyValue(v) { return v == null || v === "" || (Array.isArray(v) && v.length === 0); }

    /* Modal values: email / phone / URLs become links */
    function leadValueHtml(col, row) {
        const v = row[col];
        if (isEmptyValue(v)) return formatValue(col, v);
        const str = Array.isArray(v) ? v.join(", ") : String(v);
        if (col.includes("email")) return `<a href="${gmailCompose(str)}" target="_blank" rel="noopener" title="Write in Gmail">${esc(str)}</a>`;
        if (col === site().phoneCol) return `<a href="${esc(telHref(str))}">${esc(formatPhone(str))}</a>`;
        if (col === site().bedCol && bedTier(row)) return `<span class="bed-pill ${bedTier(row)}">${esc(str)}</span>`;
        if (col === site().bedCol && isSoftwareAnswer(str)) return `${esc(str)}<span class="soft-tag">Software</span>`;
        if (col === "submit_time") return formatSubmitTime(str) || esc(str);
        if (/^https?:\/\//i.test(str)) {
            /* Show host + path only; full URL stays in href/title */
            const m = str.match(/^https?:\/\/(?:www\.)?([^/?#]+)([^?#]*)([?#].*)?$/i);
            const label = m ? m[1] + (m[2] || "/") + (m[3] ? " …" : "") : str;
            return `<a href="${esc(str)}" target="_blank" rel="noopener" title="${esc(str)}">${esc(label)}</a>`;
        }
        return formatValue(col, v);
    }

    function leadInitials(row) {
        const src = String(row["your-name"] || row["your-email"] || "?").trim();
        const words = src.replace(/^(dr|mr|mrs|ms)\.?\s+/i, "").split(/[\s@._-]+/).filter(Boolean);
        return ((words[0] || "?")[0] + (words.length > 1 ? words[1][0] : "")).toUpperCase();
    }

    /* Contact actions; WhatsApp treats a bare 10-digit number as +91 */
    function leadActionsHtml(row) {
        const phone = String(getPhone(row) || "").trim();
        const digits = phone.replace(/\D/g, "");
        const email = String(row["your-email"] || "").trim();
        const acts = [];
        if (digits.length >= 8) {
            acts.push(`<a class="m-act call" href="${esc(telHref(phone))}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.9v3a2 2 0 01-2.2 2 19.8 19.8 0 01-8.6-3.1 19.5 19.5 0 01-6-6A19.8 19.8 0 012.1 4.2 2 2 0 014.1 2h3a2 2 0 012 1.7c.1.9.4 1.8.7 2.7a2 2 0 01-.5 2.1L8 9.8a16 16 0 006 6l1.3-1.3a2 2 0 012.1-.4c.9.3 1.8.6 2.7.7a2 2 0 011.7 2z"/></svg>Call</a>`);
            acts.push(`<a class="m-act wa" href="https://wa.me/${phoneKey(phone) || digits}" target="_blank" rel="noopener"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.4 8.4 0 01-12.4 7.4L3 21l2.1-5.4A8.5 8.5 0 1121 11.5z"/></svg>WhatsApp</a>`);
        }
        if (email) acts.push(`<a class="m-act mail" href="${gmailCompose(email)}" target="_blank" rel="noopener" title="Write in Gmail"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="M22 6l-10 7L2 6"/></svg>Email</a>`);
        return acts.join("");
    }

    function leadTagsHtml(row) {
        const isPk = isTestLead(row);
        const dup = dupMeta.get(row) || {};
        const tier = isPk ? null : bedTier(row);
        return [
            tier ? bigBedBadge(tier, row) : "",
            isPk ? `<span class="dup-tag pk92">PK / Test</span>` : "",
            dup.email ? `<span class="dup-tag email">Dup email (${dup.groups.email.length})</span>` : "",
            dup.phone ? `<span class="dup-tag phone">Dup phone (${dup.groups.phone.length})</span>` : "",
            dup.time ? `<span class="dup-tag time">Same time (${dup.groups.time.length})</span>` : "",
            isPk ? "" : `<span class="m-tag">${getAdType(row)}</span>`,
        ].join("");
    }

    function stepLead(dir) {
        const i = displayRows.indexOf(currentLeadRow);
        const next = displayRows[i + dir];
        if (i !== -1 && next) openLeadModal(next);
    }

    /* opts.view "compare" = duplicates side by side; opts.flashDups = highlight the list */
    function openLeadModal(row, opts = {}) {
        currentLeadRow = row;
        const tier = isTestLead(row) ? null : bedTier(row);

        const avatar = document.getElementById("leadModalAvatar");
        avatar.textContent = leadInitials(row);
        avatar.className = "modal-hdr-icon" + (tier ? ` bigbed ${tier}` : "");
        document.getElementById("leadModalTitle").textContent = row["your-name"] || row["your-email"] || "Lead";
        /* Subtitle: city + when it came in */
        const when = submitTimeParts(row["submit_time"]);
        leadModalSub.textContent = [row["your-city"], when && `${when.abs} (${when.rel})`].filter(Boolean).join("  ·  ") || row["your-email"] || "-";
        document.getElementById("leadModalTags").innerHTML = leadTagsHtml(row);
        document.getElementById("leadModalActions").innerHTML = leadActionsHtml(row);

        /* Prev / next follow the table order (filters + sort) */
        const pos = displayRows.indexOf(row);
        const posEl = document.getElementById("leadModalPos");
        /* A duplicate hidden by filters has no table position */
        posEl.textContent = pos === -1 ? "Filtered out" : `${pos + 1} of ${displayRows.length}`;
        posEl.title = pos === -1 ? "Hidden by the current filters, so ← → are off for this lead" : "";
        document.getElementById("leadModalPrev").disabled = pos <= 0;
        document.getElementById("leadModalNext").disabled = pos === -1 || pos >= displayRows.length - 1;

        const family = dupFamily(row);
        const compare = opts.view === "compare" && family.length > 1;
        leadModalBox.classList.toggle("is-compare", compare);
        /* a column per submission; the table scrolls sideways beyond that */
        leadModalBox.style.maxWidth = compare ? `${Math.min(1180, 200 + family.length * 280)}px` : "";
        leadModalBody.classList.toggle("is-compare", compare);

        const emptyCount = allColumns.filter(c => isEmptyValue(row[c])).length;
        leadModalBody.innerHTML = compare
            ? dupCompareHtml(row, family)
            : (family.length ? dupSectionHtml(row, family, opts.flashDups) : "") + leadFieldsHtml(row);
        leadModalBody.scrollTop = 0;

        const toggle = document.getElementById("leadModalEmptyToggle");
        toggle.hidden = compare || emptyCount === 0;
        toggle.textContent = showEmptyFields ? "Hide empty fields" : `Show ${emptyCount} empty field${emptyCount === 1 ? "" : "s"}`;

        leadModal.classList.add("visible");
    }

    /* The lead's fields in groups: Contact / Organisation / Source & Campaign / Submission */
    function leadFieldsHtml(row) {
        return LEAD_GROUPS.map(([key, title]) => {
            let cols = allColumns.filter(c => fieldGroup(c) === key);
            if (key === "meta") cols = [...cols.filter(c => c === "submit_time"), ...cols.filter(c => c !== "submit_time")];
            const shown = cols.filter(c => showEmptyFields || !isEmptyValue(row[c]));
            if (!shown.length) return "";
            return `<section class="lead-sec">
                <h4>${title}</h4>
                ${shown.map(col => `
                <div class="lead-field${isEmptyValue(row[col]) ? " is-empty" : ""}">
                    <div class="lead-field-label">${esc(formatCol(col))}</div>
                    <div class="lead-field-value">${leadValueHtml(col, row)}</div>
                </div>`).join("")}
            </section>`;
        }).join("");
    }

    function closeLeadModal() {
        leadModal.classList.remove("visible");
    }

    /* ═══ DUPLICATES IN THE LEAD MODAL ═══ Same email / phone / time, oldest first */
    function dupSectionHtml(row, family, flash) {
        const items = family.map((r, i) => {
            const isCur = r === row;
            const p = submitTimeParts(r["submit_time"]);
            const page = getPageName(r);
            const matches = isCur ? "" : DUP_TYPES.filter(t => dupGroup(row, t).includes(r))
                .map(t => `<span class="dup-match ${t}">${DUP_MATCH_LABEL[t]}</span>`).join("");
            return `<li class="dup-item${isCur ? " is-current" : ""}">
                <span class="dup-ord">${i + 1}</span>
                <div class="dup-main">
                    <div class="dup-when"><strong>${esc(p ? p.abs : r["submit_time"] || "Unknown time")}</strong>${p ? `<span>${esc(p.rel)}</span>` : ""}</div>
                    <div class="dup-sub">${esc(r["your-name"] || r["your-email"] || "(no name)")}${page === "(unknown)" ? "" : ` · ${esc(page)}`}</div>
                </div>
                <div class="dup-matches">${matches}</div>
                ${isCur ? `<span class="dup-viewing">Viewing</span>` : `<button type="button" class="dup-open" data-open-row="${rowIndex(r)}">Open</button>`}
            </li>`;
        }).join("");
        return `<section class="dup-sec${flash ? " flash" : ""}" id="leadDupSec">
            <div class="dup-sec-hdr">
                <h4>Duplicates (${family.length})</h4>
                <span class="dup-sec-note">Same email, phone or submit time in the selected dates</span>
                <button type="button" class="dup-compare-btn" data-dup-act="compare">Compare side by side</button>
            </div>
            <ol class="dup-list">${items}</ol>
        </section>`;
    }

    /* Side by side: a column per submission; values equal to the viewed lead are greyed */
    let dupDiffOnly = true;
    const MATCH_NAME = { email: "email", phone: "phone", time: "submit time" };
    function dupCompareHtml(row, family) {
        let diffCount = 0, fieldCount = 0;
        const matchedOn = DUP_TYPES.filter(t => dupGroup(row, t).length > 1).map(t => `<b>${MATCH_NAME[t]}</b>`).join(" + ");
        const body = LEAD_GROUPS.map(([key, title]) => {
            let cols = allColumns.filter(c => fieldGroup(c) === key);
            if (key === "meta") cols = [...cols.filter(c => c === "submit_time"), ...cols.filter(c => c !== "submit_time")];
            const rowsHtml = cols.map(col => {
                if (family.every(r => isEmptyValue(r[col]))) return "";
                fieldCount++;
                const keys = family.map(r => compareKey(col, r));
                const differs = new Set(keys).size > 1;
                if (differs) diffCount++;
                if (dupDiffOnly && !differs) return "";
                const curKey = compareKey(col, row);
                const cells = family.map((r, i) => {
                    const cls = r === row ? "is-current" : keys[i] === curKey ? "same" : "";
                    const tip = cls === "same" ? ` title="Same as the lead you're viewing"` : "";
                    return `<td${cls ? ` class="${cls}"` : ""}${tip}>${leadValueHtml(col, r)}</td>`;
                }).join("");
                return `<tr${differs ? "" : ` class="all-same"`}><th scope="row">${esc(formatCol(col))}</th>${cells}</tr>`;
            }).join("");
            return rowsHtml ? `<tr class="cmp-grp"><th colspan="${family.length + 1}"><span>${title}</span></th></tr>${rowsHtml}` : "";
        }).join("");
        const head = family.map((r, i) => {
            const isCur = r === row;
            const p = submitTimeParts(r["submit_time"]);
            return `<th${isCur ? ` class="is-current"` : ""}><div class="cmp-col">
                <span class="dup-ord">${i + 1}</span>
                <span class="cmp-when">${esc(p ? p.short : r["submit_time"] || "Unknown time")}</span>
                ${isCur ? `<span class="dup-viewing">Viewing</span>` : `<button type="button" class="dup-open" data-open-row="${rowIndex(r)}">Open</button>`}
            </div></th>`;
        }).join("");
        return `<div class="cmp-bar">
                <button type="button" class="cmp-back" data-dup-act="back">‹ Back to details</button>
                <span class="cmp-summary">${family.length} submissions${matchedOn ? ` · Matched on ${matchedOn}` : ""}</span>
                <div class="cmp-seg" role="group" aria-label="Fields to show">
                    <button type="button" data-cmp-mode="diff" aria-pressed="${dupDiffOnly}">Differences <span class="cmp-n">${diffCount}</span></button>
                    <button type="button" data-cmp-mode="all" aria-pressed="${!dupDiffOnly}">All fields <span class="cmp-n">${fieldCount}</span></button>
                </div>
            </div>
            <div class="cmp-legend">Dark text differs from the lead you're viewing · <span class="cmp-legend-same">grey</span> = same value</div>
            <div class="cmp-scroll"><table class="cmp-table">
                <thead><tr><th>Field</th>${head}</tr></thead>
                <tbody>${body || `<tr><td colspan="${family.length + 1}" class="cmp-none">No differences - every field matches. <button type="button" class="cmp-link" data-cmp-mode="all">Show all fields</button></td></tr>`}</tbody>
            </table></div>`;
    }
    /* Same value: case/spacing ignored, phones by digits (+91 / 0 folded) */
    function compareKey(col, row) {
        const v = rawValue(col, row).trim().toLowerCase();
        return col === site().phoneCol ? (phoneKey(v) ?? v) : v;
    }

    /* Duplicates list / compare: open, switch views, "Only differences" */
    leadModalBody.addEventListener("click", e => {
        const open = e.target.closest("[data-open-row]");
        if (open) {
            const r = allRows[Number(open.dataset.openRow)];
            if (r) openLeadModal(r);
            return;
        }
        const mode = e.target.closest("button[data-cmp-mode]");
        if (mode && currentLeadRow) {
            dupDiffOnly = mode.dataset.cmpMode === "diff";
            openLeadModal(currentLeadRow, { view: "compare" });
            return;
        }
        const act = e.target.closest("button[data-dup-act]");
        if (act && currentLeadRow) openLeadModal(currentLeadRow, act.dataset.dupAct === "compare" ? { view: "compare" } : {});
    });

    /* ═══ EXPORT ═══ */
    function getVisibleCols() { return allColumns.filter(c => visibleCols.has(c)); }

    function rawValue(col, row) {
        const v = row[col];
        if (v === null || v === undefined || v === "") return "";
        if (col.startsWith("utm_")) return extractUtmVal(v, col);
        return Array.isArray(v) ? v.join(", ") : String(v);
    }

    /* Export = rows on screen (dates + filters + search), named in the menu and file */
    function activeExportFilters() {
        const parts = [...filterChips.querySelectorAll(".filter-chip")].map(el => el.firstChild.textContent.trim());
        const q = tableSearch.value.trim();
        if (q) parts.push(`Search: ${q}`);
        return parts;
    }
    function updateExportScope() {
        const el = document.getElementById("exportScope");
        const parts = activeExportFilters();
        const n = filteredRows.length;
        el.innerHTML = parts.length
            ? `CSV / JSON export <strong>${n} ${n === 1 ? "row" : "rows"}</strong> matching ${parts.map(p => `<strong>${esc(p)}</strong>`).join(", ")}`
            : `CSV / JSON export <strong>all ${n} ${n === 1 ? "row" : "rows"}</strong> in these dates`;
    }
    /* "report_organic_2026-10-20_2026-10-31.csv" - filters slugged before the dates */
    function exportFileName(label, ext, withFilters = true) {
        const slug = !withFilters ? "" : activeExportFilters()
            .map(p => p.replace(/^(Type|Source|Campaign|Lead|Date|Page|Search|Country):\s*/i, ""))
            .join("_").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
        const fromVal = document.getElementById("from").value;
        const toVal = document.getElementById("to").value;
        return `report${label}${slug ? "_" + slug : ""}_${fromVal}_${toVal}.${ext}`;
    }

    function doExportCSV(rows, isDupOnly) {
        const cols = getVisibleCols();
        const label = isDupOnly ? "_duplicates" : "";
        if (!rows.length) { showToast("No rows to export", "error"); return; }

        const extraCols = isDupOnly ? ["_dup_email", "_dup_phone", "_dup_time"] : [];
        const header = [...cols, ...extraCols].map(csvEsc).join(",");
        const lines = rows.map(row => {
            const dup = dupMeta.get(row) || {};
            const cells = cols.map(c => csvEsc(rawValue(c, row)));
            if (isDupOnly) {
                cells.push(dup.email ? "YES" : "");
                cells.push(dup.phone ? "YES" : "");
                cells.push(dup.time ? "YES" : "");
            }
            return cells.join(",");
        });

        // Duplicates export ignores filters, so its name doesn't list them
        downloadBlob([header, ...lines].join("\r\n"), exportFileName(label, "csv", !isDupOnly), "text/csv;charset=utf-8;");
        showToast(`Exported ${rows.length} rows as CSV`, "success");
    }

    function doExportJSON(rows) {
        const cols = getVisibleCols();
        if (!rows.length) { showToast("No rows to export", "error"); return; }
        const data = rows.map(row => {
            const obj = {};
            cols.forEach(c => { obj[c] = rawValue(c, row) || null; });
            return obj;
        });
        downloadBlob(JSON.stringify(data, null, 2), exportFileName("", "json"), "application/json");
        showToast(`Exported ${rows.length} rows as JSON`, "success");
    }

    function doExportPk92CSV() {
        const cols = site().pk92ExportCols.filter(c => allColumns.includes(c));
        const header = cols.map(csvEsc).join(",");
        const lines = pk92Rows.map(row => cols.map(c => csvEsc(rawValue(c, row))).join(","));
        const fromVal = document.getElementById("from").value;
        const toVal = document.getElementById("to").value;
        downloadBlob([header, ...lines].join("\r\n"), `report_pk92_${fromVal}_${toVal}.csv`, "text/csv;charset=utf-8;");
        showToast(`Exported ${pk92Rows.length} Pakistan/Test rows as CSV`, "success");
    }

    function csvEsc(v) {
        let s = String(v ?? "");
        /* Form input is untrusted: a cell Excel / Sheets would run as a formula (=, @, or +/- followed by
           text, e.g. "=HYPERLINK(...)") gets a leading ' so it stays text. Phone numbers like "+91 98…" are left alone */
        if (/^[=@\t\r]/.test(s) || (/^[+-]/.test(s) && /[^\d\s().+-]/.test(s))) s = "'" + s;
        if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
        return s;
    }

    function downloadBlob(content, filename, mime) {
        const blob = new Blob(["﻿" + content], { type: mime });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url; a.download = filename;
        document.body.appendChild(a); a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    /* ═══ HELPERS ═══ */
    function formatCol(col) {
        const label = site().colLabels?.[col];
        if (label) return label;
        return col.replace(/[_-]/g, " ").replace(/\b\w/g, c => c.toUpperCase());
    }

    function formatValue(col, value) {

        if (value === null || value === undefined || value === "")
            return '<span class="cell-empty">-</span>';
        if (col.startsWith("utm_")) {
            const resolved = extractUtmVal(value, col);
            /* Only the campaign gets a badge - source/medium as plain text so the row has one focal point */
            return col === "utm_campaign"
                ? `<span class="badge">${esc(resolved || value)}</span>`
                : `<span class="utm-plain">${esc(resolved || value)}</span>`;
        }
        if (Array.isArray(value)) return esc(value.join(", "));

        return esc(String(value));
    }

    /* Table-only presentation (the modal keeps full values via formatValue): URLs drop the scheme + host so the useful part - the page path - is what shows before the ellipsis. */
    function formatCell(col, value) {
        if (col === "your-name" && (value == null || String(value).trim() === "")) return `<span class="nm nm-empty">View</span>`;
        if (value === null || value === undefined || value === "") return formatValue(col, value);
        if (col === "your-name") return `<span class="nm">${esc(String(value).trim())}</span>`;
        if (col === "submit_time") {
            const html = formatSubmitTime(value);
            if (html) return html;
        }
        if (col === site().phoneCol) return esc(formatPhone(value));
        if (tdClass(col) === "cell-url" && !Array.isArray(value)) {
            const m = String(value).match(/^https?:\/\/(?:www\.)?([^/?#]+)(.*)$/i);
            if (m) return `<span class="url-path">${esc(m[2] || "/")}</span>`;
        }
        return formatValue(col, value);
    }

    /* Submit Time - exact time to the second, with the day said plainly ("Today" / "Yesterday" / "31 Oct") and how long ago it was underneath. submit_time is the site's local (IST) wall-clock time, read as-is - no timezone shifting. */
    const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    function parseSubmitTime(value) {
        const m = String(value).trim().match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/);
        if (!m) return null;
        return new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0));
    }
    function submitTimeParts(value) {
        const d = parseSubmitTime(value);
        if (!d) return null;
        const now = new Date();
        const dayStart = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
        const dayDiff = Math.round((dayStart(now) - dayStart(d)) / 86400000);
        const pad = n => String(n).padStart(2, "0");
        const time = `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
        const day = dayDiff === 0 ? "Today"
            : dayDiff === 1 ? "Yesterday"
            : `${d.getDate()} ${MONTHS[d.getMonth()]}${d.getFullYear() !== now.getFullYear() ? " " + d.getFullYear() : ""}`;
        return { abs: `${day}, ${time}`, short: `${day} ${time.slice(0, 5)}`, rel: relativeTime(d.getTime()), ts: d.getTime() };
    }
    function formatSubmitTime(value) {
        const p = submitTimeParts(value);
        return p ? `<span class="st-abs">${p.abs}</span><span class="st-rel" data-ts="${p.ts}">${p.rel}</span>` : null;
    }
    function relativeTime(ts) {
        const mins = Math.floor((Date.now() - ts) / 60000);
        if (mins < 1) return "just now";
        if (mins < 60) return `${mins} min ago`;
        const hrs = Math.floor(mins / 60);
        if (hrs < 24) return `${hrs} hr ${mins % 60} min ago`;
        const days = Math.floor(hrs / 24);
        return days === 1 ? `1 day ${hrs % 24} hr ago` : `${days} days ago`;
    }
    /* Keep "x min ago" honest while the page stays open */
    setInterval(() => {
        document.querySelectorAll(".st-rel[data-ts]").forEach(el => { el.textContent = relativeTime(+el.dataset.ts); });
        updateLastUpdated();
    }, 30000);

    /* Indian numbers arrive both as "+917907789041" and "+91 9365981730" - show them one way everywhere */
    function formatPhone(value) {
        const str = String(value ?? "").trim();
        const k = phoneKey(str);
        return k && k.length === 12 && k.startsWith("91") ? `+91 ${k.slice(2)}` : str;
    }
    /* tel: link with the full international number ("+9584550985" would dial Myanmar) */
    function telHref(value) {
        const k = phoneKey(value);
        return "tel:" + (k ? "+" + k : String(value ?? "").replace(/[^\d+]/g, ""));
    }

    /* Bed-size field also collects billing-software answers ("Marg") - true for those */
    function isSoftwareAnswer(v) {
        v = String(v || "").trim();
        return !!v && !/bed|clinic|opd|group/i.test(v);
    }

    function tdClass(col) {
        if (col.includes("email")) return "cell-email";
        if (col.includes("time") || col.includes("date")) return "cell-time";
        if (col.includes("url") || col.includes("submitted_from")) return "cell-url";
        return "";
    }

    function esc(v) {
        if (v == null) return "";
        return String(v)
            .replace(/&/g, "&amp;").replace(/</g, "&lt;")
            .replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    }

    function updatePagination() {
        const pkShown = displayRows.length - filteredRows.length;
        document.getElementById("paginationInfo").textContent =
            (filteredRows.length === originalRows.length
                ? `Showing all ${originalRows.length} rows`
                : `Showing ${filteredRows.length} of ${originalRows.length} rows`) +
            (pkShown > 0 ? ` + ${pkShown} Pakistan/Test (highlighted, not counted)` : "");
    }

    function showLoader(on) {
        loaderWrap.classList.toggle("visible", on);
        mainTable.style.visibility = on ? "hidden" : "";
    }

    let toastTimer;
    function showToast(msg, type = "") {
        const t = document.getElementById("toast");
        t.className = "toast show " + type;
        document.getElementById("toastMsg").textContent = msg;
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => t.classList.remove("show"), 3500);
    }

});
