# Devpost Submission Copy: Cutline

Copy into the Devpost form for Reddit's Game of the Day Hackathon. Every claim below was checked against the code or run in the real app. Author: @saintzak.

## Project name

Cutline

## Tagline

A daily paper-cutting game for Reddit. Draw one straight line per sheet, then see where everyone else cut.

## Built with

devvit, typescript, react, html5-canvas, hono, redis, tailwindcss, vite, web-audio-api

## Links to fill in

- App listing: https://developers.reddit.com/apps/cutline-dailyyyy (leave it private, do not click Publish)
- Demo post: link to the Cutline post in r/cutline_dailyyyy_dev (the subreddit must stay public until Dec 16, 2026)
- Code: your public GitHub repo link
- Video: upload `recordings/cutline-demo-final.mp4` (41 seconds) to YouTube or Vimeo, then paste the link

---

## About the project

### Inspiration

Most daily games ask you to type. That is slow with one thumb on a phone feed. I wanted a daily game with one input, a drag, that feels the same on a phone and on a desktop and gives a subreddit something to compare and talk about. The look comes from a green self-healing cutting mat, a ruled centimeter grid and thick cardstock.

### What it does

Every day at 00:00 UTC everyone in a subreddit gets the same three sheets of paper. You drag one straight line across each sheet to split it into a target ratio.

1. Sheet 1 is always a 50/50 split, so a new player can score well on the first try.
2. Sheet 2 asks for an uneven ratio such as 35/65.
3. Sheet 3 has a wax seal on the paper. Cutting through it costs 15 points, so you have to find another angle.

When you let go, the sheet splits along your exact line and shows both areas to 0.1%. A dashed line shows the best possible cut. Faint lines show where other people in the subreddit cut that sheet. After a cut, a short line tells you how your cut compares: for example, how many people cut the same way, or a hint to slide the line toward the larger or smaller piece. A cut that is both accurate (95% or better) and rare (a quarter of the subreddit or fewer cut that way) earns a Lone Blade badge.

After sheet 3 you get a scorecard with your average accuracy, rank title, streak, subreddit rank and the day's leaderboard. From it you can:

- Post a spoiler-free result to the post's comments. It is posted only when you press the button. The card shows one square per sheet, the accuracy of each cut, and a question for replies.
- Equip a subreddit user flair that you earned through streaks or accuracy.
- Open the Archive and practice any of the last seven days.
- Replay the day's sheets in unranked practice. Practice never touches the leaderboard or your streak.
- Unlock the Master Cut with a 95% average: one extra, harder sheet with a small target ratio and a wax seal. It is unranked.

Players who are not signed in can play everything. They just don't get a streak or a leaderboard spot.

### How I built it

Cutline is a Devvit Web app (0.15.6) using React 19, TypeScript, Tailwind CSS, HTML5 Canvas, Hono and Devvit Redis.

- **Geometry** (`src/shared/geometry.ts`): a polygon splitter that handles concave shapes, so a cut that passes through a notch gives separate pieces and the two areas still add up to the original sheet.
- **Daily puzzles** (`src/shared/daily.ts`): sixteen shape families are chosen with a seed made from the UTC date. The server and the client generate identical sheets. A test runs 365 days in a row and checks that each of the three sheets can be cut at 99.4% or better without touching the seal. A second test does the same for the Master Cut.
- **Scoring on the server** (`src/server/`): the client sends only the cut lines. The server recomputes every area and score with the same shared code, so the numbers on the leaderboard can't be faked from the browser.
- **Cut Cloud**: each cut is rounded into an (angle, offset) bucket and counted in a Redis hash. Only counts are stored, not who cut where.
- **Audio and drawing**: the cutting mat is drawn once on a hidden canvas and reused. Slice and wax-crack sounds are made with the Web Audio API, so the app loads no outside files and makes no outside network requests.

### Challenges

Placing the wax seal without creating a day nobody can solve was the hardest part. My first version put the seal near the center, and the 365-day test found dates where every good cut touched it. I changed the placement to test candidate positions against the best-cut solver. The test now passes for every day.

The second challenge was layout. The feed preview and the expanded game both had to fit a phone without scrolling or a drag turning into a page scroll. Sizing the canvas to the smaller side of its container and turning off touch panning on it fixed this.

### What I'm proud of

- All 365 daily seeds pass the solvability, seal and area checks.
- The whole game runs inside Reddit with no external requests.
- It plays the same with a thumb or a mouse, and a first-time player needs no instructions.

### What I learned

A game in a Reddit feed has about two seconds to explain itself. The post preview has to show the challenge, not describe it. Actions that write to the community, like a comment or a flair, work best when the player presses a button for them.

### What's next

Cutline needs real players to shine, because the Cut Cloud and leaderboard get better as more people cut. After the contest I want to run it in a few communities and see which ideas players respond to: weekend sheets, moderator-picked shapes, and more badges.

---

## Pre-submit checklist

- [ ] App listing URL (private app, not published)
- [ ] Demo post URL in a public subreddit under 200 members
- [ ] Public GitHub repo URL
- [ ] Video link (under 60 seconds)
- [ ] Developer survey submitted before Dec 8, 2026 at 6:00 PM PST: https://forms.gle/dW45UgK6SctevE756
