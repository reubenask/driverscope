# Workbench test record

Local code 4e0e30523e1e10c9d6fb25253a230539de0e1370. The 28 scripts below exited successfully. These 160 lines are named checks or groups of assertions, including repeated device layouts. They are not independent studies. The CSV, Excel, video and sensor examples were fictional. Paths and runtime noise were omitted.

## check-wet-agreement

- J11 known reference versus candidate, coverage, signed bias, absolute error and acceptance
- J11 ambiguous ties, missing values, duplicates, time validity and no interpolation
- J11 strata require both captures, aligned clocks and canonical units
- J11 unknown clocks, unsupported provenance, unconfirmed pairing, wrong trial, code and unit rejected
- J11 sensor report JSON and Excel round trip
- J11 sensor comparison UI at width 1376
- J11 sensor comparison UI at width 375

## check-wet-analysis

- J11 2 s unknown placeholders agree across raw, replay, profiles, Analyze and full report CSV
- J11 linear quartiles, sample SD, outlier retention and denominator accounting
- J11 native spacing, interruptions, duplicates, out-of-order and unknown alignment
- J11 half-open windows, event boundaries, pairwise validity, declared group filter
- J11 histogram boundaries, constant and singleton, code labels retain leading zeros
- J11 unknown rate, group masks, missing ranges and recipe rejection
- J11 reproducible six-column export preserves validity, raw row and pair independence
- J11 20-minute synthetic source, scatter bound, deterministic replay and source isolation

## check-wet-camera

- no device call before affirmative consent and no microphone in requested constraints
- denial, no camera, unavailable API and unreadable devices return to a closed preview
- disconnect, already ended and failed playback release tracks and callbacks
- permission arriving after dismissal never starts preview and all late tracks stop
- timing separates missing capture time from callback count, staleness and media timestamps
- simulated points retain gaps, stale and occluded intervals, calibration and source provenance on replay
- mock-only browser flow closes on collapse, stop, tab hide and exit without device or network

## check-wet-carla

- offline CARLA 0.9.16 export preserves map, actor, spatial frame, metadata and arrival order on reopen
- late 119 stays day after 120 turns night, 121 missing, 125 applied command unknown
- normalized commands, explicit requests and authority remain independent; missing clocks never auto-align
- wrong versions, metadata, units, duplicate frames, stale applied control and malformed files fail
- offline mock deliveries reproduce the fixture and stop prevents pending deliveries

## check-wet-catalogue

- 8 dataset guidance routes, separated Tobii/CAN/IMU fields, conservative pose suggestions, rejected mismatches, fictional conversion and unknown authority

## check-wet-compare

- J05 assigned 2×2 authority, logged control channels and missing command data
- J05 mismatched and unknown authority, override, contact and labels are independent
- J05 area overlaps, interrupted visits, distinct source fixation IDs and unavailable clock
- J05 six recorded TLX items remain separate, half-open windows and reproducible export
- J05 auditable create, edit, remove, invalid ranges and unknown assignment
- J05 summary-only groups stay untimed, preserve repeated entries, zero and unknown
- J05 explicit links take priority, broken IDs cannot borrow a matching condition name
- J05 comparison workflow at width 1376
- J05 comparison workflow at width 375

## check-wet-design

- J08 seeded order, balanced 2×2 assignments, different training conditions
- J08 recorded responses separate confidence, correctness and response times
- J08 delayed transfer blocked until exact release and no transfer feedback
- J08 paired reference denominator, false-visible errors, unknowns, measured light kept separate
- J08 half-open event windows split exactly at authority change, missing TLX remains unknown
- J08 evidence requires exact source context, observed items require artifact and observation
- J08 protocol validation, deterministic report and exact JSON round trip
- J08 protocol workbook and restored embedded study
- J08 all protocol workflows, timing, validation and export at width 1376
- J08 all protocol workflows, timing, validation and export at width 375

## check-wet-episodes

