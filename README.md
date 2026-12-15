# TRUEK PAY

**Together, we make more possible.**

Group fundraisers on Solana. One person creates a fundraiser, shares a link or QR code, and friends pay their share in USDC from their own wallet, with no account needed. The money goes straight to the organizer's wallet, and the total comes only from payments verified on-chain.

[![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white)](https://nextjs.org)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Solana](https://img.shields.io/badge/Solana-devnet-9945FF?logo=solana&logoColor=white)](https://solana.com)
[![Prisma](https://img.shields.io/badge/Prisma-7-2D3748?logo=prisma&logoColor=white)](https://www.prisma.io)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-database-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org)
[![Privy](https://img.shields.io/badge/Auth-Privy-6A6FF5)](https://privy.io)
[![pnpm](https://img.shields.io/badge/pnpm-12-F69220?logo=pnpm&logoColor=white)](https://pnpm.io)
[![Node](https://img.shields.io/badge/Node-%E2%89%A522-339933?logo=nodedotjs&logoColor=white)](https://nodejs.org)
[![Tests](https://img.shields.io/badge/tests-Vitest-6E9F18?logo=vitest&logoColor=white)](https://vitest.dev)

## Contents

- [The Problem](#the-problem)
- [How It Works](#how-it-works)
- [Features](#features)
- [Quick Start](#quick-start)
- [Architecture](#architecture)
- [Project Structure](#project-structure)
- [Configuration](#configuration)
- [Solana and Payments](#how-solana-is-used)
- [API](#api)
- [Testing](#testing)
- [Demo and Deployment](#running-the-demo-devnet)
- [Known Limitations](#known-limitations)

## The Problem

Collecting money from multiple people often ends up involving scattered transfers, screenshots, and someone manually keeping track of everything. With Truek Pay, the organizer shares a link, funds go directly to their wallet, and the total is calculated from verified on-chain payments.

| Public Page                      | Dashboard                        | Mobile                    |
| -------------------------------- | -------------------------------- | ------------------------- |
| ![Public Page](docs/publica.png) | ![Dashboard](docs/dashboard.png) | ![Mobile](docs/movil.png) |

## How It Works

1. **The organizer** logs in with email (Privy creates an embedded wallet), then creates a fundraiser: title, goal in USDC, optional number of people to split it, and the wallet that will receive the money.
2. **The organizer shares** the public page `/c/<slug>` or its QR code.
3. **Each friend** opens the link or scans the QR and chooses to pay in USDC, or in SOL (swapped to USDC inside the same transaction). They sign in their own wallet (Phantom, Solflare, Backpack). No account is needed.
4. **The server verifies** on-chain how much USDC actually reached the organizer and updates the total. Nothing the browser says is trusted.

## Features

- Email registration and login with Privy, including an embedded wallet.
- Create, edit, close, and delete fundraisers; optional image and number of people to split the goal.
- Public page at `/c/<slug>` with link and QR sharing, WhatsApp, and social media previews.
- Contribute without an account from an installed wallet (Phantom, Solflare, Backpack), or with the email wallet after logging in.
- Pay in USDC, or in SOL that is swapped to USDC in the same transaction (Orca on devnet, Jupiter on mainnet).
- Solana Pay QR code in USDC (transaction request when the app is on https).
- Dashboard, contribution history with block explorer links, wallet, and profile.
- Import of fundraisers saved in `localStorage` by the previous version.

## Architecture

```text
Browser ── Privy token ──> Route Handlers (src/app/api)
   │ signature                   │
   └ Privy (wallet)              ├─ src/lib/server   business rules and permissions
                                 ├─ PostgreSQL       (Prisma)
                                 ├─ src/lib/solana   build and verify transactions
                                 ├─ src/lib/coingecko
                                 ├─ src/lib/jupiter       (mainnet swaps)
                                 └─ src/lib/solana/orca   (devnet swaps)
```

The browser never determines destinations or payment statuses. The server builds every transaction and counts only the USDC that the chain shows as received by the organizer. Amounts are stored as integers (millionths of USDC/USD and SOL lamports).

**Tech Stack:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, daisyUI, Prisma 7, PostgreSQL, Zod, Privy, `@solana/web3.js`, `@solana/kit`, Orca Whirlpools SDK, Vitest, pnpm.

## Project Structure

```text
src/
├─ app/            pages and Route Handlers (api/)
│  ├─ c/[slug]     public fundraiser page (no login)
│  └─ dashboard, colectas, aportes, wallet, profile   private pages
├─ components/     UI (sidebar, wallet payment, public page)
└─ lib/
   ├─ server/      business rules, permissions, database
   ├─ solana/      build and verify transactions, Solana Pay, Orca
   ├─ coingecko/   price reference
   └─ jupiter/     mainnet swaps
prisma/            schema and migrations
tests/             unit, API and live devnet tests
docs/              screenshots
```

## Quick Start

You need Node.js 22 or higher, pnpm, a PostgreSQL database, and a free [Privy](https://dashboard.privy.io) app.

```bash
pnpm install              # also generates the Prisma client
cp .env.example .env.local   # then fill in the three required values below
pnpm db:deploy            # creates the database tables
pnpm dev
```

Open <http://localhost:3000>. Everything runs on **devnet** by default, so no real money is involved.

## Configuration

All variables are documented in [`.env.example`](.env.example). Only three are required:

| Variable                   | What it is                                                   |
| -------------------------- | ------------------------------------------------------------ |
| `DATABASE_URL`             | PostgreSQL connection string                                 |
| `NEXT_PUBLIC_PRIVY_APP_ID` | Privy App ID (public)                                        |
| `PRIVY_APP_SECRET`         | Privy App Secret (server only, never exposed to the browser) |

Useful optional ones: `SOLANA_NETWORK` (`devnet` by default), `SOLANA_RPC_URL` (your own RPC endpoint), `NEXT_PUBLIC_APP_URL` (public URL used for links and previews), `COINGECKO_API_KEY`, `JUPITER_API_KEY`.

### Scripts

| Command                        | What it does                   |
| ------------------------------ | ------------------------------ |
| `pnpm dev`                     | Development server             |
| `pnpm build` / `pnpm start`    | Production build and server    |
| `pnpm lint` / `pnpm typecheck` | ESLint and TypeScript checks   |
| `pnpm test`                    | Unit and API tests (Vitest)    |
| `pnpm db:migrate`              | Create a development migration |
| `pnpm db:deploy`               | Apply existing migrations      |

## Database

Models are defined in [`prisma/schema.prisma`](prisma/schema.prisma): `User`, `Collection`, `Contribution`, `PriceSnapshot`, and `SwapRecord`.

You can use a local or managed PostgreSQL database (Neon, Supabase, etc.). On Vercel, use a connection string with _pooling_.

Use **separate databases for devnet and mainnet**. Each contribution records its network, and totals never mix networks, but fundraisers themselves would be shared.

```bash
pnpm db:migrate --name my-change   # create a new development migration
```

## Privy Authentication

1. Create an application at <https://dashboard.privy.io>.
2. Enable **email** login and **Solana** embedded wallets.
3. Add your domain (and `http://localhost:3000`) to the allowed origins.
4. Copy the App ID and App Secret into `.env.local`.

The server validates the access token on every private request and retrieves the email and wallet directly from Privy, never from the browser. The application never accesses or stores private keys or seed phrases.

## How the CoinGecko API Is Used

- **What is queried:** `GET /simple/price?ids=solana&vs_currencies=usd`, only on the server (`src/lib/coingecko`).
- **Caching:** prices are saved in `PriceSnapshot` and reused for 60 seconds. If CoinGecko fails, a price less than 5 minutes old is used and shown with its timestamp; otherwise no quote is given.
- **What users see:** the SOL market price with its time, the USD equivalent, and the estimated USDC.
- **For each SOL contribution:** the reference price is stored and never recalculated.
- **Protection (mainnet):** a Jupiter quote below 95% of the reference value is rejected.

CoinGecko is a market reference, not the execution price. A fundraiser's total is the USDC actually received.

## How Solana Is Used

### Two payment paths

- **Without an account** (`POST /api/collections/[key]/pay`): the server builds the transaction with a fixed reference per fundraiser; the wallet signs it. It is recorded when someone opens the fundraiser.
- **With the email wallet** (`/api/contributions`): a pending contribution is created with its own reference, the transaction is simulated, signed, broadcast, and verified.

In both, funds go directly to the organizer's USDC account. A signature can only be recorded once. A plain SOL transfer is not counted.

### SOL to USDC

| Network      | Provider                                                                                  | Notes                                                                                                                                                           |
| ------------ | ----------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| devnet       | Orca Whirlpool `5GPCnpWwoDayCP5FVCJT1cS7dePufC5FrjPTVvPoUYnm` (via `@orca-so/whirlpools`) | Jupiter does not serve devnet. Public test pool with very little liquidity: its price is far from the market and moves with each swap. Only small amounts work. |
| mainnet-beta | Jupiter Swap API v2 (`/swap/v2/build`)                                                    | Instructions are reviewed before signing.                                                                                                                       |

The swap and the deposit happen in one transaction: if the swap fails, nothing is charged or counted.

## Networks and Addresses

|                                                                                    | devnet (default)                               | mainnet-beta                                   |
| ---------------------------------------------------------------------------------- | ---------------------------------------------- | ---------------------------------------------- |
| USDC ([Circle](https://developers.circle.com/stablecoins/usdc-contract-addresses)) | `4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU` | `EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v` |
| SOL contributions                                                                  | Yes (Orca test pool)                           | Yes (Jupiter), with `ALLOW_MAINNET=true`       |

| Program          | Address                                        |
| ---------------- | ---------------------------------------------- |
| Token            | `TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA`  |
| Associated Token | `ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL` |
| Jupiter v6       | `JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4`  |

Test funds: <https://faucet.circle.com> (USDC, Solana Devnet) and <https://faucet.solana.com> (SOL).

## API

| Endpoint                                                             | Authentication |
| -------------------------------------------------------------------- | -------------- |
| `GET/POST /api/collections`, `POST /api/collections/import`          | Required       |
| `GET /api/collections/[slug or id]` (+ `/summary`, `/contributions`) | Not required   |
| `PATCH/DELETE /api/collections/[id]`                                 | Organizer only |
| `GET/POST /api/contributions`, `POST .../quote`, `POST .../confirm`  | Required       |
| `POST /api/collections/[slug]/pay` (also Solana Pay)                 | Not required   |
| `GET/POST/PATCH /api/me`, `GET /api/dashboard`, `GET /api/wallet`    | Required       |
| `GET /api/prices/sol`, `GET /api/og/[slug]`                          | Not required   |

## Testing

```bash
pnpm lint
pnpm typecheck
pnpm test                 # API tests need TEST_DATABASE_URL (that database is cleared)
pnpm build
# Real devnet transactions (spends devnet SOL from the given test wallet):
PRUEBAS_EN_VIVO=1 DEVNET_KEYPAIR=path/to/devnet.json pnpm test tests/live/devnet
```

`tests/live/servicios.test.ts` simulates a Jupiter swap against **mainnet** (nothing is signed or sent).

## Running the Demo (devnet)

1. `pnpm install`, fill `.env.local` with `SOLANA_NETWORK=devnet`, `pnpm db:deploy`, `pnpm dev`.
2. Log in, create a fundraiser with a small goal (for example 2 USDC, split between 4) and a receiving wallet.
3. Open its public page in another browser profile.
4. Fund the paying wallet: SOL at <https://faucet.solana.com>, USDC at <https://faucet.circle.com> (Solana Devnet). The paying wallet must differ from the receiving one.
5. Pay with USDC, then with SOL. For SOL keep it under about 1 USDC because the test pool is small.
6. The total updates on the fundraiser page; each contribution links to Solana Explorer.

A phone cannot reach `localhost`: to pay from a phone by opening the page, the app needs a public https address. The Solana Pay QR works from `localhost` with a wallet set to devnet.

## Deployment on Vercel

1. Create a PostgreSQL database.
2. Import the repository and configure the variables from `.env.example` (`NEXT_PUBLIC_APP_URL` must contain the final domain).
3. Vercel runs `vercel-build`, which generates Prisma Client, **applies migrations**, and builds the application. Do not share the database between _preview_ and production environments.
4. Add your domain to Privy.
5. Use your own RPC endpoint in `SOLANA_RPC_URL`; public endpoints have request limits.

For mainnet, also configure: `SOLANA_NETWORK=mainnet-beta`, `ALLOW_MAINNET=true`, a separate database, and perform a preliminary test with minimal amounts.

## Known Limitations

- The devnet swap uses a third-party test pool that can run out of liquidity or change price at any time.
- The Jupiter path has only been simulated, never used with real funds.
- The app's API tests are skipped without a dedicated test database.
- Each contributor pays their own transaction fee and needs a small amount of SOL, including when contributing USDC. The first contribution also requires paying the fee to create the organizer's USDC account.
- Pending payments are checked when someone opens a fundraiser or contribution history; there is no background process. Payments without an account are found among the last 100 transactions of the fundraiser's reference.
- The Solana Pay QR does not set the network: the wallet must be on the same one as the app.
- QR payments are attributed to the account that generated the QR code, regardless of who actually pays.
- A payment prepared before a fundraiser is closed will still count if it arrives afterward, because the funds are already in the organizer's wallet.
- There are no refunds or IP-based rate limits.
- Fundraiser images use external HTTPS URLs; file uploads are not supported.
- A link to a non-existent fundraiser displays the error page with an HTTP 200 status.
- Imported fundraisers start with a zero balance; previous payments are not transferred.
