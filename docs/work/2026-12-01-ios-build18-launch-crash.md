# ExercisePlus iOS build 18 launch crash

The upgrade to React Native 0.77.3 left the iOS app delegate without the dependency provider required by that version. Build 18 aborted during startup. Adding the provider before React Native initialization resolved the reproduced launch crash.

## Evidence and fix

Apple's TestFlight report identified version 1.1 build 18, with a UUID matching the archived debug symbols. The app aborted about 0.18 seconds after opening on iOS 27.2.1. The report showed React Native rethrowing an exception from a TurboModule call. It omitted the error text.

The same Release source reproduced the crash on an iOS 27.2 simulator. Its console reported that React Native attempted to deliver `RCTEventEmitter.receiveEvent` without a registered JavaScript event receiver. The iOS app delegate omitted `RCTAppDependencyProvider`, which React Native 0.77 requires to register third-party native dependencies. I registered it in `AppDelegate.mm` before calling the superclass launch method. [React Native 0.77 release notes](https://reactnative.dev/blog/2025/01/21/version-0.77#rctappdependencyprovider)

```mermaid
flowchart TD
    A["TestFlight build 18 aborts at launch"] --> B["Match Apple report to archived build"]
    B --> C["Reproduce with the Release simulator build"]
    C --> D["Capture native event registration exception"]
    D --> E["Register the React Native iOS dependency provider"]
    E --> F["Rebuild and verify two cold launches"]
```

## Verification

The corrected Release simulator build reached the sign-in screen and remained running after a second cold launch. TypeScript, all 119 frontend tests, and `git diff --check` passed. The fixed build has not been installed on a physical iPhone or uploaded to TestFlight. The earlier App Store withdrawal remains in effect. Crash reports containing device details were kept outside the repository.
