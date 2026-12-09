# Exercise Plus analytics release

## Outcome

Submitted ExercisePlus iOS 1.2 build 20 to Apple App Review. App Store Connect reports Waiting for Review and is configured to release automatically after approval, with phased automatic updates. Production analytics are enabled on Heroku and require opt-in in the app. The user asked to hold Android. Google Play received no new artifact.

```mermaid
flowchart TD
    A[Approved analytics source] --> B[Add optional Settings switch and privacy disclosures]
    B --> C[Deploy backend with ingestion disabled]
    C --> D[Apply additive migration and verify existing app routes]
    D --> E[Schedule daily retention after owner approval]
    E --> J[Enable ingestion and verify production access checks]
    B --> F[Build and sign iOS 1.2 build 20]
    F --> G[Verify signed IPA and upload to Apple]
    G --> H[Validate TestFlight availability and simulator launch]
    H --> K[Submit to App Review]
    K --> L[Waiting for Review]
    A --> I[Hold Android release]
```

## Verified

- Heroku release `v122` deployed backend commit `81573f24` after its release command applied `backend1.0019_usage_analytics`. Production privacy and support returned HTTP 200, the analytics admin redirected to login, and an unauthenticated profile request returned HTTP 401. A production smoke test signed in with the existing synthetic review account and loaded the profile, Calendar, and Saved Workouts. The authenticated analytics endpoint returned HTTP 503 while disabled. Heroku release `v123` enabled ingestion. A second production smoke test returned HTTP 401 for anonymous analytics requests and HTTP 400 for an authenticated empty batch. The request stored no analytics data.
- Automatic approval review initially rejected provisioning Heroku Scheduler because scheduled jobs can incur dyno usage. The owner then explicitly approved the add-on and one daily job. The dashboard shows `python backend/manage.py prune_usage_analytics` scheduled daily at midnight UTC on Eco. A manual production execution of the same command succeeded and found zero expired events and sessions.
- iOS collection starts only when the signed-in account enables Share usage analytics in Settings. Turning it off immediately stops collection and clears the account queue. The live privacy policy describes the categories, purpose, retention and choices. App Store Connect lists Analytics as an additional purpose for linked User ID and Product Interaction and preserves the existing no-tracking choices.
- A clean lockfile dependency install fixed the Metro failure caused by a linked node_modules directory. Xcode archived and exported iOS **1.2 build 20** from source commit `ec413b2`. The IPA passed strict signature verification, reports the expected bundle ID and version, and contains the production API URL and opt-in implementation. IPA SHA-256 is `7766a529c3593eae9298fe50c1c977642d34d1d8da63ed287c22b80bdf82a575`.
- TypeScript and 124 React Native tests passed, along with six focused Django analytics and public-page tests. App Store Connect version 1.2 has updated release notes and review instructions. Apple accepted the binary upload as delivery `12ae5edc-7c4c-4e13-bff3-d7d8a24461d3`, processed the build as Valid, and reported In Beta Testing for internal TestFlight. I carried forward the existing export-compliance answer after confirming that this release added no encryption dependencies. The Release configuration built and stayed running after two cold launches on an iPhone 18 Pro simulator.

## Release state

Apple accepted App Review submission `e8b4db8c-f5e5-47af-8e21-7be440ad6dbb` and confirmed both the submission and the iOS version are Waiting for Review. The previous iOS release remains the public version while Apple reviews 1.2. Physical iPhone testing and public availability remain unverified. [App Review](https://appstoreconnect.apple.com/apps/6740157461/distribution/reviewsubmissions)

The iOS source is available locally on `feature/usage-analytics`. The exact deployed backend source is available locally on `release/usage-analytics-backend`.
