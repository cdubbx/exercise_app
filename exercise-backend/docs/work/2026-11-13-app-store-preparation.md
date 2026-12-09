# App Store preparation and profile compatibility

## Status
Work is in progress. The user confirmed photo upload/profile editing fails in the regular iPhone app and authorized a separate hosted demo/review account with synthetic data.

## Findings and changes
Production logs show successful image uploads (201) followed by rejected profile saves (400). A read-only validation check of existing account drafts found two legacy avatars rejected by current owned-upload validation; fifteen drafts passed. No account values or identifiers were printed or changed by this check.

The server now preserves an account’s already stored avatar when an older client resends its signed display URL, including legacy object keys. Different objects still require current ownership validation. The mobile editor omits an unchanged avatar and includes newly uploaded photos. This avoids blocking unrelated profile edits. Build number advances to 13; the visible app name becomes Exercise Plus.

```mermaid
flowchart TD
    A[Profile edit or photo selection] --> B[Upload new photo if selected]
    B --> C[Save editable profile fields]
    C --> D{Photo changed?}
    D -->|No| E[New client omits existing avatar]
    D -->|Yes| F[Validate owned upload]
    C --> G[Older client resends avatar]
    G --> H[Preserve only its existing stored object]
    E --> I[Save profile]
    F --> I
    H --> I
    I --> J[Pending hosted and simulator verification]
```

## Verification
Backend: 70 tests passed, including legacy-avatar profile edits and rejection of a different legacy object. Frontend: 98 tests passed, including unchanged-avatar omission and saving a new uploaded photo. Hosted deployment, real-app simulator testing, screenshots and final archive remain pending. Mermaid source has not been rendered.

## Screenshot scope
Apple requires a medium Dynamic Island iPhone set; prepare a second large set as requested. Existing archive supports iPhone only, so iPad screenshots are not required. Duo screenshots become mandatory in April 2027 for iOS 27.1 SDK and later; they are optional on this task date. Full Duo optimization can be deferred, but basic SDK 27 window-resizing compatibility still needs checking.

Sources: [Apple screenshot specifications](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications), [Duo preparation](https://developer.apple.com/iphone-duo/prepare/).
