# Omni AI

**One workspace. Every model. Bring your own keys.**

Omni AI is a multi-provider AI chat workspace built with Next.js, React, TypeScript, and Supabase. Each account has its own API keys and private cloud-synced conversation history.

## Features

- Email/password account creation and sign-in through Supabase Auth.
- Per-account API keys for OpenAI, xAI, Gemini, Z.ai GLM, Anthropic, and a custom Christy AI endpoint.
- Provider keys are encrypted by the server using AES-256-GCM before being stored.
- Provider keys are never returned to the browser after saving.
- Private conversations sync to the signed-in user's account across devices.
- Existing browser chats are imported when a new account first signs in.
- Side-by-side model comparison, attachments, and Markdown responses.

Each user creates and pays for their own provider account and API usage. Omni AI does not bundle provider credits.

## Configure Supabase

1. Create a project at [Supabase](https://supabase.com/dashboard).
2. Open **SQL Editor**, paste the full contents of [supabase/schema.sql](supabase/schema.sql), and run it. This creates the conversation table and the private provider-key table.
3. Open **Project Settings → API**. Copy the Project URL and the publishable/anon key.
4. Copy the legacy **service_role JWT key** for server use only (not the publishable/anon key). It must never be exposed with a `NEXT_PUBLIC_` prefix or placed in client-side code.
5. In **Authentication → URL Configuration**, set the Site URL to your deployed Omni AI URL and add that URL to the allowed redirect URLs.
6. Configure email confirmation under **Authentication → Providers → Email**. When enabled, users must confirm their email before signing in.

## Vercel environment variables

Add these four required variables to Vercel. Keep the Supabase service role key and encryption key server-only.

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase publishable/anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only key for private database operations |
| `OMNI_ENCRYPTION_KEY` | Server-only 32-byte encryption key as 64 hexadecimal characters |

Generate the encryption key on your own computer with:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Save a secure backup of this value. If you lose or rotate it without re-encrypting saved credentials, users' stored API keys cannot be decrypted. Never commit it to GitHub or share it in chat.

After adding or changing environment variables, redeploy the Vercel project.

## Bring your own API key

Each person must provide their own API key. Omni AI does not share the site owner's provider credentials.

## How users connect providers

1. Sign up or sign in to Omni AI.
2. Open **Settings**.
3. Paste their own API key into the provider's field.
4. For Christy AI, also enter the base URL for an OpenAI-compatible `/chat/completions` endpoint.
5. Save the key and select that provider's model in the chat composer.

Users can replace or remove their own keys at any time. A saved key is not displayed again in the UI. Every chat request must be authenticated and uses the key belonging to that signed-in account. Compare mode uses the saved key for each selected provider.

## Supported provider API endpoints

- OpenAI: official OpenAI Responses API.
- xAI: official xAI Responses API.
- Google Gemini: official Gemini generateContent API.
- Z.ai GLM: OpenAI-compatible chat completions API.
- Anthropic: official Messages API.
- Christy AI: user-supplied public HTTPS base URL exposing an OpenAI-compatible `/chat/completions` endpoint.

Model IDs in `lib/models.ts` are examples and may need to be changed to ones supported by the user's provider account.

## What gets saved

- Chat titles, selected model IDs, text messages, timestamps, and comparison answers are synced to the user's account.
- API keys are encrypted before database storage. The app decrypts them only on the server to call the selected provider.
- Image bytes are not stored in chat history. The saved message records that an image was attached, but the image must be attached again on another device.
- Text file contents included in a prompt are part of the saved message.
- Prompts and attachments are sent to the provider selected for that request; review that provider's privacy and retention policy.

## Security design

- Supabase Auth validates user sessions.
- Conversation rows use per-user row-level security.
- The provider-key table has RLS enabled and no anon/authenticated table policies. Only server routes use the service role key, after validating the user's session and scoping database queries to that user ID.
- AES-256-GCM encryption protects provider keys at rest. The encryption key is stored only in Vercel environment variables.
- API keys are accepted only by authenticated routes and are never included in GET responses.

Before opening a public multi-user service widely, add durable rate limiting, usage quotas, abuse monitoring, and provider spend guidance. The current request limiter is in-memory and best-effort on serverless infrastructure.

## Run locally

```bash
npm install
cp .env.example .env.local
# Fill in the four required Supabase/encryption values.
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Before deployment, run `npm run typecheck` and `npm run build`.

## Project structure

```
app/
  api/
    chat/route.ts
    conversations/route.ts
    credentials/route.ts
    providers/route.ts
  globals.css
  layout.tsx
  page.tsx
lib/
  crypto.ts
  models.ts
  supabase.ts
supabase/
  schema.sql
```
