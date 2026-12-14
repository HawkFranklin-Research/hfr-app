# HawkFranklin Android device QA — 2026-12-14

- Device: Pixel 7, Android 17; ADB serial used: 192.168.29.232:42149 (also discovered as adb-2C161FDH200GHC-u2Aup9._adb-tls-connect._tcp).
- Mobile MCP used; ADB used for installation, screenshot, keyboard dismissal and log inspection. The mDNS serial initially stalled; direct LAN connection worked. Mobile MCP UI inspection initially failed but worked on direct serial.
- Installed debug version 1.1.0, versionCode 2, target SDK 35. APK SHA-256: `3a59ef4a9b7a171071764e15e8ba91cef0bd77e4b4dab986d004792735df548e`.
- AAB SHA-256: `8e53f52fcabecea25f20458bf94dc13de7ee8da0705cfd8bab78264c36fea399`. AAB was not installed or tested.
- No production study submissions made. Sandbox isolation was observed in UI; network-level verification was not performed.

| Test | Status | Observation |
|---|---|---|
| T1 | PASS | Guest Home displayed SD-198 (422 cases); consent showed, agree opened login. Screenshot: launch.png. |
| T2 | PASS | Sandbox login succeeded; banner, isolated mode and both sandbox studies appeared after returning home. Pending guest project routing issue below. |
| T3 | NOT RUN | Partial: 0% and 80% disabled; 100% enabled and submission advanced. Image switch tapped; 110%, return switch, and visual image comparison not verified. |
| T4 | PASS | Picker showed Done/Pending; revisiting showed revision notice; changed to 96%, saved, picker showed Revised (1). Feedback banner not captured. |
| T5 | PASS | Numeric, text and multiple choice submitted in shuffled order; Home showed 4 cases and 1 revision. Nonblank disabled states observed. |
| T6 | PASS | Drawer displayed sandbox badge and account; settings showed local mode and project; exit returned to guest and SD-198. |
| T7 | PASS | Blank sign-in and short registration password showed expected errors; Reset hid password and showed reset button. No live account authentication attempted. |
| T8 | NOT RUN | No unapproved live fixture. |
| T9 | NOT RUN | No approved live fixture. |
| T10 | NOT RUN | Home background/resume returned to app; sandbox background/resume and physical rotation not tested. |
| T11 | NOT RUN | Partial logcat audit: no target app process crash, ANR or PERMISSION_DENIED found in filtered available logs; suite incomplete and logs can roll over. |

## Defect: pending live project carried into sandbox

1. As guest, tap SD-198 Clinical Validation, accept consent, and sign into the local reviewer sandbox.
2. Observed: the app opened sample sandbox Case 1 of 2, but its title remained **SD-198 Clinical Validation**, the live project selected before login. The screen said Sandbox. Returning Home and selecting Derma AI (Sandbox) opened the same sample case under the correct sandbox title.
3. Expected: sandbox login should show the sandbox home or route to a clearly identified sandbox study, rather than associate sandbox cases with the live study's title.
4. Evidence: observed accessibility hierarchy; screenshot of this particular state was not captured. No app crash associated with this finding was identified.

## Tooling issues

Initially the mDNS ADB serial reported `device` but shell calls stalled; direct LAN serial worked. Concurrent UI automation attempts caused `java.lang.IllegalStateException: UiAutomationService ... already registered!` in uiautomator processes, not the HawkFranklin app. One Mobile MCP hierarchy request timed out; subsequent requests worked. Raw logcat was not saved because it may include sensitive device information.

## Final device state

Guest Home, SD-198 tile visible, HawkFranklin foreground. No live account signed in. VPN and device network settings were not changed. Test installation replaced the installed app using `install -r`; sandbox test data was created locally.
