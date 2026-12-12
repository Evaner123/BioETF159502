# BioETF 159502

Android app + Cloudflare Worker backend. Package: `com.bioetf.monitor`, min Android API 29.

## Important data limitations

- The repository intentionally starts with an empty `backend/src/holdings.json`. It does **not** fabricate a 151-stock portfolio.
- Import a verified 151-row CSV before deployment. Required columns: `symbol,name,weight`. Weight can be decimal (0.012) or percent (1.2).
- The import script rejects duplicate symbols, row counts other than 151, and weight totals outside 98%-102%.
- Weight provenance must be documented separately. Index/XBI proxy weights are estimates, not 159502's verified actual daily holdings.
- Yahoo Finance quote endpoint is unofficial, may be delayed, rate-limited, blocked, or changed. It is best-effort personal research data, not an official real-time feed. No trading decisions should rely on it.

## 1. Prepare the holdings

Create a verified `holdings.csv` with exactly 151 unique US tickers and weights. Then run:

```bash
python scripts/import_holdings.py holdings.csv
```

This creates `backend/src/holdings.json`. Do not fill it with guessed tickers or equal weights just to pass validation.

## 2. Deploy backend

1. Create a Cloudflare account and install Node.js.
2. In `backend/`, run `npm install`.
3. Create a KV namespace: `npx wrangler kv namespace create SNAPSHOTS`.
4. Copy the returned namespace ID into `backend/wrangler.toml`.
5. Deploy: `npx wrangler deploy`.
6. In Cloudflare dashboard, confirm the `* * * * *` Cron Trigger is enabled.
7. Test `https://YOUR-WORKER.workers.dev/api/health` and `/api/latest`.

Cloudflare Workers Free currently documents a 1-minute cron schedule, 100,000 requests/day, 50 subrequests/request and 10ms CPU per invocation. The worker makes one batched quote request plus cache operations. Provider-side limits and Yahoo access are separate risks.

## 3. Configure Android API address

Build locally with:

```bash
gradle assembleDebug -PAPI_BASE_URL=https://YOUR-WORKER.workers.dev
```

Or edit the default in `app/build.gradle`. The app polls `/api/latest` every 60 seconds while open.

## 4. Build APK on GitHub

1. Create a GitHub repository and upload all files in this folder.
2. Open Actions and run **Build Android APK** (or push to `main`).
3. Download the `BioETF159502-debug-apk` artifact from the completed workflow.

To bake your backend URL into the APK, change the default `API_BASE_URL` in `app/build.gradle` before uploading.

## Calculation

For each stock: `return_i = current_price / previous_close - 1`.
Portfolio USD return: `sum(weight_i * return_i) / sum(valid_weights)`.
RMB return: `(1 + portfolio_USD_return) * (current_USDCNY / previous_USDCNY) - 1`.

The app only publishes a full portfolio return when valid quote coverage is at least 99% and FX is available. Missing quotes are never treated as zero. This is a reference estimate, not the ETF's official NAV; fees, cash, liabilities, corporate actions, fund tracking differences and actual fund holdings may differ.

## Current status

The Android client and server source are provided. The 151-stock verified weight table is a required data input and is not embedded because it has not yet been validated. Until that file is supplied, backend status will be `holdings_not_verified` and the app will show `--` rather than a fabricated result.
