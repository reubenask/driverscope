# Experimental Design Planner

Open **Protocols → Experimental Design Planner**. The four-mode shortcut builds one four-period crossover per coded participant. The what-if planner also supports repeated, parallel and mixed assignments. The example text is fictional. Replace it with a research question, a hypothesis you are prepared to test, an outcome and unit, instruments, target population and declared rules.

## Try two designs

1. Open the what-if planner. Choose **Four modes**, enter 51 participants and leave the roster empty. The app generates coded IDs. With Williams order there are 204 planned trials. Fifty-one people cannot fill complete four-person blocks. The allocation tables show which positions and preceding conditions are underrepresented. No participant is removed to force a balanced display.
2. Choose **Weather × display**. Weather has three levels within person and display has two levels between people. Enter 24 codes with two observed expertise groups of 12 people each. Use a line such as `S01 | Novice` for each entry. With blocked display assignment and Williams order each expertise × display cell receives six people. Each person sees three weather conditions with the assigned display. Expertise remains an observed grouping attribute. A difference between expertise groups does not identify a causal effect.
3. Check timing, planned events and consequences of carryover and fatigue. Inspect **Compare alternatives** and the assignment grid. Confirm the hypothesis and rules, then select **Use this design**. The active plan and audit are saved in study JSON and the embedded Excel study. Download the manifest and schedule separately for review.

## Design choices

| Method | Allocation | What it can balance |
| --- | --- | --- |
| Simple random | Independent random between-arm choice and independent within-person permutations | No exact marginal or sequence balance is promised. |
| Blocked random | Shuffle arms within each observed expertise stratum in blocks. Randomize trial order independently for each person. | Between-arm sizes differ by at most one per stratum. Order and carryover can remain unequal. |
| Cyclic Latin | Block arms, then rotate a relabeled list of repeated treatments. | A complete block of k people balances k trial positions. Immediate predecessors need separate review. |
| Williams | Block arms, then rotate the alternating low/high sequence. For odd k, also include all reversed sequences. | With k greater than one, a complete block uses k people for even k or 2k for odd k. It balances each position and each distinct ordered pair of immediately adjacent treatments. |

A treatment in this table is one combination of all within-person factor levels. The schedule applies repeated orders within each expertise × between-arm cell. For parallel designs there is one trial per person. Latin and Williams then reduce to blocked arm allocation. The same seed, input order, factors and algorithm produce the same assignment. The generator is a deterministic shuffle for reproducible planning. It does not conceal allocation.

