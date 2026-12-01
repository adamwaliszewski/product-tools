# Qlaunch — Product Requirements

| | |
|---|---|
| **Product** | Qlaunch, a plugin for Obsidian |
| **Version** | 1.0.0 |
| **Status** | Built 6 Oct 2026; in daily use by the author, mostly Search |
| **Owner** | Adam Waliszewski |
| **Platforms** | Desktop (full feature set); phones and tablets (Search only) |
| **License** | MIT |
| **Updated** | 2026-12-01 |

## 1. Summary

Qlaunch finds a note when you remember neither its name nor where you put it. You press Alt+Q and type the first thing that comes to mind. It opens a quiet full-screen launcher with two modes: **Search**, which forgives typos and missing diacritics, and **Browse**, which lays the whole vault out on a wheel you move through by hovering. You never choose a mode up front: the launcher opens in Search with your recent files listed, and Browse is one pointer move or one key away.

It replaces two earlier plugins by the same author, QSearch (search) and QView (wheel browser).

## 2. Problem

In a large vault you often don't remember what a note is called or where you left it. You remember a fragment: a word from the text, part of the name, roughly when you wrote it, roughly which folder. Obsidian's tools assume you know more than that:

- The **quick switcher** matches file names only and has no filters.
- The **search sidebar** is powerful but exact-match, and it is one panel among many on a busy screen. A typo or a missing Polish diacritic returns nothing.
- The **file explorer** is a narrow tree that needs a click for every folder.

Depending on what you remember, you look in one of two ways: "I know roughly what it's called or what's in it" and "I know roughly where it lives." The author first solved each one separately: QSearch for searching, QView for browsing. Two tools meant two hotkeys, two overlays and two looks, and one more decision to make before you even start looking. Qlaunch removes that decision.

## 3. Who it is for

- **Built for one person first:** the author, with a personal vault of several thousand notes (design target about 5,000; typical folders hold 20–40 items, some 100+). He writes in English and Polish, and works on desktop and on a phone.
- **Published for:** Obsidian users with large vaults who switch between the keyboard and the pointer and want one place to start from.
- **Usage pattern:** Search is built for the keyboard, Browse for the pointer, and either hand can start the job. In practice the author uses Search most.

## 4. Goals and non-goals

**Goals**

1. **One entry point.** One hotkey opens the launcher from anywhere; the same hotkey closes it.
2. **Start from what you had open.** The empty screen lists the most recently opened files, so the most common case, going back to something recent, takes one key.
3. **Two equal ways forward.** It is obvious that you can either type or browse, and both are immediate.
4. **Forgiving search.** A typo, a swapped letter or missing diacritics still find the note.
5. **Land on the right spot.** A result opens at the matching heading or line, not at the top of the note.
6. **Focus.** While Qlaunch is open on desktop, nothing else is visible and nothing underneath can change.

**Non-goals**

- **Replacing Obsidian's search sidebar.** No regex, no saved searches, no search and replace.
- **Searching inside bases, canvases, PDFs or images.** They are found by name only.
- **A persistent index.** The index lives in memory and is rebuilt each session. This only matters for vaults far larger than the target.
- **Semantic or AI search.** Matching is purely textual.
- **File management.** Qlaunch finds and opens files. It does not create, move, rename or delete them.
- **Telemetry.** Nothing leaves the vault.

## 5. Key product decisions

| Decision | Alternatives considered | Why |
|---|---|---|
| **Merge search and browse into one launcher with two modes** | Keep two plugins; a mode switcher ("Recent / Search / Browse"); recents on the first ring of the wheel | The user should not have to decide how to look before looking. Four first-screen concepts were compared; two were mocked up and one was taken further as clickable prototypes. |
| **Open in Search, with recent files under the field** | Open in Browse; open on an empty screen | Going back to something recent is the most common case. Typing is the fastest next step. |
| **Each mode shows the other as a "door" on the edge of the screen** | Tabs, a toggle, a visible second field | Nothing on screen except the current task and a quiet hint that the other way exists. Moving the pointer onto a door, or pressing a key, switches instantly. |
| **Doors react to the pointer moving in, not to a pointer that is already there** | Switch on any hover; a dwell delay | Prevents switching back and forth after a keyboard switch. A dwell delay was rejected in QView as too slow. |
| **No preview column in Browse** | QView's preview (type, path, last edit, first lines) | The author found it added nothing in real use. |
| **One quiet look across both modes** | Obsidian's theme and accent colour (QSearch's original look) | Hierarchy comes from text colour and weight only: no fills, shadows or accent colours, 1 px dotted lines. Qlaunch has its own light and dark palettes. |
| **Typo tolerance by word length, numbers exact** | Plain fuzzy matching | "obsdian" should find "Obsidian", but "2026" must not match "2025". |
| **Filters leave the field as pills** | Filters stay as text in the query | A finished filter becomes a removable pill, so the field holds only the words still being typed. |
| **Mobile is Search only, in a regular tab** | The wheel adapted to touch (prototyped with side doors and rings that scroll) | The wheel relies on hover, which touch screens don't have. A phone has little to hide, so a tab is enough. |
| **Plain JavaScript, no build step, no dependencies** | A bundled TypeScript project | Three files to install and nothing to audit beyond them. The click sound is embedded in `main.js`. |

