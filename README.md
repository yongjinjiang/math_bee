# MathPath — Think, Plan, Solve

A reasoning-first mathematics practice app for Grades 6–9 (Integrated Math I), built to train students to **organize their thinking before calculating**.

Every challenge has three stages:

1. **Plan your solution.** Arrange shuffled reasoning-step cards into a logically valid order. In *Select & Arrange* mode, leave out the unnecessary or misleading cards too.
2. **Execute your plan.** Carry out each step: numbers, fractions, expressions, equations, inequalities, ratios, lists, or theorem choices. Equivalent answers are recognized.
3. **Check and reflect.** Give the final answer, verify it against the original conditions, and review a full reasoning report.

It is a static web app. There is no backend, no accounts, and no paid AI. Progress is stored in the browser (`localStorage`) and supports several local learner profiles.

## Quick start

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # engine, content and end-to-end UI tests
npm run validate   # automated checks on every problem in content/
npm run build      # validate + typecheck + production build into dist/
```

## Deployment (GitHub Pages)

`.github/workflows/deploy.yml` tests, builds, and deploys `dist/` on every push to `main`. One-time setup: in the repository's **Settings → Pages**, set **Source** to **GitHub Actions**. The app uses a relative base path and hash routing, so it works under any repository name without extra configuration.

## How it works

| Area | Where | Notes |
|---|---|---|
| Content (the three banks) | `content/` | YAML files, separate from the code. See [`docs/CONTENT_GUIDE.md`](docs/CONTENT_GUIDE.md). |
| Curriculum taxonomy | `content/taxonomy.yaml` | CA CCSSM domains for Grades 6–8 and Integrated Math I. Integrated Math II/III and Algebra II are declared as *planned*. See [`docs/CURRICULUM.md`](docs/CURRICULUM.md). |
| Answer checking | `src/engine/answers.ts` | Uses mathjs. Expressions are compared by evaluating them at sample points. Two equations count as equivalent when one side-difference is a nonzero constant multiple of the other; inequalities also need a positive multiple and the same strictness. Supports simplest-form, factored-form, prime-factorization and “solved for x” requirements. |
| Plan checking | `src/engine/plan.ts` | Each step declares the quantity it `gives` and the quantities it `needs`. Any order in which every step comes after its providers is valid, and any complete pathway (method) is valid. |
| Scoring | `src/engine/scoring.ts` | Plan 40%, execution 45%, final answer 10%, verification 5% (renormalized when there is no verification). Includes error-carried-forward and anti-guessing rules. |
| Validation | `src/engine/validate.ts`, `scripts/validate-content.ts` | Runs in CI, in tests, and live on the in-app *Content review* page. |
| Progress & game layer | `src/state/store.ts` | Profiles, XP and levels, skill and strategy mastery, achievements, daily challenge, review queue. |
| UI | `src/pages/`, `src/components/` | React + TypeScript + Vite. KaTeX for notation, dnd-kit for accessible drag-and-drop (mouse, touch and keyboard, plus arrow buttons). |

### Scoring details

- **Planning:** full credit only for a first-try plan with no hints. Each rejected submission costs 15%. Three or more rejections cap the plan at 50%, so shuffling cards until one order is accepted cannot earn mastery. Guided help ("place the next card for me") caps it at 60%. Mastery labels: *independent*, *first try with hints*, *self-corrected*, *assisted*.
- **Execution:** each step is scored on its own. Retries, hints and answer-form corrections reduce credit. On multiple-choice steps, guessing earns little.
- **Error carried forward:** after a wrong numeric answer, a student can *keep their answer and continue*. Later steps with an `ecf` formula are re-checked against the student's own value. Correct reasoning from a wrong earlier value earns 85% process credit, and a consistent final answer earns 75%.
- **Mistake diagnosis:** authored common mistakes give targeted feedback tagged *strategy*, *formula*, *algebra*, *computation*, *reading* or *form*. Sign errors, place-value slips and near-misses are detected automatically.

### Challenge modes

*Guided Thinking* and *Select & Arrange* are implemented. *Missing Steps* and *Independent Thinking* are declared in the type system and shown as “coming later”. The content model (steps with `gives`/`needs`, multiple pathways, distractors) already contains what those modes need. Free-form reasoning is deliberately **not** auto-graded.

## Current content status

This is the **first, representative content set** (15 problems, 26 skills, 15 strategies), intended for validating the learning experience before expanding toward the 60–80 problem target:

| Level | Problems |
|---|---|
| Grade 6 | ratio reasoning (tape diagram), composite area (two methods), GCF kits (two methods), mean / missing value (two methods) |
| Grade 7 | successive percent change (two methods), inequality word problem (two methods), dice probability, work-backward story (two methods) |
| Grade 8 | sliding ladder (Pythagorean Theorem), ticket system (substitution / elimination), linear model (two methods), repeating decimal |
| Integrated Math I | linear vs. exponential growth, coordinate proof (rhombus vs. square), consecutive odd integers (two methods) |

All problems are original and pass the automated checks. **None has been reviewed by a teacher yet.** Each is marked `auto-checked · awaiting teacher review` until a human reviewer changes its `review.status`.

## License

The application code is intended to be MIT-licensed, and the original educational content is labeled CC BY 4.0. The project owner should confirm both choices and add a `LICENSE` file naming the copyright holder.
