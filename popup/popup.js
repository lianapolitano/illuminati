/**
 * Illuminati — Popup Panel Logic
 * Drives the four-tab panel UI. All data from background service worker.
 */

// --- MODEL DATA (duplicated here since popup can't access content script globals) ---
const MODEL_TIERS = {
  flagship: { label: "Flagship", mlPer1kTokens: [0.8, 2.5], color: "#8B5CF6" },
  standard: { label: "Standard", mlPer1kTokens: [0.3, 1.0], color: "#3B82F6" },
  efficient: { label: "Efficient", mlPer1kTokens: [0.05, 0.2], color: "#34D399" },
  reasoning: { label: "Reasoning", mlPer1kTokens: [2.0, 8.0], color: "#F59E0B" },
};

const PROVIDER_COLORS = {
  anthropic: "#D97706",
  openai: "#10A37F",
  google: "#4285F4",
  meta: "#1877F2",
  microsoft: "#00A4EF",
  perplexity: "#20808D"
};

const PROVIDER_ICONS = {
  anthropic: "A", openai: "O", google: "G", meta: "M", microsoft: "C", perplexity: "P"
};

const CONV_TYPES = {
  emotional: { icon: "\u2764\uFE0F", label: "Emotional support", alt: "A friend, therapist, or journal", cost: "Zero water" },
  automation: { icon: "\u2699\uFE0F", label: "Task automation", alt: "A template, macro, or focused work", cost: "Zero water" },
  research: { icon: "\uD83D\uDD0D", label: "Research synthesis", alt: "A librarian, targeted search, or textbook", cost: "~0.0003ml per search" },
  creative: { icon: "\uD83C\uDFA8", label: "Creative collaboration", alt: "A sketchbook or co-working session", cost: "Zero water" },
  coding: { icon: "\uD83D\uDCBB", label: "Coding / technical", alt: "Stack Overflow, docs, or a colleague", cost: "~0.0003ml per page" },
  learning: { icon: "\uD83D\uDCDA", label: "Learning", alt: "A teacher, course, or practice", cost: "Zero water" },
  logistics: { icon: "\uD83D\uDCC5", label: "Life management", alt: "A calendar, checklist, or 10 min of planning", cost: "Zero water" }
};

const GLOBAL = {
  aiDailyGallonsUS: 449_000_000 * 0.25,
  projectedMultiplierBy2028: 3.0,
  percentUSInDrought: 45.81,
  emergencyWaterLiters: 2.75,
  beefGallonsPerPound: 1800,
  aiPowerDemandGW: 23,
  averageWUE: 1.9,
  childrenExposed: 920_000_000,
};

// --- STATE ---
let allData = null;
let currentTab = "window";

// --- INIT ---
document.addEventListener("DOMContentLoaded", () => {
  setupTabs();
  loadData();
  renderTierRates();
});

// --- TABS ---
function setupTabs() {
  document.querySelectorAll(".tab").forEach(tab => {
    tab.addEventListener("click", () => {
      const target = tab.dataset.tab;
      document.querySelectorAll(".tab").forEach(t => t.classList.remove("active"));
      document.querySelectorAll(".tab-content").forEach(tc => tc.classList.remove("active"));
      tab.classList.add("active");
      document.getElementById(`tab-${target}`).classList.add("active");
      currentTab = target;
    });
  });
}

// --- DATA LOADING ---
function loadData() {
  chrome.runtime.sendMessage({ type: "ILLUMINATI_GET_ALL_DATA" }, (response) => {
    if (chrome.runtime.lastError || !response) {
      // No background — show empty states gracefully
      renderWindowEmpty();
      renderTodayFallback();
      renderTrendsFallback();
      return;
    }
    allData = response;
    renderWindow(response.today);
    renderToday(response.today);
    renderTrends(response.today, response.history);
  });

  // Also get tab-specific responses
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (tabs[0]) {
      chrome.runtime.sendMessage({
        type: "ILLUMINATI_GET_TAB_RESPONSES",
        tabId: tabs[0].id
      }, (response) => {
        if (response?.responses?.length > 0) {
          renderWindowResponses(response.responses);
        }
      });
    }
  });
}

// --- RENDER: THIS WINDOW ---
function renderWindow(today) {
  const responses = today?.recentResponses || [];
  if (responses.length === 0) {
    renderWindowEmpty();
    return;
  }
  renderWindowResponses(responses);
}

function renderWindowEmpty() {
  document.getElementById("window-empty").style.display = "flex";
  document.getElementById("window-content").style.display = "none";
}

