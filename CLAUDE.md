# hearth_v2: folder layout (read first)

This folder IS the repo (one checkout, one folder). Run installs, tests, lint and builds from here.

- Switch branches here instead of keeping a folder per branch.
- Extra worktrees only while a parallel worker truly needs one: `git worktree add /private/tmp/hearth_v2-<short-name> -b <branch>` (outside `Github Repos/`, never a sibling folder); remove with `git worktree remove` as soon as its work is merged or pushed. Never nest a worktree inside this folder (test and lint runners would run everything twice). Use `git worktree move`, never plain `mv`.
- `art-source/` (git-excluded, not in the repo) holds source art packs and local-only files. The Firebase admin key lives outside the project at `~/.config/hearth_v2/` (set via `FIREBASE_SERVICE_ACCOUNT_PATH` in `.env.local`).
- Related but separate repos: `hearthMVP`, `template-hearth`.

## graphify

This project has a graphify knowledge graph at graphify-out/.

Rules:
- Before answering architecture or codebase questions, read graphify-out/GRAPH_REPORT.md for god nodes and community structure
- If graphify-out/wiki/index.md exists, navigate it instead of reading raw files
- For cross-module "how does X relate to Y" questions, prefer `graphify query "<question>"`, `graphify path "<A>" "<B>"`, or `graphify explain "<concept>"` over grep — these traverse the graph's EXTRACTED + INFERRED edges instead of scanning files
- After modifying code files in this session, run `graphify update .` to keep the graph current (AST-only, no API cost)
