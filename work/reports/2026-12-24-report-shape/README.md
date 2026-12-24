# A report known by its shape: what the rule gets right and wrong

Written 2026-12-24 beside the change to `packages/core/src/kind/`. The rule is in `report-shape.ts` and described in
`docs/file-kinds.md`; its counts over this repository are a test (`report-shape.test.ts`).

## Bottom line

**It finds more than eight in ten working pages, here and in projects it was not tuned on, and no chapter of literature.** What it
gets wrong is writing about programming: notes and tutorials made of lists and code read as reports, and long design
proposals in plain paragraphs do not.

![The same report before, in the essay's serif, and after](before-after.png)

## Tried on

A README, a changelog or a dated note is told by its name, so the first three rows leave those out. The pages from
outside were all given a plain name, so that only their shape spoke.

| Pages | Read as reports | Right? |
| --- | --- | --- |
| This repository's working pages | 462 of 531 | yes; it was 2 |
| Working pages of five other projects: research, plans, runbooks | 602 of 710 | yes; the rest are mostly long paragraphs that name no file |
| Chapters and pages of public-domain books, in several languages | 72 of 3,214 | the 72 are the books' own title pages: contents, a table of sources, file names |
| Bundled pieces of literature, bylines taken off | 0 of 38 | yes |
| Chapters of novels | 0 of 30 | yes |
| Recipes | 3 of 120 | yes, but for three |
| Meeting minutes | 5 of 120 | yes, but for five |
| Minutes that are design documents | 16 of 30 | arguable |
| Theses | 1 of 14 | yes, but for one |
| Pages of links | 1 of 38 | yes |
| Books about programming | 5 of 90 | yes |
| Essays about programming | 30 of 150 | no, for the 30 |
| Short how-tos | 7 of 30 | arguable |
| Study notes, Chinese and German | 30 of 60 | no, for the 30 |
| Guides to software | 28 of 90 | arguable |
| A newsletter, a handbook, linked notes and other single places | 7 of 55 | arguable |
| Design proposals | 52 of 94 | the 42 it misses are long and in plain paragraphs |

The pages from outside are public ones, read over the web and not kept: at most 30 from each of some thirty-five places. The
bounds were set with the first half of the places in view, and the second half was read once they stood. In the second
half: novels 0 of 30, recipes 2 of 60, essays about programming 23 of 60 (19 of them from one place, whose posts are
lists), study notes 29 of 60. Two things changed after that, and the table is what the rule does now: a dotted name
counts as a path only when its ending is a file type Marxy knows, so `this.props` does not; and a paragraph is told with
or without a blank line around the headings and lists beside it.

## What changed from the rule as first measured

The first rule (`reports/2026-12-24-after-0-2/`) asked for three of the six signs and nothing else, and found 474. Read
against pages from outside, it also took more than half the essays that show code. Two exceptions were added, at a cost of about a
dozen pages here:

- a page where most lines are items or rows that open with a link is contents, and stays an article;
- a page that is more than 70% paragraphs, and names a path less than once in 1,200 characters, is an essay.

The bounds count characters, not words, so a script without spaces is judged as any other. An HTML comment is not
drawn, so it counts for nothing.

## Not checked

- The names of the pages tried are not listed here: the repository names no other project.
- Whether a page read wrongly bothers a reader. It is set in the report's typeface; *Read this file as…* puts it right.
