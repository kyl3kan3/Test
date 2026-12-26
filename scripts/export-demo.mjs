/**
 * Builds the public interactive demo into public/demo/.
 *
 * The demo is the real mobile app exported for web with EXPO_PUBLIC_DEMO=1:
 * the entire backend (auth, breakdowns, streaks, coach) runs in-memory in the
 * browser — no accounts, no API keys, no server. Vercel serves the result
 * statically at /demo on the API deployment.
 *
 * Run from the repo root: node scripts/export-demo.mjs
 */
import { execSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { publishDemo } from "./publish-demo.mjs";

const APP_JSON = "apps/mobile/app.json";
const original = readFileSync(APP_JSON, "utf8");
const config = JSON.parse(original);

// Asset URLs must resolve under /demo/, not the domain root.
config.expo.experiments = { ...config.expo.experiments, baseUrl: "/demo" };
writeFileSync(APP_JSON, JSON.stringify(config, null, 2) + "\n");

try {
  // -c clears Metro's cache: EXPO_PUBLIC_* values are inlined at transform
  // time and the cache does not key on them, so stale flags leak otherwise.
  execSync("npx expo export -p web --output-dir dist-demo -c", {
    cwd: "apps/mobile",
    stdio: "inherit",
    env: {
      ...process.env,
      EXPO_PUBLIC_DEMO: "1",
      EXPO_PUBLIC_E2E: "1", // stubbed purchases (RevenueCat has no web SDK)
      EXPO_PUBLIC_API_URL: "https://demo.invalid", // never contacted in demo mode
    },
  });
} finally {
  writeFileSync(APP_JSON, original);
}

publishDemo("apps/mobile/dist-demo", "public/demo");
console.log("Demo exported to public/demo");
