# Exercise Plus · version 1.0 (11) · November 13, 2026

## iOS
- Fixes immediate startup failure on iOS 27 by adopting UIKit's scene lifecycle.
- Preserves the previous tab when closing Exercise Bot instead of creating a new tab navigator.
- Preserves cold-start and warm password-reset app links.
- Requires iOS 15.1 or later with the current build configuration.

## Exercise Bot backend
- Provides the public exercise library to the coach before generating recommendations.
- Uses structured library selections and exact current database names for recommended exercises, exercise links and calendar proposals.
- Rejects unavailable/deleted selections, duplicates, invalid counts and incomplete replies. An empty library produces no recommendation.
- Keeps calendar saves behind the existing Add to calendar confirmation.

## Verification and artifacts
69 backend tests passed in the isolated deployment checkout. The frontend suite passed 97 tests, TypeScript and scoped lint. iOS startup was verified on the physical iPhone and simulator; the user confirmed Profile → Exercise Bot → Back returns to Profile on build 11. Cold/warm reset links were verified with dummy parameters without submitting a password.

Archive: `output/ios/ExercisePlus-build11.xcarchive`.
Distribution IPA: `output/ios/AppStoreExport-build11/exercisefrontend.ipa`.
Version/build: 1.0 (11), bundle ID `org.reactjs.native.example.exercisefrontend`, Apple Distribution signing team STONY SERVICES, LLC (`8Q66V476N4`). Archive/export and signature verification succeeded. This work has not uploaded the IPA to App Store Connect.

Backend deployment is in progress to the existing Heroku app `exerciseplus`. The mobile archive does not deploy server code. Live provider behavior and final deployment smoke results will be recorded below.
