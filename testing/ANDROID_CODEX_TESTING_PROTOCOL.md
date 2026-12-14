# HawkFranklin Android App — Codex (GPT 6.1 Terra) Device Testing Protocol

This protocol is designed for an autonomous QA agent (**GPT 6.1 Terra on Codex**) testing the updated **HawkFranklin Android app** (`com.hawkfranklin.hawkfranklin`, `v1.1.0`, `versionCode=2`) on a physical Android device via **Wireless ADB** and **Mobile MCP**.

---

## 1. Mandatory Execution Rules (Read First)

1. **Do NOT stop to report after each test.** Execute the entire runnable test suite from start to finish and produce **one single consolidated report at the end**.
2. **Never stop on a failure — AND always take a screenshot when something fails.** If any test fails, behaves unexpectedly, or is blocked on a visible screen, **immediately capture and save a screenshot** (`T<n>_fail_<short_slug>.png`) into the evidence folder (using `mobile_save_screenshot` or `$ADB -s "$SERIAL" exec-out screencap -p > <path>.png`), log the exact error/evidence path, and **immediately continue to the next test**. This makes visual diagnosis fast and unambiguous.
3. **Do NOT edit or fix any code.** You are strictly a QA tester. Do not modify Kotlin/Gradle/Manifest/Firebase/Web files, do not deploy rules, and do not commit code changes.
4. **Preserve device networking & VPN.** Keep the phone's VPN (ProtonVPN) **ON** throughout. Never toggle Wi-Fi, Airplane Mode, SIM, roaming, or cellular settings via ADB.
5. **Sanitize all outputs.** Never echo passwords, Firebase API keys, OAuth tokens, or wireless ADB pairing codes in shell command history, workspace notes, or the final report.
6. **Protect live production research data.** Use the built-in **Play Reviewer Sandbox** account for destructive/submission tests. Only submit live Firestore records if explicitly using a disposable test clinician account; never pollute real clinician study cohorts.

---

## 2. Target Build & Environment

- **Package Name:** `com.hawkfranklin.hawkfranklin`
- **Version:** `1.1.0` (`versionCode = 2`)
- **Firebase Project:** `hfr-app-6c756` (Storage: `hfr-app-6c756.firebasestorage.app`)
- **Debug APK Path:** `/home/prime/Documents/github/web-apps/HFR/hfr-app-andriod/android/app/build/outputs/apk/debug/app-debug.apk`
  - SHA-256: `8bb9e16cff6e129b4c5d88a95123b914bacf92f228d47e324ad51735a0286643`
- **Release AAB Path:** `/home/prime/Documents/github/web-apps/HFR/hfr-app-andriod/android/app/build/outputs/bundle/release/app-release.aab`
  - SHA-256: `ab52346602ffc3d342dea7f8365a896bc1494b0d7e5406b5e4a216a10d17bc28`
- **Dedicated Play Reviewer Sandbox Credentials (Local-Only, Zero Production Writes):**
  - Email: `playreview@hawkfranklin.in`
  - Password: `HawkReview2026!`
- **Test Phone:** Google Pixel 7 (`panther`), Wireless ADB over local Wi-Fi (`192.168.29.0/24`).
- **Evidence Output Folder:** Save screenshots and the final report under:
  `/home/prime/Documents/github/web-apps/HFR/hfr-app-andriod/testing/reports/<YYYY-MM-DD>/`

---

## 3. Wireless ADB & Mobile MCP Connection Instructions

> **Crucial VPN / `10.2.0.2` Gotcha:** Because the Pixel 7 runs ProtonVPN, Android's Wireless Debugging screen may display `10.2.0.2:<PORT>`. **`10.2.0.2` is unreachable from this workstation.** Always use the phone's real Wi-Fi LAN IP (`192.168.29.xxx`, typically `192.168.29.232`) combined with the active 5-digit Wireless Debugging port. ProtonVPN must have **Settings → Allow LAN connections = ON**.

### Direct Pixel 7 Connection Tip (Fast Path)
If your environment's `PATH` picks up `/usr/bin/adb` instead of `/home/prime/.local/bin/adb`, device discovery can fail. **Always invoke `/home/prime/.local/bin/adb` explicitly.**

