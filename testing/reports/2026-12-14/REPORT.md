# HawkFranklin Android device test — 2026-12-14, updated build

## Build and device

- Pixel 7 (panther), Android 17, wireless ADB serial `192.168.29.232:42149`; Mobile MCP used for UI and screenshots, ADB for installation, lifecycle, rotation and logs.
- Debug APK installed successfully with `install -r`; installed version 1.1.0, versionCode 2, target SDK 35. APK SHA-256: `8bb9e16cff6e129b4c5d88a95123b914bacf92f228d47e324ad51735a0286643`.
- Release AAB SHA-256: `ab52346602ffc3d342dea7f8365a896bc1494b0d7e5406b5e4a216a10d17bc28`. Hash verified; AAB not installed or tested.
- Logs cleared before launch. Network settings and VPN untouched. Rotation settings restored to their original values after the rotation test.

## Results

| Test | Status | Observation |
|---|---|---|
| T1 | PASS | Guest home displayed SD-198 with 422 cases; consent offered Close and Agree; agree led to login. [Home](T1_home.png). |
| T2 | PASS | After choosing the live study as guest, sandbox login went directly to sandbox Home with isolated-mode banner and both sandbox tiles. Previous live-title leak did not recur. [Sandbox Home](T2_sandbox_home.png). Network-level isolation was not independently measured. |
| T3 | PASS | Img 2 displayed a clinical image and both selectors were tapped. 80% and 110% disabled Submit; 100% enabled it and advanced to Case 2. [Image 2](T3_image2.png), [100%](T3_valid.png). Zoom gestures and visual comparison of Img 1 were not separately verified. |
| T4 | PASS | Case picker showed Done/Pending; revisited Case 1, saved 95%; revision notice reported #1 and picker showed Revised (1). [Revision](T4_revision.png). |
| T5 | BLOCKED | Numeric 24, text and multiple choice submitted; survey reached 3 of 3 and initial Home metrics were 1 case/1 revision. The final combined Home count of 4 was not checked before the rotation test reset the sandbox; [current screen](T5_blocked_metric_after_rotation.png). Case order was numeric, text, multiple choice. |
| T6 | PASS | After signing back into sandbox, drawer showed account and Sandbox Approved; settings showed local mode and Firebase project; Exit sandbox returned to guest home and live project. |
| T7 | PASS | Blank login and short registration password showed expected validation; Reset hid password and offered reset email. Live authentication was not attempted; Firebase startup error was not observed. |
| T8 | NOT RUN | No signed-in unapproved live clinician fixture. |
| T9 | NOT RUN | No signed-in approved live clinician fixture. No production study submissions made. |
| T10 | FAIL | Home and sandbox study background/resume retained screens, but rotating the device while in the sandbox study returned to Guest Home and lost the active sandbox session and its metrics. [Failure screenshot](T10_fail_rotation_guest.png). |
| T11 | PASS | Filtered available logs showed no target app fatal exception, ANR, Firebase initialization error or Firestore PERMISSION_DENIED during exercised flows. This does not cover live-account flows. |

## Defect: rotation loses sandbox session and active study

1. Sign into reviewer sandbox, open Employee Health Q&A and submit its sample cases. Background and resume the study: the same screen remains visible.
2. Change system orientation to landscape while the study is open.
3. **Observed:** app returns to Guest Home; after signing back into the sandbox, the counters were 0 cases and 0 revisions, rather than the prior session's 4 submitted cases and 1 revision. The counter of 4 itself was inferred from completed cases and not observed on Home before rotation.
4. **Expected:** the sandbox session, active study screen and existing results survive the orientation change.
5. Evidence: [landscape Guest Home](T10_fail_rotation_guest.png); no matching application exception or ANR in filtered logcat. Actual Android rotation setting was restored afterward.

## Limitations and final state

The mDNS and direct ADB transports were visible; the direct LAN serial was used throughout. One initial install/UI request was slow but completed. The account used for writes was the local sandbox; the UI states responses stay local, but network traffic was not audited. No production clinician account was used.

Pixel left in HawkFranklin Guest Home, no live account signed in; orientation settings restored. The previous same-day report was preserved as `REPORT_previous.md`.

## Rotation follow-up

The phone was manually rotated to landscape by the owner before this follow-up; at inspection the app was already on Guest Home, so that observation alone cannot establish whether an active sandbox study survives physical rotation. To check the opposite orientation transition, I signed into the sandbox in landscape, opened Derma AI Case 1, and used Android's rotation setting to request portrait. The app returned to Guest Home again. Evidence: [portrait Guest Home after retest](T10_retest_portrait_guest.png). T10 remains FAIL for the programmatically requested orientation change in both directions; the physical rotation of an active study has not been independently observed. Automatic rotation was restored to its original enabled setting. No new study responses were submitted.