The blocking and Latin approaches draw on the [NIST discussion of randomized blocks](https://www.itl.nist.gov/div898/handbook/pri/section3/pri332.htm) and [NIST Latin square guidance](https://www.itl.nist.gov/div898/handbook/pri/section3/pri3321.htm). First-order balance follows [Williams, 1949](https://doi.org/10.1071/CH9490149). These are scheduling tools. The design grid alone cannot establish that the outcome model, interactions or causal contrasts are identifiable.

### Resources and timing

Each session includes one familiarization period, then all repeated trials. Each adjacent pair adds one rest and one washout, separately and sequentially. There is no final break. Events are offsets from trial start, strictly before trial end. Total station time assumes all stations can run in parallel, identically equipped, in whole batches without added setup. Resource constraints are recorded as text and require investigator review. A supplied washout duration does not establish that learning, fatigue or carryover has cleared. If an effect persists, consider moving that factor between participants and examine the resulting cell sizes.

Planned order balance does not establish adequate sample size, statistical power or a predicted effect. No outcome is simulated by this planner. Reassess period effects, withdrawals and incomplete sequences after collection. The [CONSORT crossover extension](https://pmc.ncbi.nlm.nih.gov/articles/PMC6667942/) is a reporting reference for period, sequence and carryover considerations. It does not validate a driving experiment.

## First exposure and learning

Both planner forms ask whether the first response is primary and whether a previous condition or knowledge check might teach the answer. Decide what counts as the first event before collecting data. The grid highlights exactly one planned first trial per participant, even in a parallel design. A first trial is the first planned presentation in this study. Verify the actual cue time and any familiarization or previous exposure separately.

If first response is primary, compare the assigned first conditions **between people**. Inspect the first-group counts for missing or unequal cells. Keep later practice separate. To study learning, model later responses within each person. For a persistent teaching intervention, assign training between people and follow each person over time, a mixed design. Set persistent factors to **Between people** in the what-if planner. The planner retains your factor choices and contrast text, so revise any incompatible within-person contrast or repeat policy before confirming. Neither a washout nor a balanced order restores a first encounter.

| Synthetic sequence | First score | Later score |
|---|---|---|
| AB | A = 50 | B = 70 |
| BA | B = 50 | A = 50 |

Pooling both periods gives B − A = 60 − 50 = +10. Comparing only the two first scores gives 50 − 50 = 0. This counterexample illustrates why the choice of comparison matters. It establishes no cause, effect prediction or sample-size requirement.

**Knowledge checks.** A Day 0 check can cue the answer to a Day 30 question. Choose no checks, Day 30 alone, both checks for everyone, or a separately randomized Day 0 check followed by Day 30 for all. The randomized option sorts coded participants, shuffles them with the separate assessment seed and assigns the first floor(N/2) to Day 0. Changing condition order or the roster order leaves that assignment intact for the same set of codes. Changing the set of codes can change assignments. Freeze the roster first. With one person there is no early-check group. Independent randomization does not guarantee overlap within each condition or expertise stratum. Inspect those cells. Day 30 responses can be compared between the early-check and no-early-check groups only where data support that contrast.

The manifest stores the choices under `spec.exposure`. Trial rows include `plannedExposure`, `firstCondition`, `analysisRole`, `day0` and `day30`. Check allocation is per participant, repeated on each trial row for joining. Count distinct codes, not CSV rows. Checks are planning metadata outside the timed session. They do not administer questionnaires, record answers or select outcome rows. The schedule CSV includes these assignments and decision settings. Earlier manifests keep their original schedule. Unknown first-response rules are flagged before analysis.

Analyze and Compare display a reminder for the saved plan. Audit any abort, repeat, missing first trial, unexpected condition or order mismatch before classifying a response. A retry does not automatically replace an interrupted first exposure. The researcher remains responsible for confirming eligibility and implementing the declared contrast.

## Intended and actual conduct

- The manifest retains the planned assignment. Each log entry separately records trial ID, observed order and condition, status, event review and notes. A missing trial has unknown assignment at run time. A trial with no report remains unreported. Event review is independent of task completion. An unchecked review means unknown. A reviewed record with no selected events means none were marked seen.
- A second actual attempt, including one after an abort, is flagged as a repeat. Missing declarations do not count as actual attempts. Completion counts unique trial IDs with at least one completed entry. Aborted and missing counts refer to log entries. Preserve all attempts and follow the declared eligibility and repeat policy before selecting rows for analysis. No automatic exclusions or outcome changes are made.
- The intended condition does not establish who actually controlled either axis. Verify source logs independently. Review any wrong mode, order discrepancy or missing event. The UI locks the schedule after the first entry. The local files are editable outside the app. A local manifest is not a time-stamped registration. Use a suitable registry for formal preregistration. [Center for Open Science](https://www.cos.io/initiatives/prereg)

## Reproduction checks

Run `node --test tools/check-wet-plan.mjs tools/check-wet-exposure.mjs` for synthetic allocation, validation, first-response contrasts, as-run and spreadsheet checks. Run `node tools/check-wet-plan.mjs --integration` and `node tools/check-wet-exposure.mjs --integration` with the local preview on port 5199 to exercise both entry paths, desktop and phone layouts, the 51-person imbalance, a mixed roster, early-check assignment, analysis reminders, exports and reopening a study. The methods accept up to 256 codes, four factors, 12 repeated combinations and 48 total combinations. These bounds keep interactive tables manageable.
