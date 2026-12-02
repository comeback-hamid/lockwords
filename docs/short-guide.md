# Short guide (one page)

This page is the rule set agents follow. `docs/dev-guide.html` is the long background; where they differ, this page and `AGENTS.md` win. Status of every promise in the long guide: `docs/roadmap.md`, "Dev guide status".

## How we build
1. **The order of every change** is in `AGENTS.md`, "How every change goes": quick check, iPhone and TestFlight, video 1, first yes, full tests, video 2, second yes, merge.
2. **Spec first for a new feature** (OpenSpec). Tiny fixes skip it. More than about 10 tasks: split.
3. **Tests first.** Write the test, see it fail, then build.
4. **Nothing is dropped, only later.** A full pass of all flows runs on `main` after a day of merges.
5. **Hamid decides what and done.** Agents never invent an answer marked "(open)".

## What every change must say
- Under `Skipped:` (3 lines at most): every step and every **planned feature** that was left out, with the reason. Start with video 1.
- In a PR that touches AI (a prompt, a model call, a deck or word maker): until evals and tracing exist, the line is **"Skipped: evals, tracing"**. Once they exist, an AI change carries evals and tracing as normal tasks.
- The PR that starts, finishes or drops work also updates `docs/roadmap.md`, including the "Dev guide status" table.

## What we keep from the long guide
- Spec, tests first, CI, secret scan, health check and rollback on deploy.
- Plain English, one name per thing, Figma and `docs/product.md` as the single truth.
- A fresh verifier agent for each feature, and a note in the change record that it ran.
- Small PRs, one session per worktree, no push to `main`.

## What the status table means
- **Built**: it exists, with a proof (a file or a test).
- **Planned**: Hamid wants it; it has a row in the roadmap.
- **Later** and **Dropped**: only with Hamid's OK. Until he answers, a promise stays **Planned** or is marked "Later (proposed)".

A table row that is found wrong is fixed in the same PR. The first time that happens, we add an automatic check.
