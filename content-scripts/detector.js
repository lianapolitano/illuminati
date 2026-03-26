/**
 * Illuminati — DOM Detector (v3)
 *
 * STRATEGY: Text-fingerprint diffing.
 *
 * Previous versions tried to count response elements and detect streaming
 * indicators. This broke because:
 *   - Broad selectors like .prose match user msgs, assistant msgs, AND page chrome
 *   - queryAll stopping at the first matching selector gave unstable counts
 *   - Streaming indicators vary across deploys and providers
 *
 * New approach:
 *   1. Every 400ms, gather ALL text from ALL candidate containers on the page
 *      and concatenate into a single fingerprint string.
 *   2. When the fingerprint GROWS (new text appeared), we're in "streaming" state.
 *   3. When the fingerprint STOPS growing for ~1.2s, streaming ended.
 *   4. Diff the fingerprint against the last-seen baseline to extract the
 *      NEW text (the response). Use its length as charCount.
 *   5. This works regardless of selector precision — even if user messages
 *      are included, their text was in the PREVIOUS fingerprint, so the diff
 *      naturally excludes them.
 *
 * User input capture:
 *   - Continuously cache the input field's content (it gets cleared on send).
 *   - Also scrape rendered user messages as fallback for the classifier.
 */

const IlluminatiDetector = (() => {
  let currentProvider = null;
  let currentProviderKey = null;

  // Text fingerprinting state
  let baselineText = "";           // text at last completed response
  let previousPollText = "";       // text at previous poll tick
  let growingSince = 0;            // timestamp when text first started growing
  let stableCount = 0;             // consecutive polls where text didn't change
  let isGrowing = false;           // are we currently in a "streaming" state?
  let lastCompletedLength = 0;     // length of baselineText (avoid re-measuring)

  // User input
  let lastInputText = "";
  let userMessages = [];

  // Handles
  let pollHandle = null;
  let observerHandle = null;

  // Config
  const POLL_MS = 400;
  const STABLE_THRESHOLD = 3;      // polls of no change = response complete (~1.2s)
  const MIN_NEW_CHARS = 20;        // ignore tiny diffs (page chrome flicker)
  const GROWTH_DEBOUNCE_MS = 600;  // minimum time text must grow before we consider it streaming

  // --- PROVIDER DETECTION ---

  function detectProvider() {
    const host = window.location.hostname;
    const providers = window.ILLUMINATI_PROVIDERS || ILLUMINATI_PROVIDERS;
    for (const [key, provider] of Object.entries(providers)) {
      if (provider.domains.some(d => host.includes(d))) {
        currentProvider = provider;
        currentProviderKey = key;
        return provider;
      }
    }
    return null;
  }

  // --- DOM HELPERS ---

  /**
   * Try multiple selectors, return first element match.
   */
  function queryFirst(selectors) {
    if (!selectors || selectors.length === 0) return null;
    for (const sel of selectors) {
      try {
        const el = document.querySelector(sel.trim());
        if (el) return el;
      } catch (e) {}
    }
    return null;
  }

  /**
   * Try multiple selectors, UNION all results (deduplicated).
   * This is critical — we want ALL matching elements, not just the first
   * selector that happens to match something.
   */
  function queryAllUnion(selectors) {
    if (!selectors || selectors.length === 0) return [];
    const seen = new Set();
    const results = [];
    for (const sel of selectors) {
      try {
        const els = document.querySelectorAll(sel.trim());
        for (const el of els) {
          if (!seen.has(el)) {
            seen.add(el);
            results.push(el);
          }
        }
      } catch (e) {}
    }
    return results;
  }

  // --- TEXT FINGERPRINTING ---

  /**
   * Gather combined text from all response-like containers on the page.
   * We use a separator to prevent adjacent elements from blending.
   */
  function gatherPageText() {
    const sels = currentProvider?.detection?.responseSelectors;
    if (!sels) return "";
    const elements = queryAllUnion(sels);
    // Deduplicate: if element A contains element B, only use A's text
    const topLevel = elements.filter(el =>
      !elements.some(other => other !== el && other.contains(el))
    );
    return topLevel.map(el => (el.textContent || "").trim()).join("\n---\n");
  }

  // --- MODEL / REASONING DETECTION ---

  function detectModel() {
    if (!currentProvider) return currentProvider?.defaultModel;
    const sels = currentProvider.detection.modelSelectors;
    if (!sels || sels.length === 0) return currentProvider.defaultModel;

    const el = queryFirst(sels);
    if (el) {
      const text = (el.textContent || el.innerText || "").toLowerCase();
      for (const [modelKey, modelData] of Object.entries(currentProvider.models)) {
        if (text.includes(modelData.label.toLowerCase()) || text.includes(modelKey)) {
          return modelKey;
        }
      }
    }
    return currentProvider.defaultModel;
  }

  function detectReasoning() {
    const thinkingSelectors = [
      "[class*='thinking']", "[class*='Thinking']",
      "[data-thinking]", ".thinking-indicator",
      "[class*='reasoning']", "[aria-label*='thinking']",
      ".extended-thinking", "[class*='ThinkingBlock']"
    ];
    if (queryFirst(thinkingSelectors)) return true;

    const model = detectModel();
    const modelData = currentProvider?.models[model];
    if (!modelData) return false;
    const tiers = window.ILLUMINATI_MODEL_TIERS || ILLUMINATI_MODEL_TIERS;
    return tiers[modelData.tier]?.hiddenTokenMultiplier !== null;
  }

  // --- USER INPUT TRACKING ---

  function watchInput() {
    // Poll input field every 400ms and cache its non-empty content
    setInterval(() => {
      const el = queryFirst(currentProvider?.detection?.inputSelectors);
      if (!el) return;
      const text = (el.value || el.textContent || el.innerText || "").trim();
      if (text.length > 0) {
        lastInputText = text;
      }
    }, 400);

    // Capture on Enter (before field is cleared)
    document.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey) {
        const el = queryFirst(currentProvider?.detection?.inputSelectors);
        if (el) {
          const text = (el.value || el.textContent || el.innerText || "").trim();
          if (text.length > 0) lastInputText = text;
        }
        if (lastInputText) {
          userMessages.push(lastInputText);
          lastInputText = "";
        }
      }
    }, true);

    // Capture on send button click
    document.addEventListener("click", (e) => {
      const btn = e.target.closest("button");
      if (!btn) return;
      const label = (btn.textContent || btn.getAttribute("aria-label") || "").toLowerCase();
      const testId = btn.getAttribute("data-testid") || "";
      if (label.includes("send") || testId.includes("send") || label.includes("submit")) {
        if (lastInputText) {
          userMessages.push(lastInputText);
          lastInputText = "";
        }
      }
    }, true);
  }

  /**
   * Scrape rendered user messages from the DOM as fallback.
   */
  function scrapeUserMessages() {
    const sels = currentProvider?.detection?.userMessageSelectors;
    if (!sels || sels.length === 0) return [];
    const elements = queryAllUnion(sels);
    return elements.map(el => (el.textContent || "").trim()).filter(t => t.length > 0);
  }

  // --- RESPONSE COMPLETION ---

  function onResponseComplete(newText) {
    if (!newText || newText.length < MIN_NEW_CHARS) return;

    const charCount = newText.length;
    const modelKey = detectModel();
    const modelData = currentProvider?.models[modelKey];
    if (!modelData) return;

    const isReasoning = detectReasoning();

    // Estimation
    const estimation = window.IlluminatiEstimation || IlluminatiEstimation;
    const estimate = estimation.estimateResponse({
      charCount,
      tier: modelData.tier,
      isReasoning
    });

    // Classification — feed BOTH user messages AND response text to the classifier
    // Response text is always available; user messages may have been missed
    const classifierBridge = window.IlluminatiClassifier || IlluminatiClassifier;
    // Feed scraped user messages if we missed input captures
    if (userMessages.length === 0) {
      const scraped = scrapeUserMessages();
      for (const msg of scraped) classifierBridge.addMessage(msg);
    }
    classifierBridge.addResponse(newText);
    const classification = classifierBridge.getCurrent();

    const record = {
      timestamp: Date.now(),
      provider: currentProviderKey,
      model: modelKey,
      modelLabel: modelData.label,
      tier: modelData.tier,
      charCount: estimate.charCount,
      estTokens: estimate.estTokens,
      hiddenLow: estimate.hiddenLow,
      hiddenHigh: estimate.hiddenHigh,
      waterLow: estimate.water.low,
      waterHigh: estimate.water.high,
      waterMid: estimate.water.mid,
      isReasoning,
      conversationType: classification?.type || null,
      transparency: estimate.transparency
    };

    console.debug(`[Illuminati] Response detected: ${charCount} chars, ${modelData.label}, ${estimate.water.mid}ml, type=${classification?.type || "none"}`);

    // Send to background
    try {
      chrome.runtime.sendMessage({ type: "ILLUMINATI_RESPONSE", data: record });
    } catch (e) {
      console.debug("[Illuminati] Could not reach background:", e.message);
    }

    // Notify injected Bug UI
    window.dispatchEvent(new CustomEvent("illuminati-response", { detail: record }));
  }

  // --- CORE POLL LOOP ---

  function startPolling() {
    pollHandle = setInterval(() => {
      const currentText = gatherPageText();
      const currentLength = currentText.length;

      if (currentLength > previousPollText.length + 3) {
        // Text is growing
        if (!isGrowing) {
          isGrowing = true;
          growingSince = Date.now();
        }
        stableCount = 0;
      } else if (currentText === previousPollText) {
        // Text unchanged this tick
        if (isGrowing) {
          stableCount++;

          // Stable long enough? Response complete.
          if (stableCount >= STABLE_THRESHOLD) {
            // Only count it if growth lasted long enough to be a real response
            const growthDuration = Date.now() - growingSince;
            if (growthDuration >= GROWTH_DEBOUNCE_MS) {
              // Extract new text by diffing against baseline
              const newText = extractNewText(baselineText, currentText);
              if (newText.length >= MIN_NEW_CHARS) {
                onResponseComplete(newText);
              }
            }
            // Update baseline regardless
            baselineText = currentText;
            lastCompletedLength = currentLength;
            isGrowing = false;
            stableCount = 0;
          }
        }
      } else {
        // Text changed but didn't grow (edits, deletions, UI reflow)
        // Reset stability but don't reset growing state
        stableCount = 0;
      }

      previousPollText = currentText;
    }, POLL_MS);
  }

  /**
   * Extract the new portion of text by finding the suffix that differs.
   * We look for the longest common prefix between baseline and current,
   * and everything after that in current is "new".
   */
  function extractNewText(baseline, current) {
    if (!baseline) return current;
    if (current.length <= baseline.length) return "";

    // Fast path: if current starts with baseline, the new text is the suffix
    if (current.startsWith(baseline)) {
      return current.slice(baseline.length).trim();
    }

    // Slower path: find where they diverge
    // (handles cases where page chrome shifted things around)
    let commonLen = 0;
    const minLen = Math.min(baseline.length, current.length);
    for (let i = 0; i < minLen; i++) {
      if (baseline[i] === current[i]) {
        commonLen = i + 1;
      } else {
        break;
      }
    }

    const newPart = current.slice(commonLen).trim();
    // Sanity: if more than 80% is "new", something shifted — use length delta instead
    if (newPart.length > current.length * 0.8 && baseline.length > 100) {
      // Fallback: just report the delta in characters
      const deltaLen = current.length - baseline.length;
      if (deltaLen > MIN_NEW_CHARS) {
        // Return the last deltaLen characters as a rough approximation
        return current.slice(-deltaLen).trim();
      }
      return "";
    }

    return newPart;
  }

  // --- MUTATION OBSERVER (supplementary) ---

  /**
   * MutationObserver as a NUDGE — it just resets the stability counter
   * to ensure the poll loop re-checks. It does NOT directly detect responses.
   */
  function startObserver() {
    observerHandle = new MutationObserver(() => {
      // If we're growing, any DOM change resets stability (text might still be streaming)
      if (isGrowing) {
        stableCount = 0;
      }
    });

    observerHandle.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true
    });
  }

  // --- INIT ---

  function init() {
    const provider = detectProvider();
    if (!provider) {
      console.debug("[Illuminati] No recognized AI provider on this page.");
      return false;
    }

    console.debug(`[Illuminati] Detected provider: ${provider.name}`);

    // Snapshot current page text as baseline (everything already rendered)
    baselineText = gatherPageText();
    previousPollText = baselineText;
    lastCompletedLength = baselineText.length;

    watchInput();
    startPolling();
    startObserver();
    return true;
  }

  function destroy() {
    if (pollHandle) clearInterval(pollHandle);
    if (observerHandle) observerHandle.disconnect();
  }

  return {
    init,
    destroy,
    detectProvider,
    detectModel,
    detectReasoning,
    gatherPageText,
    get provider() { return currentProvider; },
    get providerKey() { return currentProviderKey; }
  };
})();

if (typeof window !== "undefined") {
  window.IlluminatiDetector = IlluminatiDetector;
}
