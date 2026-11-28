# Neurobound

Neurobound is a multi-tenant B2B sales platform for researching prospects, drafting outreach sequences, practicing sales calls and reviewing AI coaching. The React frontend talks to a Fastify gateway running on Bun. The gateway stores application data in PostgreSQL 17 and manages AI provider credentials.

## Run locally

Install Bun 1.2 or newer and Docker with Compose. Run the following commands from the repository root. This setup uses the local PostgreSQL service defined in [compose.yml](compose.yml).

### 1. Install and configure

```sh
bun install --frozen-lockfile
cp gateway/.env.example gateway/.env
cp frontend/.env.example frontend/.env
cp .env.example .env.local
```

Copy the templates on first setup only. In `gateway/.env`, set `BETTER_AUTH_SECRET` and `ENCRYPTION_KEY` to **two separately generated values**. Run this command once for each value. It generates 32 random bytes encoded as 64 hexadecimal characters.

```sh
bun -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Set `UPLOADS_DIR` to a writable absolute directory outside the checkout. In the root `.env.local`, set `LOCAL_ADMIN_EMAIL` and `LOCAL_ADMIN_PASSWORD` to the credentials you want for your local administrator. Use your own values and keep these files private.

### 2. Start the database and create your login

```sh
docker compose up -d --wait postgres
bun --env-file=gateway/.env scripts/migrate.ts --seed
bun run local:admin
```

The migration command applies pending SQL files and seeds the platform and demo tenants. On subsequent starts, use `bun run db:migrate` for pending migrations. The separate `db:reset` command drops the local schema and erases its data.

### 3. Start the app

```sh
bun run dev
```

Open [the local app](http://localhost:5173) and sign in with the administrator credentials from step 1. The gateway serves its [health check](http://localhost:3001/health) on port 3001.

## AI, email and Outreach

- Configure the providers you use in the tenant's AI settings. A tenant can also use a platform credential when `settings.features.usePlatformAiKey` is enabled. Research, transcription and speech synthesis each have their own provider settings in [the gateway environment template](gateway/.env.example).
- For local development of text generation with fixture responses, set `AI_TEXT_PROVIDER=mock` in `gateway/.env`. Live voice and research features require their respective providers.
- For transactional email, set `RESEND_API_KEY` and `EMAIL_FROM` for your own sender. Set `SALES_INBOX_EMAIL` if you want application notifications.
- **Preload in Outreach** opens a separate Outreach installation with the prospect email and draft sequence in the URL fragment. Set `VITE_OUTREACH_URL` in `frontend/.env` to your own Outreach installation before using the handoff.

## Prompts

The gateway includes a baseline prompt bundle. The editable Markdown prompts and their build script live in [sdr_rp_prompts](https://github.com/mat092011/sdr_rp_prompts). To check edits locally, clone it alongside this repository and run the following commands in a POSIX shell from the app root.

```sh
bun gateway/scripts/export-prompt-contract.ts ../sdr_rp_prompts/contract/contract.json
cd ../sdr_rp_prompts
bun install --frozen-lockfile
CONTRACT_FILE=contract/contract.json bun run check
```

To use the edited bundle, set `PROMPTS_DIR` in `gateway/.env` to the absolute path of the prompts checkout's `generated` directory and restart the gateway.

## Development

| Command | Purpose |
| --- | --- |
| `bun run dev:gateway` / `bun run dev:frontend` | Run one service |
| `bun run lint` / `bun run typecheck` | Check both workspaces |
| `bun run --filter frontend test` | Run frontend tests |
| `bun run --filter gateway test` | Run gateway tests using the configured gateway environment |
| `bun run build` | Compile the gateway and build the frontend, including prerendered marketing pages |

The frontend build currently expects POSIX filesystem paths. Use Linux for release builds. The [architecture guide](CLAUDE.md) describes tenant isolation, gateway routes and the prompt contract. Database changes live in [db/migrations](db/migrations).

## License

Neurobound's original source code is licensed under the [Apache License, Version 2.0](LICENSE). Third-party components retain their respective licenses, including the [agent-browser skill](https://github.com/vercel-labs/agent-browser/blob/main/LICENSE) and the [Remotion tooling used to produce marketing videos](https://github.com/remotion-dev/remotion/blob/v4.0.522/LICENSE.md).
