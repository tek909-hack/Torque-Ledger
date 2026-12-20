# TorqueLedger backend hosting (free to launch)

The APK has no server inside it. Receipt OCR, history import, fluid-spec
verify, and the NHTSA safety panel call `/api/*` on the Express server in
`server.ts`, which holds `GEMINI_API_KEY`. This patch makes those calls work
from the APK:

- `src/lib/api.ts` — `apiUrl()` prefixes `VITE_API_BASE_URL` (build-time).
  Unset = relative paths, web build unchanged.
- `server.ts` — CORS for Capacitor origins only (`https://localhost`,
  `capacitor://localhost`), plus `GET /api/health`.
- `render.yaml` — Render free web service blueprint (plan: free explicitly;
  without it Render defaults to a paid plan).
- `.github/workflows/android.yml` — passes repo variable
  `VITE_API_BASE_URL` into the web build.

Verified locally 2026-12-20: `npm run build` passes with the env var baked
in; server boots in production mode, `/api/health` returns ok, CORS
preflight from `https://localhost` returns 204 with allow headers, unknown
origins get no CORS headers.

## Deploy (Tom's accounts, ~10 min)
1. Push this patch (commands from Pip).
2. render.com -> sign up with GitHub -> New -> Blueprint -> pick
   tek909-hack/Torque-Ledger. It reads `render.yaml`.
3. When prompted, paste `GEMINI_API_KEY` (the AI Studio key). It goes into
   Render's env store, never git.
4. Deploy. Note the URL, e.g. `https://torqueledger-api.onrender.com`.
   Check `https://<url>/api/health` -> `{"ok":true,"geminiConfigured":true}`.
5. GitHub repo -> Settings -> Secrets and variables -> Actions ->
   Variables -> New: `VITE_API_BASE_URL` = that URL (no trailing slash).
6. Actions -> Android APK -> Run workflow. New APK now calls the backend.

## Free-tier catch
Render free spins down after 15 min idle; first call after that takes
~1 minute to wake. Fine for testing/closed test, not for paying users.
750 free instance-hours/month per workspace.

## Security TODO before public launch
`/api/*` endpoints are unauthenticated: anyone who learns the URL can burn
Gemini quota. Before production: verify Firebase ID tokens server-side
(firebase-admin `verifyIdToken`, project gen-lang-client-0804005661) and
send `Authorization: Bearer <idToken>` from the client. CORS already
allows the Authorization header. Also rate-limit per uid.
