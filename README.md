# TRUEK PAY

**Together, we make more possible.** Group fundraisers for gifts, trips, celebrations, emergencies, and shared expenses, with USDC payments on Solana.

## The Problem

Collecting money from multiple people often ends up involving scattered transfers, screenshots, and someone manually keeping track of everything. With Truek Pay, the organizer shares a link, funds go directly to their wallet, and the total is calculated from verified on-chain payments.

| Public Page                      | Dashboard                        | Mobile                    |
| -------------------------------- | -------------------------------- | ------------------------- |
| ![Public Page](docs/publica.png) | ![Dashboard](docs/dashboard.png) | ![Mobile](docs/movil.png) |

Screenshots captured against a local validator using a test login.

**Live Demo:** Not available yet (the project has not been deployed).

## Features

- Email registration and login with Privy, including an embedded wallet.
- Create, edit, close, and delete fundraisers; optional image support.
- Public page at `/c/<slug>` without requiring login, including social media previews (Open Graph, Twitter Cards, canonical URL), WhatsApp sharing, and QR codes.
- USDC contributions signed in the browser or paid from mobile devices using a Solana Pay QR code.
- SOL contributions converted to USDC through Jupiter (mainnet only, currently disabled).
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
                                 └─ src/lib/jupiter
```

The browser never determines amounts, destinations, or payment statuses. The server builds and broadcasts transactions, and only counts what it verifies on-chain. Amounts are stored as integers (millionths of USDC/USD and SOL lamports).

**Tech Stack:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, daisyUI, Prisma 7, PostgreSQL, Zod, Privy, `@solana/web3.js`, Vitest, pnpm.

## Installation

You need Node.js 22 or higher, pnpm, and PostgreSQL.

```bash
pnpm install              # also generates the Prisma client
cp .env.example .env.local
pnpm db:deploy            # creates the database tables
pnpm dev
```

Open <http://localhost:3000>.

## Environment Variables

They are documented in [`.env.example`](.env.example). The minimum required to run the application is: `DATABASE_URL`, `NEXT_PUBLIC_PRIVY_APP_ID`, and `PRIVY_APP_SECRET`.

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

- **What is queried:** `GET /simple/price?ids=solana&vs_currencies=usd`.
- **Where:** Only on the server (`src/lib/coingecko`); the API key is never exposed to the browser.
- **Caching and history:** Every fetched price is saved in `PriceSnapshot` and reused for 60 seconds. If CoinGecko fails, a cached price less than 5 minutes old is used. If no valid price is available, no quote is provided.
- **What users see:** When selecting SOL, users see the current price and its timestamp, the USD equivalent, and the estimated USDC amount. This information is exposed through `GET /api/prices/sol`.
- **For each contribution:** The quoted price and timestamp are stored. Previous contributions are never recalculated.
- **Protection:** If Jupiter offers less than 95% of the reference value, the contribution is not offered.

CoinGecko provides a market reference price; it does not guarantee the execution price. A fundraiser's total represents the USDC actually received, not an estimate.

## How Solana Is Used

### USDC Contributions

1. `POST /api/contributions/quote` returns the quote summary.
2. `POST /api/contributions` creates a pending contribution and a `TransferChecked` transaction to the organizer's USDC account, including a unique **reference** key. The transaction is simulated to detect insufficient balances.
3. The contributor signs the transaction with their wallet.
4. `POST /api/contributions/confirm` verifies the signature, checks the reservation (which is unique in the database), and broadcasts the transaction.
5. The server reads the transaction and verifies that it did not fail, includes the reference, was paid by that wallet, and that the organizer's **USDC balance** increased by at least the agreed amount. Only then is the contribution marked as `CONFIRMED`.

QR payments use a Solana Pay _transfer request_ with the same reference. They are detected when the fundraiser is queried.

There is no custody: funds move directly from the contributor to the organizer.

### SOL Contributions (Jupiter)

The application uses Swap API v2, `GET https://api.jup.ag/swap/v2/build` ([documentation](https://dev.jup.ag/docs/swap/build)), with `destinationTokenAccount` set to the organizer's USDC account.

Before requesting a signature, the server reviews every returned instruction and rejects any program, signer, SOL transfer, or token operation that is not required for the swap.

The swap and deposit happen in a single transaction, and the received USDC amount is recorded.

**Jupiter only has liquidity on mainnet.** On devnet, users can see the quote, but SOL contributions cannot be completed.

## Networks and Addresses

|                                                                                    | devnet (default)                               | mainnet-beta                                   |
| ---------------------------------------------------------------------------------- | ---------------------------------------------- | ---------------------------------------------- |
| USDC ([Circle](https://developers.circle.com/stablecoins/usdc-contract-addresses)) | `4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU` | `EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v` |
| SOL contributions                                                                  | No                                             | Yes, with `ALLOW_MAINNET=true`                 |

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
| `GET/POST/PATCH /api/me`, `GET /api/dashboard`, `GET /api/wallet`    | Required       |
| `GET /api/prices/sol`, `GET /api/og/[slug]`                          | Not required   |

## Testing

```bash
pnpm lint
pnpm typecheck
pnpm build
TEST_DATABASE_URL=postgresql://…/truek_test pnpm test   # database is cleared
PRUEBAS_EN_VIVO=1 pnpm test tests/live   # simulates a real swap without broadcasting it
```

API tests are skipped when `TEST_DATABASE_URL` is not configured.

## Deployment on Vercel

1. Create a PostgreSQL database.
2. Import the repository and configure the variables from `.env.example` (`NEXT_PUBLIC_APP_URL` must contain the final domain).
3. Vercel runs `vercel-build`, which generates Prisma Client, **applies migrations**, and builds the application. Do not share the database between _preview_ and production environments.
4. Add your domain to Privy.
5. Use your own RPC endpoint in `SOLANA_RPC_URL`; public endpoints have request limits.

For mainnet, also configure: `SOLANA_NETWORK=mainnet-beta`, `ALLOW_MAINNET=true`, a separate database, and perform a preliminary test with minimal amounts.

## Known Limitations

- Real Privy login and signing with its embedded wallet have not been tested yet (credentials are still missing).
- SOL contributions have only been tested through simulations, never with real funds. If a route fails the initial simulation, up to two alternative routes are tried. If none work, the user is notified and no payment is made.
- Each contributor pays their own transaction fee and needs a small amount of SOL, including when contributing USDC. The first contribution also requires paying the fee to create the organizer's USDC account.
- Pending payments are checked when someone opens a fundraiser or contribution history; there is no background process.
- QR payments are attributed to the account that generated the QR code, regardless of who actually pays.
- A payment prepared before a fundraiser is closed will still count if it arrives afterward, because the funds are already in the organizer's wallet.
- There are no refunds or IP-based rate limits.
- Fundraiser images use external HTTPS URLs; file uploads are not supported.
- A link to a non-existent fundraiser displays the error page with an HTTP 200 status.
- Imported fundraisers start with a zero balance; previous payments are not transferred.
