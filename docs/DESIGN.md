# ExamTithi Design Tokens & Editorial System (Step 10)

> **Direction:** A calm, utilitarian, editorial notice board — like a printed university exam timetable crossed with a broadsheet bulletin. Information first, dense but readable, mobile-first on slow connections.
> **Strictly Banned:** Blue/purple/cyan neon, glowing or gradient backgrounds, glassmorphism, dark-mode neon, floating blobs, emojis as UI icons, generic 3-card SaaS heroes, and placeholder lorem ipsum.

---

## 1. Color Tokens (WCAG AA Verified on `#F6F3EC`)

| Token | Hex | Usage | Contrast vs `#F6F3EC` |
| --- | --- | --- | --- |
| `--bg-paper` | `#F6F3EC` | Primary page background (warm paper) | — |
| `--bg-surface` | `#FCFBF7` | Table / card / detail panel surface | — |
| `--bg-subtle` | `#EDE8DC` | Table header, date chip, filter bar | — |
| `--ink-primary` | `#1C1B19` | Headings, notice titles, primary text | `15.4:1` (AAA) |
| `--ink-muted` | `#5E5A51` | Metadata, secondary labels, timestamps | `6.1:1` (AA) |
| `--border-rule` | `#D9D3C5` | `1px` hairlines, table rows, dividers | — |
| `--accent` | `#1F5C3A` | Deep forest green (links, primary action, focus ring) | `7.3:1` (AAA) |
| `--accent-hover` | `#17462C` | Hover state for primary buttons/links | `9.6:1` (AAA) |
| `--status-open-bg` | `#E4EFE7` | Open window pill background | — |
| `--status-open-fg` | `#1B4D31` | Open window pill text | `7.9:1` (AAA) |
| `--status-soon-bg` | `#F6E9CE` | Closing soon (<= 7 days) pill background | — |
| `--status-soon-fg` | `#734900` | Closing soon pill text | `6.7:1` (AA) |
| `--status-closed-bg` | `#EAE6DC` | Closed / archived pill background | — |
| `--status-closed-fg` | `#4F4C44` | Closed / archived pill text | `7.2:1` (AAA) |

*(Alternative accent available on owner preference: Brick Red `#9A3B26`.)*

---

## 2. Typography & Script Support (SIL Open Font License 1.1)

- **Headings:** `Source Serif 4` (fallback `Georgia, serif`) — clear editorial hierarchy without decorative excess.
- **Body & UI:** `Noto Sans`, `Noto Sans Devanagari` (Hindi), `Noto Sans Gurmukhi` (Punjabi), fallback `system-ui, sans-serif` — ensures English, Hindi, and Punjabi notice titles render cleanly without tofu boxes.
- **Monospace / Dates / Codes:** `IBM Plex Mono` / `ui-monospace` with `font-variant-numeric: tabular-nums` so date columns and countdowns align vertically.

---

## 3. Layout, Accessibility & Performance Budget

- **Mobile-first:** Single-column notice list with date chips (`23 NOV`) and visible `Last date` countdowns on `< 768px`; crisp tabular notice board on `>= 768px`.
- **Keyboard focus:** `outline: 2px solid #1F5C3A; outline-offset: 2px;` on every interactive link, button, and filter control.
- **Performance budget (Next.js App Router):**
  - Server-rendered HTML (`RSC`), zero client-side data-fetching waterfalls on initial load.
  - Initial JS payload target: `<= 90 KB` gzipped per route.
  - Zero heavy animations, zero decorative raster images.
  - Target Lighthouse Mobile Performance `>= 95`, Accessibility `100`.
