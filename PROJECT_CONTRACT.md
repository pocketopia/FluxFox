# FluxFox — Project Contract & Release Gate

## 1. Architecture Truth
- **Primary Web & API Engine:** Next.js 16 App Router (`npm run build:next` / `npm run start:next` on `http://localhost:3002`), deployed to `https://fluxfox-web.vercel.app`.
- **Native iOS Wrapper:** Expo / React Native in `mobile/App.tsx` (`com.fluxfox.app`), embedding `https://fluxfox-web.vercel.app` via `react-native-webview` (`User-Agent: ... FluxFoxMobileApp`) with native StoreKit (`react-native-iap`) bridge messages (`PURCHASE` -> `PURCHASE_RESULT`).
- **Modularity Rule:** Keep all new or edited UI/feature files under `src/components/` or `src/features/` strictly **< 300 lines**.

## 2. Protected User Roles & Auth Rules
- **Apple App Review Tester (Unpaid Demo State):** `aiinfinitebusiness@gmail.com` / `@Deadman88` (or env `REVIEWER_EMAIL` / `REVIEWER_PASSWORD`). Must require valid password on Sign In, reach `/dashboard` even if Supabase is paused, play the free Test Demo audio, review/grant Step-1 AI Data Consent, and see the StoreKit / Billing paywall gate on live actions.
- **Self-Serve New Operator:** Can create an account via `#tab-signup`, test demo voice + prompt generation, and permanently delete their account via `/account/delete` (blocking subsequent `#tab-signin` attempts for that deleted email).
- **Guideline 4.8 Invariant:** Never render unimplemented/simulated social OAuth buttons ("Continue with Apple" / "Continue with Google") on `/login`. Keep authentication strictly real first-party Email & Password.

## 3. Apple App Store Compliance Invariants
- **Guideline 2.1(a)/(b) & 3.1.1:** Inside `FluxFoxMobileApp` WebView, `SubscribeButton` must post `{ type: "PURCHASE", plan }` to `window.ReactNativeWebView` and never redirect to external Stripe Checkout.
- **Guideline 3.1.2(c):** `SubscriptionOffer` must conspicuously display recurring billed prices (`$99.00 / month` and `$1,000.00 / year`), subscription durations (`1 Month`, `1 Year`), 7-day free trial terms, `/privacy`, `/terms`, and Apple Standard EULA.
- **Guideline 5.1.1(i) & 5.1.2(i):** `AiDataConsentModal` must obtain explicit permission naming Vapi, OpenAI, Google Gemini, Twilio, and Google Calendar before prompt generation or assistant deployment.
- **Guideline 5.1.1(v):** Full in-app account deletion at `/account/delete` reachable from the dashboard header and side nav.

## 4. Pre-Deploy Verification Gate
Run `npm run ship:verify` before any `npx vercel --prod` or Xcode/EAS submission. All TypeScript, Next.js production build, mock-token scan, Desktop Chrome, and iPhone WebKit tests must pass.
