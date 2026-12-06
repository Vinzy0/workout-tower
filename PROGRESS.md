# Drops progress

Builders and reviewers: Claude Opus 5.5 for sprints 1-5; from Sprint 6, GPT-6.2 Sol builds (Gemini 4 Neon fallback) and Gemini 4 Neon reviews sprints 6, 9 and 13.

| Sprint | Builder | Reviewer | Commit | Notes |
|---|---|---|---|---|
| 1 Library and muscles | Opus 5.5 | n/a | 3503884 | 50-item pool, gear checklist; decisions logged |
| 2 Drop engine | Opus 5.5 | GPT-6.2 Sol | c216823, 1233bbe | Review: wildcard replay bug fixed via Drop.wild. Grind adjacency question resolved by Vince's schedule change (53bdb09) |
| 3 Drop storage and sync | Opus 5.5 | n/a | 6e0f616 | Dexie v3, dump v2, dropSeed; cascade/seed untested (needs IndexedDB) |
| 4 Modes and tower blocks | Opus 5.5 | n/a | c9f2e27 | Mode picker, migration, materialForWeek, Chill nudge; goalAt tie-break fixed |
| 5 Drop UI | Opus 5.5 | n/a | fada630 | Crate reveal, Focus sheet, cleared/partial. Cleared uses performed() rule (needs Vince's look) |
| 6 Push yourself | Sol (2x HTTP 400) then Gemini 4 Neon | GPT-6.2 Sol | 2623f6a, 994fa4a | Review: 3 fixes (draft-only autosave, last by id, snapped lb targets); skipped 2-tab race and Done re-derive |
| 7 Notifications | GPT-6.2 Sol (Ivana) | n/a | 92683af | Plugin 8.3.1, exact alarm permission removed, on-device delivery unverified (phone check) |
| 8 Android widget | GPT-6.2 Sol (Ivana) | n/a | ab49172, 9f6d3de | Widget in Java (no Kotlin in build), register every start; CI run 46879575450 green; launcher behaviour is a phone check |
| 9 Rarity, pity, combos | GPT-6.2 Sol (Ivana) | Gemini 4 Neon | dc98ddb | Review: no bugs. Optional Drop.golden field |
| 10 Seasons | GPT-6.2 Sol (Ivana) | n/a | c052cd0 | Rotation slot-wise avoidance, gear-limited rotations, recap with 'Muscles trained' as 6th stat |
| 11 Form videos | GPT-6.2 Sol (Ivana) | n/a | a364850 | 47 MuscleWiki verified by builder (orchestrator re-check blocked by Cloudflare), 3 YouTube fallbacks; APK link-out is a phone check |
| 12 Monthly progress photo | GPT-6.2 Sol (Ivana) | n/a | 61d5bdc | Same storage as workout photos (backup yes, Drive no), toast Undo action; native camera is a phone check |
| 13 Game core | GPT-6.2 Sol (Ivana) | Gemini 4 Neon | e59e531, c04ddad | Skips modelled as partial drops (Vince's call); W1 boss: Chill 0/8 by 12, Steady 7/8 and skips 0/8 by 18. Review: fixed day-0 tired and pre-twist enemy stats |
| 14 Cards and World 1 art | Sol (Personal, HTTP 400) then Gemini 4 Neon | n/a | aa1d0c1 | Card, Sprite renderer, World 1 art, pixel crate; enemy Lv = global stage |
| 15 Team tab, pulls and battles | Gemini 4 Neon (3 runs; 2 stalled waiting on background jobs) | n/a | 98bd86d | Pull card, /team, swap/reorder, playback, loss reason + Train it now. QA note: Done shows Train it now + photo tile together (Sprint 18 polish) |
| 16 Collection and modes | Gemini 4 Neon (2 runs; 1 stalled) | n/a | b550942 | Collection, Endless Climb, Boss Rush (rare-floor luck roll), recap best pull/world; browser check deferred to Sprint 18 |
| 17 Worlds 2 to 7, twists, elite cycle | GPT-6.2 Sol (Ivana) | n/a | 31f8a2a | 6 enemies + boss overlays, trait lines, elite II/III naming |
| Schedule change | GPT-6.2 Sol (Ivana) | n/a | 53bdb09 | Vince: drop days may be back to back, max 6 a week |
| 18 Polish and QA | GPT-6.2 Sol (Ivana) | n/a | 77f872b | 15 web demo steps pass (2 fixed), one primary button on Done, reduced-motion pass, README; phone-only checks below |
| 19 Coach, cardio, widget, juice (Vince, 2026-12-06) | Opus 5.5 x4 (parallel) | Opus 5.5 (ponytail-review) | see feat/cardio-progress | Target pre-fill, last vs today, stall call-outs; treadmill cardio + potion (balance re-run); cute 2x2 widget (CI compiled); Motion celebration pass. Review: fixed cardio false-dip, set 2+ pre-fill, potion message, Finish lock |
| 20 Muscle first (Vince, 2026-12-06) | Opus 5.5 | Opus 5.5 (ponytail-review) | see feat/muscle-first | Tower counts lifting only (cardio = potion bonus); bigger drops 3x3 -> 4x3 -> 4x4 (~10 sets/muscle/week at 5 drops) |

## Phone-only checks for Vince

- [ ] **Sprint 19 widget.** Add the new 2x2 widget. Check the yellow "Drop waiting", sage "Drop cleared" and dark sleepy-crate states, the weekly dots after a workout, crisp pixel crate, and the picker preview.
- [ ] **Sprint 19 cardio and coach.** Log a treadmill session from Home and check the potion card. On the next drop, check the wheels start at the target and the Done screen shows last vs today.
- [ ] **Sprint 20 muscle first.** Log a treadmill session: the finish screen says "Bonus day" and the tower and widget dots do not move. The next drop deals 3 exercises x 3 sets.
- [ ] **Step 3 (APK feedback).** Open a crate and confirm the thud, tap sounds and haptics during the normal reveal. Switch Android to reduced motion and confirm the reveal goes straight to the cards.
- [ ] **Step 10 (APK notifications).** On a scheduled day, set the reminder two minutes ahead (default 07:30). Confirm delivery while the app is in the background and tap it to open Home. Check the first-clear permission prompt and the Profile recovery message after denying or revoking permission.
- [ ] **Step 11 (APK widget).** Add the widget from Profile or the launcher. Confirm it shows “Drop waiting” on a scheduled day, switches to “Drop cleared” on clear, refreshes after relaunch or date rollover, and opens Home when tapped.
- [ ] **Step 17 (APK backup).** With expendable test data, confirm the automatic backup in Documents/Tower, export a copy, wipe in-app data and restore through the Android file picker. Confirm drops, tower, cards, lineup and local photos return.
- [ ] **Sprint 11 form videos.** Open a “How to” link from the reveal and workout in the APK. Confirm the video opens and Android Back returns to the same screen and workout state.
- [ ] **Sprint 12 progress photos.** Capture and retake a monthly progress photo using the native camera. Confirm the thumbnail and comparison update, then verify delete and Undo. Check native gallery selection and the prompt when resuming in a new month.

## Web demo checklist results

Playwright Chromium, 390 px wide in dark mode. Dates and seeded training histories were isolated to the test browser.

1. **Pass** — Fresh onboarding showed the mode picker and accepted Chill.
2. **Pass** — Home showed the next scheduled drop and opened Summon a drop.
3. **Fixed** — Normal slam, shake, crack, three card flips and Start passed. Reduced motion goes straight to the reveal result.
4. **Pass** — Logged all three exercises and checked last-time sets and targets with seeded history.
5. **Pass** — Done showed Drop cleared, earned PR chips and the updated weekly tower count.
6. **Pass** — Three cleared drops used nine slots, showed all eight muscles and had no adjacent repeats.
7. **Pass** — Focus showed eligible muscles and the selected muscle led the drop.
8. **Pass** — Skipping one exercise showed 2/3 cleared with no loot or battle.
9. **Pass** — Switching from Chill to Steady showed Starts Monday.
10. **Phone-only** — Scheduled Android notification and tap into Home.
11. **Phone-only** — Android launcher widget and status updates.
12. **Pass** — Third drop met the Rare floor and Upper Jackpot raised a separate fixture from Uncommon to Rare.
13. **Pass** — Profile showed the Season 1 rotation and sampled drops used exercises from it.
14. **Fixed** — Pull preview, card stats, touch drag and battle skill passed. A loss showed a reason and Train it now launched the recommended Focus drop as a secondary action on Done.
15. **Pass** — The fifth clear pulled legendary Ironhide Borra, visible in Collection with its card detail.
16. **Pass** — Endless Climb saved floor 40 across reload. A seeded week-six Boss Rush beat one boss and granted a Rare+ pull.
17. **Pass** — Web export, wipe and restore reproduced drops, sessions, tower, cards, lineup and settings.
