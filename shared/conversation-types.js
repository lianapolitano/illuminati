/**
 * Illuminati — Conversation Type Classifier
 * Classifies conversations via LOCAL heuristics only. No AI calls.
 * Based on observable signals: keywords, patterns, structural cues.
 */

const IlluminatiConversationTypes = (() => {
  const TYPES = {
    emotional: {
      label: "Emotional support",
      icon: "\u2764\uFE0F",
      color: "#F472B6",
      alternativePath: "A friend, therapist, or journal",
      alternativeCost: "Zero water. And they'd remember tomorrow.",
      signals: {
        keywords: [
          "feel", "feeling", "sad", "anxious", "worried", "scared", "lonely",
          "depressed", "angry", "frustrated", "overwhelmed", "hurt", "love",
          "relationship", "breakup", "grief", "loss", "therapy", "therapist",
          "crying", "emotional", "afraid", "stressed", "trauma", "healing",
          "self-esteem", "insecure", "panic", "ashamed", "guilty", "vent"
        ],
        patterns: [
          /\bi\s+(feel|felt|am feeling)\b/i,
          /\bmy\s+(heart|soul|mind)\b/i,
          /\bhelp me (cope|deal|process|get over|understand my)\b/i,
          /\bis it normal to\b/i,
          /\bi don'?t know (what to|how to) (do|feel|think)\b/i,
          /\bam i (wrong|crazy|overreacting)\b/i
        ],
        weight: 1.5
      }
    },
    automation: {
      label: "Task automation",
      icon: "\u2699\uFE0F",
      color: "#A78BFA",
      alternativePath: "A template, a macro, or 15 minutes of focused work",
      alternativeCost: "Zero water. And you'd build the muscle memory.",
      signals: {
        keywords: [
          "rewrite", "reformat", "template", "email", "draft", "convert",
          "summarize this", "make this shorter", "bullet points", "table",
          "format", "clean up", "translate", "proofread", "fix grammar"
        ],
        patterns: [
          /\b(rewrite|rephrase|reformat)\s+(this|the|my)\b/i,
          /\b(make|write)\s+(me\s+)?(a|an)\s+(email|message|template|draft)\b/i,
          /\bconvert\s+(this|the)\b/i,
          /\bcan you just\b/i
        ],
        weight: 1.0
      }
    },
    research: {
      label: "Research synthesis",
      icon: "\uD83D\uDD0D",
      color: "#60A5FA",
      alternativePath: "A librarian, targeted search, or a good textbook",
      alternativeCost: "A web search uses ~0.0003ml. A library card is free.",
      signals: {
        keywords: [
          "research", "study", "evidence", "source", "citation", "paper",
          "according to", "what does", "compare", "difference between",
          "pros and cons", "advantages", "best practices", "state of the art",
          "literature", "data", "statistics", "analysis"
        ],
        patterns: [
          /\bwhat (is|are|was|were)\s+(the\s+)?(difference|comparison|relationship)\b/i,
          /\b(explain|describe)\s+(the\s+)?(concept|theory|mechanism|process)\b/i,
          /\bwhat does (the\s+)?(research|evidence|data|science) (say|show|suggest)\b/i,
          /\bcan you (find|look up|search for)\b/i
        ],
        weight: 1.0
      }
    },
    creative: {
      label: "Creative collaboration",
      icon: "\uD83C\uDFA8",
      color: "#FBBF24",
      alternativePath: "A sketchbook, co-working session, or walking outside",
      alternativeCost: "Zero water. And ideas that are entirely yours.",
      signals: {
        keywords: [
          "story", "poem", "write me", "creative", "fiction", "character",
          "plot", "novel", "lyrics", "song", "brainstorm", "imagine",
          "what if", "design", "concept", "idea", "inspiration"
        ],
        patterns: [
          /\bwrite\s+(me\s+)?(a|an)\s+(story|poem|song|script|novel)\b/i,
          /\bhelp me (brainstorm|come up with|think of)\b/i,
          /\bgive me (ideas|suggestions|options) for\b/i,
          /\bwhat if\b/i
        ],
        weight: 0.8
      }
    },
    coding: {
      label: "Coding / technical",
      icon: "\uD83D\uDCBB",
      color: "#34D399",
      alternativePath: "Stack Overflow, docs, or a colleague",
      alternativeCost: "A Stack Overflow page: ~0.0003ml. Docs are free.",
      signals: {
        keywords: [
          "code", "function", "bug", "error", "debug", "api", "database",
          "python", "javascript", "react", "html", "css", "sql", "git",
          "deploy", "server", "compile", "runtime", "syntax", "algorithm",
          "typescript", "node", "package", "npm", "pip", "docker", "regex"
        ],
        patterns: [
          /```[\s\S]*```/,
          /\b(function|const|let|var|class|def|import|from)\s+\w/,
          /\b(error|exception|traceback|stack trace)\b/i,
          /\bhow (do i|to|can i)\s+(write|code|implement|build|fix|debug)\b/i
        ],
        weight: 1.2
      }
    },
    learning: {
      label: "Learning",
      icon: "\uD83D\uDCDA",
      color: "#38BDF8",
      alternativePath: "A teacher, online course, or hands-on practice",
      alternativeCost: "A library visit: zero water. Practice: zero water.",
      signals: {
        keywords: [
          "teach me", "explain", "how does", "what is", "understand",
          "learn", "tutorial", "example", "beginner", "introduction",
          "fundamentals", "basics", "step by step", "eli5", "simple terms"
        ],
        patterns: [
          /\b(teach|help) me (to\s+)?(understand|learn|figure out)\b/i,
          /\bexplain\s+(it\s+)?(like|as if|to me|in simple)\b/i,
          /\bwhat (is|are|does)\s+\w+\??$/im,
          /\bhow does\s+\w+\s+work\b/i
        ],
        weight: 1.0
      }
    },
    logistics: {
      label: "Life management",
      icon: "\uD83D\uDCC5",
      color: "#F59E0B",
      alternativePath: "A calendar, checklist, or 10 minutes of planning",
      alternativeCost: "Zero water. And a plan that's in your own system.",
      signals: {
        keywords: [
          "schedule", "plan", "organize", "list", "todo", "reminder",
          "appointment", "meeting", "budget", "meal plan", "travel",
          "itinerary", "grocery", "shopping", "move", "packing"
        ],
        patterns: [
          /\b(help me|can you)\s+(plan|organize|schedule|make a list)\b/i,
          /\bwhat should i\s+(do|pack|bring|prepare)\b/i,
          /\bmake me a\s+(plan|list|schedule|itinerary)\b/i
        ],
        weight: 0.9
      }
    }
  };

  /**
   * Classify a message based on content signals.
   * Returns sorted array of { type, score, ...typeData }
   */
  function classify(text) {
    if (!text || text.trim().length === 0) return null;

    const lower = text.toLowerCase();
    const scores = {};

    for (const [typeKey, typeData] of Object.entries(TYPES)) {
      let score = 0;

      // Keyword matches
      for (const kw of typeData.signals.keywords) {
        if (lower.includes(kw)) {
          score += 1;
        }
      }

      // Pattern matches (weighted higher)
      for (const pattern of typeData.signals.patterns) {
        if (pattern.test(text)) {
          score += 2;
        }
      }

      // Apply type weight
      score *= typeData.signals.weight;

      if (score > 0) {
        scores[typeKey] = score;
      }
    }

    // Sort by score descending
    const sorted = Object.entries(scores)
      .sort((a, b) => b[1] - a[1])
      .map(([key, score]) => ({
        type: key,
        score,
        ...TYPES[key]
      }));

    return sorted.length > 0 ? sorted[0] : null;
  }

  /**
   * Classify a full conversation (array of user messages).
   * Aggregates signals across all messages for better accuracy.
   */
  function classifyConversation(userMessages) {
    const combined = userMessages.join(" ");
    return classify(combined);
  }

  return {
    TYPES,
    classify,
    classifyConversation
  };
})();

if (typeof window !== "undefined") {
  window.IlluminatiConversationTypes = IlluminatiConversationTypes;
}
