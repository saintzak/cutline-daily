# Developer Feedback Survey: Draft Answers

Survey: https://forms.gle/dW45UgK6SctevE756. Deadline: Dec 8, 2026 at 6:00 PM PST.
Reddit username to enter: kuboyxxx.

**Read before pasting.** I rewrote these so they only describe things I actually ran into while building Cutline. The earlier draft made claims about the Devvit docs and schema that I had not verified, so I removed them. Where I could not know your real opinion, the answer is marked EDIT. Change those to what you honestly think: the feedback award rewards real, specific feedback.

---

1. How likely are you to recommend the developer platform (1-10)?
EDIT. Suggested: 8

2. Why?
Building with Devvit Web felt close to normal web development: a Vite client, a Hono server and built-in Redis were enough for a Canvas game with a leaderboard. The parts that slowed me down were around testing. I needed to write my own mock of the client library to preview the game outside Reddit, and a new playtest subreddit needed time before it could be made public.

3. Hackathon category you would like next?
Shared community games that a whole subreddit plays or builds together over several days.

4. How did you hear about the hackathon?
EDIT (your real answer).

5. Developer Experience rating (1-5)?
EDIT. Suggested: 4

6. Why?
The build was fast and `devvit upload` and `devvit playtest` worked as described. The gap was previewing. To check the 512px feed preview and the expanded view on phone-width screens, I wrote a separate Vite config that replaces `@devvit/web/client` with a mock. A built-in local preview of both views would have saved that time.

7. Documentation rating (1-5)?
EDIT. Only rate this from your own experience with the docs.

8. Why?
EDIT. Write one or two things you really found confusing. Do not copy claims about specific doc pages unless you open them and confirm them today.

9. Community and tech support rating (1-5)?
EDIT.

10. Why?
EDIT.

11. Plan to continue developing the project?
Yes

12. Why?
The daily puzzle engine is finished and tested for 365 days. I want to see how real subreddits play it, and add weekend sheets and more badges.

13. Database features you would want (was Redis enough)?
Redis was enough for what I built: a sorted set for the leaderboard, hashes for streaks, and counters for the cut statistics. Weekly or all-time totals would need me to keep extra keys myself. Simple ways to list or aggregate keys would make those features easier. EDIT if you hit other limits.

14. Open to a feedback session?
EDIT (Yes or No).

15. Username
kuboyxxx

16. What would excite you to start a new app?
A local emulator that shows the feed preview and the expanded view side by side, with a signed-in/signed-out switch and a view of what is stored in Redis.

17. Anything else?
When a game offers to set a user flair, it helps to know whether the subreddit has user flair turned on. Cutline shows an error message if the call fails. A way to check this first would make the experience smoother.
