# Drops progress

Builders and reviewers: Claude Opus 5.5 for sprints 1-5; from Sprint 6, GPT-6.2 Sol builds (Gemini 4 Neon fallback) and Gemini 4 Neon reviews sprints 6, 9 and 13.

| Sprint | Builder | Reviewer | Commit | Notes |
|---|---|---|---|---|
| 1 Library and muscles | Opus 5.5 | n/a | 3503884 | 50-item pool, gear checklist; decisions logged |
| 2 Drop engine | Opus 5.5 | GPT-6.2 Sol | c216823, 1233bbe | Review: wildcard replay bug fixed via Drop.wild. Grind lands on Mon/Wed/Fri/Sun (PRD contradiction, needs Vince's call) |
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
