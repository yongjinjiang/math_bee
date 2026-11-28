# Curriculum taxonomy and content sources

## Structure

The taxonomy (`content/taxonomy.yaml`) follows the **California Common Core State Standards for Mathematics** (CA CCSSM). According to the CDE standards database, they were approved by the CA State Board of Education in 2010 and updated in 2013.

- **Grades 6–8:** grade-level domains. Grade 6: RP, NS, EE, G, SP. Grade 7: RP, NS, EE, G, SP. Grade 8: NS, EE, F, G, SP.
- **Integrated Math I (Grade 9):** domains from the high-school conceptual categories: N-Q, A-SSE, A-CED, A-REI, F-IF, F-BF, F-LE, G-CO, G-GPE, S-ID.
- **Planned courses:** Integrated Math II, Integrated Math III and Algebra II are declared with `status: planned` and appear in the app as "coming later". The CDE database lists Math I/II/III, Algebra I/II, Geometry and others as disciplines, so more courses can be added the same way.
- **Subjects:** the app also groups content into six cross-grade subjects (number, ratios, algebra, geometry, statistics & probability, number theory & logic). These drive topic practice and mixed challenges.

Students choose a *level* (course) independently of their school grade.

## Sources consulted (November 2026)

| Resource | What we used it for | License (as stated on the site) |
|---|---|---|
| CDE CA Math Standards database — https://www2.cde.ca.gov/cacs/math | Standard codes, domain structure, disciplines | Public standards document |
| Illustrative Mathematics tasks — https://tasks.illustrativemathematics.org/ | How tasks are organized by grade, domain and standard; suitable task types | CC BY-NC-SA 4.0 |
| IM K–12 Math — https://illustrativemathematics.org/math-curriculum/ | Grade bands and the curriculum progression | Original IM K–12 Math: CC BY 4.0. IM v.360: CC BY-NC 4.0 (commercial use requires a separate license). IM trademarks are excluded from the CC license. |
| Open Up Resources 6–8 Math (1st ed.) — https://access.openupresources.org/curricula/our6-8math-v1/ | Grade 6–8 progression | CC BY |

**Not yet done:** the per-grade unit lists and the full cluster breakdowns in the CDE database were not fetched (the database is paginated by search). The domain lists above come from the CCSS structure, which the CDE domain filter is consistent with. A reviewer should confirm the cluster-level codes cited in each problem's `standards` field.

## Content policy

- **Every problem in the bank is original**, written for MathPath around standard mathematical ideas. No task text has been copied from IM, OUR or other sources.
- Because IM tasks are **CC BY-NC-SA**, they must not be copied into the bank unless the project accepts the NonCommercial and ShareAlike terms for those items, and gives attribution such as: *“Adapted from Illustrative Mathematics, licensed CC BY-NC-SA 4.0.”* Do not use IM trademarks such as “Illustrative Mathematics®” or “IM®” to name this project.
- Adapted content must set `source.type: adapted`, give the URL, and use a `license` that matches the source.
- `review.status` must be truthful:
  - `auto-checked` means the automated validator passed.
  - `reviewed` means a named human checked it.
  - Never mark content as externally verified when it has not been.

## Expansion plan toward 60–80 problems

Target roughly 15–20 problems per level, covering every subject at each level. Domains with no problems yet:

- **Grade 6:** 6.EE (expressions and one-variable equations), 6.NS (dividing fractions, negatives, coordinate plane), 6.SP (spread / MAD)
- **Grade 7:** 7.NS (rational-number operations), 7.G (scale drawings, circles, angles), 7.RP (constant of proportionality)
- **Grade 8:** 8.EE (exponents, scientific notation, slope from similar triangles), 8.G (transformations, angle facts, volume), 8.SP (bivariate data)
- **Integrated Math I:** N-Q, A-SSE, A-REI (systems of inequalities), F-IF, F-BF (sequences), G-CO, S-ID
- **Logic and number theory:** divisibility rules, parity and invariants, organized counting, simple proofs (a step toward the long-term proof goal)

Skills that exist in the bank without practice problems (circle measurement and others) should get problems first.
