# Cutline

A daily paper-cutting game for Reddit. Everyone in a subreddit gets the same three sheets of cardstock each day. Draw one straight line across each sheet to split it into the target ratio, then see where the rest of your community cut.

Built with Devvit Web for Reddit's Game of the Day Hackathon.

## Who it's for

Anyone who scrolls Reddit and wants a one-minute game with one input: drag a line. It works with a thumb on a phone or a mouse on desktop. No reading, no typing, no account needed to play.

## How to play

1. Open a Cutline post and tap **Play**.
2. Each sheet shows a target split, such as 50/50 or 30/70.
3. Drag a straight line across the paper and let go. The sheet splits along your line and shows both areas to the nearest 0.1%.
4. After each cut, two overlays appear: faint lines where other people in the subreddit cut that sheet, and a dashed line showing the best possible cut.
5. Sheet 3 has a wax seal on the paper. Cutting through it costs 15 points, so you have to find another angle.
6. After the third sheet you get a scorecard with your average accuracy, a rank, your streak, and the subreddit leaderboard.

Taps that miss the paper are ignored, so a stray touch never costs you a cut.

**Lone Blade.** A cut that scores 95% or better and that a quarter of the subreddit or fewer chose earns a Lone Blade badge.

**Practice and Master Cut.** After your ranked run you can replay the day unranked. A 95% daily average unlocks the Master Cut, one harder bonus sheet that is never ranked.

## What happens on Reddit

- A new post goes up every day at 00:00 UTC, and every sheet is the same for everyone that day.
- You can post a spoiler-free result to the thread's comments. It only happens when you press the button.
- Streaks and accuracy milestones unlock user flair. It is applied only when you press **Equip Sub Flair**.
- The leaderboard shows the day's top players in the subreddit.
- The **Archive** tab lets you practice the last seven days.
- Visitors who aren't signed in can play the whole game. They just don't get a streak or a leaderboard spot.

## For moderators

1. Install Cutline in your subreddit. It creates the first daily post automatically.
2. To make a post at any time, open the subreddit menu and choose **Create Today's Cutline Post**.
3. To let players equip flair, turn on user flair in Mod Tools under Look and Feel.

Cutline makes no outside network requests. Scores, streaks and cut statistics are stored in Reddit's built-in Devvit storage for your subreddit.

## Scoring

Accuracy is measured from the real area on each side of your cut.

| Accuracy | Label |
| --- | --- |
| 99.6% and up | Perfect |
| 98.0% to 99.5% | Razor |
| 94.0% to 97.9% | Clean |
| 85.0% to 93.9% | Solid |
| Below 85.0% | Rough |

Your daily score is the average of the three sheets. Daily ranks, from best to lowest: Master Surgeon (98.5%+), Razor Sharp (96%+), Clean Craft (92%+), Steady Hand (85%+), Rough Trim.

Every daily puzzle is generated from the UTC date and checked by the test suite: for the next 365 days, each sheet has a cut above 99.4% that avoids the wax seal.

## Development

Requires Node 22.12 or newer.

```bash
npm install
npm run test:types
npm run lint
npm run test:unit
npm run build
```

To preview the screens locally with a mock backend: `npm run dev:local`.

To try it on Reddit, log in with `npx devvit login`, run `npx devvit upload`, then `npx devvit playtest <your-test-subreddit>`.

## License

MIT. See [LICENSE](LICENSE).
