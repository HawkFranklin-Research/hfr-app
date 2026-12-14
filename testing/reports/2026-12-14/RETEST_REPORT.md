# Focused Android retest — 2026-12-14

Pixel 7, Android 17; direct wireless ADB and Mobile MCP serial `192.168.29.232:38539`. Installed package version 1.1.0 / versionCode 2 using the verified APK.

- APK SHA-256: `166ac07423d8b7b1f15be881fd2df5f67e890e298536a67ef73ca649779559b9`
- AAB SHA-256: `18035e7aacc9148bfec9b42c0352d0ae1e058f1db578e7e83caefd53fed8ee53` (hash checked; not installed).
- Orientation changes were requested via Android settings, not physical rotation. Sandbox submissions only; production isolation was not independently network-audited.

| Test | Status | Observation |
|---|---|---|
| R1 | PASS | Case 1 and unsent 60% survived landscape, portrait and background/resume. [Landscape checkpoint](R1_landscape_study.png). |
| R2 | PASS | 110% disabled submission; both image selectors were tapped; 100% submitted and advanced to Case 2. [Image 2](R2_img2.png). |
| R3 | PASS | Submitted one dermatology and three survey cases; Home displayed 4 before and after landscape/portrait rotation. |
| R4 | FAIL | Exit via Settings returned to Guest Home, but re-entering sandbox showed 4 cases instead of 0. [Failure screenshot](R4_fail_sandbox_not_cleared.png). The revision counter was 0 before exit, so its clearing was not independently tested. |
| R5 | PASS | Original auto-rotate value 1 and user rotation 0 restored; no target app fatal exception, ANR or permission denial found in available filtered logs. UI automation processes did report exceptions, detailed below. |

## R4 failure: prior sandbox responses remain after exit

1. Submit one dermatology case and three survey cases; verify 4 cases on Sandbox Home.
2. Open drawer → Settings → Exit sandbox; Guest Home with SD-198 appears.
3. Sign into the sandbox again.
4. Expected: 0 cases submitted. Observed: 4 cases submitted and 0 revisions. [Screenshot](R4_fail_sandbox_not_cleared.png). No corresponding app exception was observed in the available filtered logcat. This is a UI-level result; the internal clearing implementation was not inspected.

## Tooling and limitations

Wireless ADB intermittently stalled; reconnecting restored the direct transport. A temporary hierarchy failure occurred during R2 but the test resumed and completed. Filtered logcat contained three `FATAL EXCEPTION: main` entries in UI automation processes with `IllegalStateException: UiAutomationService ... already registered!`; these were tooling exceptions, not identified as HawkFranklin app crashes. Logs may have rolled over. Prior T1, T2, T4, T6 and T7 were carried forward rather than rerun fully.

Final device state: Guest Home; original automatic rotation enabled and user rotation restored to 0; VPN and network settings untouched. No app source was changed.
