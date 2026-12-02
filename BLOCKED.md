# Blocked: Sprint 13 (Game core) balance gate

**Sprint:** 13, Game core. Builder: GPT-6.2 Sol (Codex). The work so far is committed as "Sprint 13 WIP (blocked on balance)". Sprint 13 boxes stay unticked.

## What failed

The mandatory World 1 balance test (`src/game/campaign-balance.test.ts`) fails one scenario. Neither the PRD 2.13 constants nor the thresholds were changed.

World 1 boss beaten at drop N (— = not beaten within the limit):

| Scenario | Target | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Chill, 12 drops | never | — | — | — | — | — | — | — | — |
| Steady balanced, 18 drops | ≥ 7 of 8 | — | 16 | 17 | 17 | 17 | 18 | 18 | 18 |
| Steady skipping legs | never | **18** | **18** | — | — | — | — | — | — |
| Steady skipping core and back | never | — | — | — | — | — | — | — | — |
| Steady skipping arms | never | — | — | — | — | — | — | — | — |

Cause: the test drives the real engine with Appendix A's training and rarity streams. The pulls, though, come from the production rule (seeded by drop id), and those give different cards than Appendix A's `Math.random` pulls. Given the same lineups, the battle engine and Appendix A agreed on all 667 World 1 attempts. So this is pull luck at the margin (exactly drop 18), not a combat bug.

How the test models skipping: a skipped muscle is removed from the drop, and the drop still counts as **cleared** (pull, levels, stage attempt). Appendix A models it the same way. In the real app (PRD 2.2 rule 4), a drop with a skipped exercise is **partial** and gives no pull, no levels and no stage attempt. That makes skipping in the real app strictly harsher than in the test.

## The question

How should the balance gate be made to pass?

## Options

1. **Model skips the way the app does (recommended).** In the skip scenarios, a drop that dealt a skipped muscle is partial, as PRD 2.2 rule 4 says, so it gets no pull, levels or attempt. This measures real behaviour and is not a looser threshold, but it changes what the test measures.
2. **Use Appendix A's pull stream in the test**, not the production pulls. This reproduces the conditions the targets were set under. The cost: the test no longer exercises the production pull path in that scenario.
3. **Tune one constant in `balance.ts`**, e.g. raise boss HP slightly, then re-run every scenario. It changes the game for everyone and needs a re-check that balanced Steady still wins in ≥ 7 of 8.
4. **Accept the boundary:** allow "skipping legs" to beat the boss at exactly drop 18 in at most 2 of 8 seeds. This loosens the test, which RUN.md says not to do without your OK.

Also still pending in Sprint 13, after the balance call: the unit tests for each skill and each world twist, and the team tests (stars, eras, levels after a swap, tired, victory lap, boss gate, loss reasons).
