/**
 * Illuminati — Bug Injector (v3)
 *
 * KEY DESIGN: Background is the single source of truth for counts.
 * The injector NEVER increments locally. On each response event it:
 *   1. Plays the tick animation (immediate feedback)
 *   2. Asks the background for updated counts
 *   3. If background doesn't respond within 500ms, retries once
 *
 * This eliminates the race condition where local++ and background
 * broadcast were fighting, causing the counter to jump then fall back.
 */

const IlluminatiInjector = (() => {
  let bugEl = null;
  let mode = "queries";
  let queryCount = 0;
  let totalWaterMl = 0;
  let conversationType = null;
  let retryTimer = null;

  const DROP_SVG = `<svg width="10" height="13" viewBox="0 0 12 15" class="illuminati-drop">
    <path d="M6 0C6 0 1.5 6.5 1.5 10C1.5 12.5 3.5 14.5 6 14.5C8.5 14.5 10.5 12.5 10.5 10C10.5 6.5 6 0 6 0Z" fill="#60A5FA" opacity="0.85"/>
  </svg>`;

  // --- INJECT ---

  function inject() {
    if (bugEl) return;

    bugEl = document.createElement("div");
    bugEl.id = "illuminati-bug";
    bugEl.innerHTML = `
      <div class="illuminati-pill" id="illuminati-pill">
        ${DROP_SVG}
        <span class="illuminati-value" id="illuminati-value">0</span>
        <span class="illuminati-unit" id="illuminati-unit"></span>
      </div>
      <div class="illuminati-tooltip" id="illuminati-tooltip">
        queries today \u00B7 click to expand
      </div>
      <div class="illuminati-toggle" id="illuminati-toggle" title="Switch display">\u21C4</div>
      <div class="illuminati-type-badge" id="illuminati-type-badge">
        <div class="illuminati-type-label" id="illuminati-type-label"></div>
        <div class="illuminati-type-alt" id="illuminati-type-alt"></div>
      </div>
    `;

    document.body.appendChild(bugEl);

    document.getElementById("illuminati-pill").addEventListener("click", () => {
      safeSend({ type: "ILLUMINATI_OPEN_POPUP" });
    });

    document.getElementById("illuminati-toggle").addEventListener("click", (e) => {
      e.stopPropagation();
      mode = mode === "queries" ? "water" : "queries";
      updateDisplay();
      try { chrome.storage.local.set({ bugMode: mode }); } catch (e) {}
    });

    // Load saved mode
    try {
      chrome.storage.local.get(["bugMode"], (result) => {
        if (chrome.runtime.lastError) return;
        if (result?.bugMode) {
          mode = result.bugMode;
          updateDisplay();
        }
      });
    } catch (e) {}

    // Load today's counts
    requestCounts();
  }

  // --- SAFE MESSAGING ---

  /**
   * Send a message to the background, swallowing errors from disconnected ports.
   */
  function safeSend(msg, callback) {
    try {
      chrome.runtime.sendMessage(msg, (response) => {
        if (chrome.runtime.lastError) {
          // Service worker was asleep or port disconnected — that's OK
          console.debug("[Illuminati] Message error (will retry):", chrome.runtime.lastError.message);
          if (callback) callback(null);
          return;
        }
        if (callback) callback(response);
      });
    } catch (e) {
      console.debug("[Illuminati] Send failed:", e.message);
      if (callback) callback(null);
    }
  }

  // --- REQUEST COUNTS ---

  function requestCounts() {
    safeSend({ type: "ILLUMINATI_GET_TODAY" }, (response) => {
      if (response) {
        queryCount = response.queryCount || 0;
        totalWaterMl = response.totalWaterMl || 0;
        updateDisplay();
      }
    });
  }

  // --- DISPLAY ---

  function updateDisplay() {
    if (!bugEl) return;

    const valueEl = document.getElementById("illuminati-value");
    const unitEl = document.getElementById("illuminati-unit");
    const tooltipEl = document.getElementById("illuminati-tooltip");
    if (!valueEl) return;

    if (mode === "queries") {
      valueEl.textContent = queryCount;
      unitEl.textContent = "";
      tooltipEl.textContent = `${queryCount} quer${queryCount === 1 ? "y" : "ies"} today \u00B7 click to expand`;
    } else {
      const display = totalWaterMl < 1 ? totalWaterMl.toFixed(1) : Math.round(totalWaterMl);
      valueEl.textContent = display;
      unitEl.textContent = "ml";
      tooltipEl.textContent = `~${display}ml est. water today \u00B7 click to expand`;
    }

    // Conversation type badge
    const badgeEl = document.getElementById("illuminati-type-badge");
    const labelEl = document.getElementById("illuminati-type-label");
    const altEl = document.getElementById("illuminati-type-alt");

    if (conversationType) {
      badgeEl.classList.add("has-type");
      labelEl.textContent = `${conversationType.icon} ${conversationType.label}`;
      altEl.textContent = `Instead: ${conversationType.alternativePath}`;
    } else {
      badgeEl.classList.remove("has-type");
    }
  }

  // --- RESPONSE HANDLER ---

  function onResponse(record) {
    // Update conversation type (local, no race issue)
    if (record.conversationType) {
      try {
        const types = (window.IlluminatiConversationTypes || IlluminatiConversationTypes).TYPES;
        conversationType = types[record.conversationType] || null;
      } catch (e) {}
    }

    // Tick animation
    if (bugEl) {
      bugEl.classList.remove("illuminati-ticking");
      void bugEl.offsetWidth; // force reflow
      bugEl.classList.add("illuminati-ticking");
      setTimeout(() => bugEl.classList.remove("illuminati-ticking"), 400);
    }

    // Request updated counts from background.
    // Give background 200ms to process the ILLUMINATI_RESPONSE message first,
    // then ask for the updated counts. If it fails, retry after 800ms.
    clearTimeout(retryTimer);
    setTimeout(() => {
      safeSend({ type: "ILLUMINATI_GET_TODAY" }, (response) => {
        if (response) {
          queryCount = response.queryCount || 0;
          totalWaterMl = response.totalWaterMl || 0;
          updateDisplay();
        } else {
          // Retry once after another delay
          retryTimer = setTimeout(requestCounts, 800);
        }
      });
    }, 200);
  }

  // --- INIT ---

  function init() {
    inject();

    // Listen for response events from detector
    window.addEventListener("illuminati-response", (e) => {
      onResponse(e.detail);
    });

    // Listen for broadcasts from background (cross-tab updates)
    try {
      chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
        if (msg.type === "ILLUMINATI_TODAY_UPDATE") {
          queryCount = msg.data.queryCount;
          totalWaterMl = msg.data.totalWaterMl;
          updateDisplay();
        }
        // Must return false or undefined for non-async
      });
    } catch (e) {}
  }

  return { init, inject, onResponse, updateDisplay };
})();

// --- INIT ---
if (typeof window !== "undefined") {
  window.IlluminatiInjector = IlluminatiInjector;

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
      const detected = (window.IlluminatiDetector || IlluminatiDetector).init();
      if (detected) IlluminatiInjector.init();
    });
  } else {
    const detected = (window.IlluminatiDetector || IlluminatiDetector).init();
    if (detected) IlluminatiInjector.init();
  }
}
