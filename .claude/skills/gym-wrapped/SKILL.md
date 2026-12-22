---
name: gym-wrapped
description: Set up Gym Wrapped for this gym. A personal year-in-numbers film for every member, behind a private link, with a share card for Instagram Stories. Use when the owner types /gym-wrapped, or asks to set up, build, preview, test, upload or refresh their members' films.
---

# Gym Wrapped

You are helping a gym owner make a personal "year in numbers" film for every member: a swipe-up film on the member's phone, behind a private link, ending in a share card for Instagram Stories. The film is already built and tested. Your job is to set it up for THIS gym, with their data, and get it online.

The owner is not a developer. Talk in plain English. One step at a time: give a step, wait for them, then the next. Never hand them a list of jobs. Read `CLAUDE.md` in the kit folder first: its rules come before anything here.

If `settings.json` still says "Example Strength Club", this is a first run: start at step 1. Otherwise ask what they want to do (see step 11) and pick up from there.

## What's in the folder
| Path | What it is |
|---|---|
| `settings.json` | Everything about the gym: name, town, colour, class names, places, wording |
| `photos/` | Where the owner drops their own photos and logo, any file names |
| `data/` | Their session data goes here. `sample-*.csv` is made-up data to try first |
| `scripts/goteamup.mjs` | For gyms on TeamUp: reads the year's attended sessions with an API token |
| `scripts/names.mjs` | Lists the class and coach names in the session data, to suggest settings from |
| `scripts/import.mjs` | Session data → `private/members.json`. The column list is at the top of the file |
| `scripts/build.mjs` | Makes one small file per member in `site/w/` and the list of links in `private/links.csv` |
| `scripts/render.mjs` | Makes each member's share card picture in `site/c/` |
| `scripts/serve.mjs` | Local preview on this computer |
| `scripts/test-*.mjs` | Plays a film right through on pretend phones and reports faults |
| `scripts/trainerize.mjs` | Optional. Steps, food, app workouts and personal bests from ABC Trainerize |
| `scripts/trainerize-pages.js` | Optional, Trainerize without a key: runs inside the Trainerize website (owner signed in) and reads each client's steps and food graphs |
| `scripts/trainerize-pages.mjs` | Turns what was read from those pages into `data/extras.csv` |
| `site/` | The only folder that goes online |
| `START-HERE.html` | The owner's own guide |

## The steps

### 1. Check the computer
Do this before anything else, and tell the owner what you're checking in one line.
- **Node** (`node -v`, needs 18 or newer). It's the free program that runs the kit. If it's missing, don't try to install it yourself. Send them to **nodejs.org**, tell them to press the download button, open the file it downloads, and keep pressing Continue (it may ask for their computer password). Then they must **quit Claude completely and open it again**, or Claude won't see Node. When they're back they open the `gym-wrapped` folder in the Code tab and type `/gym-wrapped`. Tell them that before they quit.
- **Google Chrome.** If it's missing, send them to google.com/chrome.
- Then run `npm install` in the kit folder. Tell them it's fetching one small tool and takes under a minute.

### 2. Show them the sample first
Run `npm run sample`, then start the preview (`npm run preview`) and open `http://localhost:8787/<code>` using any file name in `site/w/` (not `gym.json`) as the code. Let them swipe through it. It uses made-up members. Tell them the sample shows every scene, including steps, food and personal bests, and that those three only appear in their own films if they do the optional step 7. Everything else comes from their booking system alone.

### 3. Connect their bookings
Do this before asking about the gym. The bookings already hold the gym's name and class names, so the owner only has to say "yes" or fix them.

Ask which booking system they use.

