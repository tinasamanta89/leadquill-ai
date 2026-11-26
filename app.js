(function () {
  "use strict";

  const DATA = window.LEADQUILL_DATA;
  const STATE_KEY = "leadquill_state_v1";
  const SETTINGS_KEY = "leadquill_settings_v1";

  const defaultSettings = {
    useLiveAi: false,
    provider: "gemini",
    apiKey: "",
    webhookUrl: ""
  };

  function cloneInitialLeads() {
    return JSON.parse(JSON.stringify(DATA.INDUSTRY_LEADS));
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STATE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.leadsByIndustry) {
          return {
            industry: parsed.industry || "real_estate",
            language: parsed.language || "auto",
            currency: parsed.currency || "USD",
            leadsByIndustry: parsed.leadsByIndustry
          };
        }
      }
    } catch (err) {
      console.warn("Could not load saved state:", err);
    }
    return {
      industry: "real_estate",
      language: "auto",
      currency: "USD",
      leadsByIndustry: cloneInitialLeads()
    };
  }

  function loadSettings() {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (raw) {
        return Object.assign({}, defaultSettings, JSON.parse(raw));
      }
    } catch (err) {
      console.warn("Could not load settings:", err);
    }
    return Object.assign({}, defaultSettings);
  }

  let state = loadState();
  let settings = loadSettings();
  let activeTab = "inbox";
  let statusFilter = "All";
  let searchQuery = "";
  let selectedLeadId = null;
  let lastFlashedLeadId = null;
  let autoLangCursor = 0;
  let templateCursor = 0;
  const draftingLeadIds = new Set();

  // DOM References
  const el = {
    aiModeBadge: document.getElementById("aiModeBadge"),
    tabInboxBtn: document.getElementById("tabInboxBtn"),
    tabSettingsBtn: document.getElementById("tabSettingsBtn"),
    inboxView: document.getElementById("inboxView"),
    settingsView: document.getElementById("settingsView"),
    industrySelect: document.getElementById("industrySelect"),
    languageSelect: document.getElementById("languageSelect"),
    currencyUsdBtn: document.getElementById("currencyUsdBtn"),
    currencyInrBtn: document.getElementById("currencyInrBtn"),
    exportCsvBtn: document.getElementById("exportCsvBtn"),
    simulateLeadBtn: document.getElementById("simulateLeadBtn"),
    kpiTotalLeadsValue: document.getElementById("kpiTotalLeadsValue"),
    kpiTotalLeadsSub: document.getElementById("kpiTotalLeadsSub"),
    kpiReplyTimeValue: document.getElementById("kpiReplyTimeValue"),
    kpiBookedValue: document.getElementById("kpiBookedValue"),
    kpiBookedSub: document.getElementById("kpiBookedSub"),
    kpiPipelineValue: document.getElementById("kpiPipelineValue"),
    kpiPipelineSub: document.getElementById("kpiPipelineSub"),
    filterPills: document.querySelectorAll(".filter-pill"),
    searchInput: document.getElementById("searchInput"),
    leadsTableBody: document.getElementById("leadsTableBody"),
    emptyState: document.getElementById("emptyState"),
    drawerBackdrop: document.getElementById("drawerBackdrop"),
    leadDrawer: document.getElementById("leadDrawer"),
    closeDrawerBtn: document.getElementById("closeDrawerBtn"),
    drawerStatusBadge: document.getElementById("drawerStatusBadge"),
    drawerLangBadge: document.getElementById("drawerLangBadge"),
    drawerLeadName: document.getElementById("drawerLeadName"),
    drawerLeadContact: document.getElementById("drawerLeadContact"),
    drawerBudget: document.getElementById("drawerBudget"),
    drawerStatusSelect: document.getElementById("drawerStatusSelect"),
    drawerCreatedAt: document.getElementById("drawerCreatedAt"),
    drawerMessage: document.getElementById("drawerMessage"),
    drawerReplyTextarea: document.getElementById("drawerReplyTextarea"),
    regenerateReplyBtn: document.getElementById("regenerateReplyBtn"),
    copyReplyBtn: document.getElementById("copyReplyBtn"),
    saveReplyBtn: document.getElementById("saveReplyBtn"),
    markBookedBtn: document.getElementById("markBookedBtn"),
    settingsForm: document.getElementById("settingsForm"),
    useLiveAiCheckbox: document.getElementById("useLiveAiCheckbox"),
    aiProviderSelect: document.getElementById("aiProviderSelect"),
    apiKeyInput: document.getElementById("apiKeyInput"),
    toggleKeyVisibilityBtn: document.getElementById("toggleKeyVisibilityBtn"),
    webhookUrlInput: document.getElementById("webhookUrlInput"),
    testWebhookBtn: document.getElementById("testWebhookBtn"),
    resetDemoBtn: document.getElementById("resetDemoBtn"),
    toastContainer: document.getElementById("toastContainer")
  };

  function saveState() {
    try {
      localStorage.setItem(STATE_KEY, JSON.stringify(state));
    } catch (err) {
      console.warn("Failed to persist state:", err);
    }
  }

  function saveSettings() {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch (err) {
      console.warn("Failed to persist settings:", err);
    }
  }

  function getActiveUiLang() {
    return state.language === "auto" ? "en" : state.language;
  }

  function t(key) {
    const lang = getActiveUiLang();
    const dict = DATA.UI_TRANSLATIONS[lang] || DATA.UI_TRANSLATIONS.en;
    return dict[key] || DATA.UI_TRANSLATIONS.en[key] || key;
  }

  function getStatusLabel(status) {
    if (status === "New") return t("statusNew");
    if (status === "Replied") return t("statusReplied");
    if (status === "Booked") return t("statusBooked");
    return status;
  }

  function getCurrentLeads() {
    return state.leadsByIndustry[state.industry] || [];
  }

  function formatMoney(budgetUsd) {
    const numericUsd = Number(budgetUsd) || 0;
    if (state.currency === "INR") {
      const rawInr = numericUsd * DATA.USD_TO_INR;
      const roundedInr = rawInr >= 100000
        ? Math.round(rawInr / 5000) * 5000
        : Math.round(rawInr / 500) * 500;
      return new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        maximumFractionDigits: 0
      }).format(roundedInr);
    }
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
      maximumFractionDigits: 0
    }).format(numericUsd);
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function showToast(message, variant) {
    const toast = document.createElement("div");
    toast.className = "toast" + (variant ? " toast-" + variant : "");
    toast.textContent = message;
    el.toastContainer.appendChild(toast);
    setTimeout(() => {
      toast.remove();
    }, 3400);
  }

  // UI Translation & Mode Badges
  function applyTranslations() {
    const lang = getActiveUiLang();
    document.documentElement.lang = lang;

    document.querySelectorAll("[data-i18n]").forEach((node) => {
      const key = node.getAttribute("data-i18n");
      if (key) {
        node.textContent = t(key);
      }
    });

    el.searchInput.placeholder = t("searchPlaceholder");
    el.drawerStatusSelect.options[0].textContent = t("statusNew");
    el.drawerStatusSelect.options[1].textContent = t("statusReplied");
    el.drawerStatusSelect.options[2].textContent = t("statusBooked");
  }

  function renderModeBadge() {
    const liveActive = settings.useLiveAi && settings.apiKey.trim().length > 0;
    el.aiModeBadge.textContent = liveActive
      ? "Live AI (" + (settings.provider === "openai" ? "OpenAI" : "Gemini") + ")"
      : "Mock AI Demo";
    el.aiModeBadge.classList.toggle("live", liveActive);
  }

  function renderCurrencyButtons() {
    el.currencyUsdBtn.classList.toggle("active", state.currency === "USD");
    el.currencyInrBtn.classList.toggle("active", state.currency === "INR");
  }

  function renderKPIs() {
    const leads = getCurrentLeads();
    const total = leads.length;
    const newCount = leads.filter((l) => l.status === "New").length;
    const repliedCount = leads.filter((l) => l.status === "Replied").length;
    const bookedLeads = leads.filter((l) => l.status === "Booked");
    const bookedCount = bookedLeads.length;

    const replyTimes = leads
      .map((l) => l.replyTimeSec)
      .filter((v) => typeof v === "number" && !Number.isNaN(v));
    const avgTime = replyTimes.length
      ? (replyTimes.reduce((sum, n) => sum + n, 0) / replyTimes.length).toFixed(1)
      : "1.8";

    const totalPipelineUsd = leads.reduce((sum, l) => sum + (Number(l.budgetUsd) || 0), 0);
    const bookedPipelineUsd = bookedLeads.reduce((sum, l) => sum + (Number(l.budgetUsd) || 0), 0);
    const conversionPct = total > 0 ? Math.round((bookedCount / total) * 100) : 0;

    el.kpiTotalLeadsValue.textContent = String(total);
    el.kpiTotalLeadsSub.textContent =
      newCount + " " + t("statusNew") + " • " + repliedCount + " " + t("statusReplied");

    el.kpiReplyTimeValue.textContent = avgTime + " sec";

    el.kpiBookedValue.textContent = String(bookedCount);
    el.kpiBookedSub.textContent = conversionPct + "% conversion rate";

    el.kpiPipelineValue.textContent = formatMoney(totalPipelineUsd);
    el.kpiPipelineSub.textContent = t("statusBooked") + ": " + formatMoney(bookedPipelineUsd);
  }

  function getFilteredLeads() {
    const q = searchQuery.trim().toLowerCase();
    return getCurrentLeads().filter((lead) => {
      if (statusFilter !== "All" && lead.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      const haystack = [lead.name, lead.phone, lead.email, lead.message, lead.aiReply]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }

  function renderLeadsTable() {
    const filtered = getFilteredLeads();
    el.leadsTableBody.innerHTML = "";

    if (filtered.length === 0) {
      el.emptyState.classList.remove("hidden");
      return;
    }
    el.emptyState.classList.add("hidden");

    const fragment = document.createDocumentFragment();
    filtered.forEach((lead) => {
      const tr = document.createElement("tr");
      tr.dataset.leadId = lead.id;
      if (lead.id === lastFlashedLeadId) {
        tr.classList.add("is-new-flash");
      }

      const statusClass =
        lead.status === "Booked"
          ? "status-booked"
          : lead.status === "Replied"
          ? "status-replied"
          : "status-new";

      const langLabel = DATA.LANGUAGE_LABELS[lead.language] || "English";
      const isDrafting = draftingLeadIds.has(lead.id);

      let replyCellHtml = "";
      if (isDrafting) {
        replyCellHtml =
          '<span class="drafting-indicator"><span class="spinner-dot"></span>' +
          escapeHtml(t("draftingReply")) +
          "</span>";
      } else if (typeof lead.replyTimeSec === "number") {
        replyCellHtml = '<span class="reply-speed">⚡ ' + lead.replyTimeSec.toFixed(1) + "s</span>";
      } else {
        replyCellHtml = '<span class="time-pill">' + escapeHtml(t("pendingReply")) + "</span>";
      }

      tr.innerHTML =
        '<td>' +
          '<div class="lead-name-wrap">' +
            '<span class="lead-name">' + escapeHtml(lead.name) + '</span>' +
            '<span class="lead-contact">' + escapeHtml(lead.phone) + ' • ' + escapeHtml(lead.email) + '</span>' +
          '</div>' +
        '</td>' +
        '<td>' +
          '<div class="enquiry-preview">' +
            '<span class="enquiry-text">' + escapeHtml(lead.message) + '</span>' +
            '<div class="enquiry-meta">' +
              '<span class="lang-pill">' + escapeHtml(langLabel) + '</span>' +
              '<span class="time-pill">' + escapeHtml(lead.createdAt) + '</span>' +
            '</div>' +
          '</div>' +
        '</td>' +
        '<td class="budget-cell">' + escapeHtml(formatMoney(lead.budgetUsd)) + '</td>' +
        '<td><span class="status-pill ' + statusClass + '">' + escapeHtml(getStatusLabel(lead.status)) + '</span></td>' +
        '<td>' + replyCellHtml + '</td>' +
        '<td class="text-right">' +
          '<button type="button" class="btn btn-secondary btn-sm open-lead-btn">' + escapeHtml(t("btnView")) + '</button>' +
        '</td>';

      tr.addEventListener("click", () => openDrawer(lead.id));
      fragment.appendChild(tr);
    });

    el.leadsTableBody.appendChild(fragment);
  }

  function renderDrawer() {
    if (!selectedLeadId) return;
    const lead = getCurrentLeads().find((l) => l.id === selectedLeadId);
    if (!lead) {
      closeDrawer();
      return;
    }

    el.drawerLeadName.textContent = lead.name;
    el.drawerLeadContact.textContent = lead.phone + " • " + lead.email;
    el.drawerBudget.textContent = formatMoney(lead.budgetUsd);
    el.drawerStatusSelect.value = lead.status;
    el.drawerCreatedAt.textContent = lead.createdAt;
    el.drawerMessage.textContent = lead.message;
    el.drawerReplyTextarea.value = lead.aiReply || "";

    el.drawerLangBadge.textContent = DATA.LANGUAGE_LABELS[lead.language] || "English";

    el.drawerStatusBadge.className =
      "status-pill " +
      (lead.status === "Booked"
        ? "status-booked"
        : lead.status === "Replied"
        ? "status-replied"
        : "status-new");
    el.drawerStatusBadge.textContent = getStatusLabel(lead.status);

    const isBooked = lead.status === "Booked";
    el.markBookedBtn.disabled = isBooked;
    el.markBookedBtn.querySelector("span").textContent = isBooked
      ? t("btnAlreadyBooked")
      : t("btnMarkBooked");
  }

  function openDrawer(leadId) {
    selectedLeadId = leadId;
    renderDrawer();
    el.drawerBackdrop.classList.remove("hidden");
    el.leadDrawer.classList.remove("hidden");
  }

  function closeDrawer() {
    selectedLeadId = null;
    el.drawerBackdrop.classList.add("hidden");
    el.leadDrawer.classList.add("hidden");
  }

  function renderAll() {
    el.industrySelect.value = state.industry;
    el.languageSelect.value = state.language;
    renderCurrencyButtons();
    renderModeBadge();
    applyTranslations();
    renderKPIs();
    renderLeadsTable();
    if (selectedLeadId) {
      renderDrawer();
    }
  }

  // Tab Switching
  function switchTab(tab) {
    activeTab = tab;
    el.tabInboxBtn.classList.toggle("active", tab === "inbox");
    el.tabSettingsBtn.classList.toggle("active", tab === "settings");
    el.inboxView.classList.toggle("hidden", tab !== "inbox");
    el.settingsView.classList.toggle("hidden", tab !== "settings");
  }

  // Webhook Helper
  async function sendWebhookEvent(eventType, lead) {
    const url = (settings.webhookUrl || "").trim();
    if (!url) return { sent: false, reason: "no_url" };

    const payload = {
      event: eventType,
      timestamp: new Date().toISOString(),
      industry: state.industry,
      currency: state.currency,
      lead: Object.assign({}, lead, {
        formattedBudget: formatMoney(lead.budgetUsd)
      })
    };

    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      return { sent: response.ok, status: response.status };
    } catch (err) {
      return { sent: false, error: err.message };
    }
  }

  // Live AI API Call (Gemini / OpenAI) with graceful Mock fallback
  async function generateLiveAiReply(lead, industryName) {
    const langName = DATA.LANGUAGE_LABELS[lead.language] || "English";
    const systemInstruction =
      "You are a warm, polite, human-sounding appointment concierge for a " +
      industryName +
      " business. Reply in " +
      langName +
      (lead.language === "hi" ? " (natural conversational Hindi or Hinglish matching the customer's tone)" : "") +
      " in 2-3 concise sentences, answering their question and proposing a clear appointment/call slot.";

    const userPrompt =
      "Customer Name: " +
      lead.name +
      "\nBudget: " +
      formatMoney(lead.budgetUsd) +
      "\nEnquiry: " +
      lead.message;

    const apiKey = settings.apiKey.trim();
    if (settings.provider === "openai") {
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + apiKey
        },
        body: JSON.stringify({
          model: "gpt-4o-mini",
          messages: [
            { role: "system", content: systemInstruction },
            { role: "user", content: userPrompt }
          ],
          temperature: 0.7,
          max_tokens: 180
        })
      });
      if (!res.ok) throw new Error("OpenAI HTTP " + res.status);
      const data = await res.json();
      const text = data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
      if (!text) throw new Error("Empty OpenAI response");
      return text.trim();
    }

    // Default: Google Gemini
    const endpoint =
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=" +
      encodeURIComponent(apiKey);
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [
          {
            parts: [{ text: systemInstruction + "\n\n" + userPrompt }]
          }
        ],
        generationConfig: { temperature: 0.7, maxOutputTokens: 200 }
      })
    });
    if (!res.ok) throw new Error("Gemini HTTP " + res.status);
    const data = await res.json();
    const text =
      data.candidates &&
      data.candidates[0] &&
      data.candidates[0].content &&
      data.candidates[0].content.parts &&
      data.candidates[0].content.parts[0] &&
      data.candidates[0].content.parts[0].text;
    if (!text) throw new Error("Empty Gemini response");
    return text.trim();
  }

  function buildMockVariation(lead) {
    const firstName = (lead.name || "there").split(" ")[0];
    if (lead.language === "hi") {
      return (
        "Namaste " +
        firstName +
        " ji! Aapki enquiry ke liye dhanyavaad. Hum aapki requirement ke hisaab se best options share karne ke liye ready hain—kya kal subah 11:30 AM par ek quick call ya visit confirm kar dein?"
      );
    }
    if (lead.language === "bn") {
      return (
        "নমস্কার " +
        firstName +
        " বাবু/দেবী! আপনার বার্তার জন্য ধন্যবাদ। আপনার চাহিদা অনুযায়ী আমাদের সেরা অপশনগুলো নিয়ে কথা বলতে চাই—আগামীকাল সকাল ১১টায় একটি অ্যাপয়েন্টমেন্ট রাখব কি?"
      );
    }
    if (lead.language === "es") {
      return (
        "¡Hola " +
        firstName +
        "! Muchas gracias por escribirnos. Con gusto revisamos tu consulta y tenemos disponibilidad esta semana—¿te viene bien agendar una llamada o cita mañana por la mañana?"
      );
    }
    return (
      "Hi " +
      firstName +
      "! Thanks so much for reaching out. We'd love to help with your request and have availability this week—would tomorrow at 11:00 AM work for a quick consultation?"
    );
  }

  // Simulate New Lead Flow
  async function simulateNewLead() {
    if (activeTab !== "inbox") {
      switchTab("inbox");
    }

    const autoLanguages = ["hi", "en", "bn", "es"];
    let targetLang = state.language;
    if (targetLang === "auto") {
      targetLang = autoLanguages[autoLangCursor % autoLanguages.length];
      autoLangCursor += 1;
    }

    const industryPool = DATA.SIMULATION_TEMPLATES[state.industry] || DATA.SIMULATION_TEMPLATES.real_estate;
    const langTemplates = industryPool[targetLang] || industryPool.en;
    const template = langTemplates[templateCursor % langTemplates.length];
    templateCursor += 1;

    const newLeadId = "sim-" + Date.now() + "-" + Math.floor(Math.random() * 1000);
    const newLead = {
      id: newLeadId,
      name: template.name,
      phone: template.phone,
      email: template.email,
      message: template.message,
      budgetUsd: template.budgetUsd,
      status: "New",
      language: targetLang,
      replyTimeSec: null,
      createdAt: "Just now",
      aiReply: ""
    };

    const currentLeads = getCurrentLeads();
    currentLeads.unshift(newLead);
    draftingLeadIds.add(newLeadId);
    lastFlashedLeadId = newLeadId;
    saveState();
    renderKPIs();
    renderLeadsTable();

    el.simulateLeadBtn.disabled = true;
    const startedAt = performance.now();

    let generatedReply = template.aiReply;
    const liveEnabled = settings.useLiveAi && settings.apiKey.trim().length > 0;

    if (liveEnabled) {
      try {
        generatedReply = await generateLiveAiReply(newLead, DATA.INDUSTRY_NAMES[state.industry]);
      } catch (err) {
        console.warn("Live AI failed, falling back to Mock AI:", err);
        showToast("Live AI error (" + err.message + ") — used Mock AI fallback.", "error");
        await new Promise((r) => setTimeout(r, 1200));
      }
    } else {
      const mockDelay = 1650 + Math.floor(Math.random() * 250);
      await new Promise((r) => setTimeout(r, mockDelay));
    }

    const elapsedSec = Math.max(0.6, Math.min(9.9, (performance.now() - startedAt) / 1000));
    newLead.aiReply = generatedReply;
    newLead.status = "Replied";
    newLead.replyTimeSec = Number(elapsedSec.toFixed(1));
    draftingLeadIds.delete(newLeadId);

    saveState();
    renderKPIs();
    renderLeadsTable();
    if (selectedLeadId === newLeadId) {
      renderDrawer();
    }

    el.simulateLeadBtn.disabled = false;
    showToast(
      "AI replied to " + newLead.name + " in " + newLead.replyTimeSec.toFixed(1) + "s (" + DATA.LANGUAGE_LABELS[targetLang] + ")",
      "success"
    );

    sendWebhookEvent("lead.replied", newLead);
  }

  // CSV Export (UTF-8 BOM + RFC-4180 escaping)
  function csvCell(value) {
    const str = String(value == null ? "" : value);
    return '"' + str.replace(/"/g, '""') + '"';
  }

  function exportLeadsCsv() {
    const leads = getCurrentLeads();
    const industryName = DATA.INDUSTRY_NAMES[state.industry] || state.industry;
    const headers = [
      "Industry",
      "Lead Name",
      "Phone",
      "Email",
      "Language",
      "Enquiry Message",
      "Budget (" + state.currency + ")",
      "Status",
      "AI Reply Time (sec)",
      "AI Reply",
      "Created"
    ];

    const rows = leads.map((lead) => [
      industryName,
      lead.name,
      lead.phone,
      lead.email,
      DATA.LANGUAGE_LABELS[lead.language] || lead.language,
      lead.message,
      formatMoney(lead.budgetUsd),
      lead.status,
      typeof lead.replyTimeSec === "number" ? lead.replyTimeSec.toFixed(1) : "",
      lead.aiReply || "",
      lead.createdAt
    ]);

    const csvContent =
      "\uFEFF" +
      [headers, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "leadquill-" + state.industry.replace(/_/g, "-") + "-leads.csv";
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);

    showToast("Exported " + leads.length + " leads to CSV", "success");
  }

  // Settings Sync
  function populateSettingsForm() {
    el.useLiveAiCheckbox.checked = Boolean(settings.useLiveAi);
    el.aiProviderSelect.value = settings.provider || "gemini";
    el.apiKeyInput.value = settings.apiKey || "";
    el.webhookUrlInput.value = settings.webhookUrl || "";
  }

  // Event Listeners
  el.tabInboxBtn.addEventListener("click", () => switchTab("inbox"));
  el.tabSettingsBtn.addEventListener("click", () => {
    populateSettingsForm();
    switchTab("settings");
  });

  el.industrySelect.addEventListener("change", (e) => {
    state.industry = e.target.value;
    closeDrawer();
    saveState();
    renderAll();
  });

  el.languageSelect.addEventListener("change", (e) => {
    state.language = e.target.value;
    saveState();
    renderAll();
  });

  el.currencyUsdBtn.addEventListener("click", () => {
    if (state.currency !== "USD") {
      state.currency = "USD";
      saveState();
      renderAll();
    }
  });

  el.currencyInrBtn.addEventListener("click", () => {
    if (state.currency !== "INR") {
      state.currency = "INR";
      saveState();
      renderAll();
    }
  });

  el.filterPills.forEach((pill) => {
    pill.addEventListener("click", () => {
      el.filterPills.forEach((p) => p.classList.remove("active"));
      pill.classList.add("active");
      statusFilter = pill.getAttribute("data-status") || "All";
      renderLeadsTable();
    });
  });

  el.searchInput.addEventListener("input", (e) => {
    searchQuery = e.target.value;
    renderLeadsTable();
  });

  el.simulateLeadBtn.addEventListener("click", simulateNewLead);
  el.exportCsvBtn.addEventListener("click", exportLeadsCsv);

  // Drawer Events
  el.closeDrawerBtn.addEventListener("click", closeDrawer);
  el.drawerBackdrop.addEventListener("click", closeDrawer);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && selectedLeadId) {
      closeDrawer();
    }
  });

  el.drawerStatusSelect.addEventListener("change", (e) => {
    const lead = getCurrentLeads().find((l) => l.id === selectedLeadId);
    if (!lead) return;
    lead.status = e.target.value;
    saveState();
    renderKPIs();
    renderLeadsTable();
    renderDrawer();
    showToast("Lead status updated to " + lead.status, "success");
    if (lead.status === "Booked") {
      sendWebhookEvent("lead.booked", lead);
    }
  });

  el.saveReplyBtn.addEventListener("click", () => {
    const lead = getCurrentLeads().find((l) => l.id === selectedLeadId);
    if (!lead) return;
    lead.aiReply = el.drawerReplyTextarea.value.trim();
    if (lead.aiReply && lead.status === "New") {
      lead.status = "Replied";
      if (typeof lead.replyTimeSec !== "number") {
        lead.replyTimeSec = 1.8;
      }
    }
    saveState();
    renderKPIs();
    renderLeadsTable();
    renderDrawer();
    showToast("AI reply saved", "success");
  });

  el.copyReplyBtn.addEventListener("click", async () => {
    const text = el.drawerReplyTextarea.value;
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      showToast("Reply copied to clipboard", "success");
    } catch (err) {
      el.drawerReplyTextarea.select();
      document.execCommand("copy");
      showToast("Reply copied to clipboard", "success");
    }
  });

  el.regenerateReplyBtn.addEventListener("click", async () => {
    const lead = getCurrentLeads().find((l) => l.id === selectedLeadId);
    if (!lead) return;
    el.regenerateReplyBtn.disabled = true;
    el.drawerReplyTextarea.value = t("draftingReply");

    const startedAt = performance.now();
    let newText = "";
    if (settings.useLiveAi && settings.apiKey.trim()) {
      try {
        newText = await generateLiveAiReply(lead, DATA.INDUSTRY_NAMES[state.industry]);
      } catch (err) {
        newText = buildMockVariation(lead);
        showToast("Live AI unavailable — generated Mock AI draft.", "error");
      }
    } else {
      await new Promise((r) => setTimeout(r, 900));
      newText = buildMockVariation(lead);
    }

    const elapsed = Math.max(0.9, Number(((performance.now() - startedAt) / 1000).toFixed(1)));
    lead.aiReply = newText;
    if (lead.status === "New") {
      lead.status = "Replied";
    }
    if (typeof lead.replyTimeSec !== "number") {
      lead.replyTimeSec = elapsed;
    }

    el.regenerateReplyBtn.disabled = false;
    saveState();
    renderKPIs();
    renderLeadsTable();
    renderDrawer();
    showToast("Generated a fresh AI reply", "success");
  });

  el.markBookedBtn.addEventListener("click", () => {
    const lead = getCurrentLeads().find((l) => l.id === selectedLeadId);
    if (!lead) return;
    const editedReply = el.drawerReplyTextarea.value.trim();
    if (editedReply) {
      lead.aiReply = editedReply;
    }
    lead.status = "Booked";
    if (typeof lead.replyTimeSec !== "number") {
      lead.replyTimeSec = 1.8;
    }
    saveState();
    renderKPIs();
    renderLeadsTable();
    renderDrawer();
    showToast(lead.name + " marked as Booked!", "success");
    sendWebhookEvent("lead.booked", lead);
  });

  // Settings Events
  el.toggleKeyVisibilityBtn.addEventListener("click", () => {
    const isHidden = el.apiKeyInput.type === "password";
    el.apiKeyInput.type = isHidden ? "text" : "password";
    el.toggleKeyVisibilityBtn.textContent = isHidden ? "Hide" : "Show";
  });

  el.settingsForm.addEventListener("submit", (e) => {
    e.preventDefault();
    settings.useLiveAi = el.useLiveAiCheckbox.checked;
    settings.provider = el.aiProviderSelect.value;
    settings.apiKey = el.apiKeyInput.value.trim();
    settings.webhookUrl = el.webhookUrlInput.value.trim();
    saveSettings();
    renderModeBadge();
    showToast("Settings saved locally", "success");
  });

  el.testWebhookBtn.addEventListener("click", async () => {
    const url = el.webhookUrlInput.value.trim();
    if (!url) {
      showToast("Please paste an n8n Webhook URL first.", "error");
      return;
    }
    settings.webhookUrl = url;
    saveSettings();
    const sampleLead = getCurrentLeads()[0];
    const result = await sendWebhookEvent("lead.test", sampleLead);
    if (result.sent) {
      showToast("Test webhook delivered (HTTP " + result.status + ")", "success");
    } else {
      showToast("Webhook sent attempt failed (" + (result.error || "HTTP " + result.status) + ") — check CORS/URL.", "error");
    }
  });

  el.resetDemoBtn.addEventListener("click", () => {
    state.leadsByIndustry = cloneInitialLeads();
    lastFlashedLeadId = null;
    selectedLeadId = null;
    statusFilter = "All";
    searchQuery = "";
    el.searchInput.value = "";
    el.filterPills.forEach((p) =>
      p.classList.toggle("active", p.getAttribute("data-status") === "All")
    );
    saveState();
    renderAll();
    switchTab("inbox");
    showToast("Demo data restored (24 sample leads)", "success");
  });

  // Initialize
  populateSettingsForm();
  renderAll();
})();
