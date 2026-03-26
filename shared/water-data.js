/**
 * Illuminati — Water Data
 * Provider/model definitions, tier rates, and global statistics.
 * All data sourced from published research (see "How" panel for citations).
 */

const ILLUMINATI_MODEL_TIERS = {
  flagship: {
    label: "Flagship",
    mlPer1kTokens: [0.8, 2.5],
    gpuCount: "~64-128 GPUs",
    hiddenTokenMultiplier: null,
    description: "Large frontier models (Opus, GPT-4, Gemini Ultra)"
  },
  standard: {
    label: "Standard",
    mlPer1kTokens: [0.3, 1.0],
    gpuCount: "~16-32 GPUs",
    hiddenTokenMultiplier: null,
    description: "Mid-tier balanced models (Sonnet, GPT-4o, Gemini Pro)"
  },
  efficient: {
    label: "Efficient",
    mlPer1kTokens: [0.05, 0.2],
    gpuCount: "~4-8 GPUs",
    hiddenTokenMultiplier: null,
    description: "Small fast models (Haiku, 4o-mini, Flash)"
  },
  reasoning: {
    label: "Reasoning",
    mlPer1kTokens: [2.0, 8.0],
    gpuCount: "~64-128 GPUs",
    hiddenTokenMultiplier: [5, 20],
    description: "Extended thinking models (o1, o3, Opus + Thinking)"
  },
  image_gen: {
    label: "Image Gen",
    mlPerImage: [15, 85],
    gpuCount: "~8-16 GPUs",
    hiddenTokenMultiplier: null,
    description: "Image generation (DALL-E, Imagen)"
  }
};

