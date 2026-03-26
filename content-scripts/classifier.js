/**
 * Illuminati — Conversation Classifier (v2)
 *
 * v1 relied on captured user messages, which often failed because
 * the input field gets cleared before we can read it.
 *
 * v2 improvements:
 *   - Also classifies based on RESPONSE text (what the AI wrote back),
 *     which is always available since that's what we're measuring.
 *   - Combines user messages (when available) + response text for better signal.
 *   - Re-classifies on every new response, not just new user messages.
 */

const IlluminatiClassifier = (() => {
  let sessionUserMessages = [];
  let sessionResponseTexts = [];
  let currentClassification = null;

  /**
   * Add a user message and re-classify.
   */
  function addMessage(text) {
    if (!text || text.trim().length === 0) return currentClassification;
    sessionUserMessages.push(text.trim());
    return reclassify();
  }

  /**
   * Add a response text and re-classify.
   * This is the key addition — responses are ALWAYS available.
   */
  function addResponse(text) {
    if (!text || text.trim().length < 20) return currentClassification;
    // Just use first ~500 chars of response for classification (enough signal, less noise)
    sessionResponseTexts.push(text.trim().slice(0, 500));
    return reclassify();
  }

  /**
   * Re-classify using all available signal.
   */
  function reclassify() {
    const classifier = window.IlluminatiConversationTypes || IlluminatiConversationTypes;

    // Combine user messages + response snippets
    // Weight user messages more (they're more intentional)
    const allText = [
      ...sessionUserMessages,
      ...sessionUserMessages, // counted twice for weighting
      ...sessionResponseTexts
    ].join(" ");

    currentClassification = classifier.classify(allText);
    return currentClassification;
  }

  function getCurrent() {
    return currentClassification;
  }

  function getAlternative() {
    if (!currentClassification) return null;
    return {
      type: currentClassification.label,
      icon: currentClassification.icon,
      alternative: currentClassification.alternativePath,
      cost: currentClassification.alternativeCost
    };
  }

  function reset() {
    sessionUserMessages = [];
    sessionResponseTexts = [];
    currentClassification = null;
  }

  function getMessageCount() {
    return sessionUserMessages.length;
  }

  return {
    addMessage,
    addResponse,
    getCurrent,
    getAlternative,
    reset,
    getMessageCount,
    reclassify
  };
})();

if (typeof window !== "undefined") {
  window.IlluminatiClassifier = IlluminatiClassifier;
}
