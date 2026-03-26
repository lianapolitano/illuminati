/**
 * Illuminati — Background Service Worker (v3)
 *
 * The service worker can go to sleep and wake up at any time in MV3.
 * On wake, all global variables are reset to their initial values.
 *
 * KEY DESIGN:
 *   - `todayData` starts as null (not a default object).
 *   - `ensureReady()` loads from storage and is called before EVERY operation.
 *   - It's idempotent: if already loaded, it returns immediately.
 *   - Every message handler awaits ensureReady() before touching todayData.
 *   - No message queue needed — just await the init in each handler.
 */

const STORAGE_KEYS = {
  TODAY: "illuminati_today",
  HISTORY: "illuminati_history"
};

let todayData = null;
let readyPromise = null;

function getTodayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function freshDay() {
  return {
    date: getTodayKey(),
    queryCount: 0,
    totalWaterMl: 0,
    responses: [],
    byProvider: {},
    conversationTypes: {}
  };
}

/**
 * Ensure todayData is loaded from storage. Idempotent.
 */
function ensureReady() {
  if (todayData) {
    // Check if day rolled over while we were asleep
    if (todayData.date !== getTodayKey()) {
      // Need to archive and reset — invalidate and re-init
      todayData = null;
      readyPromise = null;
    } else {
      return Promise.resolve();
    }
  }

  if (readyPromise) return readyPromise;

  readyPromise = (async () => {
    try {
      const result = await chrome.storage.local.get([STORAGE_KEYS.TODAY]);
      const stored = result[STORAGE_KEYS.TODAY];

      if (stored && stored.date === getTodayKey()) {
        todayData = stored;
      } else {
        if (stored && stored.date) {
          await archiveDay(stored);
        }
        todayData = freshDay();
        await save();
      }
    } catch (e) {
      console.debug("[Illuminati BG] Init error:", e);
      todayData = freshDay();
    }
  })();

  return readyPromise;
}

async function save() {
  if (!todayData) return;
  try {
    await chrome.storage.local.set({ [STORAGE_KEYS.TODAY]: todayData });
  } catch (e) {
    console.debug("[Illuminati BG] Save error:", e);
  }
}

async function archiveDay(dayData) {
  try {
    const result = await chrome.storage.local.get([STORAGE_KEYS.HISTORY]);
    const history = result[STORAGE_KEYS.HISTORY] || [];
    history.push({
      date: dayData.date,
      queryCount: dayData.queryCount,
      totalWaterMl: dayData.totalWaterMl,
      byProvider: dayData.byProvider,
      conversationTypes: dayData.conversationTypes
    });
    while (history.length > 90) history.shift();
    await chrome.storage.local.set({ [STORAGE_KEYS.HISTORY]: history });
  } catch (e) {
    console.debug("[Illuminati BG] Archive error:", e);
  }
}

// --- RESPONSE HANDLING ---

async function handleResponse(data, tabId) {
  await ensureReady();

  todayData.queryCount++;
  todayData.totalWaterMl += data.waterMid || 0;

  todayData.responses.push({
    timestamp: data.timestamp || Date.now(),
    provider: data.provider,
    model: data.model,
    modelLabel: data.modelLabel,
    tier: data.tier,
    charCount: data.charCount,
    estTokens: data.estTokens,
    hiddenLow: data.hiddenLow,
    hiddenHigh: data.hiddenHigh,
    waterLow: data.waterLow,
    waterHigh: data.waterHigh,
    waterMid: data.waterMid,
    isReasoning: data.isReasoning,
    conversationType: data.conversationType,
    tabId
  });
  if (todayData.responses.length > 200) {
    todayData.responses = todayData.responses.slice(-200);
  }

  if (data.provider) {
    if (!todayData.byProvider[data.provider]) {
      todayData.byProvider[data.provider] = { queries: 0, waterMl: 0 };
    }
    todayData.byProvider[data.provider].queries++;
    todayData.byProvider[data.provider].waterMl += data.waterMid || 0;
  }

  if (data.conversationType) {
    if (!todayData.conversationTypes[data.conversationType]) {
      todayData.conversationTypes[data.conversationType] = 0;
    }
    todayData.conversationTypes[data.conversationType]++;
  }

  await save();
  broadcastUpdate();
}

function broadcastUpdate() {
  if (!todayData) return;
  const update = {
    type: "ILLUMINATI_TODAY_UPDATE",
    data: {
      queryCount: todayData.queryCount,
      totalWaterMl: todayData.totalWaterMl
    }
  };

  chrome.tabs.query({}, (tabs) => {
    if (chrome.runtime.lastError) return;
    for (const tab of tabs) {
      try {
        chrome.tabs.sendMessage(tab.id, update).catch(() => {});
      } catch (e) {}
    }
  });
}

async function getHistory() {
  try {
    const result = await chrome.storage.local.get([STORAGE_KEYS.HISTORY]);
    return result[STORAGE_KEYS.HISTORY] || [];
  } catch (e) {
    return [];
  }
}

function getTabResponses(tabId) {
  if (!todayData) return [];
  return todayData.responses.filter(r => r.tabId === tabId);
}

// --- MESSAGE HANDLER ---

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  const tabId = sender?.tab?.id;

  // ALL handlers go through ensureReady first
  (async () => {
    await ensureReady();

    switch (msg.type) {
      case "ILLUMINATI_RESPONSE":
        await handleResponse(msg.data, tabId);
        sendResponse({ ok: true, queryCount: todayData.queryCount });
        break;

      case "ILLUMINATI_GET_TODAY":
        sendResponse({
          queryCount: todayData.queryCount,
          totalWaterMl: todayData.totalWaterMl
        });
        break;

      case "ILLUMINATI_GET_TAB_RESPONSES":
        sendResponse({ responses: getTabResponses(msg.tabId || tabId) });
        break;

      case "ILLUMINATI_GET_ALL_DATA": {
        const history = await getHistory();
        sendResponse({
          today: {
            ...todayData,
            responseCount: todayData.responses.length,
            recentResponses: todayData.responses.slice(-50)
          },
          history
        });
        break;
      }

      case "ILLUMINATI_OPEN_POPUP":
        try { chrome.action.openPopup?.(); } catch (e) {}
        sendResponse({ ok: true });
        break;

      default:
        sendResponse({ error: "unknown message type" });
    }
  })();

  // MUST return true to keep the message channel open for async response
  return true;
});

// --- DAILY ALARM ---
try {
  chrome.alarms.create("illuminati-daily-check", { periodInMinutes: 60 });
  chrome.alarms.onAlarm.addListener(async (alarm) => {
    if (alarm.name === "illuminati-daily-check") {
      await ensureReady();
      if (todayData && getTodayKey() !== todayData.date) {
        await archiveDay(todayData);
        todayData = freshDay();
        readyPromise = null;
        await save();
        broadcastUpdate();
      }
    }
  });
} catch (e) {
  console.debug("[Illuminati BG] Alarms error:", e);
}

// Eagerly load state on startup
ensureReady();
