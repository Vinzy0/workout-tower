# Tower

<img src="docs/banner.svg" width="100%" alt="Tower is a one-thumb home-gym logger that adds a block to your tower each week you hit your workout goal.">

Tower is an installable web app for logging home-gym sets with one thumb and earning a tower block each week you hit your workout goal.

[Try the web app](https://vinzy0.github.io/workout-tower/) · [Get the Android debug APK](https://github.com/Vinzy0/workout-tower/releases/tag/apk)

I designed and built this solo: the logging flow, the streak tower, workout drops, the card game, and Android packaging and CI.

**Stack.** React, TypeScript, Vite, Dexie (IndexedDB), and Capacitor. GitHub Actions deploys the web app to GitHub Pages and builds the Android APK from `main`.

**Android plugins.** I use `@capacitor/local-notifications` for scheduled drop reminders and `capacitor-widget-bridge` for the home screen widget.

## Run locally

With Node.js 24 LTS, run these commands from the repo root and open the local URL Vite prints.

```sh
npm ci
npm run dev
```

Run `npm test` to check the tower, stats, data merges, drop rules, and game balance.

## Key decisions

- **One-thumb logging.** Weight and rep wheels reuse the exercise's last logged values when available, so repeating a set takes fewer inputs.
- **Local-first storage.** Dexie saves drafts and finished workouts on the device. Google Drive sync is optional and available on the web when configured.
- **A tower derived from workout history.** Finished sessions and goal changes are enough to rebuild the streak, including shields, cracks, and past towers.
- **Workouts from a crate.** I can follow a weekly schedule, summon a drop anytime, or focus on a muscle still in the bag. Drops rotate exercises every season and show targets based on my last sets.
- **Loot for clearing the whole drop.** I pull a card when I log at least one set for every exercise in a drop. Weekly clears and muscle combos raise the crate's rarity, and training levels up the matching roles.
- **A team I can build and play.** I can collect 36 cards, swap and reorder my lineup, and watch it fight through the campaign. I can also chase a best floor in Endless Climb or earn extra pulls in Boss Rush in week 6 of a season.

See also the [Pastel Blocks design guide](DESIGN.md), [Google Drive setup](GOOGLE_SETUP.md), and [Android build guide](NATIVE_MIGRATION.md).
