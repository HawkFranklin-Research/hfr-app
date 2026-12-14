# HawkFranklin Android — Focused Rotation & Remaining QA Retest Protocol (Codex / GPT 6.1 Terra)

This is a **focused follow-up run** after fixing the `T10` rotation/session-reset defect (`AndroidManifest.xml` `configChanges` + `rememberSaveable` + process-scoped sandbox store). Carry forward previously passed `T1`, `T2`, `T4`, `T6`, and `T7` unless a regression appears.

---

## 1. Mandatory Execution Rules

1. **Do NOT stop to report after each test.** Run `R1`–`R5` end-to-end and deliver **one consolidated report at the end**.
2. **Always take a screenshot on failure (and on key R1 rotation checkpoints).** If any check fails or behaves unexpectedly, immediately save a screenshot (`R<n>_fail_<slug>.png`) to `/home/prime/Documents/github/web-apps/HFR/hfr-app-andriod/testing/reports/<YYYY-MM-DD>/`, record the path, and **continue to the next test**.
3. **Do NOT edit or fix any code.** QA verification only.
4. **Keep ProtonVPN ON and never touch Wi-Fi / Airplane Mode / SIM settings.** Always restore the phone's original rotation/auto-rotate setting before finishing.
5. **Sanitize all outputs.** Never echo passwords, tokens, or pairing codes in logs or reports.

---

## 2. Target Build (Verify SHA-256 Before Testing)

- **Package:** `com.hawkfranklin.hawkfranklin` (`1.1.0`, `versionCode=2`)
- **Debug APK:** `/home/prime/Documents/github/web-apps/HFR/hfr-app-andriod/android/app/build/outputs/apk/debug/app-debug.apk`
  - SHA-256: `95b5810c91ec7b4c16d071c81aea44bc75d1eb8a7746d2271209f0bf7a3cf092`
- **Release AAB:** `/home/prime/Documents/github/web-apps/HFR/hfr-app-andriod/android/app/build/outputs/bundle/release/app-release.aab`
  - SHA-256: `08c96baaee11bcbffcb5ea039584c064e877783cb92e382c902ce817aa6ee2bc`
- **Play Reviewer Sandbox Login (Local-Only):** `playreview@hawkfranklin.in` / `HawkReview2026!`

---

## 3. Direct Pixel 7 Connection Tip (Fast Path)

- **Always use `/home/prime/.local/bin/adb` explicitly** (do NOT let `PATH` pick up `/usr/bin/adb`).
- Observed Pixel 7 (`panther`, Android 17):
  - mDNS serial: `adb-2C161FDH200GHC-u2Aup9._adb-tls-connect._tcp`
  - Direct LAN serial: `192.168.29.232:<CURRENT_PORT>` (check `/home/prime/.local/bin/adb mdns services` for the live port; ProtonVPN must have "Allow LAN connections" ON; never connect to `10.2.0.2`).
- If the mDNS serial stalls on shell commands, run `/home/prime/.local/bin/adb connect 192.168.29.232:<PORT>` and use the direct `192.168.29.232:<PORT>` serial for both ADB and Mobile MCP (`mobile_list_available_devices`).
- **Avoid concurrent `uiautomator` / Mobile MCP hierarchy calls** (causes `UiAutomationService already registered!`). Wait for each call to finish before issuing the next.

```bash
ADB=/home/prime/.local/bin/adb
SERIAL="<ACTIVE_SERIAL>"
$ADB -s "$SERIAL" install -r /home/prime/Documents/github/web-apps/HFR/hfr-app-andriod/android/app/build/outputs/apk/debug/app-debug.apk
$ADB -s "$SERIAL" logcat -c
$ADB -s "$SERIAL" shell monkey -p com.hawkfranklin.hawkfranklin -c android.intent.category.LAUNCHER 1
```

---

## 4. Focused Retest Cases (Run All in Order)