Observed online Pixel 7 transports on this workstation:
- **ADB (`adb devices -l`):**
  - mDNS serial: `adb-2C161FDH200GHC-u2Aup9._adb-tls-connect._tcp` (`product:panther`, `model:Pixel_7`)
  - Direct LAN serial: `192.168.29.232:<CURRENT_PORT>` (e.g. `192.168.29.232:42149` — port changes if Wireless Debugging is toggled)
- **mDNS (`adb mdns services`):** `adb-2C161FDH200GHC-u2Aup9 _adb-tls-connect._tcp 192.168.29.232:<PORT>`
- **Mobile MCP (`mobile_list_available_devices`):**
  - ID: `adb-2C161FDH200GHC-u2Aup9._adb-tls-connect._tcp` (or `192.168.29.232:<PORT>` if direct-connected)
  - Name: `Vatsal Pixel 7`, Android 17, State: `online`
- **Important stability tips:**
  - If the mDNS serial shows `device` but shell calls stall, run `/home/prime/.local/bin/adb connect 192.168.29.232:<PORT>` and use the direct `192.168.29.232:<PORT>` serial consistently for both ADB and Mobile MCP.
  - Never run concurrent `uiautomator` / Mobile MCP hierarchy calls at the same time (causes `UiAutomationService already registered!`). Wait for each call to finish before issuing the next.

### Step A — Discover & Connect via ADB
Use the official platform-tools binary at `/home/prime/.local/bin/adb` (or `adb` if on `PATH`):

```bash
ADB=/home/prime/.local/bin/adb
[ -x "$ADB" ] || ADB=adb

$ADB version
$ADB devices -l
$ADB mdns services
```

1. If the Pixel 7 already appears as `device` (e.g. `192.168.29.232:<PORT>`), reuse that exact serial.
2. If offline or missing, look for the `_adb-tls-connect._tcp` LAN address and port from `adb mdns services` (or read the port on the phone under **Settings → Developer options → Wireless debugging**) and connect:
   ```bash
   SERIAL="192.168.29.232:<CONNECT_PORT>"
   $ADB connect "$SERIAL"
   $ADB devices -l
   ```
3. If the device reports `unauthorized`, ask the owner once to open **Wireless debugging → Pair device with pairing code** and run `$ADB pair 192.168.29.232:<PAIRING_PORT>` (entering the 6-digit code interactively — never pass it as a CLI flag). Then connect using the main **connect port**.

### Step B — Verify Device & Install APK
```bash
SERIAL="<ACTIVE_SERIAL>"
$ADB -s "$SERIAL" get-state
$ADB -s "$SERIAL" shell getprop ro.product.model
$ADB -s "$SERIAL" install -r /home/prime/Documents/github/web-apps/HFR/hfr-app-andriod/android/app/build/outputs/apk/debug/app-debug.apk
$ADB -s "$SERIAL" shell "dumpsys package com.hawkfranklin.hawkfranklin | grep -E 'versionCode|versionName'"
$ADB -s "$SERIAL" logcat -c
$ADB -s "$SERIAL" shell monkey -p com.hawkfranklin.hawkfranklin -c android.intent.category.LAUNCHER 1
```

### Step C — Connect Mobile MCP
1. Call `mobile_list_available_devices` and select the online Pixel 7 (`deviceId` matching your active ADB serial).
2. Before every UI tap/input, call `mobile_list_elements_on_screen` to inspect the live accessibility hierarchy and coordinates.
3. Capture screenshots at key checkpoints using `mobile_save_screenshot` (or `$ADB -s "$SERIAL" exec-out screencap -p > <path>.png`).
4. If Mobile MCP fails to list the device even though ADB works, retry once; if still unavailable, continue with ADB `uiautomator dump` / `input tap` / `screencap` and note the fallback in the final report.

---

## 4. Ordered Test Cases (Run All — Do Not Stop Between Tests)

