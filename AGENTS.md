All UI work must follow DESIGN.md (Pastel Blocks design system).

## Drops feature (active work)
- The spec is docs/tower-drops-prd.md. It is the source of truth: do not invent scope or add dependencies it doesn't list.
- Do only the sprint you were given. Tick its checkboxes in the PRD when done.
- A sprint is done only when `npm test`, `npm run lint` and `npm run build` all pass.
- Commit once at the end: "Sprint N: <name>".
- If the PRD is unclear or conflicts with the code, stop and report the question. Don't guess.
- Don't change game constants without re-running the balance test.