function renderWindowResponses(responses) {
  if (responses.length === 0) {
    renderWindowEmpty();
    return;
  }

  document.getElementById("window-empty").style.display = "none";
  document.getElementById("window-content").style.display = "block";

  // Summary stats
  let totalLow = 0, totalHigh = 0;
  responses.forEach(r => { totalLow += r.waterLow || 0; totalHigh += r.waterHigh || 0; });

  document.getElementById("window-queries").textContent = responses.length;
  const waterText = totalLow === totalHigh
    ? `${totalLow.toFixed(1)}`
    : `${totalLow.toFixed(1)}\u2013${totalHigh.toFixed(1)}`;
  document.getElementById("window-water").innerHTML = `${waterText}<span class="stat-unit">ml</span>`;

  // Conversation type
  const lastType = responses[responses.length - 1]?.conversationType;
  if (lastType && CONV_TYPES[lastType]) {
    const ct = CONV_TYPES[lastType];
    document.getElementById("window-conv-type").style.display = "block";
    document.getElementById("conv-type-icon").textContent = ct.icon;
    document.getElementById("conv-type-label").textContent = ct.label;
    document.getElementById("conv-type-alt").textContent = `Could have been: ${ct.alt}`;
    document.getElementById("conv-type-cost").textContent = `Water cost of that: ${ct.cost}`;
  }

  // Response list (newest first)
  const list = document.getElementById("window-responses");
  list.innerHTML = "";
  [...responses].reverse().slice(0, 20).forEach(r => {
    const pColor = PROVIDER_COLORS[r.provider] || "#666";
    const pIcon = PROVIDER_ICONS[r.provider] || "?";
    const waterRange = (r.waterLow === r.waterHigh)
      ? `${r.waterLow.toFixed(1)}`
      : `${r.waterLow.toFixed(1)}\u2013${r.waterHigh.toFixed(1)}`;
    const reasoning = r.isReasoning ? " + reasoning" : "";

    const el = document.createElement("div");
    el.className = "response-item";
    el.innerHTML = `
      <div class="provider-icon" style="background:${pColor}">${pIcon}</div>
      <div class="response-info">
        <div class="response-model">${r.modelLabel || r.model}</div>
        <div class="response-detail">${r.charCount} chars \u2192 ~${r.estTokens} est. tokens${reasoning}</div>
      </div>
      <div class="response-water">${waterRange}<span class="dim">ml</span></div>
    `;
    list.appendChild(el);
  });

  // Transparency toggle for last response
  const lastResp = responses[responses.length - 1];
  if (lastResp) {
    const toggle = document.getElementById("toggle-transparency");
    const details = document.getElementById("transparency-details");
    toggle.style.display = "flex";

    toggle.onclick = () => {
      details.classList.toggle("open");
      toggle.textContent = details.classList.contains("open")
        ? "How was this calculated? \u25B4"
        : "How was this calculated? \u25BE";
    };

    const tierLabel = MODEL_TIERS[lastResp.tier]?.label || lastResp.tier;
    const tierRate = MODEL_TIERS[lastResp.tier]?.mlPer1kTokens;

    details.innerHTML = `
      <div><strong>Measured:</strong> ${lastResp.charCount} characters in response</div>
      <div><strong>Estimated tokens:</strong> ~${lastResp.estTokens} (chars \u00F7 4, \u00B120-30%)</div>
      ${lastResp.isReasoning ? `<div><strong>Hidden reasoning tokens:</strong> ~${lastResp.hiddenLow.toLocaleString()}\u2013${lastResp.hiddenHigh.toLocaleString()} (5-20\u00D7 visible)</div>` : ""}
      <div><strong>Model tier:</strong> ${tierLabel}${tierRate ? ` (${tierRate[0]}\u2013${tierRate[1]}ml/1K tokens)` : ""}</div>
      <div><strong>Result:</strong> ${lastResp.waterLow.toFixed(2)}\u2013${lastResp.waterHigh.toFixed(2)}ml</div>
      <div style="margin-top:6px; color:#FCD34D; font-style:italic">
        This is an estimate with significant uncertainty. The exact water cost is unknowable outside the company running the inference.
      </div>
    `;
  }
}

