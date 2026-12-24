# Omni AI

**One workspace. Every model. Bring your own keys.**

Omni AI is a multi-provider AI chat workspace built with Next.js, React, TypeScript, and MongoDB Atlas. People create their own Omni AI account, keep private cloud-synced conversations, and connect their own provider API keys.

## Features

- Email/password registration and sign-in backed by MongoDB.
- HttpOnly, secure session cookies; only a hash of each session token is stored in MongoDB.
- Per-account API keys for OpenAI, xAI, Gemini, Z.ai GLM, Anthropic, and a custom Christy AI endpoint.
- Provider keys are encrypted by the server using AES-256-GCM before being stored.
- Provider keys are never returned to the browser after saving.
- Private conversations sync to the signed-in user's account across devices.
- Side-by-side model comparison, attachments, and Markdown responses.

Each user supplies their own provider credentials and pays their provider directly. Omni AI does not bundle provider credits.

## Configure MongoDB Atlas

1. Create a MongoDB Atlas account and a cluster at [MongoDB Atlas](https://www.mongodb.com/atlas/database).
2. In **Database Access**, create a database user with a strong password. Grant it read/write access to the `omni_ai` database only.
3. In **Network Access**, allow connections from your deployment. Vercel's serverless functions do not have a single fixed outbound IP on every plan; use Vercel Secure Compute/static egress when available, or Atlas network access that accommodates your deployment. Do not expose the database user credentials.
4. Choose **Connect → Drivers** and copy the Node.js connection string. Replace the username and password placeholders, and include the database name `omni_ai`.
5. Add the connection string as the server-only `MONGODB_URI` environment variable in Vercel. Do not prefix it with `NEXT_PUBLIC_`.

Example URI shape (replace every placeholder with your Atlas values):

```text
mongodb+srv://<database-user>:<database-password>@<cluster-host>/omni_ai?retryWrites=true&w=majority
```

The app creates its collections and indexes automatically on first database use:
- `users` — email and password hash.
- `sessions` — hashed session tokens with automatic expiry.
- `conversations` — private chat history.
- `provider_credentials` — per-user encrypted provider keys.

## Vercel environment variables

Add these variables in **Vercel → Project → Settings → Environment Variables**:

| Variable | Purpose |
| --- | --- |
| `MONGODB_URI` | Server-only MongoDB Atlas connection string |
| `MONGODB_DB` | Optional database name; defaults to `omni_ai` |
| `OMNI_ENCRYPTION_KEY` | Server-only 32-byte encryption key as 64 hexadecimal characters |

Generate the encryption key on your own computer:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Save a secure backup of this value. If you lose or rotate it without re-encrypting saved credentials, users' stored provider API keys cannot be decrypted. Never commit it to GitHub or share it in chat.

After adding or changing environment variables, redeploy the Vercel project.

## Bring your own API key

Each person must provide their own API key. Omni AI does not share the site owner's provider credentials.

1. Create an account or sign in.
2. Open **Settings**.
3. Paste your own provider API key.
4. For Christy AI, also enter a public HTTPS base URL exposing an OpenAI-compatible `/chat/completions` endpoint.
5. Save the key and select that provider's model in the chat composer.

Users can replace or remove their own keys at any time. A saved key is not displayed again in the UI. Each chat request authenticates the account session and uses only the key belonging to that account. Compare mode uses a key for each selected provider.

## Supported provider API endpoints

- OpenAI: official OpenAI Responses API.
- xAI: official xAI Responses API.
- Google Gemini: official Gemini generateContent API.
- Z.ai GLM: OpenAI-compatible chat completions API.
- Anthropic: official Messages API.
- Christy AI: user-supplied public HTTPS base URL exposing an OpenAI-compatible `/chat/completions` endpoint.

Model IDs in `lib/models.ts` are examples and may need to be changed to ones supported by the user's provider account.

## What gets saved

- Account email and a scrypt password hash; the original password is never stored.
- Session-token hashes and expiry timestamps; raw session tokens are held in HttpOnly cookies.
- Chat titles, selected model IDs, text messages, timestamps, and comparison answers.
- Encrypted provider API keys, provider endpoint settings, and model overrides.
- Image bytes are not stored in chat history. The saved message records that an image was attached, but the image must be attached again on another device.
- Text file contents included in a prompt are part of the saved message.

Prompts and attachments are sent to the provider selected for that request; review that provider's privacy and retention policy.

## Security notes

- Authentication is handled by server routes; the browser never receives a session token.
- Session cookies are HttpOnly, SameSite=Lax, and Secure in production.
- Passwords are hashed with Node.js scrypt.
- Every conversation and provider-key query is scoped to the authenticated MongoDB user ID.
- Provider API keys are encrypted at rest with AES-256-GCM and decrypted only on the server for a provider call.
- The MongoDB URI and encryption key must remain server-only.
- Add a managed rate limiter, abuse monitoring, account recovery, and usage guidance before opening a large public service. The current chat request limiter is in-memory and best-effort on serverless infrastructure.

## Migration from the old Supabase version

This code no longer connects to Supabase. Existing Supabase accounts, conversations, and provider-key records are not automatically copied into MongoDB. Users will need to create a new Omni AI account unless a separate one-time migration is performed. Do not delete the old Supabase project until any data you need has been exported and verified. Existing API-key ciphertext can only be reused if it was encrypted with the same `OMNI_ENCRYPTION_KEY`.

## Run locally

```bash
npm install
cp .env.example .env.local
# Fill in MONGODB_URI and OMNI_ENCRYPTION_KEY.
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Before deployment, run `npm run typecheck` and `npm run build`.

## Project structure

```
app/
  api/
    auth/
      login/route.ts
      logout/route.ts
      register/route.ts
      session/route.ts
    chat/route.ts
    conversations/route.ts
    credentials/route.ts
    providers/route.ts
lib/
  auth.ts
  crypto.ts
  models.ts
  mongodb.ts
```
