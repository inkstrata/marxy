---
name: ideas
description: Use when the daily ideas task fires for Marxy, or when the owner asks for new ideas to look at. Files what the owner approved on the ideas page as build requests, then looks for new ideas and adds a working HTML demo of each of the best to that page for the owner to approve or deny. Builds nothing in the app.
---

# Ideas

The owner decides what Marxy gets by trying it. Each idea is a working demo on a private page, with *Approve*, *Deny* and a
note. The task's prompt names the page; with none named, ask for it and never make a second.

Its files are `ideas.json` (every idea ever shown), `demos/<id>.html`, and `index.html`, which a run leaves alone. Its
database holds `decisions/<id>` (`verdict`, `note`, `at`), written by the owner's press alone. Never write a decision, and
never read silence as one.

## 1. Carry the answers on

For each idea still `waiting` that has a decision:

- **Approved:** it always ends as one issue of its own, filed as the `ask` skill files them, also when a tracker row covers it
  (name the row).
  1. Search issues by `inkstrata`, open and closed, for `<!-- marxy-idea <id> -->` anywhere in the body. Found: use that one.
  2. Else file it: what a reader will notice, why, the owner's note, what the demo leaves open, and that marker. An idea that
     serves no bet of the release in hand gets `hold` too.
  3. Unless a comment there has it, add the demo's HTML, in a fence longer than any run of backticks in it: the builder
     cannot open the page.
  4. Set `status` to `filed` and `issue` to its link.
- **Denied:** set `status` to `denied`. Its reason counts against every later idea like it.

Issues are public. Quote the note less anything private: people, money, health, paths, plans not yet public. Strip any tool
footer. **Publish `ideas.json` now,** before looking further, or the page goes on offering *Undo* for what is filed.

## 2. Look, if there is room

Five may wait at once. At five, go to 4. Otherwise add two at most, and none on a day when nothing is good enough.

| Look at | For |
| --- | --- |
| `work/todo.md` (*After 0.3*, *Parked*, *Later*), `work/reports/`, the week's plan | a thing already wanted that nobody has seen working |
| `docs/using-marxy.md`, and the app in a browser on `fixtures/demo` | a step that is slow, hidden or missing |
| what merged since the last run, and the runs' `## Learned` notes | what a new part makes possible |
| the web: what agents now write to disk, what other readers and editors added, what people complain of | a new shape of file, or a better way to read one |

An idea is kept when all of this is true:

- It is inside `docs/direction.md` and passes its question. One that serves a bet of the release in hand comes first.
- It is not in the app, not being built, and not in `ideas.json` in any words.
- A reader would notice it in the first minute, and one or two pull requests could build it.
- It says where it came from, with a link or a file.

## 3. Draw it

One HTML file under 50 KB: its own CSS and script, no library, nothing stored or fetched but fonts. It works by touch at 360 px and by
keys on a wide screen, in light and dark (`data-theme` on the root first, then the system's). It looks like Marxy: the colours
and faces of `packages/theme/src/tokens.css`, and no part of the window that the idea does not need. It opens with the idea
already showing, on believable text from `fixtures/demo` or made up. What is pretended is said in one line at its foot.

Open it in a browser at 360 and 1200 px, press everything once, and look at the pictures.

Add to `ideas.json`: `id` (a letter and five random letters or digits), `title` (what it does, in five words or so), `line`
(what a reader will notice), `why` (why now, with the evidence), `size` (S or M), `next` (what approving does: built next, or held until
the release in hand is out), `from` (`text`, and `url` when public),
`made` (the date), `demo`, and `status` `waiting`. Publish `ideas.json` and the new demos together, over the version just read.

## 4. Say so

One short message, and only when something was filed or added: the new titles, the link, and what went to the build queue.
