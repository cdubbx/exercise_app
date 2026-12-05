# Workout reconnect lint fix

The release workflow flagged `reconnectCount` as unused because the callback does not read its value. A change in the counter deliberately re-runs the focused load after session verification. The saved, custom, and Calendar workout loads now document this behavior with a narrowly scoped lint exception.

```mermaid
flowchart TD
    A["Session verifies after reconnect"] --> B["Reconnect count changes"]
    B --> C["Focused workout view reloads"]
    C --> D["Saved data refreshes"]
```

Core lint, Calendar lint, TypeScript, and all 119 tests passed in the release checkout. The workout loading regression test verifies refresh on reconnect.