// --- RENDER: TODAY ---
function renderToday(today) {
  const queries = today?.queryCount || 0;
  const water = today?.totalWaterMl || 0;

  document.getElementById("today-queries").textContent = queries;
  document.getElementById("today-water").innerHTML = `${water < 1 ? water.toFixed(1) : Math.round(water)}<span class="stat-unit">ml</span>`;
  document.getElementById("today-water-label").textContent = waterLabel(water);

  // Context rows
  document.getElementById("today-context-title").textContent = `While you used ${queries} queries today...`;
  const contextRows = document.getElementById("today-context-rows");
  contextRows.innerHTML = `
    <div class="context-row">
      <span class="context-label">Global AI queries (est.)</span>
      <span class="context-value">~345M+</span>
    </div>
    <div class="context-row">
      <span class="context-label">AI data center water (US)</span>
      <span class="context-value">${(GLOBAL.aiDailyGallonsUS / 1_000_000).toFixed(0)}M gal</span>
    </div>
    <div class="context-row">
      <span class="context-label">That's equivalent to</span>
      <span class="context-value amber">a city of ~300K people</span>
    </div>
  `;

  document.getElementById("today-displacement-note").textContent =
    "~80% evaporates from cooling towers \u2192 atmosphere \u2192 rain in ~9 days. But likely returns to a different watershed \u2014 that's the real cost.";

  // Population comparison (rotate based on minute)
  const popIdx = Math.floor(Date.now() / 60000) % 5;
  const pops = getPopulationComparisons();
  const pop = pops[popIdx];
  document.getElementById("pop-icon").textContent = pop.icon;
  document.getElementById("pop-text").textContent = pop.headline;
  document.getElementById("pop-source").textContent = pop.source;

  // Conversation type breakdown
  if (today?.conversationTypes && Object.keys(today.conversationTypes).length > 0) {
    document.getElementById("today-conv-breakdown").style.display = "block";
    const container = document.getElementById("today-conv-types");
    container.innerHTML = "";

    const sorted = Object.entries(today.conversationTypes).sort((a, b) => b[1] - a[1]);
    for (const [type, count] of sorted) {
      const ct = CONV_TYPES[type];
      if (!ct) continue;
      const card = document.createElement("div");
      card.className = "conv-type-card";
      card.innerHTML = `
        <div class="conv-type-icon">${ct.icon}</div>
        <div class="conv-type-info">
          <div class="conv-type-label">${ct.label} <span style="color:#64748b; font-weight:400">\u00D7${count}</span></div>
          <div class="conv-type-alt">Could have been: ${ct.alt}</div>
        </div>
      `;
      container.appendChild(card);
    }
  }
}

function renderTodayFallback() {
  document.getElementById("today-queries").textContent = "0";
  document.getElementById("today-water").innerHTML = `0<span class="stat-unit">ml</span>`;

  const pop = getPopulationComparisons()[0];
  document.getElementById("pop-icon").textContent = pop.icon;
  document.getElementById("pop-text").textContent = pop.headline;
  document.getElementById("pop-source").textContent = pop.source;
  document.getElementById("today-displacement-note").textContent =
    "~80% evaporates from cooling towers. It returns as rain in ~9 days \u2014 but likely to a different watershed.";
}

// --- RENDER: TRENDS ---
function renderTrends(today, history) {
  const historyDays = buildHistoryDays(history, today);
  const weekDays = historyDays.slice(-7);

  const weekQ = weekDays.reduce((s, d) => s + d.queries, 0);
  const weekW = weekDays.reduce((s, d) => s + d.water, 0);
  const monthQ = historyDays.reduce((s, d) => s + d.queries, 0);
  const monthW = historyDays.reduce((s, d) => s + d.water, 0);

  document.getElementById("week-queries").innerHTML = `${weekQ} <span class="stat-unit">queries</span>`;
  document.getElementById("week-water").textContent = `${weekW < 1 ? weekW.toFixed(1) : Math.round(weekW)}ml est.`;
  document.getElementById("month-queries").innerHTML = `${monthQ} <span class="stat-unit">queries</span>`;
  document.getElementById("month-water").textContent = `${monthW < 1 ? monthW.toFixed(1) : Math.round(monthW)}ml est.`;

  const maxQ = Math.max(...historyDays.map(d => d.queries), 1);
  const maxW = Math.max(...historyDays.map(d => d.water), 1);

  document.getElementById("queries-peak").textContent = `peak: ${maxQ}`;
  document.getElementById("water-peak").textContent = `peak: ${Math.round(maxW)}ml`;

  // Queries chart
  renderChart("queries-chart", historyDays, "queries", maxQ, 60, "#3B82F6");

  // Water chart
  renderChart("water-chart", historyDays, "water", maxW, 50, "#34D399");

  // Scale card
  document.getElementById("trends-scale").innerHTML = `<p>Your ${monthQ} queries this month used roughly ${waterLabel(monthW)}. In that same month, US AI data centers consumed an estimated ${(GLOBAL.aiDailyGallonsUS * 30 / 1_000_000_000).toFixed(1)} billion gallons \u2014 and that's projected to ${GLOBAL.projectedMultiplierBy2028}\u00D7 by 2028.</p>`;
}

function renderTrendsFallback() {
  document.getElementById("trends-scale").innerHTML = `<p>No data yet. Use AI products with Illuminati active to start tracking trends.</p>`;
}