### R1 — Rotation & Background/Resume Persistence Inside Active Study (`T10` Fix Verification)
1. Sign into Play Reviewer Sandbox (`playreview@hawkfranklin.in` / `HawkReview2026!`) and open **Derma AI (Sandbox)** → `Agree and continue`.
2. On Case 1, set one diagnosis (e.g. Eczema) to `60%` (do **not** submit yet).
3. Rotate the device to **landscape** (and wait 2 seconds).
   - **Expected:** App stays on **Derma AI (Sandbox)** Case 1 with `Total: 60%` still preserved (must **NOT** reset to Guest Home). Save screenshot `R1_landscape_study.png`.
4. Rotate back to **portrait**.
   - **Expected:** App still shows **Derma AI (Sandbox)** Case 1 with `Total: 60%` preserved.
5. Background the app (`KEYCODE_HOME`), wait 3 seconds, and resume `com.hawkfranklin.hawkfranklin`.
   - **Expected:** App resumes on **Derma AI (Sandbox)** Case 1 with `Total: 60%` preserved.

### R2 — Probability Grid Upper Bound (`110%`) & Image Switcher (`T3` Completion)
1. Still on **Derma AI (Sandbox)** Case 1 (with `60%` set), set a second diagnosis to `50%` so total = `110%`.
   - **Expected:** Sticky bar shows `Total: 110%`, `Required: 90%–105%`, and `Submit Case` is **disabled**.
2. Tap `Img 2` and then `Img 1` on the clinical image viewer.
   - **Expected:** Image switches cleanly without crash. (Optional: save `R2_img2.png` to confirm visual change.)
3. Adjust total to `100%` (e.g. `60%` + `40%`) and tap `Submit Case`.
   - **Expected:** Submission succeeds and advances to Case 2.

### R3 — Survey Completion & Post-Rotation Home Metrics (`T5` Completion)
1. Return to Sandbox Home (verify `Cases submitted: 1`).
2. Open **Employee Health Q&A (Sandbox)** → `Agree and continue` → submit all 3 cases (MultipleChoice, Numeric, Text).
3. Return to Sandbox Home and verify **`Cases submitted: 4`**.
4. Rotate to **landscape** and back to **portrait** on Sandbox Home.
   - **Expected:** Stays signed into Sandbox Home and still displays **`Cases submitted: 4`**.

### R4 — Clean Sandbox Reset on Exit
1. Open Drawer → `Settings` → tap `Exit sandbox`.
   - **Expected:** Returns cleanly to Guest Home with live studies visible (`SD-198`).
2. Sign back into Sandbox (`playreview@hawkfranklin.in` / `HawkReview2026!`) and check Sandbox Home metrics.
   - **Expected:** `Cases submitted: 0` and `Revisions logged: 0` (confirming `clearSandboxSession()` cleared prior sandbox data).
3. Exit sandbox again so the device finishes on Guest Home.

### R5 — Logcat Audit & Restore Rotation
1. Restore the Pixel 7's original auto-rotation setting (`accelerometer_rotation`).
2. Run:
   ```bash
   $ADB -s "$SERIAL" logcat -d | grep -iE "hawkfranklin|FATAL EXCEPTION|AndroidRuntime|Firebase|PERMISSION_DENIED" | tail -n 120
   ```
   - **Expected:** Zero crashes, ANRs, or unexpected `PERMISSION_DENIED` errors.

---

## 5. Consolidated Final Report
Save to `/home/prime/Documents/github/web-apps/HFR/hfr-app-andriod/testing/reports/<YYYY-MM-DD>/RETEST_REPORT.md` with:
- Verified APK & AAB SHA-256 hashes, device model, ADB serial used.
- Summary table for `R1`–`R5` (`PASS` / `FAIL` / `BLOCKED` / `NOT RUN`).
- Screenshot links for any failure and for `R1_landscape_study.png`.
- Final device state (Guest Home, original rotation restored, VPN untouched).
