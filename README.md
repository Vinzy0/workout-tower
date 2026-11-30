# Tower

Tower is an installable web app for logging home-gym sets with one thumb and earning a tower block each week you hit your workout goal.

[Try the web app](https://vinzy0.github.io/workout-tower/) · [Get the Android debug APK](https://github.com/Vinzy0/workout-tower/releases/tag/apk)

**Solo project.** Vince designed the app, built the logging flow and streak tower, and set up Android packaging and CI.

**Stack.** React, TypeScript, Vite, Dexie (IndexedDB), and Capacitor. GitHub Actions deploys the web app to GitHub Pages and builds the Android APK from `main`.

## Run locally

With Node.js 24 LTS, run these commands from the repo root and open the local URL Vite prints.

```sh
npm ci
npm run dev
```

Run `npm test` to check the tower, stats, and data merge logic.

## Key decisions

- **One-thumb logging.** Weight and rep wheels reuse the exercise's last logged values when available, so repeating a set takes fewer inputs.
- **Local-first storage.** Dexie saves drafts and finished workouts on the device. Google Drive sync is optional and available on the web when configured.
- **A tower derived from workout history.** Finished sessions and goal changes are enough to rebuild the streak, including shields, cracks, and past towers.

The [study notes](docs/STUDY_NOTES.md) trace the code. See also the [Pastel Blocks design guide](DESIGN.md), [Google Drive setup](GOOGLE_SETUP.md), and [Android build guide](NATIVE_MIGRATION.md).

## What the AI got wrong

TODO for Vince. Add a verified example with the original mistake and the fix.
