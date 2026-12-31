# ExamSarthi

A mobile-first Indian exam preparation foundation built with Next.js App Router, TypeScript, Tailwind CSS, shadcn/ui, Prisma, PostgreSQL, and Google authentication through Auth.js.

The application includes a landing page, authenticated dashboard, saved-note history, and a public, server-rendered study view with short notes, detailed analysis, one-liners, and interactive MCQs. Public sample content is explicitly labeled and lives at `/study/demo`.

The app fetches YouTube captions and uses Gemini to create exam notes. New generation requires a server-side Gemini API key. Cached notes remain available while Gemini is unconfigured or unavailable.

## Local setup

Use Node.js 22.12+ or a current Node.js 24 release and npm.

```sh
npm install
cp .env.example .env
```

`npm install` generates Prisma Client. The public landing page and sample study view can render before external services are configured.

1. Set `DATABASE_URL` in `.env` to a PostgreSQL connection string. For the included local PostgreSQL instance, run `docker compose up -d` and keep the example connection string. Wait for the database health check to pass before applying migrations. A hosted PostgreSQL instance can be used instead.
2. Generate a secret with `openssl rand -base64 32` and put the result in `AUTH_SECRET`.
3. Configure Google OAuth as described below, then set `AUTH_GOOGLE_ID` and `AUTH_GOOGLE_SECRET`.
4. Apply the checked-in database migration and start the application:

```sh
npm run db:deploy
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

For subsequent schema changes, use `npm run db:migrate -- --name describe_your_change` during development. Run `npm run db:generate` after changing the schema if the generated client is out of date. Use `npm run db:studio` to inspect the development database.

The PostgreSQL credentials in `compose.yaml` are for local development. Use separate managed credentials for a deployed database. `.env` and generated Prisma Client files are ignored by Git.

## Google sign-in

Create an OAuth 2.0 **Web application** client in [Google Cloud Console](https://console.cloud.google.com/apis/credentials), configure the consent screen, and add your test accounts if the app is in testing mode.

For local development:

- Authorized JavaScript origin: `http://localhost:3000`
- Authorized redirect URI: `http://localhost:3000/api/auth/callback/google`
- `AUTH_URL`: `http://localhost:3000`

For production, register the equivalent HTTPS origin and callback URL, and set `AUTH_URL` to that origin. Keep all OAuth and database secrets server-side. Only enable `AUTH_TRUST_HOST` behind a trusted proxy that sanitizes forwarded headers.

Auth.js uses the Prisma adapter and **database sessions**. The schema includes its required `Account`, `Session`, and `VerificationToken` models in addition to the application models. Users, account links, and sessions persist in PostgreSQL. The session callback exposes the user ID, plan, and current database usage fields; browser-provided plan or usage values are never trusted by the API.

This project uses **Auth.js `5.0.0-beta.32`** and its v5 API, including `auth()`, `handlers`, and server-side `signIn`/`signOut`. The exact resolved dependency versions are recorded in `package-lock.json`; use `npm ci` for reproducible installations and review release changes before upgrading a beta dependency.

## Configuration

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string for Prisma CLI and the application |
| `AUTH_SECRET` | Random secret for Auth.js |
| `AUTH_URL` | Canonical authentication origin, including protocol and port |
| `SITE_URL` | Public origin for SEO and share links. Defaults to `AUTH_URL` |
| `POSTGRES_PORT` | Local Docker PostgreSQL host port. Defaults to 5432 and must match `DATABASE_URL` |
| `AUTH_GOOGLE_ID` | Google OAuth client ID |
| `AUTH_GOOGLE_SECRET` | Google OAuth client secret |
| `AUTH_TRUST_HOST` | Optional trusted-proxy setting; leave unset unless required by the hosting setup |
| `GEMINI_API_KEY` | Server-side Gemini Developer API key required for uncached generations |
| `GEMINI_MODEL` | Optional model ID. Defaults to `gemini-3.5-flash-lite` |

The login flow shows setup guidance when the required authentication variables are absent. Setting the variables does not verify that credentials or a database connection are valid.

## Gemini setup

