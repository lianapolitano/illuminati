# 💧 Illuminati

## Disclaimer & Attribution

**This extension was built by [Claude](https://claude.ai) (Anthropic's AI assistant) in a Cowork session.**

The repository owner did not write this code or README and **accepts no responsibility** for its accuracy, functionality, security, or any consequences of its use. This is an experimental project provided as-is, with no warranty of any kind.

Water estimates are approximations based on publicly available research. They are not endorsed by Anthropic, Google, OpenAI, or any AI provider. Do not use them for scientific, regulatory, or commercial purposes.

Use at your own risk.

---

## Contributing

Issues and PRs welcome. The estimates will need updating as providers publish new WUE data. The DOM selectors in `shared/water-data.js` will drift as AI products update their frontends — if Illuminati stops detecting responses on a site, that's usually why.

## About

> *She sees every drop.*

A browser extension that estimates the water cost of your AI conversations — silently, locally, with zero additional footprint.

---

## What it does

Every AI query runs on hardware that needs cooling. Cooling towers evaporate water. Illuminati counts your queries and estimates how much water was used — based on published research on data center water usage effectiveness (WUE).

A small drop icon sits in the corner of any supported AI product. It ticks up after each response. Click it to see breakdowns by session, day, and 30-day trends, alongside context for what those numbers mean at scale.

**Supported sites:** claude.ai · chatgpt.com · gemini.google.com · meta.ai · copilot.microsoft.com · perplexity.ai

---

## How the estimates work

1. When a response finishes streaming, the extension measures the character count (the only thing directly observable from outside)
2. Tokens are estimated at ~4 chars/token (±20–30%)
3. Tokens are multiplied by a per-tier water rate derived from published research:

| Tier | Rate | Examples |
|------|------|---------|
| Efficient | 0.05–0.2 ml/1K tokens | Haiku, GPT-4o mini, Flash |
| Standard | 0.3–1.0 ml/1K tokens | Sonnet, GPT-4o, Gemini Pro |
| Flagship | 0.8–2.5 ml/1K tokens | Opus, GPT-4, Gemini Ultra |
| Reasoning | 2.0–8.0 ml/1K tokens | o1, o3, Opus + Thinking |

Every number is displayed as a **range**, never a point estimate, because the exact water cost is unknowable outside the companies running the inference.

**Sources:** Google WUE disclosures (Dec 2025), OpenAI public statements, UC Riverside / UT Arlington research on LLM water consumption, US Drought Monitor (March 2026), IEA energy projections.

---

## What Illuminati cannot know

- Actual token count (estimated from characters, ±20–30%)
- Which data center served your request
- That data center's cooling method and ambient temperature
- Hidden reasoning tokens in thinking models (estimated 5–20× multiplier)
- Indirect water from electricity generation

---

## Privacy

**Illuminati has no servers.** All data lives in your browser's local storage. No API calls are made. No data leaves your device. The extension adds zero water, zero compute, and zero carbon to your queries.

---

## Installation (Chrome / Brave / Edge)

1. Download or clone this repository
2. Go to `chrome://extensions`
3. Enable **Developer mode** (top right toggle)
4. Click **Load unpacked**
5. Select the `illuminati` folder

Firefox support is not currently implemented (requires Manifest V2 adaptation).

---

## The bigger picture

Your individual query uses a few drops. But:

- US AI data centers consume an estimated **~112 million gallons of water per day**
- ~80% evaporates from cooling towers and re-enters the atmosphere — returning to rain in ~9 days, but likely to a **different watershed**
- Two-thirds of new data centers since 2022 are built in **already water-stressed regions**
- AI water demand is projected to **triple by 2028**

Illuminati doesn't tell you to stop using AI. It just makes an invisible cost visible.

---

*Built with [Claude](https://claude.ai/claude-code) · No servers · No tracking · ~75KB*
