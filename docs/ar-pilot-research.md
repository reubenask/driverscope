# AR research pilot and verification

Simulated roads and sensors · stationary browser tasks

## Start here

| Open in DriverScope | What to inspect |
| --- | --- |
| [Right turn](https://reubenask.github.io/driverscope/?view=ar&scene=turn&weather=day&condition=clear&expand=1) | Press Play. Watch the ribbon, the car, the bridge supports and then the exit lane. Open **Gallery** beside the scene picker. |
| [Scenario gallery](https://reubenask.github.io/driverscope/?lab=ar&scene=gallery) | Choose a standalone drive. The 24 home illustrations, 50 independent studies and concept sketches have different purposes. |
| [Hidden cyclist](https://reubenask.github.io/driverscope/?lab=ar&scene=blindcycle) | At 15 s inspect the van, local detection and relay message. Jump to 17 s. Change only one factor in **Compare**. |
| [Matched pilot](https://reubenask.github.io/driverscope/?lab=ar&study=exposure) | Under **Run study**, inspect the five rows. Enter a fictional code for a dry run. Check the optional tasks before starting. |
| [Example results](https://reubenask.github.io/driverscope/?lab=ar&review=example) | Review fictional reports. Compare the two denominators and inspect an individual road user. |
| [Cockpit warning trials](https://reubenask.github.io/driverscope/?lab=warnings&study=cues) | Choose matched cue channels and review their availability. |
| [Workbench exchange](https://reubenask.github.io/driverscope/workbench.html?step=carla) | Review a local scenario package or observer log, including any conversion losses. |

The home illustration follows a script. In the AR lab, **Explore** is the researcher view. **Run study** hides the setup and comparison tools during a drive. A participant can see the assigned graphics, so avoid claiming blinding to the appearance. The example and the checks below used synthetic inputs only.

## What changed and why

| Question | Design and verification | Important limit |
| --- | --- | --- |
| Did the road user have a plausible opportunity to be seen? | [Visual exposure](ar-exposure.md) reports road inventory and a second denominator with geometric eligibility. Use pause details for centre blockage, area, angular width, prior exposure, cue overlap and exclusion reasons. | A forward or mirror candidate does not establish visibility or gaze. A missing marker does not imply a clear road. |
| Does suppressing a cue change recall of another road user? | [Cue experiments](ar-policy.md) compare all allowed cues, hazard priority and a synthetic context rule with a quality fallback. Review decisions, suppressed cues and submitted times. | No human attention state is inferred. A policy can hide a cue without changing detection. |
| What happens when a local view and a roadside report disagree? | The hidden cyclist example separates world presence, local detection, external capture, receipt, age, expiry, conflict and displayed cue. Inspect the two pauses and compare a missing report. | Offline messages only. Agreement, physical visibility and participant belief are different observations. |
| Does moving the same cue change interpretation? | Compare an instrument cluster, fixed head-up display, low band and spatial placement. Change the modelled viewpoint, alignment and contrast separately. | The geometry does not measure optical depth, focus, luminance, actual eye box or legibility. |
| What does a report mean across cue channels? | [Cockpit warnings](warning-cockpit.md) keep content and timing matched and export channel requests, callbacks, responses and separate authority judgments. | Speech availability depends on local voices. Vibration is illustrated visually. Neither a callback nor a button press proves sensory delivery. |
| Can another researcher reproduce the scenario? | [Scenario exchange](../workbench/CARLA.md) preserves supported recipes, timestamps, gaps and provenance in JSON. Optional XML carries limited road or trajectory geometry. | No full simulator scenario, live bridge, actuator control, XML import or receiving-tool conformance test. |

### Baseline and correction

At 10.75 s in CARLA 18, 11.75 s in the left-side van crossing and 6.75 s in the hidden queue, a forward candidate had its centre behind the van. The original inventory counted the unseen item as present. In each synthetic van-only answer, inventory recall stays **1 of 2**. Forward-exposure recall is **1 of 1**. The three items had respectively 500, 800 and 0 ms of earlier qualifying exposure in the preceding two seconds. Review these earlier glimpses when interpreting a report.

The current pilot requires a clear centre, at least 50% estimated exposed area and at least 0.5° projected width continuously for the last 250 ms. The 77-point envelope and 50 ms sampling interval are approximations. Mirror-only, outside and unknown cases remain separate. A false detection, a cue for an invented object and a delayed cue for a departed real object have distinct fields. Type and location matches are scored separately. Counts repeat on item rows. Aggregate once per run and pause. A zero denominator yields no rate. Older records remain unchanged and use the current reconstruction when reviewed.

## Matched two-object study

The primary pilot question is whether marking a cyclist changes correct reporting of the second road user. A simulator study compared distraction from two pedestrian cue designs and examined other road elements. [Kim and Gabbard](https://pubmed.ncbi.nlm.nih.gov/31063399/). A separate simulator experiment found that different warning designs led on braking and visual attention measures. [Forward collision warning study](https://pubmed.ncbi.nlm.nih.gov/42658717/). These studies motivate separate endpoints. They do not validate DriverScope.

1. Keep the seed constant and assign a unique roster slot per person. Save the plan and record any deviations. Each period loads individually. Use a disposable code for software testing. Do not enter names.
2. Three 30-second two-object clips compare **No AR**, **One marker + line** and **Prioritized cues**. The line can still signal the secondary road user. Distinguish markers from any cue. The first six slots cover all six condition orders. Across 18 slots each scene and design pairing occurs six times. These are allocation blocks only.
3. The final two clips check a blocked queue and a false cyclist alert. Their order alternates. Analyse them separately. They occur later and may reflect learning. Never merge them into the comparison denominator.
4. For answered comparison pauses, use **secondary_type_and_zone** on the eligible secondary item as the binary primary outcome. Report missing answers, unavailable locations and excluded exposures separately. Review marked and unmarked recall, authority comprehension, confidence, report latency and mental effort as distinct secondary outcomes.
5. Pilot vocabulary and task timing before collecting evidence. Target naming can change recall. Keep reporting and effort settings constant across comparisons, or run a separate recall-only study. The optional 0–10 mental-effort item permits skipping. Zero is a valid answer. It is a single item.
6. Before enrolment specify the smallest relevant change, expected baseline, uncertainty, within-person and scene dependence, period effects, attrition, timing exclusions and missing-data plan. Simulate precision or power for the planned repeated binary contrast with participant and scenario clustering. Three comparison clips offer little support for generalizing across scenes. Expand the scenario sample before making that claim. **Sample size has not been established.**

## Timing and provenance

In **Run study → Event report & mental effort**, enable reporting. Press **F** or **Report** when the named target appears. The input records a report. It does not steer, brake or operate a real vehicle. The task can run without question pauses.

- **World time** records the first submitted frame with the target and stores the scripted intervals. The opening door counts from 5% opening. **Eligible onset** is the first submitted frame satisfying the instantaneous geometry thresholds. The reporting task does not wait for the 250 ms recall criterion.
- The first press in the half-open interval from onset up to 2,000 ms later counts. Exactly 2,000 ms is outside. An early freeze, stop or interruption can censor an unanswered trial. A complete unanswered window is a miss. Early, late and repeated inputs stay separate. Only a completed, focused absent-target trial with recorded frames supports the absent-target count.
- **Frame timing** preserves clip seconds, animation callbacks, canvas submission and the next callback. Browser elapsed time includes questions. Clip motion excludes them and advances by at most 100 ms per step. Intervals above 25 ms are flagged. Estimated skipped frames assume 60 Hz. Only an independently calibrated display can establish physical onset. Inspect focus loss, resizing, clamping and interruptions before analysis.
- In **Results**, expand the event or timing summary. **Run manifest** freezes a copy of the recipe, pilot status, participant codes, assignment, screen, clocks, rules and provenance at start. The build fingerprint hashes the bundled script, styles and template before metadata insertion. Separate SHA-256 values cover driver, seat and occlusion assets. This identifies inputs and does not authenticate a downloaded file. **Input log** retains events and responses. **Cue decisions** exports changes on submitted frames when experiments are configured.
- **Workbench study** preserves clip-relative replay, pause evidence, the exposure rule and the run log. The 10 Hz policy reconstruction is distinct from submitted changes. **Device alignment** exports the continuous browser clock with frame observations and pause events. Open this file in Analytical Workbench for independent equipment streams. Map authorized eye or motion exports under their own category, clock, validity and units. Use independent shared markers before and after pauses, assess drift and verify a held-out marker. Leave alignment unknown without suitable evidence. Do not fill gaps or infer gaze from head pose.

## Verification record

All **168 of 168** registered checks passed across staged runs, including the affected checks rerun after revisions. The checks used scripted responses, synthetic scenes and isolated browser storage. To repeat the whole suite, build first and run `node tools/check-benchmark.mjs`. The summary command alone reads previous results.

The following SHA-256 values identify the tested pages. A clean build reproduced both files byte for byte. The runtime manifest identifies its build inputs separately.

| Page | SHA-256 |
| --- | --- |
| index.html | `0a3996ad70d15b651a5933425a27b25c214204b9c5c34d687a263007614d1d1b` |
| workbench.html | `fbb26b359e596706dcf566a68439c755fb6a9881ad1035fc5cb118e496b774fb` |

| Check group | Observed result |
| --- | --- |
| Routes and gallery | Passed 63,384 samples across 24 home views. Covered flyover and curb clearances, five gallery junctions, 34 traffic cases plus merge, exit and interchange, reverse seeking and 50 distinct gallery setups. The sequence checks exercised 3,136 constructed drives. [Route checks](ar-review.md#route-and-cue-regression-checks) |
| Exposure | Passed 638 centre-blocked samples, three saved cases, mirror and outside exclusions, prior glimpses, threshold boundaries, stale cues, detector replay, legacy storage and CSV/Workbench transfer. |
| Reports and plan | Passed a known 350 ms response, the 2 s boundary, interrupted and missing data, repeats, a no-question keypress, a complete masked drive, a scripted effort entry of zero, plan rotation, reload, manifest and frame exports. Both Workbench files reopened through the browser file picker. |
| Cue experiments | Passed 1,204 matched physical scene samples, fallback behaviour, message boundaries, comparison, save/reopen and four distinct displays. |
| Warnings and exchange | Passed 252 channel, trigger and mode combinations, unavailable and interrupted conditions, mocked speech, 39 recipe round trips and 11 straight-layout XML mappings. |
| Layout | Checked Chromium layouts at 320, 390, 844, 1024 and 1440 px including landscape, with setup, reports and results inspected. |

In one synthetic browser run, the freeze appears at 15.800 s on the clip timeline. On the continuous clock its submission appears at 15.818 s, the answer at 16.222 s and resumption at 16.225 s. These values illustrate why the clocks differ. They vary with rendering and entry delays.

Rebuild and serve as in [AR review](ar-review.md). With the local preview URL set, the focused checks are reproducible with the following command.

```sh
node tools/check-benchmark.mjs ar-exposure ar-exposure-ui ar-response ar-response-ui ar-active-input ar-policy ar-policy-ui warning-modalities scenario-exchange modal-exchange-ui ar-workbench ar-route-audit ar-route-player ar-turn ar-highway-clearance ar-gallery
```

Use desktop for a stationary pilot. Mobile is illustrative. No human data, physical phone, optical rig, acoustic or haptic hardware, eye tracker, motion sensor, vehicle or live simulator was tested. Browser completion does not establish a safety benefit or validated reaction time.
