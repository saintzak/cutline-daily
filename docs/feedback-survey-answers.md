# Developer Feedback Survey — Ready-to-Paste Answers ($200 Feedback Award)

> **Survey Link**: https://forms.gle/dW45UgK6SctevE756  
> **Deadline**: December 8, 2026 @ 6:00 PM PST  
> **Tip**: Paste your exact **Reddit username** in the username question so Reddit can verify eligibility for the $200 Most Valuable Feedback prize.

---

### 1. How likely are you to recommend Reddit's Developer Platform to another dev? (1-10)
`8`

### 2. Why or why not?
`Devvit Web 0.15 with @devvit/start/vite and Hono feels much closer to normal web development than the older Blocks API. Building a custom 60fps HTML5 Canvas game with a real server backend and built-in Redis worked quickly once the template structure was clear. The main friction keeping it from a 10 is documentation drift between older 0.12-0.14 guides and the current 0.15 config-file.v1.json schema, plus having no official offline local preview mode for testing mobile inline viewports before uploading.`

### 3. If we ran another Hackathon, what would you like the category to be?
`Asynchronous multiplayer / co-op subreddit games (where a whole community builds, defends, or solves one shared board together over a week)`

### 4. How did you hear about the hackathon?
`Dev Post`

### 5. Developer Experience — Rating (1-5)
`4`

### 6. Why did you choose this rating?
`Three concrete things stood out during development of CUTLINE on Devvit 0.15.6: (1) vite build with @devvit/start/vite is genuinely fast (~500ms for both client entrypoints and the bundled server CJS). (2) However, reddit/devvit-template-react sets "engines": { "node": ">=24.0.0" } in package.json even though @devvit/start 0.15.6, Vite 8, and devvit 0.15.6 all run cleanly on Node 22 LTS, which can confuse devs on Node 22. (3) Testing inline splash layouts (512px tall) across narrow mobile widths (360px) required writing a separate local Vite config and mocking @devvit/web/client because there is no built-in local preview harness that simulates Reddit's inline vs expanded frame locally.`

### 7. Documentation — Rating (1-5)
`3`

### 8. Why did you choose this rating?
`Several doc pages still conflict with the live 0.15.6 JSON schema at developers.reddit.com/schema/config-file.v1.json. For example: (1) Docs examples still show "inline": true under post.entrypoints.default, while config-file.v1.json marks "inline" as deprecated. (2) Docs describe permissions.reddit.asUser as required for user-attributed comments, while the live schema description for asUser says "These are not currently in use, please set scope to 'user' instead". (3) The "Building for Logged Out Players" link in the sidebar currently returns 404 at /docs/guides/best-practices/building-for-logged-out-players. Adding a live schema-verified example for Devvit 0.15.6 covering post.entrypoints, logged-out context handling, and runAs: 'USER' fallback behavior during private playtest would save devs hours.`

### 9. Community and Tech Support — Rating (1-5)
`4`

### 10. Why did you choose this rating?
`r/Devvit and the official template repositories on GitHub (like reddit/devvit-template-react) are helpful references, and the hackathon rules were clear about keeping apps private instead of flooding App Review. More pinned 0.15 migration notes in r/Devvit when schema fields change would make troubleshooting even faster.`

### 11. Do you plan on continuing to develop your project?
`Yes`

### 12. Why or why not?
`CUTLINE has a deterministic 365-day puzzle engine already tested and ready. After the hackathon ends, I want to submit it to App Review, add moderator-voted weekly cardstock themes, and support optional daily notifications for returning players.`

### 13. What database features would you like to see on Devvit? (Was Redis sufficient for your needs?)
`Redis worked well for daily ZSET leaderboards, streak hashes, and quantized cut-angle histograms (hIncrBy). The biggest limitation is the lack of key listing/scanning and relational queries when building multi-day analytics, weekly/all-time rollups, or archive completion tracking across hundreds of days. A lightweight managed SQLite or tabular document store scoped per subreddit installation (with simple indexed queries and automatic pagination), or native Redis secondary indexing + batch pipeline helpers, would make daily and progression-heavy games much cleaner to maintain.`

### 14. Would you be open to joining us for a feedback session?
`Yes` *(or `No` if you prefer not to do a call — both are eligible for the $200 Feedback Award as long as you provide your Reddit username below)*

### 15. What is your username (please share this to be eligible for the feedback award)
`kuboyxxx`

### 16. What would get you most excited to start working on a new app?
`A first-party local emulator command (e.g. "devvit dev --local") that renders both the 512px inline feed frame and expanded modal side-by-side at mobile and desktop sizes with an in-memory Redis inspector and logged-out user toggle, so iteration takes seconds before pushing to a live playtest subreddit.`

### 17. Please share anything else you would like for the team to know
`Thank you for clarifying upfront not to submit hackathon entries to App Review. Also, exposing a built-in helper or clearer guide for safe user-flair equipping (including checking whether a subreddit has user flair enabled before calling setUserFlair) would help daily games offer cleaner streak rewards without unexpected permission errors.`
