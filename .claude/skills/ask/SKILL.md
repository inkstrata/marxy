---
name: ask
description: "File work for Marxy's next scheduled run from one line: /ask <what to build or fix> [--hold]. Use when the owner types /ask, or wants something done by the next run and not now in this session."
---

# /ask

One line in, one issue out. An ask is an open issue in `inkstrata/marxy`, labelled `ask` and opened by
`inkstrata`. The next build run takes it before the week's queue.

1. **See whether it exists:** the open asks, and `pnpm work todo`. If one covers it, add the new detail there and
   say so.
2. **Write it.** The title is a short imperative. The body is the owner's words, what a reader will notice when it
   is done, any files named, and what you assumed. Ask no questions: put them under "Assumed". If it is outside
   `docs/direction.md`, say that in the body and in your reply, and add `--hold`.
3. **File it,** the body from a file:
   `gh api repos/inkstrata/marxy/issues -f title="<title>" -f "labels[]=ask" -F body=@<file>`, with
   `-f "labels[]=hold"` for `--hold`, which parks it until the owner removes the label.
4. **Reply in a line or two:** the link, and that the next run with budget takes it.

From a phone, an issue with the `ask` label made in the GitHub app does the same.
