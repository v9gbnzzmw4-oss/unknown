# KeyAuth

A premium script authentication and key management platform for Roblox script sellers. Generate license keys, lock them to hardware IDs (HWID), manage users through a web dashboard, and interact via a Discord bot — all better than Luarmor or Sanctuary.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 8080)
- `pnpm --filter @workspace/dashboard run dev` — run the dashboard frontend (port 23183)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL` — Postgres connection string (auto-provisioned)

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5 + express-session + connect-pg-simple
- DB: PostgreSQL + Drizzle ORM
- Frontend: React + Vite + Tailwind CSS v4 + Shadcn/Radix UI + Recharts
- Discord: discord.js v14 bot + Discord OAuth2 login
- Validation: Zod (zod/v4), drizzle-zod
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)

## Where things live

- `lib/db/src/schema/` — Drizzle table definitions (users, scripts, keys, audit-logs)
- `lib/api-spec/openapi.yaml` — OpenAPI spec (source of truth for all API contracts)
- `lib/api-zod/` — generated Zod schemas (server-side validation)
- `lib/api-client-react/` — generated React Query hooks (frontend)
- `artifacts/api-server/src/routes/` — Express route handlers
- `artifacts/api-server/src/bot/` — Discord bot (discord.js)
- `artifacts/api-server/src/middleware/` — auth middleware (requireAuth, requireAdmin)
- `artifacts/dashboard/src/` — React frontend

## Architecture decisions

- Contract-first: OpenAPI spec drives both server Zod schemas and React Query hooks via Orval codegen
- Discord OAuth2 for authentication (no passwords). Sessions stored in PostgreSQL via connect-pg-simple.
- HWID locking: first validation locks the key to that hardware ID. Admin can reset via dashboard or Discord bot.
- Key validation endpoint (`POST /api/validate`) is unauthenticated — for use by Lua loaders
- Admin/owner roles gated behind Discord OAuth; first user whose discord ID matches `OWNER_DISCORD_ID` env var gets owner role

## Product

- **Web dashboard**: Login with Discord → stats overview, key management (generate/toggle/delete/HWID reset), script management, user management (roles/ban), audit logs, activity charts
- **Discord bot**: `/panel` command gives users interactive buttons to redeem keys, get scripts, reset HWID, view stats
- **Loader API**: `POST /api/validate` with `{ key, scriptSlug, hwid }` — returns validation result for Lua executors

## Required Environment Variables

- `DATABASE_URL` — provisioned automatically by Replit
- `SESSION_SECRET` — already set in secrets
- `DISCORD_CLIENT_ID` — from discord.dev application
- `DISCORD_CLIENT_SECRET` — from discord.dev application
- `OWNER_DISCORD_ID` — your personal Discord ID (gets owner role on first login)
- `DISCORD_BOT_TOKEN` — optional, enables Discord bot features

## User preferences

_Populate as you build — explicit user instructions worth remembering across sessions._

## Gotchas

- Run `pnpm run typecheck:libs` after any schema/lib changes before checking artifact packages
- After OpenAPI spec changes, always re-run codegen before writing routes
- The `SESSION_SECRET` env var must be set in production for secure cookies
- Discord OAuth redirect URI must be registered in your discord.dev application as: `https://YOUR_DOMAIN/api/auth/discord/callback`

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
