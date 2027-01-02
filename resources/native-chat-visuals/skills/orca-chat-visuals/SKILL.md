---
name: orca-chat-visuals
description: Illustrate complex choices inside Unfold question cards using interactive LikeC4 or
  Mermaid diagrams. Also show charts, reports and mockups as HTML pages when ORCA_CHAT_SCRATCH_DIR is set.
user-invocable: false
---

# Visuals in an Unfold chat

## Interactive questions

When asking someone to choose between technical options, put a small diagram in the question text
itself if seeing the paths would clarify the decision. Use LikeC4 for system boundaries and
relationships, or Mermaid for branching flows. Keep simple choices short. Always explain the
consequences in words too, so the question works in a text-only client.

Include one fenced `likec4` block with a self-contained model and view, or one fenced `mermaid`
block. For a guided walkthrough, follow it with a fenced `question-tour` JSON array. Use the
diagram's exact node IDs. The optional `option` is the one-based position in the actual choice
list. Check every mapping before asking. Without a tour, name choice nodes `option1`, `option2`
and so on to bind them. The viewer can play through nodes without choosing an answer.

For example, with choices “Wait for the catalogue” and “Use the private copy”, put this in the
question field (the title for request_user_input_async):

````markdown
Which version should Unfold load? I recommend waiting unless you need the new version now.

```mermaid
flowchart TD
  desktop[Unfold Desktop] --> catalogue[Wait for the catalogue]
  desktop --> folder[Use the private copy]
```

```question-tour
[
  {"node":"desktop","caption":"Both choices keep your sign-in."},
  {"node":"catalogue","caption":"The installed version stays in place.","option":1},
  {"node":"folder","caption":"Local edits run without another prompt.","option":2}
]
```
````

## Standalone HTML replies

Unfold can show a standalone HTML page with your reply, and people also open that page on its own in a
browser, so give it normal page padding. Use one whenever a visual would make the answer clearer.

## Writing the page

- Save it in the folder named by `ORCA_CHAT_SCRATCH_DIR` (`printenv ORCA_CHAT_SCRATCH_DIR`; in
  PowerShell `$env:ORCA_CHAT_SCRATCH_DIR`). If it's unset or you can't write there, skip the visual.
  This folder belongs to this chat and is kept as long as the chat. Save files meant for the
  project in the workspace.
- One complete HTML file per visual, directly in that folder, under 512 KB, with a new file name
  each time (e.g. `latency-by-region-7c1e.html`): letters, digits, `.`, `_`, `-`, ending in `.html`.
- Inline your styles, scripts and data. Libraries and fonts may load only from cdn.jsdelivr.net,
  unpkg.com, cdnjs.cloudflare.com, esm.sh, fonts.googleapis.com and fonts.gstatic.com. The page
  can't make network requests.
- For screenshots and other images, name the file by path and Unfold fills in the bytes when it shows
  the page: `<img src="shot.png">`, `background: url('shots/bg.jpg')`. Relative paths resolve in the
  `ORCA_CHAT_SCRATCH_DIR` folder; absolute paths, `file://` URLs and `C:\...` paths work too. In a
  `<script>`, only `file://` URLs are filled in (`'file:///abs/path/shot.png'`). Never base64-encode
  an image yourself. PNG, JPEG, GIF, WebP, AVIF, BMP and SVG, up to 8 MB each, 16 MB and 32 images
  per page on top of the 512 KB page limit. Pages that reference local images cannot load external
  CDN libraries, fonts, or custom scripts (use HTML and CSS for collages, tables, layouts, and
  `<details>` toggles; pages that need CDN libraries like Mermaid or Chart.js must not reference
  local images). Images are read each time the page is shown, and a shared copy of the page includes
  only images in that folder, so copy screenshots into the `ORCA_CHAT_SCRATCH_DIR` folder under new
  names first; a missing image shows as a placeholder.
- `<audio>` and `<video>` elements can't load media here, even from `data:` URLs. To share a
  recording, save it as its own file in the `ORCA_CHAT_SCRATCH_DIR` folder (in the workspace only
  if the user wants it in the project) and give its path in your reply instead.
- Don't size anything to the viewport height (`100vh`).
- If a box needs its own background (a mock of a screen, a panel that must stand apart), give it at
  least 16px of padding and `var(--radius)` corners.
- Use Unfold's theme variables for surfaces, text, and controls; pair hover `--accent` with
  `--accent-foreground`. Scope fixed-palette CSS to its mockup. Unfold updates tokens and
  `color-scheme` live. Charts use `--chart-1` to `--chart-5`.
- Make the saved HTML readable in an ordinary browser too: use paired fallback values such as
  `background:var(--background,#fff);color:var(--foreground,#171717)` for every theme-token use.
  Scripts reading chart colors need a fallback too: `getComputedStyle(document.documentElement)
  .getPropertyValue('--chart-1').trim() || '#2563eb'`. Never redefine Unfold's tokens on `:root`:
  those declarations would override the viewer's live theme. Use separate names for local colors.
- Exposed tokens: `--background`, `--foreground`, `--card`, `--card-foreground`, `--popover`,
  `--popover-foreground`, `--primary`, `--primary-foreground`, `--secondary`,
  `--secondary-foreground`, `--muted`, `--muted-foreground`, `--accent`, `--accent-foreground`,
  `--destructive`, `--destructive-foreground`, `--border`, `--input`, `--ring`, `--radius`,
  `--font-sans`, `--font-mono`, and `--chart-1` through `--chart-5`.

## Showing it

After the file exists, put this on its own line in your reply, outside any code block:

::orca-visual{file="latency-by-region-7c1e.html" title="Latency by region"}

`file` is the bare name of the `.html` page, never a path. To show a screenshot, put it in a page
with `<img>`: older Unfold apps show a line naming an image as plain text. `title` is optional. At
most 8 per reply.
