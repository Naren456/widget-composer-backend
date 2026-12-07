# WidgetComposer API

Backend for the WidgetComposer app — turns a prompt into a validated widget spec, stores widgets with immutable versions, and serves cached widget data.

**Stack:** Express 5 · TypeScript · Prisma · PostgreSQL · Zod · LangChain · Public GitHub API

## Quick Start

```bash
docker compose up -d db          # Postgres on :5433
cd apps/api
cp .env.example .env             # fill SESSION_SECRET
npm install
npm run db:generate
npm run db:migrate:deploy
npm run dev                      # http://localhost:3000
npm test                         # runs against in-process PGlite
```

## Environment

| Variable | Notes |
|----------|-------|
| `LLM_PROVIDER` | `nvidia` (default) or `openrouter` |
| `NVIDIA_API_KEY` / `NVIDIA_MODEL` | Required for NVIDIA generation |
| `OPENROUTER_API_KEY` / `OPENROUTER_MODEL` | Required for OpenRouter generation |
| `GOOGLE_CLIENT_ID` | Google OAuth client ID; required to enable Google sign-in |

No LLM key → generation returns 503. GitHub data is public (no key needed).

**Generation scope:** `/v1/widgets/generate` is text-only. It converts a mobile prompt into a validated WidgetSpec using the configured LLM, bounded repair attempts, and deterministic design checks. It does not upload reference images, inspect URLs, scrape websites, or run web research. The existing widget, version, preview-data, and device/GitHub data APIs remain available to the mobile app.

Google sign-in uses the OAuth client ID configured in `GOOGLE_CLIENT_ID`. Send `{ "idToken": "..." }` to `/v1/auth/google`. Include an existing app access token to link Google to that account; without one, the API finds or creates an account using Google's verified subject ID.

## API Routes

All `/v1` routes (except auth) require `Authorization: Bearer <accessToken>`.

| Method | Path | Purpose |
|--------|------|---------|
| POST | `/v1/auth/device` | Anonymous account → tokens |
| POST | `/v1/auth/google` | Google ID token → app session |
| POST | `/v1/auth/refresh` | Rotate refresh token |
| POST | `/v1/widgets/generate` | Prompt → widget spec |
| POST | `/v1/widgets/validate` | Validate a spec |
| POST | `/v1/widgets/preview-data` | Live or sample data |
| GET/POST | `/v1/widgets` | List / create |
| GET/PATCH/DELETE | `/v1/widgets/:id` | Read / update / delete |
| GET/POST | `/v1/widgets/:id/versions` | List / save version |
| POST | `/v1/widgets/:id/publish` | Publish a version |
| GET | `/v1/widgets/:id/data` | Cached data (`?refresh=true` to force) |
| GET/DELETE | `/v1/image-assets/:id` | Manage image assets |

## Project Structure

```
apps/api/
├── src/
│   ├── routes/          # HTTP endpoints
│   ├── modules/         # Feature services & integrations
│   ├── repositories/    # Database operations
│   ├── spec/            # Widget spec schema & contract
│   ├── app.ts           # Express app setup
│   └── server.ts        # Entry point
└── prisma/              # Schema & migrations
```

## Contract Generation

```bash
cd apps/api
npm run contract:generate
npm run contract:check
```

Generates JSON Schema + app TypeScript/Kotlin artifacts from the Zod schema.

## Docs

- [ARCHITECTURE.md](ARCHITECTURE.md) — current implementation & gaps
- [ARCHITECTURE-TARGET.md](ARCHITECTURE-TARGET.md) — proposed end-state
