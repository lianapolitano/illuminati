/**
 * Illuminati — Contextual Comparison Engine
 * Comparisons that connect to WHY the number matters, not just HOW MUCH.
 * Follows the displacement framing: the real cost is local water displacement.
 */

const IlluminatiComparisons = (() => {
  const G = typeof window !== "undefined"
    ? (window.ILLUMINATI_GLOBAL || ILLUMINATI_GLOBAL)
    : ILLUMINATI_GLOBAL;

  /**
   * Individual-scale comparisons.
   * Makes small numbers feel weighty by connecting to values.
   */
  function getIndividualComparison(ml) {
    // Tangible unit
    let unit;
    if (ml < 0.05) unit = { amount: "a drop or two", tangible: "barely visible" };
    else if (ml < 0.5) unit = { amount: "a few drops", tangible: "less than a teaspoon" };
    else if (ml < 2.5) unit = { amount: "about half a teaspoon", tangible: "a small medicine dose" };
    else if (ml < 5) unit = { amount: "about a teaspoon", tangible: "a teaspoon of cough medicine" };
    else if (ml < 15) unit = { amount: "about a tablespoon", tangible: "a sip of water" };
    else if (ml < 30) unit = { amount: "about a shot glass", tangible: "one swallow of water" };
    else if (ml < 250) unit = { amount: `about ${Math.round(ml / 30)} shot glasses`, tangible: `${(ml / 250).toFixed(1)} cups` };
    else if (ml < 500) unit = { amount: "about a cup", tangible: "one glass of drinking water" };
    else unit = { amount: `about ${(ml / 500).toFixed(1)} bottles`, tangible: `${(ml / 1000).toFixed(1)} liters` };

    // Value-connected context
    const emergencyDailyMl = G.emergencyWaterAllocationLiters * 1000;
    const contexts = [];

    if (ml >= 10) {
      const fractionOfEmergency = (ml / emergencyDailyMl * 100).toFixed(1);
      contexts.push({
        text: `${fractionOfEmergency}% of the daily drinking water allocation for a displaced person in a refugee camp (~${G.emergencyWaterAllocationLiters}L/day in emergency settings).`,
        weight: "heavy",
        category: "access"
      });
    }

    if (ml >= 1) {
      contexts.push({
        text: `This water likely evaporated from a cooling tower in a region where ${G.percentUSInDrought}% of the US is currently in drought.`,
        weight: "medium",
        category: "displacement"
      });
    }

    if (ml < 5) {
      contexts.push({
        text: "Individually tiny. But you're one of hundreds of millions of daily AI users.",
        weight: "light",
        category: "scale"
      });
    }

    return { unit, contexts };
  }

  /**
   * Session-scale comparisons.
   * For aggregated daily/weekly/monthly numbers.
   */
  function getSessionComparison(ml, queryCount, periodLabel = "today") {
    const comparisons = [];

    // Always include the collective context
    const dailyAIMl = G.aiDailyGallonsUS * 3785.41; // gallons to ml
    const userFraction = ml / dailyAIMl;

    comparisons.push({
      type: "collective",
      text: `While you used ${queryCount} queries ${periodLabel}, US AI data centers used an estimated ${(G.aiDailyGallonsUS / 1_000_000).toFixed(0)} million gallons of water.`,
      subtext: `That's equivalent to the daily water supply for a city of ~300,000 people.`
    });

    if (ml > 50) {
      comparisons.push({
        type: "access",
        text: `Your ${periodLabel} AI usage required about ${(ml / 1000).toFixed(2)}L of water \u2014 roughly ${(ml / (G.emergencyWaterAllocationLiters * 1000) * 100).toFixed(0)}% of a crisis water ration.`,
        subtext: `920 million children worldwide are highly exposed to water scarcity.`
      });
    }

    // Displacement framing
    comparisons.push({
      type: "displacement",
      text: `~80% of this water evaporated from cooling towers and entered the atmosphere. It returns as rain in ~9 days \u2014 but likely to a different watershed.`,
      subtext: `Two-thirds of new data centers since 2022 are built in already water-stressed regions.`
    });

    return comparisons;
  }

  /**
   * Population-scale comparisons.
   * For the "Everyone" / collective impact view.
   */
  function getPopulationComparisons() {
    const dailyGallons = G.aiDailyGallonsUS;
    const dailyLiters = dailyGallons * 3.78541;
    const emergencyLitersPerPerson = G.emergencyWaterAllocationLiters;
    const peopleSupportable = Math.round(dailyLiters / emergencyLitersPerPerson);

    return [
      {
        headline: "Daily AI water use could provide drinking water to every person in the DRC who currently lacks access \u2014 four times over.",
        source: "Based on ~112M gallons/day US AI water use at 2.75L/person/day emergency allocation",
        icon: "\uD83C\uDF0D"
      },
      {
        headline: `${G.percentUSInDrought}% of the US is in drought right now. ${Math.round(G.fractionNewDCsWaterStressed * 100)}% of new data centers since 2022 are built in already water-stressed regions.`,
        source: "US Drought Monitor, March 2026; DC construction data from industry reports",
        icon: "\uD83C\uDFDC\uFE0F"
      },
      {
        headline: `AI data centers' water demand is projected to triple by 2028. That increase alone could equal what Lake Mead has lost to drought.`,
        source: "Industry projections based on current DC construction pipeline",
        icon: "\uD83D\uDCC8"
      },
      {
        headline: `Today's AI power demand (~${G.aiPowerDemandGW} GW) rivals the entire UK's electricity consumption. Every kilowatt-hour needs ~${G.averageWUE}L of cooling water.`,
        source: "IEA projections; average Water Usage Effectiveness from industry data",
        icon: "\u26A1"
      },
      {
        headline: `The daily US AI water use is equivalent to producing ${Math.round(dailyGallons / G.beefGallonsPerPound).toLocaleString()} pounds of beef \u2014 enough to feed a city.`,
        source: `Based on ~${G.beefGallonsPerPound.toLocaleString()} gallons per pound of beef production`,
        icon: "\uD83E\uDD69"
      }
    ];
  }

  /**
   * Get a single rotating comparison for the "Today" panel.
   */
  function getDailyComparison(index = 0) {
    const all = getPopulationComparisons();
    return all[index % all.length];
  }

  return {
    getIndividualComparison,
    getSessionComparison,
    getPopulationComparisons,
    getDailyComparison
  };
})();

if (typeof window !== "undefined") {
  window.IlluminatiComparisons = IlluminatiComparisons;
}
