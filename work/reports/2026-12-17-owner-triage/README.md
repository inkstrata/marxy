# The owner's reports of 17 December 2026: triage

The owner sent nine reports from using the app on Windows. Each is matched against the code below and filed as a
tracker row in `todo.md`. The owner's picture of the file card's buttons is `file-card-buttons.png`.

## The reports, as written

> More intelligent opening of unknown filetypes, improvement of prose and facts given about a file when we have
> limited information.
>
> Lots of fairly well known files open as unknown/just bites when we could at least tell what the internet thinks
> is likely for that file type
>
> always says "we dont know what this is" when viewing bytes, even if we do actually known and just intentionally
> chose bites
>
> need to improve the prose and "why" guesses throughout the app. a lot of the info is too verbose and needs
> principles of ux progressive disclosure of info.
>
> Every kit should be aware of when it can't operate on the current file type and refuse gracefully (i.e. let the
> user know that no action is possible
>
> the size breakdown of zips isn't very good
>
> pictured buttons should be stable controls at the top of the view, succinct button labels
>
> The way Places doesn't have a clean way to determine whether the main finder-column view is showing or force it
> to turn on. feel like there should be more available and accessible options for each file like
> open/remove/clone/rename/etc. this might need a design pass
>
> Keep getting look.toml cant be written

## What the code does today, and the row for each

| Report | What the code does | Row | Size |
| --- | --- | --- | --- |
| Well-known files open as unknown bytes | The registry (`packages/core/src/kind/registry.ts`, 291 rows, 604 extensions) names many binary kinds it cannot read (`psd`, `iso`, `dmg`, `exe`). A name with no row (`.sketch`, `.fig`, `.ai`, `.vmdk`, `.vhd`) falls to unknown text, and then to the generic `binary` row once its head is not text. Nothing says what such a file probably is: the only names are `ROW_WORDS` (`viewers/file.ts:50-68`, by row) and `magicOf`'s 40 signatures (`packages/core/src/viewer/bytes.ts`) | F58 | M |
| "We don't know what this is" after choosing bytes | Read as → bytes on a known kind builds the card with the kicker "Bytes, your choice" (`viewers/index.ts:62`), but `fileCardElement` (`viewers/card.ts:106-107`) still lists the generic `whyLines` first; `kindWords` (`viewers/file.ts:82-89`) says "binary data the app has no reading for" for any row that is not `binary`; the reading card says "no reading · a file card and the bytes" (`card.ts:196`) and "from its first bytes: no format the app reads" (`viewers/cards.ts:49`) | B171 | S |
| Prose and "why" too verbose | The card and Metadata lead with sentences of reasons ("Its first bytes, X, match no format the app knows.", "The first N bytes hold K NUL bytes, and P % of them are outside printable text, so it is not text."). No written rule for how much to say first. Related open rows: B104, B108, B158 (wrong words) | R28 | M |
| Kits refuse gracefully | `KitDef` (`kits/types.ts:9-47`) has no field for what a kit applies to. Each panel says its own empty sentence (Outline, Links, Versions and Transforms do; Search and Export are not per file), and Look opens the Studio on any file. Git (R27) and Atlas (R25) are not built yet and should start from the rule | F59 | M |
| Zip size breakdown | `viewers/archive-cards.ts` shows the unpacked total with one ratio, a "Largest" list of 4 and a count of files by reading group; rows carry a size bar; the to-scale plan is a treemap (`archive-plan.ts`). Not shown: bytes by kind, the biggest folders, and packed against unpacked per entry (`packed` is carried in `ArchiveSums` and `PlanInput` but no row shows it) | F60 | M |
| Card buttons at the top, succinct | `fileCardElement` (`viewers/card.ts:95-160`) draws kicker, name, place, the facts grid, then the buttons "Open in default app", "Show in folder", "Copy path" (`card.ts:121-138`), then a note | F61 | S |
| Places: is the column view showing, force it on | The column view is a tab at `marxy:files[:<folder>]` (`explorer/page.ts`), opened from a Places folder's `o`, a root's run, or a crumb's menu. No command or key opens it from anywhere, and nothing in Places says one is open | F62 | S |
| More file verbs (open, remove, clone, rename) | Places' file rows have read-only verbs (`left/panels/places.ts:285-322`); the column page has only movement and open keys; no row has a right-click menu. The `Shell` has no rename, trash, copy, move or new folder, and the only system open is `open_with_system` (`src-tauri/src/commands/os.rs:547`), used by the file card alone. The explorer plan says "Marxy deletes nothing" (`reports/2026-12-10-explorer-plan/README.md`, section 6), so writing to disk is a ruling for the owner | R29 | M |
| look.toml cannot be written | The notice comes from one place, `flushLooks` (`look/store.ts:139`), and names `look.toml` whichever write failed: it also covers the own looks under `looks/`. The text after the first `·` is Rust's reason (`atomic_write.rs`: a file changed since it was read, a read-only or hard-linked file, a locked file). On Osiris on 17 December `look.toml` was there and readable, written at 16:55, with no `looks/` folder and no staged file left | B172 | S |

## The order, and what waits for the owner

1. **B171**, **F61** and **F62** are small and need no ruling: they can go in the next queue.
2. **B172** first needs the notice's full text (the reason after the first `·`) or a reproduction; the row says how to
   find it without the owner.
3. **R28**, the writing rule, comes before **F58**, **F59** and **F60**, so their new words follow it. F58's table and
   F59's refusals can be built at the same time as R28's audit, with their words settled at the end.
4. **R29** is a design pass on the file verbs, including the ones that write to disk.

## The owner's ruling

On the same day the owner ruled on R29's question:

> ruling: allowed to delete. treated with rigor.

This replaces "Marxy deletes nothing" in `reports/2026-12-10-explorer-plan/README.md` (section 6, kept as written)
and changes Atlas's question of what the map is for (R25). R29 now designs the writing verbs (rename, duplicate,
new folder, move, delete) and what "rigor" means for each. The safeguards listed in the row are this triage's
proposal for the pass to test, not part of the ruling.

## Defaults chosen here

- F61's labels: **Open**, **Reveal**, **Copy path**, each with the full action as its tooltip ("Open in the default
  app", "Show in Explorer" or "Show in Finder"). The owner can overrule on the pull request.
- F58 names a likely kind and never opens the file in a reading on the strength of a name alone. The words say where
  the guess came from ("from its name", "from its first bytes"). The owner then chose a tiered table: about 500
  hand-checked entries with sources and confidences, a wider "probably" layer from permissive sources (Apache
  `mime.types`, IANA, PRONOM), and the bytes over both. The reason: a large table costs little in size or speed,
  but much in shared extensions, licences (the largest lists are GPL, share-alike or proprietary) and review.
- F59 keeps a kit's rail button visible and marks it, rather than hiding it, so the rail does not move from file to file.
