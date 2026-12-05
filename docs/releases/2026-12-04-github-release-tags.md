# ExercisePlus 1.1 release branch and tags

The release branch captures the mobile source associated with iOS 1.1 build 19 and Android 1.1 version code 2. It was reconstructed from the current checkout and release records. The original builds were created before the source was committed, so their exact source trees cannot be proven retroactively.

## Tag convention

Use annotated tags named `ios/v<version>-build.<number>` and `android/v<version>-build.<versionCode>`. Tag the verified source commit for each platform. Use a new build number and tag for a replacement build. The 1.1 tags both point to the reconstructed mobile release snapshot.

```mermaid
flowchart TD
    A["Current source and build records"] --> B["Isolate the mobile release changes"]
    B --> C["Verify the branch source"]
    C --> D["Commit release snapshot and create platform tags"]
    D --> E["Push branch and tags to GitHub"]
```

The snapshot excludes later Phase 2 changes, separate backend work, generated distribution packages, and signing material.

## Verification

TypeScript and all 119 tests in 21 suites passed from the isolated checkout using the installed frontend dependencies. The published binaries were not rebuilt in this checkout.
