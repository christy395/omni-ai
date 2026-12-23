# Omni AI

**One workspace. Every model.**

Omni AI is a multi-provider AI chat workspace built with Next.js, React, and TypeScript. It includes model switching, browser-saved conversations, side-by-side model comparison, image and text-file attachments, and a server-side provider API layer.

## Included

- Chat with OpenAI, xAI Grok, Google Gemini, Z.ai GLM, Anthropic Claude, and your own Christy AI 1 Nano endpoint.
- Compare two models on the same prompt.
- Keep multiple conversations in a recent-chat sidebar.
- Save conversation text in the browser using localStorage.
- Attach one image (up to 2 MB) or text files such as TXT, Markdown, CSV, JSON, XML, and LOG (up to 4 MB each).
- Render assistant responses as Markdown, including code blocks and tables.
- Keep provider API keys in server environment variables instead of the browser.
- Optional shared workspace access code and a basic per-instance request limit.

## Requirements

- Node.js 20 or newer.
- An API key for each provider you want to enable.
- A deployment host that supports the Next.js Node.js runtime.

Each provider bills and controls its own API access. A ChatGPT subscription is not an OpenAI API key or API credit.

## Run locally

1. Clone this repository and enter the folder.
2. Install dependencies:

   ```bash
   npm install
   ```

3. Copy the environment template:

   ```bash
   cp .env.example .env.local
   ```

4. Add the API keys you actually use to `.env.local`.
5. Start the development server:

   ```bash
   npm run dev
   ```

6. Open [http://localhost:3000](http://localhost:3000).

Before deploying, run:

```bash
npm run typecheck
npm run build
```

## Provider configuration

Set provider keys in your hosting dashboard. Never commit `.env.local` or put provider keys in client-side code.

| Environment variable | Purpose |
| --- | --- |
| `OPENAI_API_KEY` | OpenAI API key |
| `OPENAI_BASE_URL` | Optional OpenAI-compatible base URL; defaults to the official OpenAI API |
| `XAI_API_KEY` | xAI API key for Grok |
| `XAI_BASE_URL` | Optional xAI API base URL; defaults to `https://api.x.ai/v1` |
| `GEMINI_API_KEY` | Google AI Studio / Gemini API key |
| `GLM_API_KEY` | Z.ai API key |
| `GLM_BASE_URL` | Optional Z.ai API base URL; defaults to `https://api.z.ai/api/paas/v4` |
| `ANTHROPIC_API_KEY` | Anthropic API key |
| `CHRISTY_AI_API_KEY` | API key for your own Christy AI service |
| `CHRISTY_AI_BASE_URL` | Base URL for the Christy AI OpenAI-compatible API |
| `CHRISTY_AI_MODEL` | Optional upstream model name/alias for Christy AI |
| `OMNI_ACCESS_CODE` | Optional shared passcode for a private single-workspace deployment |

### API formats used

- OpenAI and xAI use their Responses API.
- Gemini uses the Gemini `generateContent` API.
- Anthropic uses the Messages API.
- Z.ai GLM and Christy AI use an OpenAI-compatible `/chat/completions` endpoint.

**Christy AI requirement:** this starter expects your model service to expose an OpenAI-compatible API at `CHRISTY_AI_BASE_URL`, with a `/chat/completions` path and Bearer-key authentication. If your model uses a different request format, its adapter in `app/api/chat/route.ts` must be changed to match the actual endpoint. The app does not train or host the Christy model itself.

## Model catalogue

Model identifiers live in `lib/models.ts`. The list includes current example IDs for:

- OpenAI: GPT-6.3 Astra, GPT-6.2 Sol, GPT-6.1 Terra, GPT-6 Luna.
- xAI: Grok 4.7 and Grok 4.6.
- Google: Gemini 4 Argon, Gemini 3.8 Flash, Gemini 3.5 Flash.
- Z.ai: GLM-5.4, GLM-5.3 Flash, GLM-5.3.
- Anthropic: Claude Opus 5.6, Sonnet 5.6, and Haiku 5.5.
- Custom: Christy AI 1 Nano.

Model access depends on your provider account, region, project, and billing status. If a model is unavailable to your key, edit its ID in `lib/models.ts` to one enabled for your account. The provider API remains the source of truth.

## Deploy

A straightforward option is to import this GitHub repository into a Next.js-compatible host such as Vercel:

1. Import `christy395/omni-ai`.
2. Keep the detected Next.js framework and the default build command `npm run build`.
3. Add provider keys as encrypted environment variables in the host dashboard.
4. Set `OMNI_ACCESS_CODE` to a long, private value for a personal/publicly reachable deployment.
5. Deploy, then open the app's Settings panel and enter the same access code.
6. Add only the API keys you plan to use, and check the provider status in Settings.

The shared passcode is a simple gate, not individual user accounts. Do not distribute the passcode publicly. For a multi-user public product, add proper authentication, server-side per-user authorization, durable rate limiting, abuse monitoring, and provider spend limits before launch. The included in-memory rate limiter is a best-effort guard and may reset or behave differently across serverless instances.

## Data and privacy behavior

- Conversation history is stored in that browser's localStorage. There is no database, account system, or cross-device sync in this version.
- Image data is not persisted with local chat history. After a reload, the image itself must be attached again to be sent to a model.
- Text file contents are inserted into the user prompt and sent to the selected provider when you submit.
- Prompts and attachments are sent to whichever AI provider you choose. Review that provider's privacy and retention terms.
- Provider API keys are read by server routes and are not intentionally returned to the browser.

## Current scope and limitations

This is a complete runnable first version, but not a finished multi-user SaaS product. It does not yet include user sign-in, a server database, cross-device chat sync, subscription billing, PDF extraction, web search tools, voice mode, or token streaming. Responses are returned after the provider finishes generating them. Add those capabilities only with the infrastructure and access controls they require.

## Project structure

```
app/
  api/
    chat/route.ts       Provider adapter and chat endpoint
    providers/route.ts  Safe provider connection status
  globals.css           Responsive visual system
  layout.tsx            App metadata and root layout
  manifest.ts           Installable web app metadata
  page.tsx              Chat workspace UI
lib/
  models.ts             Model and provider catalogue
public/
  icon.svg              App icon
```

## License

No license has been added yet. Add a license file before accepting external contributions or redistributing the project.
