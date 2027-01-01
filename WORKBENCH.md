# DriverScope · Analytical Workbench

[Open Workbench](https://reubenask.github.io/driverscope/workbench.html) · [File formats and browser recovery](workbench/IO.md) · [Tools guide](workbench/AUDIT.md)

Start with **Study → Explore sample**. **Auto-save & recovery** is off by default. Keep a portable study file when changing browsers or devices. The local examples below use the [review server](README.md#run-locally).

[Illustration](http://127.0.0.1:5199/) · [New study](http://127.0.0.1:5199/workbench.html) · [Experimental Design Planner](http://127.0.0.1:5199/workbench.html?step=plan&explore=1) · [Replay](http://127.0.0.1:5199/workbench.html?example=1) · [Analyze](http://127.0.0.1:5199/workbench.html?example=1&step=analyze) · [Tool audit](workbench/AUDIT.md) · [Named results](workbench/ASSERTIONS.md)

## Review views

When a study has multiple views, **Review** offers the available local videos, **3D pose** and **Instruments** above the replay. Focus one pane or choose a pair. **Restore** brings back all available views. The **Reconstruction** source determines which spatial data and instruments can be shown. Switching sources can change the available views. A gap in the data leaves missing readings blank.

**Signal graphs** folds the selected tracks independently of the cameras. The playhead, events and logged authority remain available. Hidden videos stay synchronized, and changing the layout leaves annotations, raw measurements and the saved study unchanged. The sample study has separate sources for body landmarks, eye samples and vehicle controls. It has no videos.

## Numeric quality review

The numeric quality review started at `97b1161e06813681cf10b3df465f5fb5ab17d300`. Open the [synthetic Web preview](http://127.0.0.1:5199/workbench.html?example=quality&step=analyze). See [Quality screening](workbench/QUALITY.md) for the exact rule, fixture, original units, event timings and independent test scope.

| Criterion | Result | Evidence |
| --- | --- | --- |
| Boolean compatibility and numeric mapping | PASS | Existing flags, six numeric operators including inclusive ranges, explicit units and thresholds, warning for nonbinary numbers, invalid input rejection, preset reuse. |
| Source and summary | PASS | Synthetic 3,840 raw, 3,797 screened, 43 rejected. Original means 0.0033975052533665754 and 0.0033906821630043846 within rounding tolerance. Missing, invalid and unknown stay distinct. |
| Analysis windows and charts | PASS | Eight half-open windows, filtered denominators, every excluded duplicate counted at an interval boundary, alternating quality gaps retain points. |
| Replay and events | PASS | Synthetic code change at 535.79296875, mode changes at +4.09765625 and +4.19921875 seconds. Original cells and quality rule remain visible. Missing human input and gaze are unavailable. |
| Export | PASS | CSV, recipe, JSON, XLSX, Study pack including quality.json, deterministic duplicate ZIP and offline score check. Missing quality columns and a contradictory accepted score are rejected. |
| Sensitivity | PASS | Alternate thresholds and inclusive range retain the baseline and source, distinguish score selection from time coverage, and reject incompatible units. |
| Genuine manD | PRIOR ENGINE ONLY | The independent reviewer reported successful programmatic reading, alignment and replay on 04bf6ed using three hash-checked files in a separate environment. This exposed the continuous score problem. |
| Revised engine on genuine files, real browser file selection and hardware | NOT TESTED | No genuine source rows were available locally. The browser and numerical tests here are synthetic. A positive score cutoff is a test choice without empirical validation. |

## Previous review features

The preceding evidence review began at `d3070573f125603f9ccbc2137429a4c348287ae4`. Each link opens a separate fictional example. Save the working study before reloading.

| Task | What to verify |
| --- | --- |
| [Compare clocks](http://127.0.0.1:5199/workbench.html?example=1&step=sync&timing=1) | Source 0.250 → study 0, 120.274 → 120. Foot 90.268 versus brake 90.010 gives +8 ms with offset alone and −10 ms after drift correction. Both results are ambiguous with ±6 ms for each event. No markers leaves timing unestablished. A two-point fit needs a separate check. |
| [Plan first exposure](http://127.0.0.1:5199/workbench.html?step=plan&explore=1) | Mark the first response as primary and earlier teaching as possible. Randomize the Day 0 check. Each code has one highlighted first assignment. Check the first-group counts before interpreting later trials. AB 50 → 70 and BA 50 → 50 give a pooled B−A of +10 and a first-only difference of 0. |
| [Match scenarios](http://127.0.0.1:5199/workbench.html?example=evidence&step=scenarios) | Six runs, three comparable, one mismatched and two unknown. Only two runs form a within-person pair. Correcting R04 traffic to Light makes two pairs. |
| [Review event rules](http://127.0.0.1:5199/workbench.html?example=evidence&step=evidence) | Five blocks, two evaluable. The first brake command meets the criterion in one and misses it in one. A gap and an interval crossing the deadline remain unknown. The block without a request is ineligible. Click an event time to check the source. |
| [Simulate a measurement change](http://127.0.0.1:5199/workbench.html?example=1&step=analyze&measurement=1) | Select speed, 0 to 24 seconds, drop every fourth valid capture, shift +250 ms and set cutoff 46 km/h. The original has 1,440 valid observations. The simulated copy has 1,069 of 1,425 in-window observations and 74.24% time coverage. Its first qualifying reading shifts 250 ms. Source behavior remains fixed. |

The independent review found four issues. The corrected logic excludes both-arm participants from parallel comparisons even when one run is otherwise excluded. Condition labels lock after a run is entered. Frozen evidence checks compare clock anchors, time columns, provenance and channel mappings. One source cell cannot establish two stages. Repeated use of a trigger within the same rule makes the affected episodes unknown. The study pack retains the freeze, changes and re-evaluated evidence. The freeze compares definitions and settings. Check the observation files independently using the exported hashes.

## A five-minute review

1. Open Illustration and select **Analytical Workbench** beside Simulation. Open **Protocols → Experimental Design Planner → Open what-if planner**. The first example crosses three weather conditions with two display groups. Twelve fictional people each see three weather conditions on one display. The sketches open Illustration separately. A picture is never fed into the study as an observation.
2. Choose **Four modes**, set 51 participants, and update the preview. Inspect the 204 scheduled trials, the timing and the incomplete block. Try eight participants and check the period and predecessor tables. Expertise stays an observed grouping. Confirm the design only after checking eligibility and the planned contrasts. The trial log preserves aborted, missing, repeated and unexpected attempts. Save the study or download the schedule before changing studies.
3. On Study, use **Explore sample**. Play the 24-second fictional recording. Select the eye data gap at 7.5 s. The gaze direction disappears until 8 s. Rotate the available body points. Compare with [vehicle only](http://127.0.0.1:5199/workbench.html?example=vehicle) and [body and gaze](http://127.0.0.1:5199/workbench.html?example=body). Select the image source for the latter. An absent modality stays unavailable.
4. To import the [fictional workbook](examples/workbench/fictional.xlsx), start a new study. Add Controls as vehicle telemetry in seconds at 60 Hz. Add Eyes from the same workbook as eye tracking in milliseconds at 30 Hz. Map validity flags and choose SIMULATED. Set the first controls sample to study time zero. In Synchronize use 0.25 source seconds at study zero for Eyes. The missing half second is intentional. Check the original times and try undoing alignment. Use separate studies for separate timed participants and runs.
5. Inspect a point or interval in Review and open **Explore episodes** to define a request, a mode change or another eligible observation. Review candidate times and primary rows before marking any event verified. Compare the planned and logged axes independently. In Analyze inspect coverage and the chart, select a group or event, and try **Sensor agreement** or **Analysis sensitivity**.
6. In Protocols, freeze a local planned or exploratory analysis and record deviations separately. The optional paired dry run requires an explicit effect, spread, correlation, missingness and seed. It generates simulated outcomes outside the recorded streams. It does not estimate power. Export a **Study pack**. Reopen its study JSON or an exported workbook and reattach authorized media separately. By default a reload clears the session. On a private device you can enable **Study → Auto-save & recovery**. The browser retains one local draft, including raw cells and notes. Video files stay separate. Restore or delete the draft there. Export a file for a portable backup. The saved files can include all raw cells and notes.

## Acceptance record

PASS covers the named checks on this candidate. NOT TESTED marks empirical work, absent integrations or later scope. FAIL would indicate an unresolved failed check. Test groups and assertions are [listed separately](workbench/ASSERTIONS.md).

| ID | Outcome and evidence | Remaining limits |
| --- | --- | --- |
| J01 | **PASS** · Illustration entry, standalone Workbench, creation, reopening, workflow, phone reset guard, exports and 16 original routes in the [topic guide](workbench/AUDIT.md). | The guide groups related demonstrations. The original controls remain accessible. |
| J02 | **PASS** · [Local I/O](workbench/IO.md), 72,000 rows over 20 minutes at 60 Hz, wide steering, overlapping pedals, independent clock anchors, unknowns, mixed files, XLSX round trip, mapping reuse. Recognized conflicting person, session and run identifiers rejected on import and restore. | **NOT TESTED** · this revision on genuine manD or other participant records, proprietary binaries. [Eight mapping families](workbench/CATALOGUE.md) are hints. Files are held in memory with documented bounds. Unknown identifiers require a manual match. |
| J03 | **PASS** · [Offset and affine comparison](workbench/TIMING.md), original timestamps, drift, withheld checks, uncertainty, unknown clocks, out-of-order and duplicate rows, 600 two-second half-open windows, no gap filling. | Residuals describe the fitted anchors. Real clock accuracy needs held-out timing events. |
| J04 | **PASS** · Mapped vehicle and calibrated skeleton, head orientation, image point, region and direction, missing-joint behavior, synchronized local test clips, seeking, annotation edits, rater and audit history. | Reconstruction uses the selected geometry source. No full character retargeting, inferred target depth, dynamic scene labeling or synthetic fallback when recordings are absent. |
| J05 | **PASS** · Strict assigned versus logged two-axis control, separate requests, applied and override, interrupted area visits, source fixation IDs, separate workload items, untimed summaries. | No controller identity inferred from pedals or hands. Illustration's Pedal Support demo also corrects the lane. An area run and a fixation use separate definitions. |
| J06 | **PASS** · [Camera staging](workbench/CAMERA.md), synthetic landmark gaps, occlusion, stale/late samples and mocked access denial, disconnection, release and lifecycle. | **NOT TESTED** · physical cameras, on-device model loading or inference. No MediaPipe runtime is installed. No webcam was opened. |
| J07 | **PASS** · [CARLA](workbench/CARLA.md) versioned JSON export, simulated delayed delivery, frame order, weather, absent commands and unknown authority. | **NOT TESTED** · connection to CARLA or any control hardware. No simulator installation or control path. |
| J08 | **PASS** · [Protocols](workbench/PROTOCOLS.md), seeded training, transfer gates, confidence separate from correctness, paired observability, event windows and evidence fields. | **NOT TESTED** · participant comprehension, safety or compliance. Evidence checklists require independent verification. |
| J09 | **PASS** · [Public documentation review](workbench/BENCHMARK.md) and [tool-by-tool audit](workbench/AUDIT.md). | **NOT TESTED** · comparative product performance or native format equivalence. |
| J10 | **PASS** · 28 of 28 Workbench scripts (24 previous, four quality) and 72 of 72 selected regression checks (overlapping suites), browser layouts including 320, 390, 844 and 1,440 px, import to saved report, independent numeric checks, selected Illustration regressions. | **NOT TESTED** · physical phones, other browser engines and every legacy browser scenario. |
| J11 | **PASS** · Profiles, invalid/unknown denominators, outlier retention, grouped descriptions, event windows, four plots, categorical counts, row CSV, SVG, pack hashes and [offline Python parity](workbench/REPRODUCE.md). [Sensor agreement](workbench/AGREEMENT.md) paired 38 of 40 simulated samples and 28 were within ±1 km/h. Swapping the reference reversed bias. | Python checks selected numeric rows. Tolerance requires study justification. Repeated frames are not independent participants. No automatic significance test. |
| J12 | **PASS** · [Planner](workbench/PLAN.md), eight people by four periods, all 12 directed pairs, Williams sequences for 2–12 conditions, N=51 warnings, mixed designs, observed strata, time budgets, seeded reproducibility, as-run deviations, local plan digest, synthetic dry run, separate first assignment, later exposure and independent early assessment seed. | No real enrollment, power recommendation, trusted registration or automatic confirmation of washout or prior exposure. Confirm actual exposure manually. |
| J13 | **PASS** · [Episode ledger](workbench/EPISODES.md), conditional opportunities, verified subset, unknown and censored cases, contradictory clocks, intended versus observed stages, source jumps, confidence and logged belief when provided. | A mode change alone cannot establish first human action. Thresholds and eligibility require human review. |
| J14 | **PASS** · [Sensitivity](workbench/SENSITIVITY.md) checks all selected recipes, missing observations, 1 and 2 s windows, 250 ms shift reversing event order, rectangular region bounds, and fixed A−B interval with changing pooled scale. | Descriptive only. No causal inference or significance selection. |
| J15 | **PASS** · [Scenario ledger](workbench/EVIDENCE.md) checks planned context against observed metadata, tolerances, paired or parallel cohorts, exclusions, crossed arms, missing values and repeated attempts. | **NOT TESTED** · genuine study comparability. Metadata entry is manual. No automated verification of source identity or balance. |
| J16 | **PASS** · [Event rules](workbench/EVIDENCE.md) check the first matching samples per coded episode with explicit sources, units, timing bounds, gaps and eligibility. Tests include shared cells, duplicated triggers, changed clocks, rejection cases, exact boundaries and byte-identical repeat ZIP export. | **NOT TESTED** · real behavior, legal compliance or causation. Definitions require study review. Automatic joining of differently named sources is outside this scope. |
| J17 | **PASS** · [Measurement what-if](workbench/MEASUREMENT.md) checks deterministic frame loss, hidden intervals, timing shifts and threshold sensitivity on a frozen input. Changed input fingerprints flag historical reports. | **NOT TESTED** · physical sensor accuracy and human responses. One channel per comparison. |

### Independent checks and corrections

The private review reproduced cross-person pooling and inconsistent coverage. The corrected file wizard blocks P01 plus P02 before either clock can be combined. In a two-row, one-Hz test the literal labels “unknown” and “not recorded” remain in the raw rows. Both channels now give one valid sample, 50% coverage in a two-second interval, and unavailable values in replay. The CARLA check verifies the literal unknown label and its exclusion from derived coverage separately. New study is available after loading an example on a phone. An empty gaze interval suppresses the example direction without dropping valid body points.

The authorized archive from the Library could not be materialized in this workspace. The earlier **synthetic** grid test, separate from the new quality example, generated three CSV files of 3,840 rows each with 12, 45 and 37 columns, [530,545) s and 256 Hz. The request is at 535.79296875 s. The subsequent artificial mode changes are 1,050 and 1,075 grid steps later. The known valid count of 3,584 and mean of 3.5 mm were recovered. There is no human command and no calibrated gaze ray. These are fixture results only. The shared grid says nothing about native device frequency. No real archive, participant video or raw private data was bundled.

### Validation before any external use

1. Use authorized de-identified extracts in a separate private folder. Check the publisher dictionary, units, row counts, source hashes and independent event labels. For manD, first verify the takeover cue and both mode transitions from raw rows. Do not equate any of these with first driver action.
2. In a parked rig, measure both camera placements and repeat documented poses using visible targets. Use blinded labels, an independent reference and predefined tolerances. Report false-visible results, gaps and uncertain cases separately. Separate room light from simulated weather.
3. Feed a shared timing pulse to instruments and hold out synchronization events. Audit offsets and drift, dropped frames, two independent raters and paired errors by condition. Repeat trials within people require a design-aware analysis.
4. Ask a researcher to import a new file, correct a clock, identify missing evidence, reproduce the selected analysis and reopen a pack. Record errors and completion times. Review findings before deciding what can be published.

### Reproduce locally

Run from the private candidate with the locked dependencies, Chromium and Python installed. The optional plot check uses matplotlib. Building Pages creates static files locally. No upload is involved.

```sh
npm run build
npm run build:pages
node tools/serve-workbench.mjs
```

With the preview running, use another terminal.

```sh
export PREVIEW_URL=http://127.0.0.1:5199/
for file in tools/check-wet-*.mjs tools/check-workbench.mjs
do
  node "$file" --browser --integration --plot || exit 1
done
node tools/check-benchmark.mjs aerial-geometry alignment arms belt body-response brand-home comprehension-study contacts continuous-analysis continuous-pose continuous-speed coverage-study driver-visibility environment-analysis environment-light environment-source environment-study environment-summary experiments eye-sightlines gaze-study gaze-view hands home-navigation interaction-motion interaction-study lane-response orbit-monitor orbit-motion orbit-run pages pedals placement rest-foot scenario-study seat-fit sightlines sync-data sync-events sync-study synthetic-study twin-data twin-rig visibility warning-profiles warning-research warning-settings warning-study weather-sequence wet-agreement wet-analysis wet-camera wet-carla wet-catalogue wet-compare wet-design wet-episodes wet-evidence wet-exposure wet-freeze wet-grid wet-integrity wet-io wet-measurement wet-plan wet-python wet-reconstruction wet-review wet-sensitivity wet-time wet-timing wheel-contact
```