### T1 — Cold Launch, Guest Home & Live Firebase Project Load
- **Steps:**
  1. Launch `com.hawkfranklin.hawkfranklin`.
  2. Observe the Home screen in Guest mode (no login yet).
  3. Wait up to 8 seconds for active studies to load from Firestore (`hfr-app-6c756`).
  4. Tap any study tile → verify the Consent Dialog opens with study description and `Agree and continue` / `Close`.
  5. Tap `Agree and continue` → verify it routes directly to the **Login to HawkFranklin** screen.
- **Expected:** No crash; live projects from `hfr-app-6c756` render on Home; consent dialog displays; unauthenticated user is routed to Auth.

### T2 — Play Reviewer Sandbox Login (Isolated Local Mode + Regression Check)
- **Steps:**
  1. Coming directly from T1 (after tapping a live study like `SD-198` as guest and agreeing to consent → Login screen), enter `playreview@hawkfranklin.in` and `HawkReview2026!`.
  2. Tap `Sign in`.
- **Expected:**
  - Signs in immediately without hitting production Firebase.
  - **Regression check:** Lands cleanly on **Sandbox Home** (must **NOT** auto-open sandbox cases under the live `SD-198` study title). If it does, take a screenshot immediately (`T2_fail_live_title_leak.png`) and mark `FAIL`.
  - Home header shows `Play Review Sandbox • Isolated local mode`.
  - Blue sandbox info banner is visible.
  - Exactly 2 sandbox study tiles appear: **Derma AI (Sandbox)** and **Employee Health Q&A (Sandbox)**.

### T3 — Sandbox Derma Probability Grid, Image Viewer & 90%–105% Validation
- **Steps:**
  1. Tap **Derma AI (Sandbox)** → tap `Agree and continue` in the Consent Dialog.
  2. Verify Case 1 loads with lesion image(s), `Pinch to zoom • Drag to pan` hint, and `Img 1` / `Img 2` switcher buttons. Tap `Img 2` then `Img 1`.
  3. Set one diagnosis to `80` (total = `80%`). Verify sticky bottom bar shows `Total: 80%`, `Required: 90%–105%`, and `Submit Case` button is **disabled**.
  4. Increase another diagnosis to `30` (total = `110%`). Verify `Total: 110%` and `Submit Case` button is **disabled**.
  5. Adjust scores so total is `100%` (e.g., `70%` + `30%`). Verify green `Valid (90%–105%)` indicator and `Submit Case` is **enabled**.
  6. Tap `Submit Case`.
- **Expected:** Validation strictly blocks `<90%` and `>105%`; submitting at `100%` succeeds and auto-advances to Case 2.

### T4 — Sandbox Case Picker & Append-Only Revision Tracking
- **Steps:**
  1. Tap the `Cases` button in the top bar.
  2. Verify Case 1 is marked `Done` and Case 2 is marked `Pending`.
  3. Tap Case 1 to revisit it.
  4. Verify the blue banner ("Previously submitted. Changing answers will record an append-only revision.") is shown and the bottom button reads `Save Revision`.
  5. Change the probability split (keeping total within `90%–105%`, e.g. `60%` + `35%` = `95%`) and tap `Save Revision`.
  6. Re-open `Cases` picker.
- **Expected:** Feedback banner shows `Revision #1 saved`; Case Picker shows `Revised (1)` for Case 1.

### T5 — Sandbox Employee Health Q&A Survey (MultipleChoice / Numeric / Text)
- **Steps:**
  1. Tap Back to return to Home. Verify metric cards show `Cases submitted: 1` and `Revisions logged: 1`.
  2. Tap **Employee Health Q&A (Sandbox)** → `Agree and continue`.
  3. Answer all 3 cases (MultipleChoice selection → `Submit Case`, Numeric value e.g. `24` → `Submit Case`, Text note e.g. `QA test handoff` → `Submit Case`).
  4. Return to Home and verify `Cases submitted` increased to `4`.
- **Expected:** All 3 non-probability question types accept input, validate non-blank, and save cleanly.