- intended vs observed missing / extra / uncertain, eligible opportunity counts, unique runs, verification tied to evidence
- absent vs ineligible vs no match, censoring, contradictory clocks, end exclusion, command order, mode-specific rules, TOR-only availability, paired belief and confidence
- matched road/incident, source jumps, export, create, conflict display, edit/delete, layouts
- built Workbench Review → Explore episodes → mode change → Review at 6 s

## check-wet-evidence

- J15 contextual matches, mismatches and unknowns retained, cohort requires a within-person pair
- J15 tolerance boundaries, zero lux, missing reference, provenance and source version
- J15 repeated attempts, explicit exclusions, parallel crossover and identity conflicts
- J16 first qualifying observations, bounded uncertainty, censoring, absence and ineligibility
- J16 half-open window includes lower, excludes upper. Unknown bounds cannot establish order
- J16 source, eligibility, units, contradictions, unsupported evidence and unaligned clocks
- J16 repeated triggers and the same raw observation used twice cannot inflate the evidence
- J03/J16 source clock, origin and time mapping deviations are visible after freeze
- J15–16 deterministic study, frozen definitions, Excel reopen, recalculated ZIP and timing exports
- J15–16 integrated entry, edits, raw time, guardrails, exports and responsive views

## check-wet-exposure

- one marked first assignment per person, separate later learning, mixed design and persisted groups
- early allocation has an independent seed and stable identity across changed order, seed and roster sorting
- AB 50 → 70 and BA 50 → 50 yield pooled +10, first-only 0 and a pre-analysis teaching warning
- a repeat after an abort is flagged, never promoted, and remains distinguishable in export
- legacy schedules retain order and shape, reject malformed settings and forged assignments
- Excel and JSON retain first-response controls, assessment allocation and audit
- built planner on phone and desktop → mark first trials, randomize, confirm and export

## check-wet-flow

- partial datasets, four plots, filtered 360-row analysis, Python parity and pack digest verification
- synthetic adapters, categorical plot, responsive checks
- reusable mapping, unknown clock and calibration, mixed trial exclusion

## check-wet-freeze

- seeded paired synthetic outcomes, missingness and frozen copy
- phone controls, separate deviations, no observations fabricated, digest mismatch rejected

## check-wet-grid

- SIMULATED 256 Hz joined grid, coded TOR, mode changes, unavailable input and exact quality denominators

## check-wet-integrity

- One participant, session and run across sources on import and restore, without inventing missing codes
- Eye data gap suppresses the synthetic gaze ray without hiding valid body observations
- Storyboard links use known weather only, never private level names
- CSV cross-person rejection, phone reset guard, direct planner preview and illustration links

## check-wet-io

- CSV and TSV preserve literal fields, quoted records, Unicode, blank timestamps and ragged rows
- 20 minutes at 60 Hz preserves 72,000 samples, wide steering, simultaneous pedals and missing fields
- JSON import preserves null, strings, bools, sparse fields and independent provenance
- real multi-sheet Excel retains preamble and header, cached zero/false, missing formula results and dates
- versioned Excel snapshot roundtrips raw cells, metadata, event intervals, report and long Unicode audit
- malformed files and over-limit inputs are rejected without generating samples
- validation rejects incompatible schemas, duplicate entities, invalid anchors and malformed events
- browser bundle opens its own synthetic Excel export with no network

## check-wet-measurement

- J17 · identical results for a zero perturbation, frozen rows, stable hashes and repeated JSON
- J17 · visibility and systematic loss use original capture ordinals and half-open bounds without double counting
- J17 · positive 250 ms shift, masks before delay, earlier shift, clipped support and fixed endpoints
- J17 · all missing, unavailable labels, actual zero, no observed match and unknown-rate coverage stay distinct
- J17 · nonmonotonic, duplicate, flagged and missing times retain raw-row trace and gaps
- J17 · unavailable inputs and malformed recipes or saved outputs rejected, altered studies never reverified
- J17 · real study structure with synthetic eye gap, 72,000 rows and canonical unit conversion
- J17 · saved JSON, Excel and Study Pack retain the same reproducible measurement exercise
- J17 · desktop and mobile Analyze, saved-state reload, source changes and export

