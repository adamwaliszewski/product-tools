# Qlaunch

You don't remember what the note was called or where you put it. Press **Alt+Q** in Obsidian and type the first thing that comes to mind.

Qlaunch is one quiet full-screen launcher with two modes:

- **Search**: a field that forgives typos and missing diacritics, with your recently opened files under it. Every word can match the file name, an alias, a heading, a tag, the folder or the note text, and a result opens at the matching line.
- **Browse**: the whole vault on a wheel. Hover a folder and its contents open on the next ring out, with no clicks. It starts at the note you are in.

You never pick a mode first. Qlaunch opens in Search; Browse is one pointer move to the left edge, or ← in an empty field. Typing anything takes you back.

## Why

I built two plugins for my own vault of several thousand notes: QSearch for when I roughly know what a note says, and QView for when I roughly know where it lives. Two tools meant two hotkeys and one more decision before looking. Qlaunch merges them, and I now use it every day, mostly Search.

The reasoning behind each decision is in the [PRD](docs/product/prd.md) ([Polish version](docs/product/prd-pl.md)).

## Search syntax

| Type | To find |
|---|---|
| `home budget` | Notes where every word matches somewhere, typos forgiven |
| `"mortgage loan"`, `-archive` | An exact phrase; notes without a word |
| `@today`, `@last week`, `@7d`, `@september`, `@2026-10-03` | Notes edited then (`@created:` for the creation date) |
| `@todo` | Notes with unchecked tasks |
| `#finance`, `folder:Projects`, `type:pdf`, `status:done`, `link:Budget` | Tag, folder, file type, any property, links to a note |
| `-#archive` | A minus inverts any filter |
| `?` | The full cheat sheet |

Finished filters turn into pills under the field. Polish keywords work too (`@wczoraj`, `@zeszły miesiąc`).

## Keys

| Key | Search | Browse |
|---|---|---|
| Alt+Q | Open / close | Open / close |
| ↑ ↓ | Move through results | Move along the ring |
| Enter | Open at the matching line | Open the file |
| Ctrl/Cmd+Enter | Open in a new tab | Open in a new tab |
| Tab | Expand all matches in a note, or a folder | — |
| ← | Empty field: go to Browse | Parent folder |
| Esc | Step back, then close | Back to Search |

Change the hotkey in Obsidian's settings under Hotkeys, command "Qlaunch: Open / close".

## Phones and tablets

Qlaunch is a regular tab with Search only. The wheel needs a hovering pointer, which touch screens don't have.

## Install

Qlaunch is not in the community plugin list yet. To install it by hand:

1. Download `main.js`, `manifest.json` and `styles.css` from this folder.
2. Put them in `<your vault>/.obsidian/plugins/qlaunch/`.
3. In Obsidian, open Settings → Community plugins and enable **Qlaunch**.

Plain JavaScript, no build step, no dependencies, no network access.

## License

[MIT](LICENSE)
