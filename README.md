# Gym Wrapped kit

Every member of your gym gets a private link. They swipe up and watch their own year: sessions, favourite class, usual slot, their coach, and a card to share on their Story.

![Nine screens from the sample film](guide/sample-film.jpg)

You don't build anything. Claude does.

**New to all this? Follow the plain-English guide: https://awowen10-del.github.io/gym-wrapped-kit/**

## Three steps

**1. Paste one line.** Open the Claude desktop app, go to the Code tab, and paste this:

```text
Download https://github.com/awowen10-del/gym-wrapped-kit/archive/refs/heads/main.zip and unzip it into a new folder called gym-wrapped in my Documents folder. Then read the CLAUDE.md file inside it and take me through setting up Gym Wrapped for my gym, one step at a time.
```

**2. Answer its questions.** First your sessions: on TeamUp that's one read-only token from your dashboard, on anything else an export of this year's attended sessions. Claude then reads your gym's name and class names from the bookings and asks "is this right?". After that it only needs your town, Instagram, brand colour, logo and photos.

**3. Put it online and send the links.** Claude checks the numbers with you, tests the film, puts it online on your own free Netlify account, and gives you a list with every member's own link. You send the links.

To come back another day, open the `gym-wrapped` folder in the Code tab and send `/gym-wrapped`.

Open `START-HERE.html` in the folder for the full guide.

## What your members get

| In the film | What it needs |
|---|---|
| Sessions, favourite classes, usual slot, early starts, longest run, their coach, where they rank, member since, the whole gym's year, the credits and the share card | Your booking system. Nothing else |
| Steps and days of food logged, whole year | Optional. ABC Trainerize, any plan. Claude reads them off the Trainerize website while you're signed in |
| Personal bests | Optional. ABC Trainerize, only with an API key from them |

### If you use ABC Trainerize

There are two ways to add its numbers. Most gyms will use the first.

**1. Let Claude read the website.** Works on any Trainerize plan. You sign in to Trainerize yourself, and Claude opens each client's Steps and Food pages one after another and notes the numbers. It only looks. About 40 minutes for 150 clients. It gives steps and food logging for the whole year. It can't give personal bests, because the website only shows lifetime totals. Trainerize doesn't offer this as a feature and hasn't said it's OK, so it's your call. Paste this into Claude after it has built your films from your bookings:

> I use ABC Trainerize. Add my clients' steps and food logging for the whole year to the films by reading them from the Trainerize website (the browser way in step 7 of the gym-wrapped skill). Open Trainerize in your browser and let me sign in myself. Only read. Never change anything. Go slowly. Check three clients' numbers with me before you add them.

**2. Ask Trainerize for an API key.** You need their Studio or Enterprise plan, or their paid FitMetrics add-on. Email help@trainerize.com, ask for API access, sign their agreement, and they email you a key. Allow a week or more. It gives personal bests for the whole year, but only the last 180 days of steps and food, so the film says "since June".

You can do both: the key for personal bests, the website for the whole year of steps and food.

## What you need

- The Claude desktop app, on a paid plan
- Google Chrome
- Node, a free program that runs the kit (nodejs.org). Claude checks for it and tells you if it's missing
- Your logo and about six photos of the gym (optional, but it looks much better with them)
- A free Netlify account. Claude tells you when to make it

## Your members' data

Your member list, sessions and any tokens stay on your computer. Online, each film holds a first name and training numbers behind a random code, and nothing else. You are responsible for your own members' data.
