---
paths:
  - "**/*.test.ts"
  - "**/*.test.mjs"
  - "apps/desktop/test/**"
  - "fixtures/**"
---

# Tests

- Wait for a condition, never for time: an element, a `marxy:` event, the typesetter going idle. If nothing can
  be observed, add a hook and register it in `scripts/registry.json`.
- See the test fail without the change before you call it a test.
- A new browser test file goes in `scripts/verify-map.json`. Boot the app once per file and share setup through
  `apps/desktop/test/support/`.
- Record a timing. Fail on one only when the time is what the test is for, with room for a hosted runner.
- Browser tests serve the source live: do not edit source while they run, and run at most two files at once.
- Before you call a red file load, run it alone. If it passes alone it is still a finding; say so.
- Fixtures are kept byte for byte. Names, addresses and home folders in them are made up.
