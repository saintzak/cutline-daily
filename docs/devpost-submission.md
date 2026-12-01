# Devpost Submission Copy — CUTLINE

> Ready to copy-paste into the Devpost submission form for **Reddit's Game of the Day Hackathon** (`https://redditgameofday2026.devpost.com/`).  
> Author: `@saintzak` (`https://devpost.com/saintzak` | `https://github.com/saintzak`)

---

## Project name

`CUTLINE`

## Tagline / Elevator pitch (short description)

A 60-second daily precision paper-cutting game for Reddit where you slice three geometric sheets and compare your angle against the rest of the subreddit.

## Built with (tags)

`devvit`, `typescript`, `react`, `html5-canvas`, `hono`, `redis`, `tailwindcss`, `vite`, `web-audio-api`

---

## About the project (Main Devpost description)

### Inspiration

Most daily web games lean on text input: guessing five-letter words, typing trivia answers, or matching categories. Those formats work well, yet they all require a keyboard and feel slow when scrolling through a mobile Reddit feed with one thumb.

I wanted to build a daily game that feels tactile from the first second, works identically with a thumb swipe on mobile and a mouse drag on desktop, and gives a subreddit something visual to argue about in the comments. The visual direction comes from green self-healing Olfa cutting mats, ruled centimeter grids, and thick archival cardstock on a drafting desk.

### What it does

Every day at 00:00 UTC, CUTLINE deals the same three cardstock sheets to every player in a subreddit:

1. Sheet 01 is a clean 50/50 halving cut on an asymmetric silhouette (such as an Origami Wing, Bauhaus Bracket, or Swallowtail Pennant).
2. Sheet 02 asks for an uneven ratio like 30/70 or 35/65.
3. Sheet 03 stamps a crimson wax seal onto the cardstock. Cutting through the seal cracks it and deducts 15 percentage points, forcing you to look for a diagonal or shifted blade angle instead of slicing straight across the middle.

When you release a stroke, the paper splits physically along your exact line and shows both area percentages to 0.1%. Moments later, the mat reveals the **Subreddit Cut Cloud**: faint golden traces aggregated from everyone else in that subreddit who cut the same sheet today, paired with a dashed emerald optimal cut line. Right away you can see whether you joined the horizontal majority or spotted a sneaky diagonal angle.

At the end of the three sheets, CUTLINE shows a single studio scorecard with your average score, rank stamp, active streak, and subreddit standing. From that card, players can:

- Post a spoiler-free Markdown scorecard directly into the post comments with one click (showing accuracy bars and cutting style, never spoiling the exact winning angle).
- Equip an earned subreddit user flair tied to streak or accuracy milestones.
- Check the live daily subreddit leaderboard complete with Reddit Snoovatars.
- Open the 7-day Archive tab to practice previous daily issues without waiting for midnight UTC.

Logged-out visitors can still play the full daily game in guest mode without hitting login errors.

### How we built it

CUTLINE is built natively on Devvit Web (`0.15.6`) with React 19, TypeScript, Tailwind CSS, HTML5 2D Canvas, Hono, and Devvit Redis.

- **Exact concave polygon splitting (`src/shared/geometry.ts`)**: Standard convex polygon clipping leaves ugly zero-width bridges when slicing concave shapes like U-notches, swallowtail pennants, or stepped brackets. I wrote a bridge-free planar splitter using symbolic vertex perturbation and ordered Jordan-curve chord pairing, so concave shapes split cleanly into separate physical pieces while conserving exact area.
- **Deterministic daily generator with a 365-day soak test (`src/shared/daily.ts`)**: Sixteen parameterized polygon families are combined using an FNV-1a + Mulberry32 seed derived from the UTC date. Before locking Sheet 03's wax seal placement, the generator sweeps 72 angles with 22-step binary search to verify a clean seal-free solution above 99.4% accuracy exists. Automated unit tests run all 365 consecutive days (1,095 sheets) to verify area conservation and solvability.
- **Authoritative server scoring and privacy-safe Cut Cloud (`src/server/`)**: When a player finishes Sheet 03, the client sends the three cut line endpoints to `/api/submit`, and the Hono server recomputes every area and score from scratch using the shared geometry module. Each cut is quantized into a compact `(angleBucket, offsetBucket)` pair and incremented in a Devvit Redis hash (`hIncrBy`), keeping storage small and anonymous while rendering real-time community heatmaps.
- **Zero-asset 2D craft and procedural audio (`src/client/engine/`)**: The cutting mat is cached on an offscreen canvas at device pixel ratio for steady 60fps rendering. Paper-slice sounds, wax cracks, and accuracy chimes are synthesized live with the Web Audio API, so the bundle loads fast with zero external network fetches.

### Challenges we ran into

Placing the wax seal on Sheet 03 without creating unsolvable days turned out to be trickier than expected. My first version placed the seal near the polygon centroid, and the 365-day automated soak test caught several dates where a 45/55 target ratio made every valid cut graze the seal. Moving the placement logic to test candidate interior offsets against the optimal-cut solver fixed every failing seed while keeping the seal positioned to block obvious lazy cuts.

Another subtle detail was keeping both the inline 512px feed preview (`splash.html`) and the expanded game canvas (`game.html`) completely free of scrollbars on small mobile viewports. Using `100dvh`, `touch-action: none` on the canvas, and a `ResizeObserver` that sizes the cutting mat strictly to `min(width, height)` solved touch-drag conflicts across phone and desktop layouts.

### Accomplishments that we're proud of

- Every single one of 365 consecutive daily seeds passes automated solvability, wax-seal clearance, and area-conservation tests.
- The entire experience runs self-contained inside Reddit with zero external APIs, zero external links, and full guest-mode playability.
- The Subreddit Cut Cloud turns a solo 60-second skill check into a shared community moment that naturally pulls players into the comment section.

### What we learned

Designing specifically for Reddit posts changes how you pace a game. Inline feed cards need to communicate the whole premise in two seconds with live visuals rather than paragraphs of instructions, and post-game actions work best when they respect explicit user consent and fit naturally into Reddit threads, comments, and flairs.

### What's next for CUTLINE

After the hackathon concludes and the app goes through Reddit App Review, I plan to add weekly themed cardstock packs voted on by subreddit moderators, community-submitted custom silhouettes, and an opt-in daily reminder notification when a new issue drops at midnight UTC.

---

## Pre-submit Devpost checklist for `@saintzak`

- [ ] **App Listing URL**: `https://developers.reddit.com/apps/cutline-dailyyyy` (after `npx devvit upload` — keep **PRIVATE**, do **NOT** click Publish / App Review!)
- [ ] **Demo Post URL**: Public test subreddit (`< 200` members) + direct link to the live CUTLINE post (keep public until Dec 16, 2026!)
- [ ] **Public GitHub Repo URL** *(optional, recommended)*: `https://github.com/saintzak/cutline-daily`
- [ ] **Demo Video URL** *(strictly < 60s on YouTube/Vimeo)*: Recorded directly inside the live Reddit Demo Post
- [ ] **Developer Satisfaction Survey** (*for the $200 Feedback Award!*): Submit actionable Devvit SDK/docs feedback at `https://forms.gle/dW45UgK6SctevE756` before Dec 8, 2026 @ 6:00 PM PST!