### T6 — Drawer, Settings & Exit Sandbox
- **Steps:**
  1. Tap the top-right Profile icon to open the Navigation Drawer.
  2. Verify badge shows `Sandbox Approved` and email shows `playreview@hawkfranklin.in`.
  3. Tap `Settings`. Verify `Mode: Play Review Sandbox (local)` and `Firebase project: hfr-app-6c756`.
  4. Tap `Exit sandbox`.
- **Expected:** Cleanly exits sandbox, returns to Guest Home, and reloads live Firebase projects from `hfr-app-6c756`.

### T7 — Live Firebase Auth Screen Checks (Mode Switching & Validation)
- **Steps:**
  1. Open Drawer → `Login`.
  2. Test blank submission on `Sign in` → verify inline validation error (`Enter both email and password to continue.`).
  3. Switch to `Register` tab → test short password (`123`) → verify inline error (`at least 6 characters`).
  4. Switch to `Reset` tab → verify password field hides and `Send reset email` button appears.
  5. *(Optional if a test Firebase Auth account is available on-device or provided)* Sign in with a real test account (`test@hawkfranklin.in` if active in `hfr-app-6c756`) and verify Auth state transitions cleanly. Do **not** print credentials in the report.
- **Expected:** All auth tabs and client-side validations work without crashes; live Firebase Auth responds cleanly (no `FirebaseApp not initialized` errors).

### T8 — Clinician Verification Gate & Onboarding Form (If Signed Into Unapproved Account)
- **Steps:**
  1. If signed into an unapproved live account, verify Home shows the amber verification banner and tapping a live study routes to **Clinician Verification**.
  2. Verify mandatory fields (`Full name *`, `Age *`, `Phone *`, `Qualification / Degree *`) and `Upload credential / ID (PDF or Image) *` button exist.
  3. Verify `Submit for approval` remains disabled until required fields + a file are selected.
  4. *(If no unapproved live account is signed in, mark `NOT RUN (no unapproved live fixture)` and continue.)*

### T9 — Live Study Read Verification (If Signed Into Approved Clinician Account)
- **Steps:**
  1. If signed into an approved live account, open an active live study (e.g., `sd198_25class` or `derma_ai`) → `Agree and continue`.
  2. Verify remote Firebase Storage case image renders via Coil (no broken blank box) and, for >12 classes, the `Search diagnoses` field appears and filters options.
  3. Verify 90%–105% total counter updates live. **Do NOT press `Submit Case` on a real production study unless using a dedicated disposable QA account.**
  4. *(If no approved live clinician account is signed in, mark `NOT RUN (no approved live fixture)` and continue.)*

### T10 — Lifecycle, Back Navigation & Screen Rotation Stability
- **Steps:**
  1. While on Home and inside a Sandbox study screen, background the app (`KEYCODE_HOME`) for 3 seconds and resume it (`monkey` / recents).
  2. Rotate the device (or toggle orientation if unlocked) and verify UI recomposes without crashing or losing the active screen.

### T11 — Crash, ANR & Logcat Audit
- **Steps:**
  1. Dump recent logs for the app:
     ```bash
     $ADB -s "$SERIAL" logcat -d | grep -iE "hawkfranklin|FATAL EXCEPTION|AndroidRuntime|Firebase|PERMISSION_DENIED" | tail -n 120
     ```
  2. Check for any uncaught exceptions, crashes, or unexpected Firestore `PERMISSION_DENIED` errors during normal flows.

---

## 5. Required Consolidated Final Report Format

Save the report to `/home/prime/Documents/github/web-apps/HFR/hfr-app-andriod/testing/reports/<YYYY-MM-DD>/REPORT.md` and return a concise summary at the end of your run containing:

1. **Build & Device Header:** APK SHA-256, `versionName`/`versionCode`, device model, Android version, ADB serial, and whether Mobile MCP or ADB fallback was used.
2. **Summary Table:** Every test `T1`–`T11` with status (`PASS` / `FAIL` / `BLOCKED` / `NOT RUN`) and 1-line observation.
3. **Failures & Defects (if any):** Exact repro steps, observed vs expected behavior, screenshot path, and relevant sanitized logcat lines.
4. **Final Device State:** Current screen and signed-in/guest status left on the Pixel 7.