const ILLUMINATI_PROVIDERS = {
  anthropic: {
    name: "Anthropic",
    domains: ["claude.ai"],
    color: "#D97706",
    icon: "A",
    models: {
      "opus": { tier: "flagship", label: "Opus" },
      "sonnet": { tier: "standard", label: "Sonnet" },
      "haiku": { tier: "efficient", label: "Haiku" },
      "opus-thinking": { tier: "reasoning", label: "Opus + Thinking" }
    },
    defaultModel: "sonnet",
    detection: {
      // Multiple selectors for resilience — Claude's DOM changes across deploys
      responseSelectors: [
        "[data-is-streaming] .markdown",
        "[data-is-streaming]",
        ".font-claude-message",
        ".prose",
        "[class*='Message'] .prose",
        "[class*='message-content']",
        "[class*='ResponseMessage']",
        "[data-testid='chat-message-text']",
        "div[class*='response'] .markdown"
      ],
      streamingSelectors: [
        "[data-is-streaming='true']",
        "button[aria-label='Stop Response']",
        "button[class*='stop']",
        ".stop-button",
        "[data-testid='stop-button']"
      ],
      modelSelectors: [
        "button[data-testid='model-selector']",
        "button[class*='model-picker']",
        "[class*='ModelPicker']",
        "[class*='ModelSelector']",
        "button[class*='ModelSwitch']",
        "[data-testid='model-switcher']"
      ],
      inputSelectors: [
        "div.ProseMirror[contenteditable='true']",
        "div[contenteditable='true']",
        "fieldset textarea",
        "textarea[placeholder]",
        "div.ProseMirror"
      ],
      // Selectors for user messages already rendered in the conversation
      userMessageSelectors: [
        "[data-testid='user-message']",
        ".font-user-message",
        "[class*='UserMessage']",
        "[class*='human-message']",
        "[data-message-author-role='user']"
      ]
    }
  },
  openai: {
    name: "OpenAI",
    domains: ["chat.openai.com", "chatgpt.com"],
    color: "#10A37F",
    icon: "O",
    models: {
      "gpt4": { tier: "flagship", label: "GPT-4" },
      "gpt4o": { tier: "standard", label: "GPT-4o" },
      "gpt4o-mini": { tier: "efficient", label: "4o mini" },
      "o1": { tier: "reasoning", label: "o1" },
      "o3": { tier: "reasoning", label: "o3" },
      "dall-e": { tier: "image_gen", label: "DALL-E" }
    },
    defaultModel: "gpt4o",
    detection: {
      responseSelectors: [
        "[data-message-author-role='assistant'] .markdown",
        "[data-message-author-role='assistant']",
        ".agent-turn .markdown.prose",
        ".markdown.prose",
        ".result-streaming",
        "[class*='assistant-message']"
      ],
      streamingSelectors: [
        ".result-streaming",
        "button[aria-label='Stop generating']",
        "button[data-testid='stop-button']",
        "[class*='stop-generating']"
      ],
      modelSelectors: [
        "[data-testid='model-selector']",
        ".model-switcher",
        "span[class*='ModelS']",
        "button[class*='model']"
      ],
      inputSelectors: [
        "#prompt-textarea",
        "textarea[data-id='root']",
        "textarea[placeholder]"
      ],
      userMessageSelectors: [
        "[data-message-author-role='user']",
        ".user-turn"
      ]
    }
  },
  google: {
    name: "Google",
    domains: ["gemini.google.com"],
    color: "#4285F4",
    icon: "G",
    models: {
      "ultra": { tier: "flagship", label: "Gemini Ultra" },
      "pro": { tier: "standard", label: "Gemini Pro" },
      "flash": { tier: "efficient", label: "Flash" }
    },
    defaultModel: "pro",
    detection: {
      responseSelectors: [
        ".model-response-text",
        ".response-content",
        "message-content",
        "[class*='response']",
        "[class*='model-response']"
      ],
      streamingSelectors: [
        ".loading-spinner",
        ".thinking-indicator",
        "[class*='loading']",
        "[class*='generating']"
      ],
      modelSelectors: [
        ".model-selector",
        ".model-picker",
        "[class*='ModelSelector']"
      ],
      inputSelectors: [
        ".ql-editor",
        "rich-textarea textarea",
        "textarea[placeholder]",
        "div[contenteditable='true']"
      ],
      userMessageSelectors: [
        "[class*='user-query']",
        "[class*='query-text']"
      ]
    }
  },
  meta: {
    name: "Meta",
    domains: ["meta.ai"],
    color: "#1877F2",
    icon: "M",
    models: {
      "llama": { tier: "standard", label: "Llama" }
    },
    defaultModel: "llama",
    detection: {
      responseSelectors: [
        "[class*='response']",
        "[class*='message'][class*='bot']",
        "[class*='assistant']"
      ],
      streamingSelectors: [
        "[class*='typing']",
        "[class*='loading']",
        "[class*='streaming']"
      ],
      modelSelectors: [],
      inputSelectors: [
        "textarea",
        "div[contenteditable='true']"
      ],
      userMessageSelectors: [
        "[class*='user']"
      ]
    }
  },
  microsoft: {
    name: "Microsoft",
    domains: ["copilot.microsoft.com"],
    color: "#00A4EF",
    icon: "C",
    models: {
      "copilot": { tier: "standard", label: "Copilot" }
    },
    defaultModel: "copilot",
    detection: {
      responseSelectors: [
        ".ac-textBlock",
        "[class*='response']",
        "[class*='bot-response']"
      ],
      streamingSelectors: [
        "[class*='typing']",
        "[class*='progress']",
        "[class*='loading']"
      ],
      modelSelectors: [],
      inputSelectors: [
        "textarea#searchbox",
        "textarea[name='q']",
        "textarea"
      ],
      userMessageSelectors: [
        "[class*='user-message']"
      ]
    }
  },
  perplexity: {
    name: "Perplexity",
    domains: ["www.perplexity.ai"],
    color: "#20808D",
    icon: "P",
    models: {
      "default": { tier: "standard", label: "Perplexity" },
      "pro": { tier: "flagship", label: "Pro Search" }
    },
    defaultModel: "default",
    detection: {
      responseSelectors: [
        ".prose.dark\\:prose-invert",
        "[class*='answer']",
        "[class*='response']"
      ],
      streamingSelectors: [
        "[class*='loading']",
        "[class*='generating']",
        "[class*='streaming']"
      ],
      modelSelectors: [
        "[class*='ModelSelect']"
      ],
      inputSelectors: [
        "textarea[placeholder]",
        "textarea"
      ],
      userMessageSelectors: [
        "[class*='query']",
        "[class*='user']"
      ]
    }
  }
};

const ILLUMINATI_GLOBAL = {
  aiDailyGallonsUS: 449_000_000 * 0.25,
  totalDCWaterDailyUS: 449_000_000,
  aiShareOfDCLoad: 0.25,
  totalDataCentersUS: 5426,
  newDCsUnderConstruction: 487,
  projectedMultiplierBy2028: 3.0,
  averageWUE: 1.9,
  aiPowerDemandGW: 23,
  fractionEvaporated: 0.8,
  atmosphericResidenceDays: 9,
  percentUSInDrought: 45.81,
  percentColoradoBasinDrought: 100,
  fractionNewDCsWaterStressed: 2/3,
  emergencyWaterAllocationLiters: 2.75,
  householdDailyGallons: 300,
  beefGallonsPerPound: 1800,
  golfCourseDailyGallons: 312000,
  childrenExposedToScarcity: 920_000_000,
  peopleWithWaterScarcity: 700_000_000,
  leakyPipeTrillionGallonsAnnual: 2.1
};

if (typeof window !== "undefined") {
  window.ILLUMINATI_MODEL_TIERS = ILLUMINATI_MODEL_TIERS;
  window.ILLUMINATI_PROVIDERS = ILLUMINATI_PROVIDERS;
  window.ILLUMINATI_GLOBAL = ILLUMINATI_GLOBAL;
}
