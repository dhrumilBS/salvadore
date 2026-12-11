# Healthray featured image kit: instructions for AI coding agents

These instructions are for Kiro, Cursor, Codex, Windsurf, Claude Code or any assistant that can read files and run commands in this folder.
In Kiro, copy this file to `.kiro/steering/healthray-featured-images.md` so it is always applied.

## Goal
Make featured images for healthray.com/blog posts that match the existing set exactly.

## Never
- Never edit the studio (`index.html`, `script.js`, `style.css`) or anything in `fonts/` and `vendor/`. The image design (colours, shapes, layout, sizes, font) is locked inside the renderer in `script.js` and the bundled Mulish font.
- Never draw, generate, resize or re-compress images yourself, and never use an image-generation model.
- Never rename the output files.
- Never put a number or a directory row on an image unless a sentence or heading of the post states it.

## Steps
1. Read each post (its title, headings and the sentences with figures). If a post is already in `library.js` (same slug), do not choose again: copy its values from there, and the same values give the same image.
2. Read the first two entries of `library.js`: they are the newest posts on the blog. Do not use their styles for the newest new post, and do not give two posts in a row the same style.
3. For each post, add one line to `covers.txt` (create it if missing), newest post first:
   `URL | Post ID | Post title | Topic | Style | Detail | Evidence`
   Follow every rule in `PROMPT-for-ChatGPT.md`: the style order, the Detail format for each style, and Evidence copied word for word from the post. `covers-example.txt` shows the format.
4. Run:
   `node make-covers.mjs covers.txt`
   It needs Node 22 or newer and Chrome or Edge installed. No internet is needed. If no browser is found, set the `CHROME_PATH` environment variable to the Chrome or Edge program and run again.
5. The script writes `covers/featured-<post-id>-<slug>.webp` (or `featured-<slug>.webp` without a post ID), 1200 x 750 WebP under 100 KB, plus `covers/_image-index.csv` (file, post, alt text, category) and `covers/_library-lines.js`. It stops with a clear message if a line is wrong or an image would break the rules (for example a number with no evidence). Fix the line it names and run again.
6. Report back to the user: each file name, its size, its style and its blog category, and any "Note:" lines the script printed.
7. Only after the user confirms the images are live on the blog: paste the lines from `covers/_library-lines.js` at the TOP of the list in `library.js`. This is the only file you may edit.

## Checks before you finish
- One `.webp` per line in `covers.txt`, named `featured-<post-id>-<slug>.webp` from the post's URL slug.
- Every file is under 100 KB (the script enforces this).
- Every number and directory row is backed by the Evidence column or the title (the script enforces this).
- The topic matches the category badge the post has on the blog.
