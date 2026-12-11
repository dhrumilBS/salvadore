# Blog Image Studios: instructions for AI coding agents

This folder holds two separate image kits. Each one has its own design, its own rules and its own command. Never mix them.

| Blog | Folder | Rules | Command (run inside the folder) |
|---|---|---|---|
| botphonic.ai | `botphonic/` | `botphonic/AGENTS.md` | `node make-covers.mjs covers.txt` |
| healthray.com | `healthray/` | `healthray/AGENTS.md` | `node make-covers.mjs covers.txt` |

## Steps
1. Work out which blog the posts belong to from their URLs (botphonic.ai or healthray.com).
2. `cd` into that folder, then follow its `AGENTS.md` exactly. Its `covers.txt` and `covers/` output live inside that folder.
3. If posts from both blogs are given, do each folder separately and report them separately.

## Never
- Never edit `index.html` in this folder, or the studio files in either kit (`index.html`, `script.js`, `style.css`, and in `healthray/` also `fonts/` and `vendor/`). The only file you may edit is `healthray/library.js`, as its AGENTS.md says.
- Never draw, generate, resize or re-compress images yourself, and never use an image-generation model.
- Never use one blog's line format or styles for the other blog.

In Kiro, copy this file to `.kiro/steering/blog-image-studios.md`, and `botphonic/AGENTS.md` and `healthray/AGENTS.md` into the same folder, so all rules are always applied.
