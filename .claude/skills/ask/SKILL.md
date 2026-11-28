---
name: ask
description: "File ad hoc work for Marxy's scheduled runs from one line: /ask <what to build or fix> [--hold]. Use when the owner types /ask, or asks for Marxy work to be done by the night or day run rather than now in this session."
---

# /ask

One line in, one ask out. An ask is an open issue in `inkstrata/marxy` labelled `ask` and opened by `inkstrata`.
The next night (00:20) or day (08:45) run builds it after carry-over and before the week's queue, on branch
`agent/ask-<n>`; it is reviewed by another model, fixed on `CHANGES`, and merged by the gate like any other piece.
The merge closes the issue. The pipeline is in `scripts/auto/README.md` ("The owner's asks").

1. **Title:** a short imperative from the request ("Make the tab bar scroll with the wheel"). **Body:** the request
   in the owner's words, then what done looks like, files or areas named, and anything to leave alone. Do not
   ask questions: write assumptions into the body under "Assumed:". Name no tracker ids outside `work/`.
2. **Check first:** `gh issue list -R inkstrata/marxy --label ask --state open` and `pnpm work todo`. If an open ask
   or a tracker row already covers it, say so and add the new detail as a comment on that ask instead.
3. **File it** with the contributor's token, body from a file:

```bash
export GH_TOKEN=$(gh auth token -u inkstrata)          # PowerShell: $env:GH_TOKEN = (gh auth token -u inkstrata)
gh label create ask -R inkstrata/marxy --color 1d76db --description "Ad hoc work for the scheduled runs" 2>/dev/null
gh issue create -R inkstrata/marxy --label ask --title "<title>" --body-file <file>
```

   `--hold` adds `--label hold`: filed, but not built until the owner removes the label.

4. **Reply in one or two lines:** the issue link and when it runs: the next night or day run that has budget,
   not in the owner's window (14:00 to 24:00) except Friday's final sweep. The dashboard's "Asks" section shows
   where it stands.

From a phone, opening an issue with the `ask` label in the GitHub app does the same.
