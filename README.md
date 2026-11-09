# INTGETION Users Service

Account service for INTGETION JOB LIST: the shared "about me" profile every role reads (name, country, city, time zone, languages) and the account crypto wallet proven with a SIWE signature.

Runs as its own HTTP process with its own tables and migrations. Developed separately; the platform is not wired to it yet.

## Run

```bash
npm install
cp .env.example .env   # fill in values
npm run migrate        # users tables only
npm run dev            # http://localhost:4020
```

Checks: `npm run typecheck`, `npm test`. Integration tests run only when `DATABASE_URL` is set.

## How callers talk to it

Every request except `GET /health` needs `Authorization: Bearer <USERS_SERVICE_TOKEN>`. Account routes (`/v1/me/...`) also need `x-user-id` (the platform signs the person in). Rate limiting is the caller's job. Errors are `{ "error": { "code", "message", "details?" } }`.

## API

| Method | Path | Who | What |
|---|---|---|---|
| GET | `/health` | — | `{ ok }` |
| GET | `/v1/me/profile` | person | shared profile |
| PATCH | `/v1/me/profile` | person | save the account form; empty text clears a field |
| GET | `/v1/me/wallet` | person | `{ wallet, impact }` — what a change would touch |
| DELETE | `/v1/me/wallet` | person | disconnect (204); refused while UGC rewards are owed |
| POST | `/v1/me/wallet/nonce` | person | `{ address, chainId }` → message to sign |
| POST | `/v1/me/wallet/verify` | person | `{ signature }` → links the proven address |
| GET | `/v1/users/:id/profile` | module | shared profile of a person |
| POST | `/v1/users/:id/profile/facts` | module | `{ mode: "replace"\|"fill", facts }` from a role form |
| GET | `/v1/users/:id/wallet` | module | proven address of a person |
| GET | `/v1/users/:id/export` | module | profile and wallet for a data export |

Wallet errors: `WALLET_TAKEN` (409, address on another account), `WALLET_UNDER_REVIEW` (409, sanctions list), `WALLET_PAYOUTS_PENDING` (409, owed rewards first).

## What it calls

Platform at `PLATFORM_URL`, with `Authorization: Bearer <PLATFORM_CALLBACK_TOKEN>`:

| Method | Path | Answer |
|---|---|---|
| GET | `/api/internal/users/wallet-usage?userId&address` | `{ openPayments, unpaidOrders }` (freelance) |
| GET | `/api/internal/users/owed-rewards?userId` | `{ owed }` (UGC) |
| POST | `/api/internal/users/notify-owners` | `{ subject, text }` → 2xx |
| POST | `/api/internal/users/audit` | `{ actorId, action, entityType, entityId?, diff? }` → 2xx |

Billing service at `BILLING_URL`: `GET /v1/sanctions/check?address=` with `BILLING_SERVICE_TOKEN`.

## Data

Tables owned by users: `user_profiles`, `user_wallets`. Migrations in `migrations/` (table only; the one-time data moves ran in platform migrations 0064 and 0068), applied by `npm run migrate`, tracked in `users_schema_migrations`. Safe to run on a database where the tables already exist.

Needs the platform's `public.users` table, the helper `public.enable_rls_deny_all` and roles `app_rw`, `anon`, `authenticated`. CI creates stand-ins from `test/sql/platform-stub.sql`.

## Packages inside

- `.` — service functions (`src/modules/users/service`); in-process use can pass a transaction to `writeSharedFacts`
- `./ports` — `setUsersPorts()`
- `./server` — `createApp()` HTTP handler

Depends on `@intgetion/kit` (v0.2.0) and `@intgetion/billing/engine` (v0.2.0, chains and SIWE) by git tag. The account page UI stays in the platform.

`./db` — table definitions (Drizzle) for read-only use by other modules.