## 6. Requirements as built

### 6.1 Opening and closing

- **Alt+Q** (changeable in Obsidian's hotkey settings), the ribbon icon or the command "Open / close" toggles Qlaunch. Holding the key does not reopen it.
- On desktop Qlaunch is an overlay that covers the whole window. The workspace layout stays untouched, and closing shows it exactly as it was.
- While Qlaunch is open, it has its own hotkey scope: Obsidian hotkeys cannot change the note underneath.
- Closing returns the cursor and selection to where they were.
- If opening fails, Qlaunch removes the overlay and shows a notice. The window is never left covered.
- Corner controls: settings (sorting and sound), light/dark, close. They always work, even if key handling fails.
- **Open on startup** (off by default) shows Qlaunch when Obsidian starts, but not when the plugin is merely enabled.

### 6.2 Search mode

**First screen**
- A focused field, set at the same size and weight as the vault name on the left, so the two options read as equal.
- Under it, the most recently opened notes, bases and canvases (5 by default, 0–20) with a small dotted-clock marker. The first row is selected.

**Matching**
- Every word must match somewhere: the file name, an alias, a heading, a tag, the folder path or the note text.
- Case and diacritics are ignored (including ł, ø, ß). Typos are forgiven at four levels: off, low, medium (default), high. Medium also accepts abbreviations ("mtg" finds "meeting").
- Name results appear at once. Note text is searched afterwards in small slices, so typing never blocks. Files over 1.5 MB are skipped.
- Results are ranked by relevance first. Among results that match about equally well, the most recently edited file comes first.

**Query syntax**

| Syntax | Meaning |
|---|---|
| `"exact phrase"`, `-word`, `-"phrase"` | Exact phrase; exclusion |
| `@today`, `@last week`, `@7d`, `@september`, `@2026-10-03`, `@2026-10-01..2026-10-15` | Edited in that period. Phrases may contain spaces |
| `@created:…` | Created instead of edited |
| `@todo` | Notes with unchecked tasks; the matches are the tasks |
| `#tag` | Tag, nested tags included |
| `folder:`, `type:`, `link:`, `property:value` | Folder, file type (md, pdf, image, audio, video, canvas, base or any extension), links to a note, any frontmatter property |
| `-` before any filter | Inverts it |
| `?` | Cheat sheet |

English keywords; the Polish ones (`@wczoraj`, `@zeszły miesiąc`, `typ:`) work as aliases.

**Pills and suggestions**
- A finished filter, followed by a space or accepted with Tab/Enter, leaves the field and becomes a pill. Date pills show their range ("@last week · 23 Nov – 29 Nov").
- Clicking a pill removes it. Backspace in an empty field removes the last one. "Clear" appears when there are 2 or more pills.
- While `#…` is typed, a line of matching tags appears (top-level first, then the most used). While `@…` is typed, a list of date phrases appears, each with its range. A grey inline completion shows what Tab would insert.

**Results**
- Each file appears once, with the matching part highlighted, its folder, and the first matching line from the note text.
- A note with several matches expands (Tab or "N matches") into numbered lines, each opening at its own place. Up to 100 lines per note.
- Up to 3 folders whose names match are listed above the notes. Tab expands a folder in place: subfolders first, then files, newest first, 10 files before "Show all". Enter on a folder turns it into a `folder:` pill, so further typing searches only inside it.
- Enter opens the file at the matching heading or line, and in editing mode selects the match. Ctrl/Cmd+Enter opens it in a new tab. If the file is already open in a tab, Qlaunch switches to that tab instead of opening it twice.

### 6.3 Browse mode (desktop)

- **The wheel.** The wheel's centre sits just off the left edge of the screen. Ring 1 shows the top level of the vault; hovering a folder opens its contents on the next ring out, instantly. Rings stay open when the pointer leaves, so it can travel outward. Up to 4 rings are visible.
- **It starts where you are.** Browse opens with the folders leading to the active note already open and that note selected.
- **Every item is always shown.** In a full folder the spacing tightens first, then the font shrinks (never below 11 px), and a magnifier follows the pointer so that items near it return to full size.
- **Deep folders.** Opening a folder on ring 4 shifts the wheel one level inward; a breadcrumb shows the hidden levels, and clicking it shifts back out.
- **Opening files.** Click opens in the current tab, Ctrl/Cmd+click and middle-click open in a new tab. Clicking a folder does nothing: folders open on hover.
- **Protection against runaway hover.** After the wheel moves under the pointer, hover opens nothing for 250 ms. An item that slid under the pointer opens only when the pointer moves onto it again, so the wheel cannot cascade down the tree by itself.
- **Settings wheel.** Sorting (name, last edit, file type; clicking the active option reverses it) and sound (a soft click when the pointer lands on an item) are set on a two-ring wheel of their own, with a side panel that previews the resulting order.

### 6.4 Switching modes

- In Search, the wheel is docked as three dotted arcs on the left with the vault name and the hint "Hover or press ←". In Browse, the same arcs sit on the right with "Search" and "Hover or start typing".
- **To Browse:** move the pointer into the left 360 px (on a 1440 × 900 reference screen), press ← in an empty field, or click the hint.
- **To Search:** move the pointer into the right 360 px (the top and bottom 80 px stay free for the corner controls), type any character, or click the hint.
- Both modes keep their state across switches: the query, pills and expanded results on one side; the open rings and the selection on the other.
- The keyboard focus never leaves the search field, so typing works in Browse without a click.

### 6.5 Keyboard

| Key | Search | Browse |
|---|---|---|
| Any character | Types | Switches to Search and types it (a leading space is ignored) |
| ← | Empty field: go to Browse | Parent folder; on ring 1 after an inward shift, shift out |
| → | Moves the caret | Into the selected folder |
| ↑ ↓ | Results, or suggestions while they show | Along the ring; the first press selects the first or last item |
| Enter | Accept suggestion; open; on a folder, search inside it | Open; on a folder, nothing |
| Ctrl/Cmd+Enter | Open in a new tab | Open in a new tab |
| Tab | Accept suggestion; expand/collapse matches or a folder | — |
| Backspace | Empty field: remove the last pill | — |
| Esc | Suggestions → cheat sheet → clear field and pills → close | Settings wheel → back to Search |

### 6.6 Settings and appearance

- **In Obsidian's settings tab:** open on startup, stay in front at startup (mobile), appearance, typo tolerance, search note text, number of recent items, maximum results (30 by default). The tab also shows the cheat sheet.
- **On the wheel:** sorting and sound. They belong to the wheel, so they are set where you see their effect.
- **Light/dark:** follows Obsidian's theme until the switch in the corner is used, then the choice is remembered.
- Typeface: Obsidian's interface font. Everything scales uniformly from a 1440 × 900 reference screen. Animations are switched off when the system asks for reduced motion.

### 6.7 Phones and tablets

- Qlaunch is a regular tab with Search only: no wheel and no doors. The on-screen keyboard comes up straight away.
- Touch targets are at least 44 px high; pills look 32 px high inside a 44 px button.
- **Stay in front at startup** (on by default, used with "Open on startup"): if a home note or another plugin takes the screen while Obsidian starts, Qlaunch comes back to the front. It stops at the first touch or key press, so it never fights the user.

## 7. Success metrics

Qlaunch has no telemetry, so the author checks these by hand. None of them has been measured on Qlaunch yet.

| Metric | Target | Current evidence |
|---|---|---|
| Alt+Q to a usable field | Feels instant (under 150 ms) | Feels instant in the author's vault of several thousand notes |
| Name results, 5,000 notes | Under 150 ms | Not measured |
| Note text results, first search of a session, 5,000 notes | Under 2 s | Not measured |
| Note found despite a one-letter typo | In the top 3 results | Not measured |
| Share of note opens that start in Qlaunch | Most of them | Daily use since October 2026, mostly Search; not counted |

## 8. Risks and constraints

- **Undocumented Obsidian APIs.** The full recent-files list (up to 50 entries) and the user's own hotkey come from Obsidian internals. Both fall back to the public API: 10 recent files and the default Alt+Q. An Obsidian update can change them.
- **Accidental mode switches.** The doors react instantly. If that proves too sensitive, the zones get narrower first; a dwell delay is the last resort.
- **The overlay covers Windows window buttons** when Obsidian uses its default frame.
- **No automated tests.** The pure functions (matching, date parsing, wheel layout) are exposed for tests, but no test suite exists yet. Verification so far is the author's daily use on desktop.
- **Memory index.** The index and the note text cache live in memory and are rebuilt each session. The first text search in a very large vault takes a moment.

## 9. Open questions

1. Should the wheel come to phones and tablets? The prototype adapted it to touch with side doors and rings that scroll; the build kept Search only.
2. Should tablets get the desktop overlay rather than the tab?
3. How does Qlaunch behave in pop-out windows? Not tested yet.

## 10. History

| Date | Version | What changed |
|---|---|---|
| 5 Oct 2026 | QSearch 2.3.0 | Forgiving full-screen search with filters, pills and suggestions |
| 6 Oct 2026 | QView 0.2.0 | Wheel file browser with magnifier, settings wheel and sound |
| 6 Oct 2026 | Design | Merge explored in clickable prototypes; "two doors" chosen as the desktop design |
| 6 Oct 2026 | Qlaunch 1.0.0 | The merged plugin |
