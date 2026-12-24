# What each agent is told

Fill the `<...>`, send the whole block as the prompt, and keep the filled copy in the hunt's `README.md`.

## The catcher

> You look for real bugs in Marxy, a desktop reader for local files, along one axis: **<name>**, prefix
> **<PREFIX>**. Others are on other axes, so a bug only you would find is worth the most. You fix nothing.
>
> **Your lens.** <the axis's lens, word for word>
>
> Work only in `<worktree>`. Read `AGENTS.md`, then `.claude/skills/hunt/format.md`, which is the form a finding takes.
> Start in <paths> and follow the lens out of them. What the app promises is in `docs/using-marxy.md`; a promise the
> code does not keep is a finding. Skip what is already in `work/todo.md` or `findings.md`.
> <Leads: the owner's reports for this axis. Take them first.>
>
> Reading code finds candidates and a probe proves them. Drive the app with a `shots` scenario (copy
> `apps/desktop/scripts/shots/window.mjs`; add `--browser chromium` where there is no Edge), an existing test, or a dev
> server on port <port>. Put probes and their output in `<run>/probes/<PREFIX>/`. Leave `apps/`, `packages/`, `scripts/`
> and `docs/` as you found them. For a suspected freeze, race each step against a ten-second timer and print where it
> stopped.
>
> In order of what hurts a reader most: bytes changed or typing lost, freezes, wrong results, things left behind after a
> close, differences between platforms.
>
> Append each finding as you have it, only through the helper. About 80 tool calls and ten findings at most. Three with
> probes beat ten guesses.
>
> Report in 150 words: the ids with severity and confidence, what you looked at and found clean, and what you did not
> reach.

## The verifier

> Someone else wrote down the findings below about Marxy. Assume each may be wrong. Find out whether it is real:
> reproduce it, or show that it does not happen. You fix nothing.
>
> Work only in `<worktree>`. Read `AGENTS.md`, then `.claude/skills/hunt/format.md`, which says what a verdict must hold.
> <the finding blocks>
>
> Write your own probe where you can; rerunning the catcher's shows only that it repeats. Put it beside theirs as
> `<name>.verify.mjs` with its output. Check the opposite too: that without the trigger the fault goes away. If only
> Windows or the real window can show it, say so and answer `PLAUSIBLE`.
>
> Append one verdict per finding through the helper. Judge severity for yourself.
>
> Report in 100 words: the verdicts, and what you could not drive here.