**TeamUp (goteamup.com).** They only need one thing: an M2M token.
1. In their TeamUp business dashboard they go to Settings, then Integrations, then API Integration, and make an M2M token set to **read-only**. TeamUp's help guide with pictures: https://support.goteamup.com/en/articles/14819895-creating-a-machine-to-machine-m2m-token
2. Copy `.env.example` to `.env` and open it for them. They paste the token after `TEAMUP_TOKEN=` and save. Ask them to put it in the file, not in the chat.
3. Run `node scripts/goteamup.mjs`. It only reads. It takes two or three minutes. It writes `data/sessions.csv`, `data/members.csv` and `data/teamup.json` (the gym's name, the address of their logo, and every class and coach name with how often it appears).

**Any other system.** Get an export of every session each member **attended** this year (not booked, not cancelled, not no-shows). Save it in `data/`. Write a small converter script (for example `scripts/convert-export.mjs`) that turns it into `data/sessions.csv` with the columns listed at the top of `scripts/import.mjs`. Don't edit their export by hand, so it can be re-run with a fresh export later. Times must be the gym's own clock time. `data/members.csv` (member, email, joined) is optional and powers the "member since" scene. If the system has an API they would rather connect, that works too: put any key in `.env`, never in a script. Then run `node scripts/names.mjs` to list the class and coach names.

### 4. Fill in `settings.json` with them
Don't show them the file. **Suggest first, ask second.** Anything you can read from their bookings, put to them as a yes-or-no. Only ask open questions for what you can't know. One thing at a time.

**Say what you found and ask "is that right?":**
- `gym`: from `data/teamup.json`. "I've got you as <name>. Is that how you want it on screen?"
- `classes`: up to four groups, made from the class names and counts. `match` is a list of words to look for in the class name; everything else is counted as "Other". Show your grouping in plain words with the numbers, for example "Strength (583 sessions), Conditioning (384), PT (11,479). OK?" Use short labels: they are shown big in the film.
- `notTraining`: class names that look like they aren't training (intro sessions, consultations, reviews, chats, socials). Name the ones you'd leave out and ask. Those rows are dropped.
- `coachNames`: show the coaches' first names as they'll appear and ask if anyone goes by a nickname, e.g. `{"gareth": "Gaz"}`.
- `year`: this year, unless they say otherwise.
- `timezone`: from their country and town, e.g. `Europe/London`. Don't ask unless it's unclear.

**Ask, because you can't know:**
- `town` (and `home`, the same unless they say otherwise) and `instagram` (with the @).
- `accent`: one bright colour as a hex code. It must be bright (one scene fills the screen with it, with black text on top). If their logo is on TeamUp or in `photos/`, take the colour from it and ask "this one?". If their brand colour is dark, suggest a brighter version and show them.
- `thanksFrom`: the sign-off in the credits, e.g. "From Sam, Jo and the whole team." Suggest one from the coach names.
- `teamCaption`: caption under the team photo. Suggest one.
- `motto`: the big line near the end. `lead` (small), `big` (one short word or number, huge), `word`, `outro`, and `intro` (shown first, over the `better.jpg` photo). Ask if the gym has a saying on the wall or one everyone knows. If not, set `"motto": null` and that scene is skipped.
- `currentMembersOnly`: for TeamUp. `true` makes films only for people with a live membership today. Ask which they want.
- `leaveOut`: anyone who should not get one (emails or full names).

**Work out yourself, then show them:**
- `places`: for the steps scene. Road miles from their town to 6 to 9 places members will know, nearest first, ending with something big (for the UK, Land's End to John o' Groats is 874). Each one is `[miles, "Name"]`. A third item replaces the wording "Further than <home> to <name>" when that would read badly.
- `cardFooter`: one short line on the share card. `{sessions}` is swapped for their number.
- `minSessions`: 5, unless they want it different. Members with fewer sessions get no film.
- `siteUrl`: leave empty until step 9.

### 5. Photos and logo
Ask the owner to drop their logo and six or so photos of the gym into the `photos` folder (or drag them into the chat). If `data/teamup.json` has a `logoUrl`, offer to fetch that logo for them and show it; they may still need a white version. Any file names. Look at each one yourself, choose which fits which slot, and tell them your picks. Then make the copies below: portrait, about 1080 wide, JPG, under about 400 KB each. Use what the computer has (`sips` on a Mac). Leave their originals alone.
| File to make | What to use |
|---|---|
| `site/assets/logo-white.png` | Their logo in white on a see-through background. If theirs is dark or on a solid block, ask for a white version |
| `site/film/open.jpg` | Opening shot behind the member's name. The gym at its best |
| `site/film/open.mp4` | Optional short silent clip for the opening, under 3 MB |
| `site/film/runway.jpg` | The gym floor, wide |
| `site/film/slot.jpg` | A class in full swing |
| `site/film/plates.jpg` | Kit close up: plates, bars, chalk |
| `site/film/better.jpg` | Their wall, sign or motto. Also sits behind the share card |
| `site/film/team.jpg` | The coaches. Shown once in the credits |
All are optional. Without them the film plays on a plain dark background, but it looks far better with them. Check the owner has the right to use each photo and that anyone in them is happy to be in it.

### 6. Import and check against reality
Run `node scripts/import.mjs` and tell them what it printed in plain English: how many members and sessions, what was left out and why, which class names fell into "Other".

**Then check it against reality.** Ask the owner to name three members they know well. Tell them each one's session count and ask if it sounds right. If it's wrong, find out why before going further.

### 7. Optional extras from a coaching app
Tell the owner plainly what they have so far and what this step adds, then let them choose. Don't push it.

**From the booking system alone** every member gets: sessions, favourite classes, usual slot, early starts, longest run, their coach, where they rank, member since, the whole gym's year, the credits and the share card. That is a complete film.

**ABC Trainerize adds more. There are two ways in. Ask which fits them, and say both plainly.**

| | A. Their API key | B. Reading the website in a browser |
|---|---|---|
| Who can use it | Only gyms on Trainerize's Studio or Enterprise plan, or with their paid FitMetrics add-on. The owner emails help@trainerize.com, asks for API access, signs their API agreement, and is emailed a Group ID and token. Allow a week or more. | Any Trainerize plan. Nothing to ask for. |
| Personal bests | Yes, whole year | No. The website only shows lifetime totals (the client's Badges page), not this year's. |
| Steps and days of food logged | Last 180 days only (Trainerize's limit). The film says "since <month>". | Whole year |
| App workouts | Last 180 days | No |
| Time | A few minutes | About 40 minutes for 150 clients |

Most gyms won't have a key, so B is the usual one. A gym with a key can do both: run A first, then B. B keeps the personal bests from A and replaces steps and food with the whole year.

**A. With a key.** They add `TRAINERIZE_GROUP_ID` and `TRAINERIZE_API_TOKEN` to `.env` themselves. Run `node scripts/trainerize.mjs`, then `node scripts/import.mjs` again. It only reads. Their help page: "Using API and Webhooks With ABC Trainerize". Members are matched by email, then exact name; anyone not matched just doesn't get these scenes.

**B. Reading the website.** Tested on Trainerize's web app in December 2026. Before you start, tell the owner three things and get a yes:
- It is slow: roughly 40 minutes for 150 clients. They can leave it running.
- Trainerize doesn't offer this as a feature and hasn't said it's OK. You will only look at their own clients' pages through the normal website, a few at a time. It is their account and their decision.
- You only read. You never change anything, and they sign in themselves. You never see or type their password.

Then:
1. You need a browser you can drive and they can sign in to (the Claude app's own browser, or Claude in Chrome). If you have neither, say so and stop. Never try to sign in for them or by script.
2. Open their Trainerize web address (it looks like `yourgym.trainerize.com`). They sign in. Go to **Clients**. The list often opens filtered to one trainer: ask them to press **Clear all** under Filters so every coaching client shows. Scroll to the bottom until no more rows appear.
3. Read `scripts/trainerize-pages.js` and run the whole file in that page with your browser's JavaScript tool. It adds `window.__gw`. Run `__gw.clients()`. Tell the owner how many clients it found and check that sounds right. Save the lines to `private/tz-clients.txt` (`id|Full Name`).
4. **Try three clients first.** `__gw.steps([id, id, id], <year>)`, then look at `__gw.state('steps')` every 20 seconds or so until `done` is true. Do the same with `__gw.food(...)` and `__gw.state('food')`. Open one of those clients' Progress > Steps page with the owner and check the number is believable. If all three time out, Trainerize has changed its pages: stop and tell the owner. Don't improvise another way in.
5. **Then everyone.** Steps in batches of about 50 ids, food in batches of about 25 (food is the slow one: it steps back a month at a time). After each batch, add the lines to `private/tz-steps.txt` and `private/tz-food.txt` so nothing is lost if the session drops. Run again any id whose line ends `TIMEOUT`, `SKIPPED`, `NOARROW` or `ERR`. `SIGNEDOUT` means ask the owner to sign in again.
6. Run `node scripts/trainerize-pages.mjs`. It writes `data/extras.csv` and lists anything that still needs reading. Then `node scripts/import.mjs` again. Tell the owner how many members got steps and how many got food.
7. Check three members' numbers with the owner before building.

Rules for B that don't bend: only the Clients list and each client's Steps and Nutrition graph pages. Never call Trainerize's API or the web app's own data addresses from a script or `fetch`. Never raise the number read at once. Never change a setting, message a client or sign out. Client names stay in `private/`. Do it in December or early January: the Steps graph only goes back 12 months, and the merge script will make the film say "since <month>" if January has dropped off.

**Any other app.** If it can export totals per member, shape them into `data/extras.csv` (columns at the top of `scripts/import.mjs`).

If they have none of these, skip this step. Those scenes simply don't appear.

### 8. Build, look, test
`npm run build` makes the films, the links list and every share card. Read the summary to them. Then open three films in the preview with the owner watching: their most regular member, someone in the middle, and someone who joined this year. Then run `npm test` (about six minutes). Fix anything it reports before going on.

### 9. Put it online
The owner makes their own free Netlify account (steps are in `START-HERE.html`). Then:
1. `npx netlify-cli login` opens their browser. They click Authorize.
2. Create a new site for this folder and link it (`npx netlify-cli sites:create`, then `npx netlify-cli link`). Suggest a name like `<gym>-wrapped`. If a command has changed, check `npx netlify-cli --help`.
3. First do a **draft** upload, which is free: `npx netlify-cli deploy --dir site`. Open the draft address it gives you with one member's code on the end, on the owner's own phone. Check sound (on iPhone they tap "Tap for sound"), the swipe, and the share card.
4. When they say it's right, ask, then go live: `npx netlify-cli deploy --prod --dir site` (15 credits).
5. Put the live address in `siteUrl` in `settings.json` and run `node scripts/build.mjs` again. `private/links.csv` now has every member's real link.
Tell them plainly: the free plan is 300 credits a month, each live upload is 15, and if credits run out the site pauses until next month. So upload as few times as possible.

### 10. Sending
`private/links.csv` has name, email, sessions and link. The owner sends each member their own link however they normally message members. Each link is personal, so never send one member another's. Offer to draft the message, in the owner's voice, and show it before anything is sent.

### 11. Later
- **Fresh numbers at the end of December:** run `node scripts/goteamup.mjs` again (or a new export and the converter), `npm run build`, test one film, ask, upload. Codes and links stay the same.
- **A member asks to be removed:** add them to `leaveOut`, build, ask, upload.
- **Something looks wrong on a real phone:** ask for the phone model, the browser and a screen recording before changing anything.

## Honest limits
- The tests use Chrome's engine. They can't copy a real iPhone or every Android. Always check on at least one real iPhone and one real Android before sending.
- Sound on iPhone only starts after a tap. That's Apple's rule.
- The share card works from Safari and Chrome. Inside some in-app browsers, sharing falls back to "press and hold to save".
- Coaches sometimes tick attendance days late. Pull the numbers again just before sending.