function renderChart(containerId, days, field, max, height, baseColor) {
  const container = document.getElementById(containerId);
  container.innerHTML = "";
  container.style.height = `${height}px`;

  days.forEach((d, i) => {
    const isToday = i === days.length - 1;
    const val = d[field];
    const pct = max > 0 ? Math.max((val / max) * 100, 1.5) : 1.5;
    const bar = document.createElement("div");
    bar.className = "chart-bar";
    bar.style.height = `${pct}%`;

    if (isToday) {
      bar.style.background = "#F59E0B";
    } else {
      const opacity = 0.3 + (val / max) * 0.5;
      bar.style.background = `${baseColor}${Math.round(opacity * 255).toString(16).padStart(2, "0")}`;
    }

    // Tooltip
    const tooltip = document.createElement("div");
    tooltip.className = "chart-tooltip";
    tooltip.innerHTML = `<div style="color:#CBD5E1">${d.label}</div><div style="color:${baseColor};font-family:monospace">${val} ${field === "queries" ? "queries" : "ml"}</div>`;
    bar.appendChild(tooltip);

    container.appendChild(bar);
  });
}

function buildHistoryDays(history, today) {
  const days = [];
  const now = new Date();

  for (let i = 29; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(d.getDate() - i);
    const key = d.toISOString().split("T")[0];
    const label = d.toLocaleDateString("en-US", { month: "short", day: "numeric" });

    // Find in history
    const hist = history?.find(h => h.date === key);
    if (i === 0) {
      // Today
      days.push({
        date: key,
        label,
        queries: today?.queryCount || 0,
        water: today?.totalWaterMl || 0
      });
    } else if (hist) {
      days.push({
        date: key,
        label,
        queries: hist.queryCount || 0,
        water: hist.totalWaterMl || 0
      });
    } else {
      days.push({ date: key, label, queries: 0, water: 0 });
    }
  }
  return days;
}

// --- RENDER: TIER RATES ---
function renderTierRates() {
  const container = document.getElementById("tier-rates");
  container.innerHTML = "";

  for (const [key, tier] of Object.entries(MODEL_TIERS)) {
    const row = document.createElement("div");
    row.className = "tier-row";
    const pct = (tier.mlPer1kTokens[1] / 8) * 100;
    row.innerHTML = `
      <span class="tier-label">${tier.label}</span>
      <div class="tier-bar-track">
        <div class="tier-bar-fill" style="width:${pct}%; background:${tier.color}"></div>
      </div>
      <span class="tier-rate">${tier.mlPer1kTokens[0]}\u2013${tier.mlPer1kTokens[1]}</span>
    `;
    container.appendChild(row);
  }
}

// --- HELPERS ---
function waterLabel(ml) {
  if (ml < 0.5) return "a few drops";
  if (ml < 2.5) return "~\u00BD tsp";
  if (ml < 15) return "~1 tbsp";
  if (ml < 60) return "~a shot glass";
  if (ml < 250) return "~a cup";
  if (ml < 500) return "~a bottle";
  return `~${(ml / 1000).toFixed(1)}L`;
}

function getPopulationComparisons() {
  return [
    {
      icon: "\uD83C\uDF0D",
      headline: "Daily AI water use in the US could provide drinking water to every person in the DRC who currently lacks access \u2014 four times over.",
      source: "Based on ~112M gal/day at 2.75L/person/day emergency allocation"
    },
    {
      icon: "\uD83C\uDFDC\uFE0F",
      headline: `${GLOBAL.percentUSInDrought}% of the US is in drought right now. Two-thirds of new data centers since 2022 are built in already water-stressed regions.`,
      source: "US Drought Monitor, March 2026"
    },
    {
      icon: "\uD83D\uDCC8",
      headline: "AI data centers' water demand is projected to triple by 2028. That increase alone could equal what Lake Mead has lost to drought.",
      source: "Industry projections based on current DC construction pipeline"
    },
    {
      icon: "\u26A1",
      headline: `AI power demand (~${GLOBAL.aiPowerDemandGW} GW) rivals the entire UK's electricity consumption. Every kilowatt-hour needs ~${GLOBAL.averageWUE}L of cooling water.`,
      source: "IEA projections; industry WUE data"
    },
    {
      icon: "\uD83E\uDD69",
      headline: `Daily US AI water use equals producing ${Math.round(GLOBAL.aiDailyGallonsUS / GLOBAL.beefGallonsPerPound).toLocaleString()} pounds of beef \u2014 enough to feed a city for a week.`,
      source: `~${GLOBAL.beefGallonsPerPound.toLocaleString()} gallons per pound of beef`
    }
  ];
}