1. Create an API key in [Google AI Studio](https://aistudio.google.com/api-keys).
2. Add it to your existing local `.env` as `GEMINI_API_KEY`. Keep it server-side and use the same secret variable in your hosting environment.
3. Restart the app. Sign in and try a public YouTube lecture with captions. Leave `GEMINI_MODEL` unset to use the default, or set it to a Gemini model that supports structured text output and is available to your project. [Default Flash-Lite model and pricing](https://aistudio.google.com/docs/models/gemini-3.5-flash-lite)

Older setups can remove `STUDY_GENERATOR_URL` and `STUDY_GENERATOR_TOKEN`. The official `@google/genai` SDK sends requests directly to Gemini.

`POST /api/generate` accepts an authenticated, same-origin JSON request. `POST /api/study` remains an alias.

```json
{
  "videoUrl": "https://www.youtube.com/watch?v=ABCDEFGHijk",
  "examCategory": "SSC",
  "language": "HINDI"
}
```

The video ID above is illustrative. The URL parser accepts HTTPS YouTube watch, Shorts, live, embed, and `youtu.be` links, validates the host and 11-character video ID, and stores a canonical watch URL. It does not fetch arbitrary user-supplied URLs.

Allowed exam targets are `SSC`, `UPSC`, `BPSC`, `RAILWAY`, `BANKING`, `BIHAR_TEACHER`, and `ALL_GOVT`. Allowed output languages are `HINDI`, `ENGLISH`, and `HINGLISH`.

On a cache miss with available credits, the server fetches the title and timestamped captions, preferring Hindi or English. The YouTube adapter uses an unofficial captions interface with a 12-second deadline. The planner processes the entire available transcript within the configured chunk and estimated-token limits. Over-limit videos fail explicitly instead of producing partial notes.

Gemini returns structured sections per chunk. A bounded worker pool preserves lecture order during assembly. Counts scale with video duration and each chunk’s share of the transcript, subject to source quality and final practice caps of 150 MCQs, 200 one-liners, and 60 Q&As. The final pass removes normalized textual duplicates and checks timestamps against the supplied captions. It cannot guarantee detection of every paraphrase or factual model error.

| Optional variable | Default | Accepted range |
| --- | ---: | ---: |
| `STUDY_CHUNK_TOKENS` | 8,000 | 1,000–16,000 |
| `STUDY_MAX_TRANSCRIPT_TOKENS` | 170,000 | 1,000–400,000 |
| `STUDY_MAX_CHUNKS` | 24 | 1–48 |
| `STUDY_GEMINI_CONCURRENCY` (per job) | 2 | 1–4 |
| `STUDY_GEMINI_ATTEMPTS` (per chunk) | 3 | 1–4 |

Each Gemini attempt is capped at 55 seconds and 12,000 output tokens. Transient errors, rate limits, and invalid structured responses retry with bounded exponential backoff. The end-to-end generation budget is 260 seconds inside a 300-second route. Deploy on a host that supports this request duration and streaming responses. Successful rows record model, provider-reported token usage when present, attempt count, elapsed time, and a nominal USD estimate for the default model. Pricing and actual billing can differ. Other models record token counts with no price estimate.

Gemini returns short notes, one-liners, MCQs, and a plain-text analysis that includes a summary and short-answer practice questions. The following example shows the existing JSON shape.

```json
{
  "shortNotes": [
    {
      "heading": "संविधान लागू होने की तिथि",
      "points": ["भारत का संविधान 26 जनवरी 1950 को लागू हुआ।"]
    }
  ],
  "detailedAnalysis": "26 नवंबर 1949 को संविधान अपनाया गया और 26 जनवरी 1950 को लागू हुआ। दोनों तिथियों का अंतर याद रखें।",
  "oneLiners": ["संविधान लागू होने की तिथि: 26 जनवरी 1950।"],
  "advancedMcqs": [
    {
      "question": "भारत का संविधान कब लागू हुआ?",
      "options": ["26 जनवरी 1950", "15 अगस्त 1947", "26 नवंबर 1949", "2 अक्टूबर 1950"],
      "correctAnswer": 0,
      "explanation": "भारत का संविधान 26 जनवरी 1950 को लागू हुआ।"
    }
  ]
}
```

The response above demonstrates the JSON contract; it is not a result extracted from the illustrative video. Arrays must be nonempty, each MCQ must have exactly four options, and `correctAnswer` is a zero-based integer from 0 to 3. The complete size and field constraints live in `src/lib/study-schema.ts`. Text is rendered as text, so the generator should return plain text for `detailedAnalysis`.

The application validates the response before saving it. Invalid output, timeouts, and failed requests do not consume a credit. A successful application API response is `{ "id": "study-material-id", "cached": false }` plus the complete `studyMaterial` record with HTTP 201. Cache hits return the same fields with `cached: true` and HTTP 200. Errors return `{ "error": "Readable message", "code": "ERROR_CODE" }`; relevant statuses include 400 for invalid input, 401 for sign-in, 422 for missing captions or inaccessible video, 429 for the daily limit or Gemini rate limits, 502 for upstream failures, 503 for missing setup or unavailable infrastructure, and 504 for upstream timeouts.

The form requests newline-delimited JSON progress events with `Accept: application/x-ndjson`. The server reports transcript fetch, chapter analysis and processed chunk counts, notes and practice assembly, validation, and saving. Stream errors include the original status and error code. A daily-limit error also carries the next IST midnight as `resetAt`.

Before running the upgraded app against an existing database, apply the additive migration with `npm run db:deploy`, then restart the app with the new Prisma client. The migration preserves existing study IDs and history.

## Data, caching, and access

- The Free plan provides two daily generation credits. Daily usage resets at midnight in `Asia/Kolkata`; unused credits do not roll over. The legacy plan field remains for compatibility but does not grant unlimited generation.
- Plus defaults to ₹49 for a one-time 30-day purchase with 100 additional paid credits. The server reads `PLUS_PRICE_IN_PAISE`, `PLUS_CREDITS`, and `PLUS_VALIDITY_DAYS` from the environment and exposes the configured offer at `/pricing`. Each verified purchase creates a separate expiring grant. Razorpay Standard Checkout defaults to Test Mode until Live checkout is explicitly enabled.
- `PlusPayment` records verified purchases, `PaidCreditGrant` tracks independently expiring balances, and `CreditTransaction` records purchase and generation activity. Razorpay reconciliation writes capture and fulfills the recorded offer in the same database transaction. Fulfillment has no public grant endpoint.
- The cache key remains `[videoId, examCategory, language, generationVersion]`. Cached material, saved notes, quiz practice, and PDF export do not use generation credits. `UserHistory` preserves existing links independently of entitlement.
- An uncached generation reserves a credit before upstream work. PostgreSQL locks the user row while selecting free credits first, then the earliest expiring available paid grant. Saving the study, consuming the hold, writing the ledger entry, and saving history share one transaction. A free hold that crosses midnight belongs to its original IST day. A paid hold cannot settle after its grant expiry.
- Failed requests release their holds. Abandoned holds stop blocking balances at expiry and are marked expired on the next reservation for that user. No background task is needed to restore availability.

- A short-lived PostgreSQL lease permits only one generation for the same versioned cache key across application instances. A concurrent request receives `409 GENERATION_IN_PROGRESS` and can retry for the cached result. The lease expires after an interrupted process.
- Generated study content is public and read-only. Anyone with a study link can open the notes. The dashboard, saved history, and generation are protected by a server-side session check, and no user identity or history is included in the public study data.

## Razorpay Test Mode

1. In the Razorpay dashboard switch to **Test Mode**. Generate a Test Key ID and Key Secret and put them in local `.env` as `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET`. Set a separate `RAZORPAY_WEBHOOK_SECRET`. Only the public Key ID goes to the browser.
2. Keep `RAZORPAY_ENABLE_LIVE=false` and use a separate test database from any real deployment. Keep `PLUS_PRICE_IN_PAISE=4900`, `PLUS_CREDITS=100`, and `PLUS_VALIDITY_DAYS=30`. The amount stays ₹49 for both modes. The server stores the amount, currency, quantity, validity and owner at order creation.
3. Run `npm run db:deploy` and restart the app. Configure automatic capture for the Test account. For webhook testing, use an HTTPS endpoint forwarding to your local server via an authorized development tunnel. Add the URL ending in `/api/payments/webhook` in the Test dashboard and use the same webhook secret. Subscribe to `payment.authorized`, `payment.captured`, `payment.failed`, and `refund.processed`. `order.paid` is also supported when the payload includes the payment entity. Start with the primary four events.
4. Sign in, open `/pricing`, and select **Secure checkout · ₹49**. Use Razorpay's simulated success and failure options or documented test UPI addresses. Test Mode does not charge money. Close the modal to test cancellation. For delayed capture, the app shows pending until provider-confirmed capture arrives. Use **Check Razorpay status** on `/dashboard/payments` if a callback or webhook was missed. Verify one purchase and one 100-credit grant in the dashboard.
5. Razorpay Standard Checkout controls available methods and displays mobile UPI Intent or desktop dynamic QR when supported by the account, device and mode. App availability such as Google Pay, PhonePe and Paytm is determined by Razorpay. Test Mode can simulate payments but may not show the same Intent or QR options as Live Mode.

[Standard Checkout and test payments](https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/integration-steps) · [UPI Intent and QR](https://razorpay.com/docs/payments/payment-methods/upi/upi-intent) · [Webhook validation](https://razorpay.com/docs/webhooks/validate-test/)

### Capture and refund policy

Checkout signatures use the server-stored Razorpay order ID. Webhooks are verified over the raw body. The app fetches the payment using Razorpay's API and reconciles only a matching order, amount, currency and mode. Concurrent Checkout verification, status recovery and webhook deliveries serialize on the user row. The capture and unique grant commit together. A late failed attempt cannot downgrade capture. Test grants are usable only while Test keys are configured, and test environments should remain separate from production.

Pending or failed refunds do not automatically debit credits. When Razorpay confirms a full refund, the corresponding grant stops providing PDF entitlement and unused credits are removed once, with a refund entry in the credit ledger. Already consumed credits and saved notes remain intact. Full refunds after any credits were used are flagged for manual review. Partial refunds or a provider-reported refund awaiting confirmation freeze the affected grant's unused credits and PDF access and require manual review. An older capture event cannot undo that freeze. Additional active grants retain their own entitlement. Refunds are initiated in the Razorpay dashboard; the app reconciles rather than initiating them. Do not use a payment screenshot or static QR to fulfill an order.

### Live activation checklist

- Obtain explicit go-live approval. Finish Razorpay merchant onboarding and KYC, confirm account activation and settlement details, and verify eligible payment methods.
- Use a separate production database, HTTPS origin, Live keys and a distinct Live webhook secret. Apply migrations, set automatic capture, configure the Live webhook events, and confirm signature validation and delivery.
- Verify Standard Checkout method availability on supported mobile and desktop devices, including Intent and dynamic QR where enabled. Rehearse pending, failed, duplicate, and refund scenarios in Test Mode first.
- Only after approval set `RAZORPAY_ENABLE_LIVE=true` on the production deployment. Keep the ₹49 offer unchanged. Monitor webhook retries and review cases. Turn off new Live checkout with the flag if needed. Keep webhook handling available for previously created orders.

## UI and performance

The study reader includes chapter navigation, expandable sections, search, copy controls, and quick revision derived from stored material. MCQ practice records progress in the current browser. Practice, search, and revision make no AI requests. Applying the reader metadata migration preserves existing IDs and history. Duration and new history activity labels are recorded going forward.

The separate PDF view verifies the current server session and an active verified Plus grant, even if the grant has no credits left. Use **Plus PDF → Print or save PDF** in a recent Chrome or Chromium browser for A4 layout, Hindi and English fonts, and page numbers. The export uses existing notes and does not debit credits.

The dashboard shows recent notes, the current credit balance and next IST reset, and a searchable history with exam, language, and activity filters. Older history entries remain available without an inferred activity label.

Set `SITE_URL` to your deployed HTTPS origin so canonical URLs, share links, robots.txt, and the sitemap point to the live app. The sitemap lists the landing page and sample, while individual study links provide their own title, description, and social metadata. Measure warm study-page performance in your deployment region with the production database and cache.

The interface uses shadcn/ui primitives, Lucide React icons, locally bundled Plus Jakarta Sans and Inter, and Noto Sans Devanagari for Hindi text. The palette uses white, slate borders, indigo `#4F46E5`, emerald `#10B981`, and rose `#F43F5E`. Hindi study content uses a generous 1.8 line-height. Forms have visible labels, responsive controls, loading states, and accessible error feedback.

`/study/[id]` is a Next.js Server Component. Shared material reads use Next.js's server data cache with a one-hour revalidation interval; authentication and history checks stay outside it. Route skeletons give immediate feedback during navigation, and only interactive controls such as MCQ answers hydrate on the client.

**Subsecond warm note loads are a performance target, not a measured guarantee.** Database region, deployment cold starts, authentication queries, and network latency affect real timings. Measure a production build with the intended database and hosting region before making an end-to-end latency claim.

## Folder structure

```text
ExamSarthi/
├── .env.example
├── .gitignore
├── components.json
├── compose.yaml
├── next-env.d.ts
├── next.config.ts
├── package.json
├── package-lock.json
├── postcss.config.mjs
├── README.md
├── prisma.config.ts
├── prisma/
│   ├── schema.prisma
│   └── migrations/
│       ├── migration_lock.toml
│       └── 20261229000000_init/
│           └── migration.sql
├── src/
│   ├── app/
│   │   ├── layout.tsx
│   │   ├── page.tsx
│   │   ├── globals.css
│   │   ├── loading.tsx
│   │   ├── error.tsx
│   │   ├── not-found.tsx
│   │   ├── login/page.tsx
│   │   ├── dashboard/
│   │   │   ├── page.tsx
│   │   │   └── loading.tsx
│   │   ├── saved/
│   │   │   ├── page.tsx
│   │   │   └── loading.tsx
│   │   ├── study/[id]/
│   │   │   ├── page.tsx
│   │   │   └── loading.tsx
│   │   ├── actions/auth.ts
│   │   └── api/
│   │       ├── auth/[...nextauth]/route.ts
│   │       └── study/route.ts
│   ├── components/
│   │   ├── auth-provider.tsx
│   │   ├── generate-form.tsx
│   │   ├── history-list.tsx
│   │   ├── landing.tsx
│   │   ├── login-button.tsx
│   │   ├── mcq-quiz.tsx
│   │   ├── navbar.tsx
│   │   └── ui/
│   │       ├── avatar.tsx
│   │       ├── badge.tsx
│   │       ├── button.tsx
│   │       ├── card.tsx
│   │       ├── dialog.tsx
│   │       ├── input.tsx
│   │       ├── label.tsx
│   │       ├── select.tsx
│   │       ├── separator.tsx
│   │       ├── skeleton.tsx
│   │       └── tabs.tsx
│   ├── generated/prisma/          # generated by Prisma, not committed
│   ├── lib/
│   │   ├── auth.ts
│   │   ├── aiGenerator.ts
│   │   ├── auth-config.ts
│   │   ├── constants.ts
│   │   ├── db.ts
│   │   ├── demo-study.ts
│   │   ├── generation.ts
│   │   ├── study-schema.ts
│   │   ├── study-service.ts
│   │   ├── usage.ts
│   │   ├── utils.ts
│   │   ├── youtube.ts
│   │   └── __tests__/
│   │       ├── generation.test.ts
│   │       ├── study-schema.test.ts
│   │       ├── study-service.test.ts
│   │       ├── usage.test.ts
│   │       └── youtube.test.ts
│   └── types/next-auth.d.ts
├── tsconfig.json
└── vitest.config.ts
```

## Checks and production build

```sh
npm run db:generate
npm run lint
npm run typecheck
npm test
npm run build
npm start
```

Before rolling out the credit migration, stop old application instances. Run `npm run db:deploy` and restart with the new build so legacy writers cannot bypass reservations.

The opt-in PostgreSQL credit tests require a local `DATABASE_URL` and create their own temporary schema with isolated fixtures. They do not use application accounts or charge AI quota.

```sh
RUN_CREDIT_DB_TESTS=1 npm test -- src/lib/__tests__/credit-postgres.test.ts
```

To run the opt-in Gemini schema smoke test, set the flag on the command below. It sends one short synthetic lecture to the model configured in your local `.env` and uses Gemini API quota. The ordinary test suite runs without live credentials.

```sh
EXAMSARTHI_GEMINI_SMOKE=1 npm test -- src/lib/__tests__/gemini-local-smoke.test.ts
```

The unit tests cover URL allowlisting, request and output validation, IST day boundaries, generator error handling, and the credit/cache transaction branches. The transaction tests use mocks; they do not replace a live PostgreSQL concurrency test. OAuth redirects, persistent database writes, and real note generation require working external configuration to verify end to end.

Deploy this as a Node.js Next.js application with reachable PostgreSQL, run `npm run db:deploy` as a deployment migration step, and use `npm run build` followed by `npm start` or an equivalent Next.js hosting platform. This project is not a static export.

## Primary documentation

- [Next.js App Router installation](https://nextjs.org/docs/app/getting-started/installation)
- [Next.js `unstable_cache`](https://nextjs.org/docs/app/api-reference/functions/unstable_cache)
- [Auth.js getting started](https://authjs.dev/getting-started)
- [Auth.js Prisma adapter](https://authjs.dev/getting-started/adapters/prisma)
- [Prisma ORM 7 PostgreSQL setup](https://www.prisma.io/docs/v7/prisma-orm/add-to-existing-project/postgresql)
- [Prisma ORM 7 driver adapters](https://www.prisma.io/docs/orm/v7/core-concepts/supported-databases/database-drivers)
