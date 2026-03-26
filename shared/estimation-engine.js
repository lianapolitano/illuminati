/**
 * Illuminati — Estimation Engine
 * All water math runs locally. No API calls. No cloud compute.
 * Every number is a RANGE, never a point estimate.
 */

const IlluminatiEstimation = (() => {
  /**
   * Estimate tokens from character count.
   * English heuristic: ~4 chars per token, ±20-30%.
   */
  function estimateTokens(charCount) {
    return Math.round(charCount / 4);
  }

  /**
   * Calculate hidden reasoning token range.
   * Reasoning models generate 5-20x more internal tokens than visible output.
   */
  function estimateHiddenTokens(visibleTokens, tier) {
    const tierData = window.ILLUMINATI_MODEL_TIERS?.[tier] || ILLUMINATI_MODEL_TIERS[tier];
    if (!tierData || !tierData.hiddenTokenMultiplier) {
      return { low: 0, high: 0 };
    }
    return {
      low: visibleTokens * tierData.hiddenTokenMultiplier[0],
      high: visibleTokens * tierData.hiddenTokenMultiplier[1]
    };
  }

  /**
   * Core water estimation.
   * Returns { low, high, mid } in milliliters.
   */
  function estimateWater(tier, estimatedTokens, hiddenLow = 0, hiddenHigh = 0) {
    const tiers = window.ILLUMINATI_MODEL_TIERS || ILLUMINATI_MODEL_TIERS;
    const t = tiers[tier];
    if (!t) return { low: 0, high: 0, mid: 0 };

    if (tier === "image_gen") {
      return {
        low: t.mlPerImage[0],
        high: t.mlPerImage[1],
        mid: (t.mlPerImage[0] + t.mlPerImage[1]) / 2
      };
    }

    const totalTokensLow = (estimatedTokens + hiddenLow) / 1000;
    const totalTokensHigh = (estimatedTokens + hiddenHigh) / 1000;
    const low = Math.round(t.mlPer1kTokens[0] * totalTokensLow * 100) / 100;
    const high = Math.round(t.mlPer1kTokens[1] * totalTokensHigh * 100) / 100;
    return {
      low,
      high,
      mid: Math.round((low + high) / 2 * 100) / 100
    };
  }

  /**
   * Full estimation pipeline for a single response.
   * Takes raw observables, returns complete estimate with transparency data.
   */
  function estimateResponse({ charCount, tier, isReasoning = false, timeToFirstTokenMs = null }) {
    const estTokens = estimateTokens(charCount);
    const hidden = isReasoning ? estimateHiddenTokens(estTokens, tier) : { low: 0, high: 0 };
    const water = estimateWater(tier, estTokens, hidden.low, hidden.high);

    // Build transparency breakdown
    const transparency = {
      measuredChars: charCount,
      estimatedTokens: estTokens,
      tokenEstimateAccuracy: "±20-30%",
      hiddenTokenRange: isReasoning ? `${hidden.low.toLocaleString()}-${hidden.high.toLocaleString()}` : "n/a",
      reasoningDetected: isReasoning,
      tierUsed: tier,
      waterRateRange: `${(window.ILLUMINATI_MODEL_TIERS || ILLUMINATI_MODEL_TIERS)[tier]?.mlPer1kTokens?.join("-") || "?"}ml/1K tokens`,
      unknowns: [
        "Actual token count (estimated from characters)",
        "GPU count per inference",
        "Which data center served this request",
        "Cooling method and ambient temperature",
        isReasoning ? "Exact hidden reasoning token count (5-20x multiplier)" : null,
        "Indirect water from electricity generation"
      ].filter(Boolean)
    };

    return {
      charCount,
      estTokens,
      hiddenLow: hidden.low,
      hiddenHigh: hidden.high,
      water,
      transparency
    };
  }

  /**
   * Human-readable water label for quick display.
   */
  function waterLabel(ml) {
    if (ml < 0.5) return "a few drops";
    if (ml < 2.5) return "~\u00BD tsp";
    if (ml < 15) return "~1 tbsp";
    if (ml < 60) return "~a shot glass";
    if (ml < 250) return "~a cup";
    if (ml < 500) return "~a bottle";
    return `~${(ml / 1000).toFixed(1)}L`;
  }

  /**
   * Format water range for display.
   */
  function formatWaterRange(low, high) {
    if (low === high) return `${low.toFixed(1)}ml`;
    return `${low.toFixed(1)}\u2013${high.toFixed(1)}ml`;
  }

  return {
    estimateTokens,
    estimateHiddenTokens,
    estimateWater,
    estimateResponse,
    waterLabel,
    formatWaterRange
  };
})();

if (typeof window !== "undefined") {
  window.IlluminatiEstimation = IlluminatiEstimation;
}
