# Gym Wrapped kit

This folder makes a personal "year in numbers" film for every member of a gym: a swipe-up film on the member's phone, behind a private link, ending in a share card for Instagram Stories.

**To set it up or change anything, follow the skill at `.claude/skills/gym-wrapped/SKILL.md`** (the owner can type `/gym-wrapped`). Read it in full before you do anything.

The owner is not a developer. Plain English. One step at a time.

## If you have just downloaded this kit for the owner
They pasted one line that asked you to download the kit and set it up. Carry straight on in the same chat: read the skill file above and start at its step 1. Don't ask them to start a new session or pick a folder.
- The zip unpacks as `gym-wrapped-kit-main`. Rename it to `gym-wrapped` in their Documents folder. If `gym-wrapped` is already there, don't overwrite it: ask whether to carry on with the one they have.
- Run every command from inside the kit folder.
- No `git` needed. Don't install developer tools to fetch the kit.

## Rules that don't bend
- **Member data stays on this computer.** Only `site/` ever goes online. It holds a first name and training numbers per member, behind a random code. Never upload `data/`, `private/`, `photos/` or `.env`. Never paste member data into a web search or any outside service.
- **Keys and tokens go in `.env`, typed in by the owner.** Never in a script, never in chat, never online.
- **Ask before every upload to Netlify.** Say what will go up. A live upload costs the owner 15 of their 300 free monthly credits.
- **Never send anything to members yourself.** You make the list of links. The owner sends them. If they ask you to write the message, show the exact words and wait for a yes.
- **Read only.** The TeamUp and Trainerize scripts only read. Never change anything in the owner's booking system or coaching app.
- **Their sign-ins are theirs.** If you read Trainerize through a browser (skill step 7), the owner signs in themselves. Never type a password, never sign out, and only look at the pages that step lists.
- **Don't guess with their numbers.** If something in the data looks odd, show them and ask.
- **Don't redesign the film.** It has been tested on small and large phones. Change wording through `settings.json`. If you must edit `site/index.html`, run `npm test` afterwards.
- **Never delete `private/codes.json`.** It holds each member's link code. Lose it and every link changes.
