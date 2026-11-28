# Content guide: reviewing, editing and adding to the banks

All educational content lives in `content/`, separate from the application code:

```
content/
  taxonomy.yaml             courses → domains (with overviews), subjects
  skills/<course>.yaml      Skill Bank
  strategies/strategies.yaml  Strategy Bank
  problems/<course>/<ID>.yaml one file per problem
  diagrams/<name>.svg       diagrams referenced by name (use currentColor so they work in dark mode)
```

Adding a problem, skill, strategy or course needs **no code changes**. The app loads every YAML file automatically at build time.

## Workflow

1. Copy an existing problem file, such as `content/problems/grade6/G6-G-01.yaml`, and edit it.
2. Run `npm run validate`. Fix every ✗ error and read every ! warning.
3. Run `npm run dev`, then play the problem in **both** modes (Guided and Select & Arrange).
4. After a teacher reviews it, set `review.status: reviewed` and fill in `reviewedBy` and `date`.

**Without a code checkout:** open *Problem Bank → Content review & import* in the app. Paste YAML, run the same checks, and save it as a *local draft* to play-test in that browser. Drafts are never published; add the file to the repository to publish.

## YAML tips

- Math uses `$…$` (inline) and `$$…$$` (display), written in LaTeX.
- To show a dollar sign, write `\$`.
- **Backslashes:** inside block text (`|`) and single-quoted strings, write LaTeX normally: `\frac{a}{b}`. Inside **double-quoted** strings, double every backslash: `"\\frac{a}{b}"`, `"\\$12"`. The validator reports a YAML error if you get this wrong.

## Problem anatomy

```yaml
id: G7-EE-01                 # unique; convention <course>-<domain>-<nn>
course: grade7               # a course id from taxonomy.yaml
subject: algebra             # number | ratios | algebra | geometry | statistics | logic
domain: "7.EE"               # must exist under that course
standards: ["7.EE.B.4b"]
difficulty: 2                # 1–5
statement: |                 # the problem as shown to the student
diagram: ladder              # optional; content/diagrams/ladder.svg
skills: [..]                 # must exist in the Skill Bank
strategies: [..]             # must exist in the Strategy Bank
quantities:                  # plain-English names, used in planning feedback
  money_left: "the money left for rides after admission"
steps: [...]
pathways: [...]
distractors: [...]           # wrong or unnecessary cards for Select & Arrange
planHints: [...]             # progressive planning hints (general → specific)
final: {...}
verify: {...}                # optional; omit if no meaningful check exists
reflection: "…"
solution: |                  # complete worked solution (shown in the summary)
source: { type: original, description: "…" }
license: "CC BY 4.0 (MathPath original content)"
review: { status: auto-checked, notes: "…" }
```

### Steps and dependencies

```yaml
- id: b2
  card: "Divide the remaining money by the price of one ride"   # an ACTION, never a result
  gives: bound                 # the quantity this step establishes
  needs: [money_left]          # quantities it uses (given by earlier steps)
  prompt: "How many rides could that money pay for?"
  response: { type: number, answer: "48/3.5" }
  ecf: "money_left / 3.5"      # recomputes the answer from `needs` → enables error-carried-forward
  hints: ["…", "…"]            # progressive; must not state the answer
  mistakes:
    - { answer: 17.14, kind: reading, feedback: "That ignores the admission fee." }
  explanation: "$48 \\div 3.5 \\approx 13.71$."
  skill: linear-inequality-context
  strategy: work-backward
```

- **Order is never stored.** A plan is valid when every step comes after the steps that give its `needs`. The validator lists how many orders each pathway accepts.
- **Pathways** are complete methods, written as a set of step ids. Steps can be shared between pathways. Each pathway may give each quantity only once.
- `ecf` is optional, and is for number steps only. The validator evaluates it with the correct earlier values and requires it to equal `answer`, which also checks the intermediate arithmetic.
- `final.ecf` may be a list (one entry per method). `final.needs` lists the quantities the final answer uses.

### Response types

| type | fields | accepts |
|---|---|---|
| `number` | `answer` (number or expression such as `"5/18"`, `"sqrt(17)"`), `tol`, `form` (`simplestFraction` \| `integer` \| `exact`), `unit` | fractions, decimals (correctly rounded to at least 2 places), mixed numbers, percents, `$`, units, `√`, `π` |
| `expression` | `answer`, `vars`, `form` (`expanded` \| `factored` \| `primeFactorization`) | any equivalent expression |
| `equation` | `answer`, `vars`, `solvedFor` | any equivalent linear equation (scaled, rearranged, simplified) |
| `inequality` | `answer`, `vars` | equivalent inequality, either direction, same strictness |
| `ratio` | `answer: [a, b]`, `simplest` | `4:5`, `4 to 5`, equivalent ratios |
| `tuple` | `labels`, `answer`, `tol` | one box per value |
| `set` | `answer` | comma-separated, any order |
| `choice` | `options: [{text, correct, feedback, kind}]` | exactly one correct option |

`kind` (error type): `strategy`, `formula`, `algebra`, `computation`, `reading`, `form`.

**Equation equivalence limit:** the test (proportional side-differences) is exact for linear equations. For nonlinear equations it can reject an equivalent rearrangement, so keep nonlinear equation steps in a form students will naturally write, or use a `number` or `expression` step instead.

## What the validator checks

- Required fields; valid course, domain, subject and difficulty.
- Every referenced skill, strategy, prerequisite and diagram exists.
- The authored answer of every step, the final answer and the verification are **accepted by the same checker students use**.
- Intermediate results are consistent: every `ecf` / `final.ecf` recomputes the stated answer; `checks:` assertions hold.
- Every listed mistake is actually wrong.
- Each pathway is complete, has no duplicate quantities and no cycles; the author's order and every valid order are accepted.
- Steps that nothing uses (possible dependency mistakes) are flagged.
- Hints that contain a step's numeric answer are flagged (as a warning — some are false positives).

## Review checklist (human)

The automated checks cannot judge pedagogy. Before setting `review.status: reviewed`, confirm:

- [ ] The problem is well-defined and gives all the necessary information.
- [ ] The grade level and difficulty are appropriate, and the standards are cited correctly.
- [ ] Every step is meaningful (no trivial calculations split up just to fit the format).
- [ ] Card texts describe actions and never reveal results.
- [ ] `needs` lists true logical dependencies, so steps that are really independent stay swappable.
- [ ] Every mathematically valid method a student is likely to use is either a pathway or deliberately excluded.
- [ ] Distractors are plausible, and their `why` explains the misconception kindly.
- [ ] Hints are progressive and do not give the whole solution.
- [ ] The source and license are accurate. Never claim external verification that has not happened.
