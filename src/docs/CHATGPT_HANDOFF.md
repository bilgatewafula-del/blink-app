# B-Link handoff (branch android-app), 22 Dec 2026

## Done in this pass (src/pages/flash/FlashStudio.js only)
- New: 720p/1080p export, 24/30 FPS, reverse video (Cloudinary transforms).
- Fixed: double tap on Post could publish twice.
- Studio accent is now blue.

## Already present before this pass (code seen, not device-tested)
Chunked upload with progress, cancel and retry; 3-step studio; drafts; lazy feed video loading.

## Checks
- Production build (CI=false): passed, with warnings. Lint of FlashStudio.js: clean.
- Tests: 132 passed; App.test.js suite fails to load (react-router resolution in Jest).
- CI=true build fails on unused-variable and hook warnings (Notifications, EditProfile, SettingsPage and others).
- npm ci fails: package-lock.json out of sync (yaml@2.9.1 missing).
- Not tested: real upload/publish with new options, Android WebView, push, payments.

## Database changes
None.

## Still to do (from the upgrade spec)
- Tools: keyframes, green screen, stickers/GIFs, noise reduction, ducking, separate audio tracks, auto subtitles, picture-in-picture, blur/masking, temperature/tint/highlights/shadows/HSL, freeze frame.
- Light theme for Creator Studio, recent media picker, undo/redo, feed UI changes.
- Bug audit: audio sync, caption timing, poll placement and live votes, drafts, memory use, camera permissions.
- Merge main into android-app (main has newer Home, Back-button and menu fixes, if pushed).

## For ChatGPT
1. Pull android-app, fix the lock file, test publishing with 1080p, FPS and reverse (check Cloudinary transformation limits and cost).
2. Build the signed APK with the existing package id and keystore. Report APK path and size. Not built yet.
3. Do not change auth, payments, push or RLS.
