# R4 Settings exit retest — 2026-12-14

**PASS.** Pixel 7 over wireless ADB `192.168.29.232:46501`, package version 1.1.0 / code 2. Installed APK SHA-256 `95b5810c91ec7b4c16d071c81aea44bc75d1eb8a7746d2271209f0bf7a3cf092`. Release AAB SHA-256 `08c96baaee11bcbffcb5ea039584c064e877783cb92e382c902ce817aa6ee2bc` matched; signing and upload were not verified.

1. Signed in to the local reviewer sandbox and submitted a dermatology case at 100%.
2. Revisited the case and saved a 96% revision. Sandbox Home displayed **1 case and 1 revision** ([before](R4_fix_before.png)).
3. Exited through **Settings → Exit sandbox**, signed in again, and verified **0 cases and 0 revisions** ([after](R4_fix_after.png)).
4. Exited sandbox; the phone was left on Guest Home. Original rotation settings restored (auto-rotation 0, user rotation 0); VPN and network settings untouched. No live study response submitted.

This focused test exercises the Settings exit path. It does not repeat the complete device suite, independently audit network isolation, verify release signing, or establish Play Console submission readiness.
