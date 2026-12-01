# Qlaunch — instructions for agents

Qlaunch is an Obsidian plugin in plain JavaScript: `main.js`, `manifest.json`, `styles.css`. No build step and no dependencies; keep it that way.

## Source of truth

- **The code is the source of truth** for what Qlaunch does. If the PRD disagrees with the code, the PRD is wrong: fix it, or ask the owner whether the code is.
- **PRD:** `docs/product/prd.md` (English) is the source of truth. `docs/product/prd-pl.md` is its Polish translation. Change the English version first and update the Polish translation in the same change.
- When behaviour changes, update the PRD (and the README if users see the change) in the same commit.

## Git

- This repository is public. Commit and pull request titles are in English.
- Commit as `adamwaliszewski@users.noreply.github.com`, never a personal e-mail address.
- Never commit `data.json`: it holds a user's local plugin settings.
