# Tower: Workout Drops PRD (v1 to v3)

Repo: `Vinzy0/workout-tower` · Owner: Vince · Builder: Vince's coding agent, solo, sequential sprints · Date: 2026-12-02

**Revision 3 (same day):** v3 is now a card game. Cleared drops pull cards; each card shows universal stats (Lv, ATK, DEF, HP) and has one automatic skill; training levels the card's role; era and duplicate stars scale cards; worlds have twists; three modes (Campaign, Boss Rush, Endless Climb). v2 adds Golden drops and a season recap. v1 is unchanged.

Read `AGENTS.md` and `DESIGN.md` before any UI work. Every rule in `DESIGN.md` applies unless Section 3 of this doc overrides it.

---

## 0. What changes in the existing app

| Area | Today | After this PRD | Net effect |
|---|---|---|---|
| How a workout starts | Pick a preset from the Start sheet | A **drop** (3 to 4 random exercises) arrives on random days, or I summon one. Presets stay as a secondary "Free workout" | No planning needed |
| Weekly goal | `GoalChange.goal`, any number, default 2 | Same field, now only 2 to 5, shown as a **mode** (Chill 2, Steady 3, Grind 4, Hardcore 5). Changes apply from next Monday | Same tower logic, new labels |
| Tower block material | By streak height: `materialFor(n)` (1-4 wood, 5-8 stone, 9-12 iron, 13-20 gold, 21+ diamond) | By **workouts finished that week**: 2 or fewer wood, 3 stone, 4 iron, 5 gold, 6+ diamond. Streak milestones (4, 8, 12, 20, 52) still celebrate | The tower shows effort per week, not just streak length |
| Exercise library | 6 groups incl. "Arms", has cable/barbell moves Vince can't do | 8 muscles (Arms split into Biceps and Triceps), gear-filtered drop pool of 50 exercises, rep ranges, compound flag, form video link, easier version | Drops only deal moves Vince can actually do |
| Session | `presetId` only | Adds optional `dropId` | Drop sessions are normal sessions |
| Data dump | `version: 1` | `version: 2`, adds `drops` | Old dumps still import |
| New screens | none | Drop reveal (loot crate), Team tab, Card collection | |
| Game | none | Card game: cleared drops pull cards, training levels their roles, a lineup of 4 cards auto-battles skeletons and up | Training shows up as card strength |

---

## 1. Vision

**One line:** Tower drops a random 3-exercise workout on random days, I clear it to pull a card, and my cards only get stronger when I actually train.

Vince has trained for about a year but not consistently, because planning is the step he skips. Tower removes planning (random drops), keeps training balanced (a Tetris-style muscle bag), pushes progressive overload (last time vs target), and gives a reason to open the app every week (loot crates, a card collection whose stats come from the muscles he trains). It is a personal app first.

---

## 2. Core features

### 2.1 Muscles and the exercise pool

Eight muscles: `chest`, `back`, `shoulders`, `biceps`, `triceps`, `quads`, `hams`, `core`. (`hams` means hamstrings and glutes, plus calves.)

