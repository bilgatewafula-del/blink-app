# Android update system

APK download hand-off, not Google Play updates. Android asks the user to approve installation.

## Behaviour
- Source of truth: published `apphub_apps` row with slug `b-link`. No database change needed.
- Checks on launch, resume and reconnect, at most every 6 hours (5 minute pause after a failure).
- Manual check: Settings > About B-Link > Check for updates.
- "Maybe later" silences that version's prompt for 24 hours.
- Required only when installed code < `min_supported_version_code`, confirmed online.
- Android Back now goes back a screen, and minimises the app on the first screen.

## Changed files
| File | Purpose |
|---|---|
| src/lib/updateLogic.js | Validation, version comparison, throttle, snooze |
| src/lib/updateChecker.js | Supabase query, native version, state, App Hub link |
| src/components/UpdateGate.js | Prompt, required screen, notice, resume and Back handling |
| src/components/UpdateCard.js | About page update section |
| src/App.js | Mounts UpdateGate |
| src/pages/about/AboutPage.js | Native version, update card, "Refresh app content" |
| src/pages/settings/SettingsPage.js | "Update" badge on About row |
| app-hub/src/App.jsx | New release, release info editing, release notes display |
| app-hub/src/releaseRules.js | Release validation |
| app-hub/src/style.css | Styles for the above |
| tools/release-android.ps1 | Version, build, sign, verify |
| *.test.js | Tests |
| package.json, lock file, Capacitor gradle files | Adds @capacitor/app (by the apply script and cap sync) |

## Test results (GitHub android-app snapshot 37e19c73)
- 147 tests passed, plus 7 App Hub rule tests.
- `src/App.test.js` (default "learn react" test) already failed to run before this change.
- Web and App Hub production builds succeeded (existing lint warnings remain).

## Not tested
- Gradle build, signing, the PowerShell release script on Windows.
- Anything on a real phone: prompt, resume, Back button, opening the browser, install over the old APK.
- Live Supabase query and App Hub publishing (database not re-queried).
- PWA refresh in a browser; login, signup, push, B-Flash, posts, chat, payments, wallet, profile, stories.
- Your local uncommitted code.

## Publish
1. Sign in at https://b-link-app-hub.vercel.app, open B-Link, choose **New release**.
2. Enter version = versionName, version code = versionCode, notes, message, and the signed APK.
3. Leave the minimum version code unchanged unless an upgrade must be forced.

Phones on the old APK have no checker, so send them the App Hub link once.
