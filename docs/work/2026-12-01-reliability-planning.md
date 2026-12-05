# Exercise Plus 1.1 reliability release

Exercise Plus 1.1 preserves failed chat drafts and lets returning users open previously loaded workout data when the app cannot reach the server. The app restores a locally saved session while it verifies credentials in the background. Version settings are 1.1, iOS build 18 and Android version code 2. [Approved plan](https://chatgpt.com/space/page_6818acf6d208819184bc3dc8b8e3f7b9)

## Chat

The chat provider reports failure to the composer. The composer clears after a successful send or retry if the submitted text is still there. Repeating the failed draft retries the existing message, and new text typed during a pending request stays in the field.

## Authentication and workouts

Startup reads the persisted profile and credentials together. When both are present, it can show the signed-in navigation before the first profile response. Temporary connectivity failures preserve credentials. The app retries verification on foregrounding and on a five-second retry timer while active. Confirmed session rejection and explicit sign-out clear the local session and end access to cached views.

Calendar and planned workout details, saved exercises, and the user's own exercises in Saved Workouts use account-specific snapshots. A successful response replaces that collection's saved data. A failed refresh leaves the last good data visible. Reconnection after an outage refreshes focused views, and other views refresh when opened. Cached workout views are read-only while offline. A device needs a successful profile and workout load before it can display those data offline. Exercise image files still depend on the platform image cache.

```mermaid
flowchart TD
    A["Open Exercise Plus"] --> B{"Credentials and saved profile?"}
    B -->|Yes| C["Open account and show available workout snapshots"]
    B -->|No| D["Wait for verification if credentials exist"]
    C --> E["Verify the existing session"]
    D --> E
    E -->|Accepted| F["Use online session and refresh focused workout views"]
    E -->|Temporary failure| G["Keep existing access and retry while active"]
    G --> E
    E -->|Confirmed rejection| H["Clear local session and return to sign-in"]
    C -->|Sign out| H
```

## Authentication timing

Development builds log stage durations for password sign-in, startup restoration, and token refresh. Look for `[auth timing]` in the development console. The code review found that an existing session always waited for a profile request and password sign-in reread the access token immediately after storing it. A populated cache now removes that request from the startup navigation path, and sign-in reuses the returned token and batches credential storage.

No signed-in device baseline was available. Collect submit-to-usable-screen and reopen-to-usable-screen timings on normal and weak connections before setting numeric targets. Compare the proposed changes to a 1.0 build under the same conditions. Diagnostic stage markers identify where time is spent, while the navigation marker records when navigation became eligible. Device measurements should also include rendering the usable screen.

## Verification

From `exercisefrontend`, `npm run typecheck` passed and `npm test -- --runInBand` passed all 119 tests in 21 suites. Regression coverage includes failed chat sends, retries without duplicates, new text typed during a retry, offline startup followed by reconnect, confirmed invalidation, sign-out during a pending request, and account-scoped cache refresh. `git diff --check` and `plutil -lint ios/exercisefrontend.xcodeproj/project.pbxproj` passed.

No simulator was booted during verification. The mobile binaries, live authentication timings, and installation or distribution remain unverified. Mermaid source was reviewed in Markdown.