Gear Vince owns (all on by default): `dumbbells` (adjustable, up to 40 kg each), `bench` (adjustable incline), `pulldown` (a lat pulldown station, high pulley only, no low pulley), `pullupBar`, `dipStation` (dip bars plus captain's chair back pad), `abWheel`. Gear is a checklist in Profile settings. An exercise enters the drop pool only if every item in its `needs` is owned.

Rep ranges: compounds 8 to 12, isolation 10 to 15, pull-ups and chin-ups 5 to 10, core 10 to 15, timed holds 30 to 60 s (stored as reps = seconds).

**Drop pool (50 exercises).** `C` = compound. `Status`: keep = existing library id, NEW = add to `LIBRARY`, MOVE = existing id with a new muscle.

| id | Name | Muscle | C | Needs | Reps | Easier version | Status |
|---|---|---|---|---|---|---|---|
| lib-db-bench-press | DB bench press | chest | C | dumbbells, bench | 8-12 | Lighter dumbbells, pause at the bottom | keep |
| lib-incline-db-press | Incline DB press | chest | C | dumbbells, bench | 8-12 | Lower incline (15 to 30 degrees) | keep |
| lib-db-floor-press | DB floor press | chest | C | dumbbells | 8-12 | Lighter dumbbells | keep |
| lib-push-up | Push-up | chest | C | (none) | 8-15 | Hands on the bench (incline push-up) | keep |
| lib-chest-dip | Chest dip | chest | C | dipStation | 6-12 | Feet on the floor, partial range | NEW |
| lib-db-fly | DB fly | chest |  | dumbbells, bench | 10-15 | Bend the elbows more | keep |
| lib-pull-up | Pull-up | back | C | pullupBar | 5-10 | Slow 5 s lowering only (negatives) | keep |
| lib-chin-up | Chin-up | back | C | pullupBar | 5-10 | Negatives | keep |
| lib-lat-pulldown | Lat pulldown | back | C | pulldown | 8-12 | Lighter stack | keep |
| lib-one-arm-db-row | One-arm DB row | back | C | dumbbells, bench | 8-12 | Lighter dumbbell | keep |
| lib-chest-supported-db-row | Chest-supported DB row | back | C | dumbbells, bench | 8-12 | Lighter dumbbells | NEW |
| lib-db-pullover | DB pullover | back |  | dumbbells, bench | 10-15 | Lighter dumbbell, shorter range | keep |
| lib-straight-arm-pulldown | Straight-arm pulldown | back |  | pulldown | 10-15 | Lighter stack | NEW |
| lib-db-shoulder-press | DB shoulder press | shoulders | C | dumbbells, bench | 8-12 | Seated with back support | keep |
| lib-arnold-press | Arnold press | shoulders | C | dumbbells, bench | 8-12 | Plain seated press | keep |
| lib-pike-push-up | Pike push-up | shoulders | C | (none) | 6-12 | Hands on the bench, feet on the floor | MOVE (was Chest) |
| lib-lateral-raise | Lateral raise | shoulders |  | dumbbells | 10-15 | Lighter, bent elbows | keep |
| lib-face-pull | Face pull | shoulders |  | pulldown | 10-15 | Kneeling, lighter stack | keep |
| lib-chest-supported-rear-delt-fly | Chest-supported rear delt fly | shoulders |  | dumbbells, bench | 10-15 | Lighter | NEW |
| lib-incline-y-raise | Incline Y-raise | shoulders |  | dumbbells, bench | 10-15 | No weight | NEW |
| lib-shrugs | Shrugs | shoulders |  | dumbbells | 10-15 | Lighter | keep |
| lib-db-curl | DB curl | biceps |  | dumbbells | 10-15 | Lighter | keep |
| lib-hammer-curl | Hammer curl | biceps |  | dumbbells | 10-15 | Lighter | keep |
| lib-incline-db-curl | Incline DB curl | biceps |  | dumbbells, bench | 10-15 | Higher incline | NEW |
| lib-concentration-curl | Concentration curl | biceps |  | dumbbells, bench | 10-15 | Lighter | keep |
| lib-dips | Dips | triceps | C | dipStation | 6-12 | Bench dips | keep (was Arms) |
| lib-diamond-push-up | Diamond push-up | triceps | C | (none) | 6-12 | On the knees | MOVE (was Chest) |
| lib-close-grip-db-press | Close-grip DB press | triceps | C | dumbbells, bench | 8-12 | Lighter | NEW |
| lib-cable-triceps-pushdown | Cable triceps pushdown | triceps |  | pulldown | 10-15 | Lighter stack | keep |
| lib-cable-overhead-triceps-extension | Cable overhead triceps extension | triceps |  | pulldown | 10-15 | Lighter stack | keep |
| lib-db-skull-crusher | DB skull crusher | triceps |  | dumbbells, bench | 10-15 | Lighter | keep |
| lib-triceps-kickback | Triceps kickback | triceps |  | dumbbells, bench | 10-15 | Lighter | keep |
| lib-goblet-squat | Goblet squat | quads | C | dumbbells | 8-12 | Bodyweight squat to the bench | keep |
| lib-bulgarian-split-squat | Bulgarian split squat | quads | C | dumbbells, bench | 8-12 | Split squat with the back foot on the floor | keep |
| lib-db-lunge | DB lunge | quads | C | dumbbells | 8-12 | Bodyweight reverse lunge | keep |
| lib-db-step-up | DB step-up | quads | C | dumbbells, bench | 8-12 | No weight, lower step | keep |
| lib-jump-squat | Jump squat | quads | C | (none) | 10-15 | Bodyweight squat, no jump | keep |
| lib-db-romanian-deadlift | DB Romanian deadlift | hams | C | dumbbells | 8-12 | Lighter, shorter range | keep |
| lib-single-leg-rdl | Single-leg RDL | hams | C | dumbbells | 8-12 | Hold the bench for balance | NEW |
| lib-bench-hip-thrust | Bench hip thrust | hams | C | dumbbells, bench | 8-12 | Glute bridge on the floor | NEW |
| lib-glute-bridge | Glute bridge | hams |  | (none) | 10-15 | Smaller range | keep |
| lib-db-calf-raise | DB calf raise | hams |  | dumbbells | 10-15 | No weight | keep |
| lib-captain-s-chair-knee-raise | Captain's chair knee raise | core |  | dipStation | 10-15 | Smaller range | NEW |
| lib-hanging-leg-raise | Hanging leg raise | core |  | pullupBar | 10-15 | Hanging knee raise | keep |
| lib-ab-wheel-rollout | Ab wheel rollout | core |  | abWheel | 8-12 | From the knees, short range | NEW |
| lib-cable-crunch | Cable crunch | core |  | pulldown | 10-15 | Lighter stack | NEW |
| lib-plank-reps-seconds | Plank (reps = seconds) | core |  | (none) | 30-60 | On the knees | keep |
| lib-russian-twist | Russian twist | core |  | dumbbells | 10-15 | No weight | keep |
| lib-db-side-bend | DB side bend | core |  | dumbbells | 10-15 | Lighter | keep |
| lib-dead-bug | Dead bug | core |  | (none) | 8-12 | Arms only, feet stay down | NEW |

Counts: chest 6, back 7, shoulders 8, biceps 4, triceps 7, quads 5, hams 5, core 8 = **50**.

Ids come from the existing `slug()` of the name, so new names must produce exactly the ids above (the apostrophe in "Captain's" becomes `-s-`).

**Not in the pool** (kept in `LIBRARY` with `pool: false` so history and presets still resolve): Rear delt fly, Front raise, Upright row, Cable lateral raise, Inverted row, Superman, Renegade row, Seated cable row, Cable curl, Preacher curl (EZ bar), Overhead triceps extension, Bodyweight squat, Crunch, Mountain climber, Bicycle crunch. Never delete a library id: sessions reference them.

Muscles with **no compound** in the pool: biceps, core. Every other muscle has at least one.

### 2.2 Drops

A **drop** is a small workout: a list of exercises with a target set count. Three kinds:

| Kind | Trigger | Expires | Notes |
|---|---|---|---|
| `scheduled` | Lands on the week's scheduled days (2.3) | Unopened at 23:59 local: gone, no record, bag untouched | +5 points on the rarity luck roll (2.7) |
| `summon` | "Summon a drop" button, any time | Never (it is opened immediately) | Normal luck |
| `focus` | Pick a muscle in the Focus sheet, or the "Train it now" button on a lost battle | Never | That muscle plus the rest drawn normally |

Rules:

1. Only one drop can be open (opened, not finished) at a time. Starting another asks "Discard your unfinished workout and start this one?" (existing `ask()` pattern). Discard soft-deletes the session and the drop; drawn muscles return to the bag because the bag is derived only from **cleared** drops.
2. **No rerolls.** Each exercise card shows an "Easier version" line (from 2.1). The easier version is logged under the same exercise.
3. **Opening a drop** = the loot crate reveal (2.8), then a session is created with one entry per drop exercise, each pre-filled from `nextSet()` (existing behaviour: last session's values, else defaults).
4. **Cleared** = the drop's session is finished and every drop exercise has at least 1 logged set. A finished drop with missing exercises is **partial**: it counts as a workout for the week (tower) but gives no loot, no PRs for the missing ones, no pull, no stage attempt. The Done screen says "2/3 cleared. Finish all 3 next time for loot."
5. Once the week's cleared drops reach the mode's number, any remaining scheduled drops that week show as **Bonus** (still give loot, never needed).
6. **Free workouts** (existing presets) still count toward the weekly tower, but they never touch the bag, rarity, pity, PR crits, pulls or the cards. Only cleared drops do. PRs are still shown on the Done screen for preset workouts.
7. Drop size grows with the streak (current tower `height` from `computeTower`, read when the drop opens):

| Streak height (weeks) | Exercises | Sets each |
|---|---|---|
| 0 to 3 | 3 | 3 (first drop ever: 2) |
| 4 to 7 | 4 | 3 |
| 8+ | 4 | 4 |

Sets are a target: the workout screen still allows "Next set" beyond it (existing behaviour).

### 2.3 Scheduled days

- Week = Monday 00:00 to Sunday 23:59 local (existing `weekStart`).
- Number of scheduled days = `min(goalAt(goals, weekStart), 6)`, leaving at least one rest day each week.
- Picked with a seeded RNG: `seed = settings.dropSeed + '|week|' + isoDate(weekStart)`. `dropSeed` is 16 random hex chars created on first launch and synced, so drops are identical on every device and not guessable from the source code.
- Algorithm: shuffle days 0..6 (Mon = 0) with the seeded RNG, take the first N, and sort them in calendar order. Scheduled days may be back to back. The muscle cooldown (2.4) still applies.
- A scheduled drop is available from 00:00 to 23:59 of its day. The notification fires at `settings.notifyAt` (default `07:30`).
- Days earlier in the current week are not re-rolled after a mode change: mode changes apply from next Monday (2.5).

### 2.4 The muscle bag

Muscles are dealt like Tetris pieces (a "7-bag" style shuffle bag).

- **Bag = 9 slots:** the 8 muscles plus 1 `wildcard`. Bag `k` order = seeded shuffle with `seed = dropSeed + '|bag|' + k`. The wildcard resolves at draw time to any muscle not already in the drop and not on cooldown (seeded pick, `seed = dropId + '|wild'`).
- **Draw for a drop of size n** (n = 3 or 4):
  1. Eligible = slots in the current bag whose muscle is not in the previous cleared drop (**cooldown**) and not already picked for this drop.
  2. Take eligible slots in bag order until n are picked. A taken slot is removed from the bag.
  3. If the bag runs out of eligible slots, open bag `k+1` (a fresh shuffle) and keep drawing from it. Slots left in bag `k` that were skipped for cooldown stay there and are drawn first next time. A bag is retired when it is empty.
  4. Focus drop: the chosen muscle is taken first (it must be eligible in the current bag; the Focus sheet only offers those), then steps 1 to 3 for the rest.
- **Exercise per muscle:** seeded pick (`seed = dropId + '|ex|' + muscle`) from that muscle's candidates. Candidates: all pool exercises for the muscle (v1), or the season rotation (v2, 2.10).
- **Compound rule:** after picking, if no exercise in the drop is a compound, swap the first muscle that has a compound candidate to its compound candidate. Three distinct muscles always include at least one with a compound (only biceps and core lack one), so this always succeeds.
- **No two exercises share a muscle** within a drop (guaranteed by step 1).
- **Derivation:** the bag is never stored. `deriveBag(drops)` replays every **cleared** drop (by `clearedAt`) and removes its recorded muscles, using the same rules. This keeps sync conflict-free, same philosophy as `computeTower`.

### 2.5 Modes and the weekly tower

| Mode | `goal` | Drops per week | Sets per week at full size | Direct sets per muscle per week |
|---|---|---|---|---|
| Chill | 2 | 2 | 24 | about 3 |
| Steady | 3 | 3 | 36 | about 4 |
| Grind | 4 | 4 | 48 | about 5 |
| Hardcore | 5 | 5 | 60 | about 7 |

- Chill is labelled "Maintenance" in the picker. Steady is labelled "1 bag a week".
- Mode = the existing `GoalChange` record with `goal` 2 to 5. Setting a mode writes `GoalChange { goal, at: addWeeks(weekStart(now), 1) }`, so it applies next Monday. `goalAt` already ignores future changes. The picker shows "Starts Monday" when the pending mode differs from the current one.
- Onboarding step 1 (currently a weekly goal number) becomes the mode picker, default Chill.
- **Migration:** on first launch after this update, if the goal in effect is below 2, write `GoalChange { goal: 2, at: next Monday }` and toast "Your weekly goal is now Chill (2 a week) from Monday."
- **Promotion nudge:** after 4 consecutive goal-hit weeks on Chill, Home shows a butter tile once: "4 clean weeks. Ready for Steady?" with "Switch" (sets Steady from next Monday) and "Not now" (hidden for 4 more weeks).
- **Tower counting is unchanged:** every finished session (drop or preset) counts toward the week, exactly as `computeTower` does today. Shields and cracks unchanged.
- **Block material** = finished sessions in that week: up to 2 wood, 3 stone, 4 iron, 5 gold, 6+ diamond. Implement as `materialForWeek(count)` and add `count` to the `week` block. Past towers (`PastTowers.tsx`) keep the height-based look: rename the old function `materialForHeight`. Remove `TIER_START` (material is no longer a streak tier). `MILESTONES` and `nextMilestone` stay for celebrations.

### 2.6 Push yourself (double progression)

Every exercise card in a drop (reveal cards and the workout screen header) shows:

> **Goblet squat** · last time 3 weeks ago: 15 kg x 10, 15 kg x 9
> Target: 15 kg x 11 **or** 17.5 kg x 8

Definitions, for exercise `e` with range `[min, max]` and `stepSize`:

- `last` = the most recent finished session (drop or preset) with performed sets for `e` (use `performed()` from `core/stats.ts`).
- An **in-range set** has `min <= reps <= max`.
- `lastBest` = the heaviest in-range set in `last` (ties: most reps). If `last` has no in-range set, use its heaviest set.
- **Weight-up ready** = in each of the last **2** sessions containing `e`, at least one set at `lastBest.weight` reached `reps >= max`.
- **Target:** if weight-up ready: `lastBest.weight + stepSize` x `min` (primary) and `lastBest.weight` x `max` (secondary). Else `lastBest.weight` x `min(max, lastBest.reps + 1)` (primary), plus `lastBest.weight + stepSize` x `min` as the "or" option.
- **First time:** no `last`: card shows "First time. Pick a weight you can do for {min} to {max} reps."
- **PR** (judged at Finish, per exercise): this session has an in-range set with `weight > lastBest.weight`, or with `weight == lastBest.weight` and `reps > lastBest.reps`. Sets outside the range never count, so 1 kg x 156 is not a PR.
- Bodyweight exercises: `weight` is added load (existing convention), same rules. Plank: reps are seconds.

| Outcome | Done screen | Effect |
|---|---|---|
| PR (same weight, more reps) | Sage "PR" chip on the exercise, confetti | v3: next battle opens with a crit (2.13) |
| PR (more weight) | Sage "PR +2.5 kg" chip, bigger confetti | Same |
| Matched | Muted "Held the line" | None |
| Lower | Muted "Bad day, still showed up" | None, never punished |

### 2.7 Rarity (v2)

Tiers: `common`, `uncommon`, `rare`, `epic`, `legendary` (indexes 0 to 4).

- **Floor by drop number this week** (cleared drops this week before this one, plus 1): 1st and 2nd = uncommon, 3rd = rare, 4th = epic, 5th or later = legendary.
- **Pity:** if the last 6 cleared drops were all below epic, the floor is at least epic.
- **Luck roll** (seed `dropId + '|rarity'`, value 0 to 99): scheduled drops add 5. 97 or more = floor + 2, 82 or more = floor + 1, else floor. Cap at legendary.
- **Combos** (after the roll): if the drop's muscles include all of a combo's muscles, rarity goes up 1 tier (cap legendary) and the reveal shows the combo name. Only the first matching combo counts, in this order:

| Combo | Muscles |
|---|---|
| Upper Jackpot | chest, back, shoulders |
| Leg Day | quads, hams, core |
| The Pump | biceps, triceps, shoulders |

- **Golden drop:** if `seed dropId + '|golden'` rolls below 5 (out of 100), the floor is at least epic, the crate is gold and the reveal shows "Golden drop". About 1 in 20 drops.
- In v3, rarity also sets the rarity of the drop's card pull (2.13).
- Rarity is decided when the crate opens and stored on the drop. In v1 (before this sprint) every drop is `common` and the crate is plain.

### 2.8 Loot crate reveal

Full-screen route `/drop/:id`. Tap anywhere skips to the end state. Respects `prefers-reduced-motion` (no shake or flight: the crate fades straight to the cards).

1. Crate slams in from the top (spring, 300 ms) with a low thud sound and heavy haptic.
2. It idles with a shake: 2 shakes for common/uncommon, 3 for rare, 4 for epic, 5 plus a glow pulse (opacity only, no blur) for legendary.
3. **Tap 1:** the lid cracks, light in the rarity color leaks through the seam (tick haptic, rising tone).
4. **Tap 2:** it bursts. Cards fly out and flip one at a time, 250 ms apart: each card shows the exercise tile (muscle color), name, sets x target, "last time" line, and a "How to" link (v2).
5. If a combo hit, a banner with the combo name drops in after the last card.
   (v3) Then the pull card flips: the card (2.15) with "New!" or "+1 star". The pull is decided at open time from the drop id but only counts once the drop is cleared, so it says "Clear this drop to claim it".
6. Bottom: one primary button "Start". It creates the session and navigates to `/workout/:sessionId`.

The crate is pixel art drawn with the v3 sprite renderer if available, otherwise an SVG box. Sounds use `platform/sound.ts` tones, haptics use `platform/haptics.ts`.

### 2.9 Notifications and widget (Android APK only)

**Notifications** (`@capacitor/local-notifications`, see 4.2):

- On app start, on mode change, on settings change and after every cleared drop: cancel all pending drop notifications, then schedule one per scheduled day in the next 14 days that is still in the future and not yet cleared.
- id = `YYYYMMDD` as a number. Title "A drop landed". Body "Your workout is ready. Expires at midnight." `extra: { day: 'YYYY-MM-DD' }`. Schedule at `notifyAt` on that day.
- Do **not** request exact alarms. Inexact delivery (a few minutes late) is fine and avoids the Android 12+ "Alarms & reminders" prompt.
- Permission is requested once, after the first cleared drop (not at install). If denied: Home shows the drop normally, and Profile shows "Notifications are off" with a button that re-requests.
- Because `schedule()` itself asks for permission when it is missing (plugin 8.3.0+), the reschedule routine must first call `checkPermissions()` and **skip scheduling entirely unless `display === 'granted'`**. Otherwise the prompt would appear on first launch.
- Tap on a notification opens Home, which shows the waiting crate.
- Web/PWA: no scheduling. The drop simply shows when the app is opened.

**Home screen widget** (`capacitor-widget-bridge`, see 4.2):

- One Android widget `com.vinzy0.tower.DropWidget`, 2x1 cells, layout: crate or check icon left, two text lines right.
- The app writes JSON to SharedPreferences group `TowerWidget`, key `state`, after every drop or tower change, then calls `reloadAllTimelines()`:

```json
{ "height": 6, "schedule": [{ "day": "2026-12-03", "cleared": false }, { "day": "2026-12-05", "cleared": false }], "updatedAt": 1764633600000 }
```

- Widget logic (Java, runs in `onUpdate`, `updatePeriodMillis` = 1800000): today in `schedule` and not cleared = "Drop waiting" / "Expires at midnight". Cleared today = "Drop cleared" / "{height} week streak". Otherwise = "Next drop: {weekday}" / "{height} week streak". Tap = launch `MainActivity`.
- On every app start, call `setRegisteredWidgets({ widgets: ['com.vinzy0.tower.DropWidget'] })` once per process before requesting or reloading widgets. Record the first successful registration in `settings.widgetRegistered`. Profile gets "Add widget" which calls `requestWidget()`.

### 2.10 Seasons and exercise rotation (v2)

- `seasonEpoch` = `weekStart` of the first drop ever opened (derived). Season index `s = floor(weeksSince(seasonEpoch) / 6)`.
- Each season, each muscle gets a **rotation of 2 exercises**: for muscles with a compound, exactly 1 compound + 1 other (other may also be a compound if no isolation is available). For biceps and core, 2 of their exercises. Seeded pick `seed = dropSeed + '|season|' + s + '|' + muscle`, avoiding the previous season's two picks when the muscle has 4 or more candidates.
- Drops in season `s` pick exercises only from the rotation. Focus drops too.
- Profile shows "Season {s+1}: week {w} of 6" and the 16 rotation exercises.
- Season change does not touch the bag.

### 2.11 Form videos and easier versions (v2)

- Each pool exercise gets `video`: a MuscleWiki exercise page URL. The agent must find each URL on musclewiki.com and confirm it loads (HTTP 200, shows that exercise). Where no matching page exists, use `https://www.youtube.com/results?search_query=<name>+form` (URL-encoded) and mark `video` with `// fallback` in `library.ts`.
- Reveal cards and the workout screen show "How to" and the easier version line. "How to" is an `<a href={video} target="_blank" rel="noopener">`. Test it in the APK: if the page opens inside the app WebView with no way back, add the official `@capacitor/browser` (major 8) behind `src/platform/browser.ts` and call `Browser.open({ url })` on native.

### 2.12 Monthly progress photo (v2)

- On the first app open of a calendar month, if no photo exists for that month, Home shows a butter tile "Monthly photo" with "Take it" (camera via existing `platform/camera.ts`) and "Skip this month".
- Stored device-only in the existing `photos`/`thumbs` tables with id `progress-YYYY-MM` (same as workout photos: not synced, too big for Drive JSON).
- Profile gets "Progress photos": a grid of months, newest first; tap two to compare side by side; long-press a photo to delete (confirm with undo toast).

### 2.13 The card game (v3)

An idle auto-battler with cards, in the style of Ninja Saga and Super Auto Pets. **Luck decides which cards you pull. Training decides how strong they are.** Everything is **derived** from drops on load (never stored), like the tower, except the team setup and two records in Settings.

**Roles** (each powered by two muscles):

| Role | Muscles | Basic action |
|---|---|---|
| Fighter | biceps, triceps | Attacks the enemy |
| Mage | chest, shoulders | Attacks the enemy |
| Tank | core, back | Attacks the enemy (weakly), soaks hits up front |
| Healer | quads, hams | Heals the most hurt card (lowest HP %). Also gives every card bonus max HP (the "legs carry the team" aura) |

**Cards: 36 in total.** 8 styles x 4 rarities (common to epic) + 4 legendaries. Card id = `style-rarity` (e.g. `archer-rare`) or the legendary's id. The card's name is its style name, the rarity is shown by the frame color.

| Role | Style | Skill (automatic) |
|---|---|---|
| Fighter | Swordsman | Every 3rd turn: hits twice |
| Fighter | Archer | Every 2nd turn: the shot ignores DEF |
| Mage | Fire Mage | Every 3rd turn: Blast for 1.5 x power |
| Mage | Storm Mage | Every 3rd turn: 3 bolts of 0.6 x power |
| Tank | Shieldbearer | Every 3rd turn: Guard, the next hit it takes deals 0 |
| Tank | Hammerguard | Every 3rd turn: Stun, the enemy skips its next attack |
| Healer | Cleric | Heals +50% when the target is below half HP |
| Healer | Bellringer | Every 3rd turn: heals every card for half the normal heal, instead of one card |
| Fighter | **Champion Kael** (legendary) | Every 2nd turn: hits twice and ignores DEF |
| Mage | **Starcaller Nyx** (legendary) | Every 2nd turn: Blast for 1.5 x power |
| Tank | **Ironhide Borra** (legendary) | Takes 30% less damage from every hit |
| Healer | **Saint Liora** (legendary) | Every turn: heals every card for 0.6 x the normal heal |

Skills always fire on their own. Skills (anything that isn't a plain attack) count as skills for world twists (Wraiths only halve plain attacks).

**Pulls:**

- Starter cards (owned from the start, era 1): Swordsman, Fire Mage, Shieldbearer and Cleric, all common.
- Every **cleared** drop gives 1 pull. Partial drops and free workouts give none.
- Pull rarity = the drop's rarity (2.7: weekly floors, pity, luck roll, combos, Golden drop). A 5th cleared drop in a week is a guaranteed legendary.
- Pull role = the role of one of the drop's muscles, seeded pick (`seed = dropId + '|pull'`). Training legs pulls Healers.
- Style = seeded pick between the role's 2 styles (`seed = dropId + '|style'`). Legendary rarity always gives the role's legendary.
- **Era** of a pull = the world the team is in when the drop is cleared.
- **Duplicates:** each copy adds 1 star (max 5). A copy pulled in a later world also **raises the card's era** to the new world. Copies beyond 5 stars give +1 bonus level to that role.

**Team:** 4 cards, exactly one per role, in a lineup of 4 positions. The enemy always hits the front card first. Default lineup: Tank, Fighter, Mage, Healer. Default pick per role = the owned card with the highest `rarityMult x eraMult x starMult`. Picks and order are stored in `settings.team`; anything missing uses the default.

**Leveling** (replay cleared drops in `clearedAt` order):

- `roleLevel` = number of exercises in cleared drops whose muscle belongs to that role, plus duplicate bonuses. Levels belong to the **role**, so a new card or a swap never loses progress.
- **Tired:** a role none of whose muscles were in a cleared drop in the last 21 days: power x 0.6 and the card turns gray. Removed by the next hit.

**Universal card stats** (every card shows Lv, ATK, DEF, HP; all constants in `src/game/balance.ts`):

```
rarityMult = [1.0, 1.15, 1.3, 1.5, 1.8]     // common..legendary
eraMult    = 1 + 0.25 * (era - 1)
starMult   = 1 + 0.1 * (stars - 1)
power      = (4 + 2 * roleLevel) * rarityMult * eraMult * starMult * (tired ? 0.6 : 1)

            ATK          DEF          HP
Tank        0.3 * power  0.8 * power  4.0 * power
Fighter     1.0 * power  0.25 * power 2.0 * power
Mage        0.6 * power  0.2 * power  1.6 * power
Healer      0.25 * power 0.3 * power  2.0 * power     heal = 0.5 * power

aura: every card's max HP += 1.0 * power(Healer)
damage(attackerATK, targetDEF) = max(1, round(ATK - DEF / 2))
```

Lv on the card = `roleLevel`. A lucky card multiplies power by at most 1.8 (rarity) x 1.4 (stars); era adds 25% per world. Ten levels of training multiply power by 6. Example: a world 5 common (1.0 x 2.0 = 2.0) beats a world 1 legendary (1.8).

**Enemies** (one enemy card per stage). Global stage `g = (world - 1) * 10 + stage`, stage 10 is the boss:

```
enemyHP  = 60 + 32 * g
enemyATK = 12 + 12 * g
enemyDEF = 2 * g
```

**World twists** (shown as a "Trait" line on the enemy card; elite worlds 8+ repeat them):

| World | Enemy, boss | Twist | Who it rewards |
|---|---|---|---|
| 1 | Skeleton, Skeleton King | None | |
| 2 | Orc, Orc Warlord | Heavy: ATK x 1.3, HP x 0.85 | Tank |
| 3 | Wraith, Wraith Queen | Ethereal: plain attacks deal half damage, skills deal full | Mage, Archer |
| 4 | Spider, Brood Mother | Poison: the front card loses 5% of its max HP at the start of every turn | Healer |
| 5 | Troll, Troll Chieftain | Regenerates 5% of its max HP at the start of every turn | Fighter, Mage burst |
| 6 | Demon, Demon Lord | Cleave: each attack hits the front two cards | Tank, Healer |
| 7 | Dragon, Elder Dragon | Every 3rd turn: fire breath hits every card for 0.5 x ATK instead of a normal attack | Healer |

**Battle** (deterministic, no randomness, 30 turns max):

1. Start of turn: twist effects (poison, regeneration).
2. Each living card acts in lineup order: its skill if one fires this turn, else its basic action. The very first damage the team deals is doubled if the drop had a PR (crit).
3. If the enemy is at 0 HP: win.
4. The enemy attacks the front living card (or per its twist), unless stunned. Guard and Borra's reduction apply.
5. If every card is at 0 HP: loss. After turn 30 with the enemy alive: loss.

**Progress (Campaign):**

- Each cleared drop = one stage attempt, fought after that drop's level gains and pull. Win = next stage. Loss = stay.
- World `w` opens only once season `w - 1` (0-based season index) has started. If you beat a boss before the next world opens, you're on a **victory lap**: each cleared drop gives 1 extra pull instead of a stage attempt. If the season ends before the boss falls, you stay at the **boss gate**, and the next world opens the moment you beat him.
- **Loss reason:** if every card fell, name the lower-level of Tank and Healer: Tank = "Your Tank is level {n}. Core and back are undertrained." Healer = "Your Healer is level {n}. Legs are undertrained." If 30 turns passed, name the lower of Fighter and Mage: Fighter = "Your Fighter is level {n}. Arms are undertrained." Mage = "Your Mage is level {n}. Chest and shoulders are undertrained." Under it: "Train it now" opens a Focus drop for the first named muscle that is eligible in the bag, else "Coming up in your next drops."

**Balance targets** (checked by a simulation test, Sprint 13). A simulation with these exact formulas, skills and twists, 8 seeds over 6 weeks, gave: Chill reaches stage 1-7 or 1-8 and doesn't beat the boss in 12 drops; Steady beats the World 1 boss at drop 16 to 18; Grind at 16 to 18; Hardcore at 14 to 16 (week 3 to 4). Steady with legs skipped, with core and back skipped, or with arms skipped never beats the boss within 18 drops (stalls at 1-8 to 1-10). Skipping a group slows you down but doesn't hard-lock you: skipping legs for 12 weeks still clears 2 worlds. Over 52 weeks Steady and Hardcore clear 9 worlds, Chill 8.

### 2.14 Game modes (v3)

| Mode | When | What happens | Reward |
|---|---|---|---|
| Campaign | Every cleared drop | One stage attempt (2.13) | Progress through worlds |
| Boss Rush | Once per season, during its 6th week, after at least 1 cleared drop that week | Fights every boss beaten so far, in order, each with full HP. Stops at the first loss | 1 pull per boss beaten, rarity at least rare, role = seeded pick of the 4 roles (`seed = dropSeed + '|rush|' + season + '|' + i`) |
| Endless Climb | Any time | Floor `f` = an enemy at `g = f` with the twist of world `((f - 1) // 10) % 7 + 1`. Climbs until the first loss | None. Shows the floor reached and the best ever (`settings.endlessBest`). A score to beat, nothing to lose |

Battles are deterministic, so an Endless Climb with the same team always ends on the same floor. That's fine: the only way to go higher is to train or pull.

### 2.15 Cards, art and animation (v3)

**Card component** (`src/game/Card.tsx`, plain DOM, no canvas): 2 px frame in the rarity color, "Lv {n}" badge top-left, portrait, name, a sub-line ("Tank · rare · 2 stars"), a stat row of ATK / DEF / HP with icons, an HP bar, and the skill as one line of small text on the card detail sheet. Enemy cards use the same component with "Trait: ..." as the sub-line and a red HP bar. Bosses get a thicker frame and a crown icon.

Rarity frame colors: common gray `#A9ABAF`, uncommon green `#8FBF88`, rare blue `#8DB0E6`, epic purple `#A996E6`, legendary gold `#D9BE55`. Tired = grayscale portrait.

**Portraits** are pixel art as code: arrays of strings, one char per pixel, mapped to a palette (`.` = transparent), drawn to a small `<canvas>` at integer scale with `image-rendering: pixelated`. 32 x 32. Needed: 4 role bodies + 8 style layers (weapon and outfit) + 4 legendary portraits, 7 enemies and the boss overlay (crown or horns, darker palette). The rarity color tints the outfit layer.

**Animation** is only `motion` tweens on the DOM cards:

| Event | Animation |
|---|---|
| Attack | Card slides 24 px toward the target and back, 240 ms. Target shakes 3 px. Damage number floats up 18 px and fades |
| Blast, bolts, Archer shot | A 14 px circle in the card's rarity color flies to the target, 320 ms (bolts: 3 circles, 80 ms apart) |
| Heal | A green circle flies from the Healer to the target, the HP bar fills. Heal-all: one circle per card |
| Guard | The card's frame flashes white once |
| Stun | The enemy card turns gray for its skipped attack |
| Card falls | Card fades to 35% opacity |

**Battle playback** on the Done screen: plays at normal speed for up to 8 turns, then jumps to the result. Tap to skip.

---

## 3. Design system

`DESIGN.md` (Pastel Blocks + workout-tower overrides) applies: dark-first, Nunito, chunky press lips, max 3 pastel tiles per screen, one primary button, motion feedback at 300 ms or less, no emoji in UI chrome, Phosphor icons.

**Muscle colors** (extends the existing per-group tile colors):

| Muscle | Color | Existing group it replaces |
|---|---|---|
| chest, shoulders | `#BFD3F0` blue | Chest, Shoulders |
| back | `#C3DDBF` sage | Back |
| biceps, triceps | `#CFC3F0` lavender | Arms |
| quads, hams | `#F2CDB2` peach | Legs |
| core | `#EEDC9A` butter | Core |

**New overrides to add to `DESIGN.md` → "Project overrides (workout-tower)":**

- **Game art is not UI chrome** (same rule as tower materials): the loot crate, rarity colors, cards, portraits and enemies may use any palette, including lavender, without carrying the pastel meanings.
- **The crate reveal may run past 300 ms** (about 2.5 s total) because it is a reward moment, not feedback. It must be skippable with one tap and must honour reduced motion.
- **Battle playback** on the Done screen: up to 8 turns at normal speed, then the result, skippable (2.15).

**Screen layouts:**

- **Home** header line states the situation: "Drop waiting", "Drop cleared", "Next drop Thursday", or "Bonus drop waiting". The crate tile (butter = needs you) is the one primary action: "Open drop". Below it, secondary text buttons: "Summon a drop", "Focus", "Free workout" (opens the existing preset Start sheet). The tower stays below.
- **Focus sheet** (existing `Sheet` component): rows of the muscles eligible in the current bag (muscle-colored dot + name). Tap = open a focus drop. Muscles not eligible are not shown. Footer muted text: "Only muscles left in this bag."
- **Done** screen: existing content, plus per-exercise PR chips, drop cleared/partial line, rarity and loot line (v2), and battle playback (v3).
- **Team tab** (`/team`, 4th tab in `BottomNav`, Phosphor `Sword`): top line "World 1 · stage 1-4" (or "Victory lap", or "Boss gate"). The current enemy card on top (with its trait), the 4 lineup cards below it in a row, front card on the left. Tap a card: detail sheet with its skill and "Swap" (other owned cards of that role). Drag a card left or right to reorder the lineup. Below: "Last battle" (replays it), "Boss Rush" (only when available), "Endless Climb" with the best floor, and "Collection".
- **Collection** (`/collection`): 4 rows (roles) of cards, sorted by rarity. Owned cards show full; unowned show a dark silhouette with "?". Header "{owned}/36 collected".
- **Season recap** (v2): full-screen, one scrolling column of 6 stat tiles, "Share" (existing `platform/share.ts`, text) and "Close".
- **Profile** additions: Mode (segmented control, 4 items), Gear checklist, Notification time (time input, default 07:30), "Add widget" (APK only), Season info, Progress photos.

---

## 4. Tech stack and architecture

### 4.1 Stack (existing, do not change)

| Layer | Choice | Why |
|---|---|---|
| UI | React 19, TypeScript, Vite 8, Tailwind 4, `motion` | Already in the repo |
| Storage | Dexie 4 (IndexedDB), local-first | Already in the repo, works in the Capacitor WebView |
| Sync | Google Drive JSON via `sync.ts`, merge by `id` + `updatedAt` | Already in the repo |
| Native | Capacitor 8, Android only, debug APK built by `.github/workflows/android.yml` | Already in the repo |
| Tests | Vitest (`npm test`), oxlint | Already in the repo |

### 4.2 New dependencies

| Package | Version | Purpose | Notes |
|---|---|---|---|
| `@capacitor/local-notifications` | `^8` (match `@capacitor/core` 8.x; Capacitor's docs now show v9, do not upgrade the app's Capacitor major in this work) | Scheduled drop notifications | Android 13+ needs runtime permission; since 8.3.0 `schedule()` asks for it if missing. Exact alarms not used |
| `capacitor-widget-bridge` | 8.x, MIT | Write widget data to SharedPreferences and refresh the widget | Methods used: `setItem({ key, group, value })`, `reloadAllTimelines()`, `setRegisteredWidgets({ widgets })`, `requestWidget()` |

No other new packages. Seeded RNG and pixel rendering are written in-repo.

Both plugins: `npm i`, `npx cap sync android`, and wrap each behind `src/platform/` (`notifications.ts`, `widget.ts`) with web no-op versions, following the existing `src/platform/` pattern. Core code never imports a Capacitor plugin directly.

### 4.3 New files

```
src/core/rng.ts          seeded RNG (string hash + mulberry32), shuffle, pick
src/core/muscles.ts      Muscle, Gear, Role types, muscle-to-role map, colors, combos
src/core/drops.ts        scheduleFor(week), deriveBag, drawDrop, dropSize, rarityFor, comboFor, seasonOf, rotationFor
src/core/progression.ts  lastBest, targetFor, isPR
src/game/balance.ts      all game constants (2.13)
src/game/cards.ts        the 36 card definitions and skills (2.13 table)
src/game/team.ts         deriveGame(drops, settings, now): owned cards, stars, eras, role levels, tired, lineup, stats, world, stage, battles[]
src/game/battle.ts       simulate(lineup, enemy, twist, crit): { won, turns[] } (turns drive the playback)
src/game/modes.ts        bossRush(...), endlessClimb(...)
src/game/Card.tsx        card component (2.15)
src/game/art/*.ts        sprite grids and palettes
src/game/Sprite.tsx      canvas renderer
src/screens/DropReveal.tsx, Team.tsx, Collection.tsx, SeasonRecap.tsx
src/components/FocusSheet.tsx, ExerciseCard.tsx
src/platform/notifications.ts, widget.ts
android/app/src/main/java/com/vinzy0/tower/DropWidget.kt (+ res/layout, res/xml, manifest receiver)
```

### 4.4 Risks and fallbacks

| Risk | Fallback |
|---|---|
| Notification permission denied | Drops still appear on Home; Profile shows "Notifications are off" + re-request button |
| User turns off notifications in Android settings later | On app start, `checkPermissions()`; if not granted, same Profile banner. Never re-prompt automatically |
| App not opened for days | Notifications were pre-scheduled 14 days ahead. Missed scheduled drops simply expire |
| Widget never added | Nothing breaks. "Add widget" button in Profile |
| Widget shows stale data | Widget recomputes "today" itself from `schedule`; the app rewrites `state` on every start |
| MuscleWiki URL wrong or removed | YouTube search fallback URL (2.11) |
| Two devices open drops offline, then sync | Drops merge by id. Bag and team are derived from cleared drops, so both drops simply count. Two open drops at once after a merge: Home shows the newest; the other stays in History |
| Clock or timezone changes | All day math uses local time via existing `weekStart`, same as the tower |
| Old backup (`version: 1`) imported | `drops` treated as `[]` |
| Luck outweighs training | Capped by design: rarity x stars is at most 2.52x, ten training levels are 6x (2.13). The simulation test guards it |
| Game balance feels off | Constants live only in `balance.ts`; the simulation test (Sprint 13) must keep passing after any tweak |
| Battle derivation slow with many drops | Hundreds of drops x 30 turns is trivial; memoise `deriveGame` on `(drops.length, lastUpdatedAt)` |

---

## 5. Data model

Additions to `src/core/types.ts`. Every synced record keeps `updatedAt` and soft `deleted`.

```ts
export type Muscle = 'chest' | 'back' | 'shoulders' | 'biceps' | 'triceps' | 'quads' | 'hams' | 'core'
export const MUSCLES: Muscle[] = ['chest', 'back', 'shoulders', 'biceps', 'triceps', 'quads', 'hams', 'core']

export type Gear = 'dumbbells' | 'bench' | 'pulldown' | 'pullupBar' | 'dipStation' | 'abWheel'
export const GEAR: Gear[] = ['dumbbells', 'bench', 'pulldown', 'pullupBar', 'dipStation', 'abWheel']

export type Mode = 'chill' | 'steady' | 'grind' | 'hardcore' // goal 2 | 3 | 4 | 5
// helpers in core/muscles.ts: modeOf(goal) (<= 2 chill, 3 steady, 4 grind, >= 5 hardcore), goalOf(mode)

export type Rarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary'
export const RARITIES: Rarity[] = ['common', 'uncommon', 'rare', 'epic', 'legendary']

export type Combo = 'upper-jackpot' | 'leg-day' | 'the-pump'

export type Role = 'fighter' | 'mage' | 'tank' | 'healer'
// ROLE_OF: biceps, triceps -> fighter; chest, shoulders -> mage; core, back -> tank; quads, hams -> healer

export type Style = 'swordsman' | 'archer' | 'fire-mage' | 'storm-mage' | 'shieldbearer' | 'hammerguard' | 'cleric' | 'bellringer'
export type CardDef = { id: string; role: Role; style: Style | 'kael' | 'nyx' | 'borra' | 'liora'; rarity: Rarity; name: string; skill: string } // static, src/game/cards.ts

export type DropKind = 'scheduled' | 'summon' | 'focus'

export type Drop = {
  id: string
  kind: DropKind
  day: string                 // 'YYYY-MM-DD' local: the scheduled day, or the day it was summoned
  openedAt: number            // crate opened (ms)
  muscles: Muscle[]           // drawn order, length = exerciseIds.length
  exerciseIds: string[]       // library ids, same order as muscles
  sets: number                // target sets per exercise (2.2 table)
  focus?: Muscle              // focus drops only
  rarity: Rarity              // set at open; older drops are 'common'
  combo?: Combo
  golden?: boolean           // set at open; absent on pre-Sprint 9 drops
  sessionId?: string          // set when the session is created
  clearedAt?: number          // set at Finish when every exercise has >= 1 set
  partial?: boolean           // finished but not every exercise logged
  prs?: string[]              // exercise ids with a PR, set at Finish
  updatedAt: number
  deleted?: boolean
}

// Session gains:
//   dropId?: string          // present for drop sessions; presetId is '' for them

// Settings gains:
//   dropSeed: string         // 16 hex chars, created once, synced
//   notifyAt?: string        // 'HH:MM', default '07:30'
//   gear?: Gear[]            // default GEAR (all owned)
//   widgetRegistered?: boolean
//   chillNudgeHiddenUntil?: number
//   team?: { picks?: Partial<Record<Role, string>>; order?: Role[] }  // card id per role + lineup front to back; missing = defaults
//   endlessBest?: number                                             // best Endless Climb floor
//   bossRush?: Record<number, { beaten: number; at: number }>       // season index -> result (pulls are derived from it)

// DataDump: version 2, adds drops: Drop[] (missing on version 1 = [])
```

Library item (in `src/core/library.ts`, code, not DB) gains: `muscle: Muscle`, `compound: boolean`, `needs: Gear[]`, `repMin: number`, `repMax: number`, `easier: string`, `video?: string`, `pool: boolean`. The old `group` string is replaced by `muscle`; `groupOf()` and `groupColor()` keep their names but map from `muscle` (Biceps and Triceps both show as their own label, color lavender).

Dexie: `this.version(3).stores({ drops: 'id, day, clearedAt' })`. Storage API additions: `listDrops`, `getDrop`, `putDrop`, `deleteDrop` (soft). `exportAll`/`importMerge` include drops; `mergeDumps` merges drops with `mergeById`.

**Derived, never stored:** bag state, scheduled days, pity, season, rotation, owned cards, stars and eras, role levels, tired roles, worlds and stages, battles, Boss Rush pulls, material per week.

**CRUD check:**

| Entity | Create | Read | Update | Delete |
|---|---|---|---|---|
| Drop | Crate opened | Home, History, team derivation | Session linked, cleared/partial, PRs at Finish | Soft delete when its session is discarded or deleted from History (existing session delete also soft-deletes its drop) |
| Session | Drop start / preset start | Existing | Existing | Existing (now also cascades to the drop) |
| GoalChange (mode) | Mode picker, onboarding, migration | `goalAt` | Never (append only, existing) | Never |
| Settings fields | First launch / Profile | Everywhere | Profile | Reset only via existing "wipe all" |
| Progress photo | Monthly tile | Profile grid | Retake replaces the same id | Long-press delete with undo toast |
| Owned card | Derived from cleared drops and Boss Rush results | Collection, Team | Stars and era derived from copies | Disappears if every source that pulled it is deleted (starters are always owned) |
| Lineup (`settings.team`) | Team screen swap or reorder | Team, battles | Swap or reorder again | A pick of a card no longer owned falls back to the default |
| Boss Rush result | Finishing a Boss Rush | Team tab, pulls | Never (once per season) | Only via the existing "wipe all" |
| Endless best | An Endless Climb beating the record | Team tab | Higher record replaces it | Only via "wipe all" |

---

## 6. External API specs

No AI and no server. External touchpoints:

- **Local notifications** (Android): `checkPermissions`, `requestPermissions`, `schedule({ notifications: [{ id, title, body, schedule: { at }, extra }] })`, `cancel`, listener `localNotificationActionPerformed` (navigate to `/`).
- **Widget bridge** (Android): `setItem({ key: 'state', group: 'TowerWidget', value: JSON.stringify(state) })` then `reloadAllTimelines()`. Java reads `context.getSharedPreferences("TowerWidget", Context.MODE_PRIVATE).getString("state", null)`. The plugin uses the group directly as the SharedPreferences name.
- **MuscleWiki**: outbound links only.

---

## 7. Cut list (drop from the top if time runs short)

1. Worlds 2 to 7 unique art (ship World 1 art; later worlds reuse it with palette swaps and new names; twists still apply)
2. Android home screen widget
3. Monthly progress photo
4. Boss Rush and Endless Climb
5. Unique legendary portraits (legendaries reuse their role's epic portrait in gold)
6. Combos and Golden drops
7. Season recap
8. Seasons rotation (drops pick from the whole muscle pool)

**Do not cut:** the muscle bag with cooldown and compound rule, scheduled/summon/focus drops, the loot crate reveal, last-time cards with double progression and PRs, modes and the weekly tower, the gear-filtered library.

---

## 8. Demo checklist

1. Fresh install → onboarding shows the mode picker → pick Chill.
2. Home says "Next drop {day}" or "Drop waiting". Tap "Summon a drop".
3. Crate slams in, shakes, cracks on tap, bursts on second tap; 3 cards flip; tap "Start".
4. Workout screen shows the 3 exercises with "last time" and targets. Log sets for all 3. Finish.
5. Done screen: "Drop cleared", PR chips where earned, tower count updated.
6. Summon again: none of the previous drop's muscles appear (cooldown). Repeat until 9 muscle slots are used: every muscle appeared once (bag).
7. Open Focus: only muscles left in the bag are listed. Pick one; it appears in the drop.
8. Finish a drop with one exercise skipped: Done says partial, no loot.
9. Change mode to Steady: picker says "Starts Monday".
10. APK: notification arrives on a scheduled day at 07:30 (set the time 2 minutes ahead to test). Tap opens Home.
11. APK: add the widget; it shows "Drop waiting" on a scheduled day and "Drop cleared" after clearing.
12. (v2) Clear a 3rd drop in a week: crate is at least Rare. Hit chest + back + shoulders: "Upper Jackpot" banner and +1 tier.
13. (v2) Profile shows Season 1 rotation; drops only use those exercises.
14. (v3) The crate reveal ends with a pull card ("New!" or "+1 star"). Team tab shows the enemy card and the 4 lineup cards with Lv/ATK/DEF/HP; drag to reorder; Done screen plays a battle with skills firing; losing shows the reason and "Train it now".
15. (v3) Force a 5th cleared drop in a week in a dev build: a legendary is pulled and appears in the Collection.
16. (v3) Endless Climb shows a floor and saves the best. In a dev build set the date to week 6 of a season: Boss Rush appears and grants pulls.
17. Export backup, wipe, import: drops, tower, cards and lineup all come back identical.

---

## 9. Sprint plan (feature-module, sequential, each sprint ends green on `npm test`, `npm run lint`, `npm run build`)

### v1: Drops

**Sprint 1: Library and muscles** (depends on nothing)
- [x] Add `Muscle`, `Gear`, `Mode`, `Rarity`, `Combo` types (Section 5)
- [x] Rework `LIBRARY` to the 2.1 table: new fields, 13 NEW items, 2 MOVE items, `pool: false` items, Arms split
- [x] Update `groupOf`/`groupColor`/`DESC` and the PresetEditor library list to use muscles
- [x] Gear checklist in Profile (`settings.gear`, default all)
- [x] `poolFor(muscle, gear)` helper + test: counts per muscle match 2.1 with all gear on

**Sprint 2: Drop engine (pure logic)** (depends on 1)
- [x] `core/rng.ts` + tests (same seed = same output)
- [x] `scheduleFor(weekStart, goal, dropSeed)` + tests (N days, at most 6, deterministic)
- [x] `deriveBag(clearedDrops)` + `drawDrop(...)` with cooldown, wildcard, focus, compound rule + tests (every muscle once per bag, no repeats in a drop, cooldown respected across bag boundaries, compound present)
- [x] `dropSize(height, isFirstDrop)` + test

**Sprint 3: Drop storage and sync** (depends on 2)
- [x] `Drop` type, Dexie version 3, storage API
- [x] `Session.dropId`; session delete cascades to its drop
- [x] Dump version 2, `mergeDumps` for drops, version 1 import test
- [x] `settings.dropSeed` created on first launch

**Sprint 4: Modes and tower blocks** (depends on 3)
- [x] Mode picker in onboarding (replaces goal step) and Profile; writes `GoalChange` for next Monday
- [x] Goal-below-2 migration + toast
- [x] `materialForWeek(count)`, `count` on week blocks, Home tower uses it; `materialForHeight` for PastTowers; remove `TIER_START`; update `tower.test.ts`
- [x] Chill promotion nudge tile

**Sprint 5: Drop UI** (depends on 4)
- [x] Home header states + crate tile + Summon / Focus / Free workout
- [x] `FocusSheet`
- [x] `/drop/:id` crate reveal (2.8), reduced-motion path, skip on tap
- [x] `startDropSession(drop)`; one-open-drop rule with the discard prompt
- [x] Done screen: cleared vs partial, sets `clearedAt`/`partial`
- [x] Bonus label for scheduled drops past the weekly number

**Sprint 6: Push yourself** (depends on 5)
- [x] `core/progression.ts`: `lastBest`, `targetFor`, `isPR` + tests (incl. 1 kg x 156 is not a PR, weight-up after 2 sessions at max, bodyweight, plank)
- [x] `ExerciseCard` with last time + target on reveal and workout header
- [x] PR chips and confetti on Done; `drop.prs` saved

**Sprint 7: Notifications** (depends on 5)
- [x] `platform/notifications.ts` (native + web no-op), install plugin `^8`, `npx cap sync android`
- [x] Reschedule logic (2.9), permission after first cleared drop, Profile banner and notification time setting
- [x] Tap listener navigates to Home

**Sprint 8: Android widget** (depends on 7)
- [x] Install `capacitor-widget-bridge`, `platform/widget.ts` (native + web no-op)
- [x] Java `DropWidget`, layout, provider XML, manifest receiver
- [x] Write `state` on every drop/tower change; register widget; "Add widget" in Profile
- [x] Confirm the APK builds in CI

### v2: Loot

**Sprint 9: Rarity, pity, combos** (depends on 6)
- [x] `rarityFor` (floors, pity, luck roll, scheduled bonus) + `comboFor` + tests
- [x] Crate shake count, seam color and card frames by rarity; combo banner
- [x] Golden drop (5%, epic floor, gold crate)
- [x] Done screen loot line

**Sprint 10: Seasons** (depends on 9)
- [x] `seasonOf`, `rotationFor` + tests (1 compound per muscle that has one, avoids last season's picks)
- [x] `drawDrop` uses the rotation; Profile season card
- [x] Season recap screen (first open of a new season, also in Profile): drops cleared, total sets, PRs, most and least trained muscle; v3 adds best pull and world reached; Share as text

**Sprint 11: Form videos and easier versions** (depends on 1)
- [x] Find and verify a MuscleWiki URL for all 50 pool exercises; YouTube fallback where none
- [x] "How to" link and easier line on cards and the workout screen

**Sprint 12: Monthly progress photo** (depends on 5)
- [x] Home monthly tile, camera capture, `progress-YYYY-MM` storage
- [x] Profile grid, compare view, delete with undo

### v3: The card game

**Sprint 13: Game core** (depends on 9)
- [x] `cards.ts` (36 cards, 12 skills), `balance.ts`, `battle.ts` (turn order, skills, twists, crit, 30-turn cap), `team.ts` (pulls, stars, eras, role levels, tired, lineup defaults, campaign progress, victory lap, boss gate, loss reasons)
- [x] Tests: pulls deterministic per drop id; duplicates add stars up to 5 then bonus levels; later copies raise era; levels survive a swap; each skill and each twist has a unit test
- [x] Simulation test reproducing the 2.13 balance targets over 8 seeds (start from Appendix A) (Chill never beats the W1 boss within 12 drops; Steady balanced beats it within 18 drops in at least 7 of 8 seeds; Steady skipping legs, core and back, or arms never does within 18)

**Sprint 14: Cards and World 1 art** (depends on 13)
- [x] `Card.tsx` (2.15) for team and enemy cards, rarity frames, tired state
- [x] Portrait renderer; 4 role bodies, 8 style layers, 4 legendary portraits
- [x] Skeleton, Skeleton King overlay, crate sprite

**Sprint 15: Team tab, pulls and battles** (depends on 14)
- [x] Pull card at the end of the crate reveal
- [x] `/team` tab in `BottomNav` (Section 3): enemy card, lineup, swap sheet, drag to reorder
- [x] Battle playback on Done with the 2.15 animations
- [x] Loss reason + "Train it now" → Focus drop

**Sprint 16: Collection and modes** (depends on 15)
- [x] `/collection` screen
- [x] Endless Climb + `settings.endlessBest`
- [x] Boss Rush (availability rule, run, pulls, `settings.bossRush`)
- [x] Season recap gets best pull and world reached

**Sprint 17: Worlds 2 to 7, twists and elite cycle** (depends on 14)
- [x] Orc, Wraith, Spider, Troll, Demon, Dragon + boss overlays
- [x] Twist line on enemy cards (behaviour already in `battle.ts` from Sprint 13)
- [x] World 8+ elite palette and "II"/"III" naming

**Sprint 18: Polish and QA** (depends on all)
- [x] Run the Section 8 demo checklist on web and the APK
- [x] Add the Section 3 overrides to `DESIGN.md`; update `README.md` (features, new dependencies)
- [x] Reduced-motion pass on the crate, battles and tower


---

## Appendix A: reference balance simulation

Save as `scripts/balance-sim.mjs`. It is a quick JavaScript model of 2.13 used to pick the constants (it approximates the drop flow; the real engine is the source of truth). `run(dropsPerWeek, weeks, skippedMuscles, seed)` returns `{ beat, world, stage }` where `beat` lists the drop numbers at which a world boss fell. Example: `node -e "import('./scripts/balance-sim.mjs').then(m => console.log(m.run(3, 6, [], 1)))"`.

```js
// Reference balance simulation for Tower card game (PRD 2.13). Run: node -e "import('./balance-sim-reference.mjs').then(m=>console.log(m.run(3,6,[],1,{a1:12,h1:32,aura:1,th:4})))"
// Chosen constants: enemy HP 60+32g, ATK 12+12g, DEF 2g; aura 1.0; tank HP lean 4.
const RAR=[1,1.15,1.3,1.5,1.8];const MUS=['chest','back','shoulders','biceps','triceps','quads','hams','core'];
const ROLE={biceps:'fighter',triceps:'fighter',chest:'mage',shoulders:'mage',core:'tank',back:'tank',quads:'healer',hams:'healer'};
const STYLES={fighter:['swordsman','archer'],mage:['fire','storm'],tank:['shield','hammer'],healer:['cleric','bell']};
const LEGEND={fighter:'kael',mage:'nyx',tank:'borra',healer:'liora'};
function rnd(seed){let s=seed;return()=>{s=(s*1664525+1013904223)>>>0;return s/2**32}}
export const P0={h0:60,h1:32,a0:12,a1:12,d1:2,twist:true,eraPerWorld:0.25,aura:1,th:4}
let P={...P0}
let LEAN={tank:{a:.3,d:.8,h:4},fighter:{a:1,d:.25,h:2},mage:{a:.6,d:.2,h:1.6},healer:{a:.25,d:.3,h:2}}
function unit(role,lvl,card){const p=(4+2*lvl)*RAR[card.r]*(1+P.eraPerWorld*(card.era-1))*(1+0.1*(card.s-1));const L=LEAN[role];
 return{role,style:card.st,p,atk:L.a*p,def:L.d*p,max:L.h*p,hp:L.h*p,heal:role=='healer'?0.5*p:0,guard:false}}
const dmg=(a,d)=>Math.max(1,Math.round(a-d/2));
function enemy(g,world){let e={hp:P.h0+P.h1*g,atk:P.a0+P.a1*g,def:P.d1*g,world};if(world==2){e.atk*=1.3;e.hp*=.85}return e}
export function battle(team,e,crit=false){e={...e,max:e.hp};team=team.map(u=>({...u}));let stun=false;
 for(let t=1;t<=30;t++){
  if(e.world==4){const f=team.find(u=>u.hp>0);if(f)f.hp-=0.05*f.max}
  if(e.world==5)e.hp=Math.min(e.max,e.hp+0.05*e.max)
  for(const u of team){if(u.hp<=0)continue;const nd=(a)=>{let d=dmg(a,e.def);if(e.world==3)d=Math.max(1,Math.round(d/2));return d};const sd=a=>dmg(a,e.def);
   if(u.role=='healer'){const alive=team.filter(x=>x.hp>0);
     if(u.style=='liora'){for(const x of alive)x.hp=Math.min(x.max,x.hp+0.6*u.heal)}
     else if(u.style=='bell'&&t%3==0){for(const x of alive)x.hp=Math.min(x.max,x.hp+0.5*u.heal)}
     else{const lo=alive.sort((a,b)=>a.hp/a.max-b.hp/b.max)[0];let h=u.heal;if(u.style=='cleric'&&lo.hp<lo.max/2)h*=1.5;lo.hp=Math.min(lo.max,lo.hp+h)}
     continue}
   let d=0;
   if(u.style=='swordsman'){d=nd(u.atk)*(t%3==0?2:1)}
   else if(u.style=='archer'){d=t%2==0?Math.round(u.atk):nd(u.atk)}
   else if(u.style=='kael'){d=t%2==0?2*Math.round(u.atk):nd(u.atk)}
   else if(u.style=='fire'){d=t%3==0?sd(1.5*u.p):nd(u.atk)}
   else if(u.style=='nyx'){d=t%2==0?sd(1.5*u.p):nd(u.atk)}
   else if(u.style=='storm'){d=t%3==0?3*sd(0.6*u.p):nd(u.atk)}
   else {d=nd(u.atk);if(u.style=='hammer'&&t%3==0)stun=true;if(u.style=='shield'&&t%3==0)u.guard=true}
   if(crit&&t==1){d*=2;crit=false}
   e.hp-=d}
  if(e.hp<=0)return true
  if(stun){stun=false}else{
   const alive=team.filter(x=>x.hp>0);const targets=e.world==6?alive.slice(0,2):[alive[0]];
   const breath=e.world==7&&t%3==0;
   for(const f of (breath?alive:targets)){let d=dmg(breath?0.5*e.atk:e.atk,f.def);if(f.guard){d=0;f.guard=false}if(f.style=='borra')d=Math.round(d*.7);f.hp-=d}}
  if(!team.some(u=>u.hp>0))return false}
 return false}
export function run(perWeek,weeks,skip=[],seed=1,opts={}){P={...P0,...opts};LEAN.tank.h=P.th??4;const r=rnd(seed);
 const L={fighter:0,mage:0,tank:0,healer:0};const owned={};
 const best={fighter:{st:'swordsman',r:0,era:1,s:1},mage:{st:'fire',r:0,era:1,s:1},tank:{st:'shield',r:0,era:1,s:1},healer:{st:'cleric',r:0,era:1,s:1}};
 let world=1,stage=1,bag=[],beat=[],drops=0;
 for(let w=0;w<weeks;w++){const season=Math.floor(w/6)+1;
  for(let d=0;d<perWeek;d++){drops++;const nEx=w>=4?4:3;
  const floor=d<2?1:d==2?2:d==3?3:4;let rar=floor;if(r()<0.15&&rar<4)rar++;
  const ms=[];while(ms.length<nEx){if(!bag.length)bag=[...MUS,MUS[Math.floor(r()*8)]].sort(()=>r()-.5);const m=bag.pop();if(!ms.includes(m))ms.push(m)}
  const done=ms.filter(m=>!skip.includes(m));for(const m of done)L[ROLE[m]]++;
  if(done.length){const role=ROLE[done[Math.floor(r()*done.length)]];const st=rar==4?LEGEND[role]:STYLES[role][Math.floor(r()*2)];const key=st+rar;
   owned[key]=owned[key]||{st,r:rar,era:world,s:0};const c=owned[key];c.s=Math.min(5,c.s+1);c.era=Math.max(c.era,world);
   const score=x=>RAR[x.r]*(1+P.eraPerWorld*(x.era-1))*(1+0.1*(x.s-1));if(score(c)>=score(best[role]))best[role]=c}
  const team=['tank','fighter','mage','healer'].map(k=>unit(k,L[k],best[k]));const hp_=team[3].p*(P.aura??0.75);for(const u of team){u.max+=hp_;u.hp+=hp_}
  if(stage<=10){const g=(world-1)*10+stage;if(battle(team,enemy(g,P.twist?world:1))){if(stage==10)beat.push(drops);stage++}}
  if(stage>10&&world<season){world++;stage=1}}
  if(stage>10&&world<season+1&&w%6==5){world++;stage=1}}
 return {beat,world,stage}}

```

## Decisions log

- Sprint 1: types (`Muscle`, `Gear`, `Mode`, `Rarity`, `Combo`, `MUSCLES`, `GEAR`, `RARITIES`) live in `core/types.ts`; muscle labels/colors and gear labels live in `core/muscles.ts`; `poolFor` lives in `core/library.ts` next to `LIBRARY`.
- Sprint 1: muscle UI labels are Chest, Back, Shoulders, Biceps, Triceps, Quads, Hams, Core.
- Sprint 1: `pool: false` items get `compound: false`, `needs: []`, `repMin = repMax = defaultReps`, `easier: ''` (never used by drops).
- Sprint 1: the 13 NEW items got equipment, emoji, default weight/reps and a one-line description picked to match their neighbours; existing defaults are unchanged.
- Sprint 1: `pool: false` items still show in the PresetEditor library (free workouts), grouped under their muscle.
- Sprint 1: `addToPreset` copies only `Exercise` fields from a library item, so muscle/pool data stays in code, not the DB.
- Sprint 2: `Drop` and `DropKind` (Section 5, verbatim) were added to `core/types.ts` now because `deriveBag` reads drops; Dexie and the storage API stay in Sprint 3.
- Sprint 2 (orchestrator): a muscle with zero pool candidates for the owned gear is ineligible at draw time, like cooldown (skipped, stays in the bag); the wildcard never resolves to it.
- Sprint 2: if gear leaves fewer than `n` eligible muscles, the drop is dealt short rather than breaking cooldown (with no gear at all, size-4 drops alternate 4, 2). The compound rule is skipped if no drawn muscle has a compound for the owned gear.
- Vince: scheduled days may be back to back; max 6 drop days a week
- Sprint 2: `scheduleFor` returns `'YYYY-MM-DD'` strings (same format as `Drop.day`); `isoDate(t)` lives in `core/drops.ts`.
- Sprint 2: `deriveBag(drops, dropSeed)` takes the seed (bag order needs it) and filters to cleared, non-deleted drops itself, ordered by `clearedAt` then `id`.
- Sprint 2: bags are numbered from 0. Bag state is the undrawn slots of the open bags, oldest first, plus the next bag index and the cooldown muscles. Replay rules are in the `wild` line below.
- Sprint 2: the compound swap picks among that muscle's compound candidates with the same seed (`dropId + '|ex|' + muscle`).
- Sprint 2: a focus muscle on cooldown or with no candidates throws (the Focus sheet must not offer it). If its slot is not in the open bags, it is taken from the next bag.
- Sprint 2: "first drop ever: 1 set" applies only at streak height 0 to 1, as the table row says.
- Sprint 2: `drawDrop` also returns the bag as it will be once the drop clears; the tests check that it equals `deriveBag` replaying the drop.
- Sprint 2 fix: `Drop.wild?: Muscle` records what the wildcard resolved to (set from `drawDrop`'s return). Replay spends the wildcard only for `wild`; every other muscle takes its first regular slot in bag order (possibly in a later bag), so deleted or merged clears never spend the wildcard for a regular slot. A drop draws at most one wildcard (a second one, met after crossing into a new bag, is skipped and stays) so one field is enough. No back-compat branch for drops without `wild`: none were ever stored before this field, and a new drop without a wildcard also has no `wild`.
- Sprint 3: `Settings.dropSeed` is optional in the type (older records and the default before first launch lack it). `storage.ensureDropSeed()` runs from `main.tsx` on every launch: a settings record created only for the seed gets `updatedAt: 0`, so restoring a backup or syncing Drive on a fresh install still wins (as before, when a fresh install had no settings record); adding a seed to existing settings bumps `updatedAt`, so two upgraded devices converge on one seed.
- Sprint 3: `mergeDumps` keeps the other side's `dropSeed` when the winning settings have none (written by a pre-drops app version), so the schedule never silently changes.
- Sprint 3: `DataDump.version` is `1 | 2` with `drops` optional on input (version 1); exports and merges are always version 2 with `drops`. `isDump` rejects a `drops` that is present but not a list.
- Sprint 3: the delete cascade follows `Session.dropId`; `listDrops` returns live drops ordered by `day`.
- Sprint 4: `storage.setGoal` always writes `at` = next Monday (`nextMonday()` in `core/tower.ts`). With no earlier change `goalAt` falls back to the earliest one, so the onboarding pick applies to the current week too. Two picks in one week share the same `at`, so `goalAt` breaks ties by `updatedAt` (latest pick wins).
- Sprint 4: `MODES` lives in `core/types.ts`; `modeOf`, `goalOf`, `MODE_LABEL` and `MODE_NOTE` in `core/muscles.ts`. Picker sub-lines: Chill "2 a week · Maintenance", Steady "3 a week · 1 bag a week", Grind "4 a week", Hardcore "5 a week". Profile's segmented control shows the mode from next Monday; its hint adds "Starts Monday" when that differs from the goal in effect. An old goal of 6 or 7 shows as Hardcore; tapping Hardcore then writes 5.
- Sprint 4: `storage.migrateGoal()` runs on every launch from `main.tsx` and is a no-op once the goal from next Monday is 2 or more, so it fires once (again only if a pre-modes device syncs in a goal of 1).
- Sprint 4: the current week's fill on Home uses `materialForWeek(week.count)`; the collapse animation uses `materialForHeight` (past towers carry no counts). The "{material} unlocks" chip on future slots went with `TIER_START`.
- Sprint 4: Chill nudge. `chillStreak(tower, goals)` counts consecutive goal-hit weeks with goal 2 or less, back from last week (this week too once it is done). The tile shows when it is 4 or more, the mode from next Monday is Chill, and now >= `settings.chillNudgeHiddenUntil`. Both "Switch" and "Not now" set that to the Monday 4 weeks out, so it shows once; when it returns the headline uses the real count ("8 clean weeks").
- Sprint 5: "logged" uses `performed()` (exercises marked done; if none are marked, every exercise with sets), because entries start pre-filled with one set. Cleared = every drop exercise performed; else partial. Set at Finish (`finishSession` in `data.ts`), shown on Done.
- Sprint 5: Home status order: an open drop (header "Drop waiting", tile "Open drop" or "Resume drop" once its session exists), then today's unopened scheduled drop, then "Drop cleared" (a drop cleared today; the muted line adds "Next drop {day}"), then "Next drop {weekday}" (this week or next). The muted line under the header keeps the streak.
- Sprint 5: Bonus = cleared drops this week (any kind, by `clearedAt`) have reached the week's goal; applies to today's scheduled drop, waiting or open.
- Sprint 5: the crate tile sits in the bottom thumb slot where "Start workout" was. With no drop waiting or open, "Summon a drop" is the primary button there instead of a text button.
- Sprint 5: the crate is opened (Drop created, `openedAt`) when "Open drop", Summon or a Focus muscle is tapped. Leaving the reveal keeps it open; reopening it skips the animation. A discarded scheduled drop is waiting again (the bag is untouched).
- Sprint 5: one open workout overall. Starting a drop or a free workout while a draft session or an open drop exists asks the discard question; discard soft-deletes the draft (its drop cascades) and every open drop.
- Sprint 5: "first drop ever" = no drop finished yet (cleared or partial).
- Sprint 5: Focus sheet offers muscles with a regular slot in the open bags, not on cooldown, with a pool exercise for the owned gear. If none (empty bag, or only the wildcard left) it offers the next bag's muscles.
- Sprint 5: reveal taps. A tap on the crate cracks it, then bursts it; a tap anywhere else (or during the card flight) skips to the cards. Reduced motion: the crate fades in and the cards fade in 0.7 s later with no taps. Cards show the muscle chip, name, sets x rep range and the easier version.
- Sprint 5: added Section 3's "game art" and "crate reveal" overrides to `DESIGN.md` (battle playback waits for v3).
- Sprint 6 (orchestrator): targets and PRs use the exercise's library rep range (`repMin < repMax`); custom exercises and retired `pool: false` items (whose `repMin == repMax`) get no target line and never a PR chip, showing only the "last time" line (or first-time defaults copy). In `lb` mode, `stepSize` is the weight wheel's configured increment converted to kg via `toKg(stepSize, unit)`.
- Sprint 6: `finishSession` runs inside an atomic `storage.putFinishedSession` transaction so the finished session and `drop.prs` save together and double-taps cannot finish twice; Done derives per-exercise progress with `workoutProgress(s, sessions)` so page reloads keep PR chips and muted lines for both drops and presets.
- Sprint 6: Done reuses `Confetti` scaled by outcome (baseline 30 pieces with no PR, 56 for a rep PR, 96 larger pieces for a weight PR) and skips confetti and intro spring motion when `prefers-reduced-motion` is active.
- Sprint 7: The 14-day window starts today in local time and counts today's reminder only before `notifyAt`. The automatic prompt is tracked per device and runs after the first local clear with notifications installed, unless Profile already requested it. Reminders can fire during idle with inexact alarms. Partial drops stay eligible under the cleared-only filter, and notification taps use the normal Home state.
- Sprint 8 (orchestrator): Call `setRegisteredWidgets({ widgets: ['com.vinzy0.tower.DropWidget'] })` on every app start, once per process, before `reloadAllTimelines()` or `requestWidget()` because the plugin keeps providers in memory. `settings.widgetRegistered` records the first successful registration only.
- Sprint 8 (orchestrator): Implement the widget in `android/app/src/main/java/com/vinzy0/tower/DropWidget.java` because the Android app uses Java. The widget follows the behavior in 2.9.
- Sprint 9: `Drop.golden?: boolean` stores the crate's golden roll alongside rarity and combo. Older drops keep their stored common rarity and count toward pity if cleared.
- Sprint 9: The legendary pulse follows the fifth shake. The combo banner enters above Start after the last card lands, so it stays visible while the cards scroll.
- Sprint 9: Done shows `Loot earned · {rarity}` on a saved clear.
- Sprint 8: CI builds the APK on workflow_dispatch for any branch, but publishes the "apk" release only from main, so feature-branch checks never replace Tower.apk.
- Sprint 10 (orchestrator): The compound rule takes priority. Each slot prefers candidates the previous season did not use and repeats only when that slot has no unused candidate. The other slot uses non-compounds when available, so chest's DB fly may repeat every season.
- Sprint 10 (orchestrator): Each muscle rotates up to two exercises from its gear-filtered `poolFor`. Profile shows the resulting list even when it contains fewer than 16 exercises. A muscle with an empty rotation stays in the bag and is ineligible to draw.
- Sprint 10: The epoch uses the earliest non-deleted drop's opening week, including open and partial drops. Before the first live drop, Profile previews Season 1, week 1. Gear changes rederive the rotation from the current gear and existing drops retain their recorded exercises.
- Sprint 10: The sixth recap stat is muscles trained, counted as distinct muscles with logged sets. Recap stats use the finish date of drop workouts and include partials for sets and PRs. Muscle rankings use set counts and show ties, including zero-set muscles in the least-trained ranking when any muscle was trained.
- Sprint 10: The recap uses one sage tile for drops cleared and five neutral tiles in a single scrolling column to stay within the three-pastel limit.
- Sprint 10: First open includes resuming the app. A device-local marker keyed by the rollover's start week opens the immediately preceding recap once. Profile links to the most recently completed season.
- Sprint 10: Share uses plain text via Web Share when available and saves a `.txt` file through `platform/share.ts` on platforms without Web Share.
- Sprint 11: Match MuscleWiki pages by movement and equipment when titles differ. Face pull links to the half-kneeling rope demonstration for the fixed high pulley. The three YouTube fallbacks use form URL encoding (spaces become `+`).
- Sprint 11: The physical Android phone check is pending to confirm that the link opens with a way back to the workout. Add `@capacitor/browser` only if the APK WebView traps the user.
- Sprint 12 (orchestrator): Monthly photos reuse `platform/camera.ts` unchanged and use the workout photo tables and local Tower backups. Drive sync excludes them. Deleting in Profile removes the app copy and leaves any native gallery copy in place.
- Sprint 12 (orchestrator): The existing toast accepts an optional action with a label and callback. Calls with just a message and optional duration keep their existing behavior.
- Sprint 12: Home checks the local calendar month on open and resume. The prompt stays available until a photo exists or the user skips. Skips are keyed by month in the device-local `kv` table as `progressPhotoSkipped:YYYY-MM`.
- Sprint 12: The monthly prompt sits above the neutral week card. It can appear alongside the Chill nudge and drop crate within the three-tile limit. On short screens the header can scroll so the drop action stays reachable.
- Sprint 12: One selected month offers a detail view and a second selection opens comparison, earlier month on the left. The current month can be retaken from either view and is replaced under the same ID.
- Sprint 13 (orchestrator): Shieldbearer Guard and Hammerguard Stun are added to the tank's normal attack, matching the Appendix A model used for the balance targets. Ethereal halves that attack, while Guard and Stun count as skills.
- Sprint 13 (orchestrator): The Swordsman's every-third-turn double hit is a skill. Both hits deal full damage against Ethereal enemies.
- Sprint 13: Replay uses the current team settings with the cards owned at each clear. Tied default scores favor the most recent pull as in Appendix A, and tied loss reasons favor Tank or Fighter.
- Sprint 13: A victory lap grants a second pull of the same drop rarity and muscles using `dropId + '|bonus'` as its ID for both seed suffixes. Show the boss gate once the boss is the current stage and the next season has opened.
- Sprint 13: Battle history keeps the loss text and role level from the attempt. Its Focus suggestion uses the bag and gear at the time the history is viewed.
- Sprint 13 (Vince): A synthetic drop that deals a skipped muscle is partial under 2.2 rule 4 and gives no pull, role levels, or stage attempt. The Appendix A training and rarity streams still advance as before.
- Sprint 13: A never-trained role starts its 21-day tired clock at the first cleared drop. With no cleared drops, all roles start fresh.
- Sprint 14: Enemy cards show global stage `g` in the `Lv` badge (the model has no enemy level); regular enemies use the common `#A9ABAF` 2 px frame and bosses use a 3 px `#D9BE55` frame with a Phosphor crown icon.
- Sprint 14: Card stats display rounded integers (`Math.round`), and `Card` scales padding and font size with a `@min-[130px]` container query so 4-up phone lineups do not wrap names or numbers. `SKILL_TEXT` in `src/game/cards.ts` and `Card`'s optional `showSkill` prop expose skill copy for Sprint 15's detail sheet.
- Sprint 15: Endless Climb and Collection show on `/team` as disabled "Coming soon" rows (displaying `endlessBest` if set and `{owned}/36 collected`) until Sprint 16 implements them; Boss Rush remains hidden until Sprint 16 adds its availability rule.
- Sprint 15: Crate reveal previews the pull via `previewPull` (current role level and tired state, next star count or `New!` / `+1 level` past 5 stars) inside the scrollable card list after the combo banner so the Start button stays pinned.
- Sprint 15: Lineup drag-to-reorder uses `motion/react` `Reorder.Group` (`axis="x"`) saving on drag end, paired with Left/Right position buttons inside the card detail sheet as an accessible fallback.
- Sprint 15: `BattlePlayback` plays up to 8 turns of 2.15 animations (jumping straight to the end state under `prefers-reduced-motion` and resetting unit transforms on skip), is shared by Done and `/team`'s "Last battle" sheet, and launches Focus drops via `launchFocusDrop` (rechecking bag eligibility and the one-open-drop discard prompt). Added the battle playback override to `DESIGN.md`.
- Sprint 16: `bossRushPull` picks the role from `DEFAULT_ORDER` with `dropSeed|rush|season|i`, rolls rarity from a rare floor using 2.7's luck thresholds (`>= 97` legendary, `>= 82` epic, else rare) with `|rarity`, and picks style with `|style`. `deriveGame` replays `settings.bossRush` entries in timestamp order alongside cleared drops so pulls feed owned cards, stars, eras, bonus levels, and later battles.
- Sprint 16: Boss Rush also requires at least 1 beaten Campaign boss (`beatenBosses > 0`) in addition to week 6, at least 1 cleared non-partial drop that week, and no prior run recorded for that season (even a 0-boss run).
- Sprint 16: Endless Climb reports the highest cleared floor (`0` if defeated on floor 1) as the floor reached and updates `settings.endlessBest` only when exceeded, replaying the stopping floor in `BattlePlayback`.
- Sprint 16: Season recap adds "Best pull" (highest rarity, then era, then stars across both drop and Boss Rush pulls in that season, or `—`) and "World reached" (derived at the season's end timestamp) as neutral rows below the six v2 stats, keeping the single sage tile.
- Sprint 16: `/collection` groups all 36 cards into the 4 role rows (`DEFAULT_ORDER`) sorted by rarity, showing a dark sprite silhouette with `?` for unowned cards and a detail sheet with skill, era, and stars on tap for owned cards.
- Sprint 16: browser check deferred to Sprint 18 QA
- Sprint 17: World `w` uses the enemy, boss and twist from base world `((w - 1) % 7) + 1`. Append the Roman numeral for `ceil(w / 7)` to both enemy names starting at World 8 (8–14 = II, 15–21 = III, 22–28 = IV). All elite cycles use the same alternate palette for each enemy.
- Sprint 17: Bosses reuse the base silhouette with a darker palette and a crown or horns layer. Elite bosses darken the elite palette and keep their boss overlay. The original Skeleton King palette is used in World 1.
- Sprint 18: Done keeps its photo tile and uses a text-only, underlined “Train it now” action. The footer remains the single primary button.
- Sprint 18: Reduced motion shows the crate cards directly, keeps the battle result immediate and skips sheet slides and tower movement while preserving tower status messages.
- Sprint 18: Verified Section 8 on the web at 390 px in dark mode, including the deferred Sprint 16 Collection, Endless Climb and Boss Rush checks. APK checks are listed in `PROGRESS.md` for Vince.
- Cardio and potions (Vince): a treadmill session is a `Session` with `kind: 'cardio'`, `cardio: { seconds, meters }`, `presetId: ''` and no entries, saved finished from `/cardio` (Home's "Cardio" text button). It counts for the weekly tower like any finished session and never creates, clears or stands in for a drop, so drop status, reminders and the widget are unchanged. Targets live in `core/cardio.ts`: last minutes at last distance + 0.1 km (0.1 mi in `lb` mode); after two targets met in a row (target distance within target minutes) +2 min at the same pace, distance rounded to 0.05. Coach notes: stuck (no pace gain over 3 sessions) and sliding (pace down 2 sessions running, wins over stuck); while sliding the target is the session before the dip, so the note and the target agree. A cardio session brews one potion (no stacking) for the battle of the next cleared drop after it, derived in `deriveGame(..., cardioAt)`: Iron (+25% DEF) after a "team fell" loss, else Power (+15% ATK) (`POTION` in `balance.ts`). Campaign only. A potion whose next cleared drop is a victory lap has no battle and is spent. The balance test runs every scenario again with a potion before every battle: Steady stays 8/8, Chill 0/8 and every skip 0/8.
- Progression coach (Vince): set 1 of a new exercise entry starts at the `targetFor` primary target; later sets start at last time's set. Done shows last vs today per exercise, with "Close one, still counts" for a dip of 1 rep or one step. `coachNote`: sliding (best weight down 2 sessions running) > reset (5+ sessions without beating the best, suggests ~10% lighter) > stuck (3+). After a PR over last session while still under the all-time best, Done cheers instead of repeating the stall. Cardio targets that are met never count as a dip or a stall.
- Widget v2 (Vince): replaces the 2x1 strip in 2.9 with a 2x2 resizable tile: butter (drop waiting), sage (cleared) or dark (rest day) with the pixel crate closed, open or sleepy, plus weekly dots from `week: { done, goal }` (all finished sessions, cardio included). Old JSON without `week` hides the dots.
- Muscle first (Vince, 2026-12-06): the tower counts lifting sessions only (drops and free workouts, `towerDates`). Treadmill cardio brews a potion and shows in History but never fills the week; this supersedes "cardio counts toward the tower" and the widget's "cardio included" dots. Drops grow faster for hypertrophy (2.2 table): 3x3 from the start, 4x3 at height 4, 4x4 at 8+, about 10 hard sets per muscle a week at 5 drops. Drops stay at 4 muscles max because the cooldown leaves only the other 4 for the next drop.