## check-wet-plan

- 8 × 4 Williams allocation balances all 16 positions and 12 distinct directed predecessor pairs
- missing, aborted, repeated and wrong-mode runs retain original schedule and distinguish unchecked from unobserved
- invalid plans and attempts are rejected, earlier studies without plans are accepted
- manifest and history survive study JSON and real Excel reopening
- schedule creation and repeat logging work at desktop and mobile widths
- built Analytical Workbench → Protocols → Study plan and order, local exports and study restore
- Williams orders from 2 through 12 balance period and all directed pairs with k or 2k sequences
- N=51 partial block flags imbalance, cyclic Latin balances periods only, simple and blocked methods repeat by seed
- mixed assignments keep expertise observed, preserve within-arm repetitions and show rest, washout and resource limits
- confirmed factorial schedule exports to a study with as-run deviations and rejects tampering
- built what-if planner → N=51, four modes and mixed roster, adopt and audit on desktop and phone

## check-wet-python

- standalone Python reproduces quartiles, sample SD and all half-open counts including an empty bin and partial final bin
- Python agrees independently with Workbench analysis on missing and valid synthetic readings
- Python refuses mismatched groups, repeated rows, out-of-order time, invalid numeric values and an inclusive endpoint
- optional headless matplotlib renders a local PNG without changing statistics

## check-wet-quality-map

- synthetic CSV, inclusive endpoints, original speed units, missing quality and legacy Boolean screening
- presets keep explicit zero limits, reject blanks, malformed ranges and self or clock quality columns
- live mapping wizard, invalid settings, preset export and reuse on desktop and phones

## check-wet-quality-review

- screened wheel, independent Boolean speed, annotation validity, exclusions, signatures, CSV and unchanged raw values
- local JSON import, replay, excluded evidence and return to source at 1440, 390 and 320 px

## check-wet-quality-sensitivity

- quality sensitivity · six operators, inclusive endpoints, explicit zero, unknown and missing, de-duplication, no input changes
- quality sensitivity · crossed coverage is distinct from screening, independent group and coordinate validity, original quality unit
- quality sensitivity · legacy flag, older snapshots, malformed rules, JSON, Excel and pack
- quality sensitivity · desktop/mobile workflow at 1366 px
- quality sensitivity · desktop/mobile workflow at 375 px

## check-wet-quality

- SIMULATED CSV · 3,840 source rows, 43 rejected, 3,797 retained, means before conversion and after screening
- SIMULATED codes · 14→3 at 535.79296875, mode −1 at +4.09765625 and 0 at +4.19921875, human input unavailable
- Missing, invalid, unknown and zero stay separate in replay, filtered windows and raw exports
- A duplicated time at the left edge retains each excluded row once, including a partial window
- A repeating exclusion pattern preserves isolated samples and does not connect through gaps
- Predicate validation · missing operator, units, invalid thresholds, extra keys and unsafe column references rejected
- Screened Study Pack · full report, raw CSV and quality.json, unchanged workbook and deterministic replay
- Private example · desktop and phone source profile, recipe, raw row and window downloads, review

## check-wet-reconstruction

- xyz, CARLA, calibrated image XY and AOI bounds, independent steer vs wheel, missing joint, quaternion rejection, unknown clocks, raw row / annotation trace
- interactive orbit / fit, no stale pose or wheel in gap, per-source image and world path selection, responsive checks

## check-wet-review

- annotation bounds, immutable revisions, delete history, clock drift and unknown clock
- independent lateral / longitudinal authority ribbons and unknown endpoint
- synchronized local clips at displaced times, seek, play/pause, sample step, source units, gaps, flags, interval endpoint, track selection
- editable points and intervals, escaping, revisions, rater, dirty flag, jump, responsive widths and cleanup

