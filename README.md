# Omni AI

**One workspace. Every model.**

Omni AI is a multi-provider AI chat workspace built with Next.js, React, TypeScript, and Supabase. It includes individual accounts, private cloud-synced conversations, model switching, side-by-side model comparison, file attachments, and server-side provider adapters.

## Features

- Email/password account creation and sign-in through Supabase Auth.
- Private conversation history synced to a user's Supabase database and available across devices.
- Automatic import of existing browser-saved chats the first time an account signs in.
- Per-user row-level database security; users can only access their own conversation rows.
- Chat with OpenAI, xAI Grok, Google Gemini, Z.ai GLM, Anthropic Claude, and your own Christy AI endpoint.
- Compare two models on the same prompt.
- Attach one image (up to 2 MB) or text files such as TXT, Markdown, CSV, JSON, XML, and LOG.
- Render assistant responses as Markdown, including code blocks and tables.
- Keep provider API keys in server environment variables instead of the browser.

## Requirements

- Node.js 20 or newer.
- A Supabase project for accounts and cloud chat storage.
- An API key for each AI provider you want to enable.
- A deployment host that supports the Next.js Node.js runtime.

Each AI provider controls its own API access and billing. A ChatGPT subscription is not an OpenAI API key or API credit.

## Configure Supabase

1. Create a project at [Supabase](https://supabase.com/dashboard).
2. In the Supabase dashboard, open **SQL Editor**, create a query, paste the contents of [supabase/schema.sql](supabase/schema.sql), and run it. This creates the conversations table and ownership policies.
3. Open **Project Settings → API Keys**. Copy the Project URL and the publishable key from the Connect dialog or Settings → API Keys. The publishable key is intended for browser use with Row Level Security enabled. Never use a secret/service-role key in the browser.
4. In **Authentication → URL Configuration**, set the Site URL to your deployed Omni AI URL and add that URL to the allowed redirect URLs.
5. Under **Authentication → Providers → Email**, configure email confirmation. With confirmation enabled, new users must click the email link before signing in.

## Environment variables

Add these in your deployment dashboard. Use Production and Preview as appropriate, then redeploy.

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase anon/public key; RLS protects user data |
| `OPENAI_API_KEY` | OpenAI API key |
| `XAI_API_KEY` | xAI API key |
| `GEMINI_API_KEY` | Gemini API key |
| `GLM_API_KEY` | Z.ai API key |
| `ANTHROPIC_API_KEY` | Anthropic API key |
| `CHRISTY_AI_API_KEY` | API key for your own Christy AI service |
| `CHRISTY_AI_BASE_URL` | Christy AI OpenAI-compatible API base URL |
| `CHRISTY_AI_MODEL` | Optional upstream model name/alias |
| `OMNI_ACCESS_CODE` | Optional additional shared workspace gate |

Never put provider keys or a Supabase service-role key in a `NEXT_PUBLIC_*` variable, source file, or GitHub commit.

## Christy AI API format

The Christy adapter expects an OpenAI-compatible endpoint with a `/chat/completions` path and Bearer-key authentication. `CHRISTY_AI_BASE_URL` is the base URL before that path. If your model service uses another request format, its adapter in `app/api/chat/route.ts` must be changed to match. Omni AI does not train or host the Christy model itself.

## Run locally

```bash
npm install
cp .env.example .env.local
# Fill in Supabase URL/key and the provider keys you want to use.
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Before deploying, run:

```bash
npm run typecheck
npm run build
```

## Deploy

1. Import `christy395/omni-ai` into Vercel.
2. Keep the detected Next.js framework and default build command `npm run build`.
3. Add the two Supabase environment variables and the provider API keys you intend to use.
4. Deploy, open the site, and create an account.
5. Test by creating a chat, signing out, and signing back in. Your saved conversation should return.
6. Configure the Supabase Site URL and allowed redirect URL to match your final domain.

## What is saved

- Conversation titles, selected model IDs, user/assistant text, timestamps, and comparison responses are stored in Supabase under the signed-in user's ID.
- Existing local browser chats are imported the first time a new account has no cloud conversations.
- Image bytes are not stored in the conversation database. The conversation keeps an image-attachment marker; attach the image again to send it after signing in on another device.
- Text file contents included in a submitted prompt are part of that conversation's saved message text.
- Provider API keys remain in Vercel environment variables, not user profiles or conversation records.
- Prompts and attachments are sent to the AI provider selected for that request. Review that provider's privacy and data-retention terms.

## Security notes and current limits

- Supabase Auth handles passwords and sessions; Omni AI does not store raw passwords.
- The application uses the Supabase anon/public key with row-level security. Do not add a Supabase secret/service-role key to the app.
- The chat endpoint requires a valid signed-in Supabase user.
- The current in-memory request limiter is best-effort and resets across serverless instances. Add durable rate limiting, abuse monitoring, quotas, and provider spend limits before opening the service to unrestricted public traffic.
- Email delivery and account confirmation depend on the Supabase project's authentication configuration.
- This version does not include billing, team workspaces, passwordless login, or persistent image storage.

## Project structure

```
app/
  api/
    chat/route.ts
    conversations/route.ts
    providers/route.ts
  globals.css
  layout.tsx
  page.tsx
lib/
  models.ts
  supabase.ts
supabase/
  schema.sql
```