## check-wet-sensitivity

- J14 complete specification set, 1 s and 2 s half-open results, frozen recipe
- J14 known 250 ms alignment change reverses event ordering, drift pivots at source start
- J14 missing intervals, thresholds, unknown rates and group exclusions
- J14 logged versus rectangular AOI, half-open edges, missing gaze and unit mismatch
- J14 fixed A−B interval, changing C/D alters only the pooled reference margin
- J14 invalid inputs, incomplete output and excessive variant plans rejected
- J14 immutable recipe and full results survive JSON and Excel
- J14 sensitivity UI, save, export and AOI at width 1376
- J14 sensitivity UI, save, export and AOI at width 375

## check-wet-time

- J02 timestamp units, explicit zones, invalid or blank times
- J03 affine fit, offset, drift, independently computed residual and anchor rejection
- J02 explicit mappings, unit errors isolated by channel and malformed source rejection
- J02 realistic controls, hand states, identifiers and independent validity
- J02/J04 position, quaternion, gaze and wheel components preserve coordinate frames and units
- J02/J03 missing times, unsorted input, duplicates and gaps leave raw rows intact
- J03 mixed clocks, exact event alignment, missing samples and no interpolation
- J03 unknown alignment and instantaneous streams never invent coverage
- J03 half-open boundaries, crossing support, clipped last bin and lazy export
- J10 synthetic 60 Hz × 20 min, 72,000 rows, 600 full bins and independently missing flags

## check-wet-timing

- fictional 90.268 vs 90.010 · +8 and −10 ms, ±12 ms intervals both ambiguous, check +12 and 0 ms
- missing and single anchors, unknown and exact bounds, inclusive zero, extrapolation, invalid pairs, fit vs withheld residual, raw units
- legacy study, true 181st fictional sample, unchanged playback, snapshot history, JSON + Excel + pack CSV roundtrip, tampering rejected
- browser example, actual sample + annotation, uncertainty, invalid check, saved study and CSV · 1366/390/320/844 px

## check-workbench

- Illustration entry, example, Excel/JSON and CSV download, workbook reopen
- responsive 320 390 844
- new study, multi-sheet Excel mapping, gap and independent alignment

## Regression run · 72/72 PASS

These checks overlap with the Workbench run. Each name below refers to a local test script in tools. The illustration checks cover selected workflows.

`aerial-geometry`, `alignment`, `arms`, `belt`, `body-response`, `brand-home`, `comprehension-study`, `contacts`, `continuous-analysis`, `continuous-pose`, `continuous-speed`, `coverage-study`, `driver-visibility`, `environment-analysis`, `environment-light`, `environment-source`, `environment-study`, `environment-summary`, `experiments`, `eye-sightlines`, `gaze-study`, `gaze-view`, `hands`, `home-navigation`, `interaction-motion`, `interaction-study`, `lane-response`, `orbit-monitor`, `orbit-motion`, `orbit-run`, `pages`, `pedals`, `placement`, `rest-foot`, `scenario-study`, `seat-fit`, `sightlines`, `sync-data`, `sync-events`, `sync-study`, `synthetic-study`, `twin-data`, `twin-rig`, `visibility`, `warning-profiles`, `warning-research`, `warning-settings`, `warning-study`, `weather-sequence`, `wet-agreement`, `wet-analysis`, `wet-camera`, `wet-carla`, `wet-catalogue`, `wet-compare`, `wet-design`, `wet-episodes`, `wet-evidence`, `wet-exposure`, `wet-freeze`, `wet-grid`, `wet-integrity`, `wet-io`, `wet-measurement`, `wet-plan`, `wet-python`, `wet-reconstruction`, `wet-review`, `wet-sensitivity`, `wet-time`, `wet-timing`, `wheel-contact`
