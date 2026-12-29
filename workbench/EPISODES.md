# Interaction episodes

In **Review → Explore episodes**, choose **New episode**. The first imported trial code is offered as the run identifier, with the study code as fallback. Verify the run, incident code, road condition and mode. Choose a study-time reference directly or copy the start time of an existing annotation. Enter a relative interval. For example, a reference of 6 s with limits −1 s and +2 s covers study time [5, 8). The reference itself does not establish that a request occurred.

## Decide which observations apply

Declare eligibility separately for each event in this particular incident and condition. An unknown rule is excluded from opportunity counts. An ineligible rule is reported separately. A mode name never automatically requires an event or establishes responsibility.

For each eligible observation choose a direct channel or a specifically coded annotation. Keep event labels, thresholds and channel units in the study protocol. Use the same definitions in matched runs. Coding an annotation is a human judgment and should cite its evidence in the annotation notes.

| Observation | Supported channel keys | Interpretation |
| --- | --- | --- |
| Request or alert | `tor`, `takeover_request`, `request`, `request_event`, `alert`, `warning`, `alert_event`, `event` | Select the relevant coded value. A mode change alone does not establish the cue. |
| Road area | `aoi`, `road_aoi` | Match an explicit road label. Gaze direction, an image pixel and a fixation cannot be substituted for an area code. |
| Hand or foot readiness | `hand_ready`, `hand_readiness`, `foot_ready`, `foot_readiness`, optionally prefixed by `left_` or `right_` | Require an explicit operationally defined state. Mere contact, a moving limb or pedal position is insufficient. |
| Human and machine commands | `human_` or `machine_` with `steer`, `throttle`, `brake` or `command` | Require the named controller’s own stream. Set a meaningful threshold or state-change rule. |
| Applied command | `applied_steer`, `applied_throttle`, `applied_brake`, `applied_control` | The applied value does not identify its source. |
| Stabilization | `stabilized`, `stabilization`, `stabilisation`, `stable` | Supply the defined state separately. The app does not infer a recovery from speed or steering. |
| Mode transition | `mode` | Requires an actual change between adjacent valid observations. |

A synthetic table patterned after a manD request and mode stream can demonstrate those two logged events only. An absent hand, foot, eye or controller channel supplies no evidence of whether the corresponding action occurred. No native manD records were used in these tests.

## Interpret the ledger

- **Equals** finds the first matching sample in the window, even if the state began earlier. **Enters value** and **Changes** require a contiguous prior sample. Above and below are strict thresholds in the aligned channel unit. An eligible, fully observed nonmatch means that the rule had no match. It does not show that the driver failed to respond.
- **Missing** indicates no suitable evidence. **Censored** includes partial observation, uncertain prior state or a gap before a match. The timeline retains a matched sample when possible, while withholding unsupported intervals. Time coverage is the union of valid sample support, capped at one declared period per sample. Nominal coverage does not quantify measurement accuracy.
- **Check against** compares a second source carrying the same channel. Different canonical units, different first observed times or a complete nonmatch opposed to an observation produce a conflict. The 10 ns comparison tolerance only absorbs numerical roundoff. Different instrument rates can cause disagreements even when clocks are aligned. Inspect both raw records and timing uncertainty before interpreting a disagreement. The app never averages conflicting timestamps.
- Expand source evidence for the file, sheet, one-based data row after the header, source time, raw value and validity flag. A timeline marker opens the corresponding study time in Review. Coded observations retain the annotation ID and rater instead of a fabricated source row.
- **Mark verified** is an explicit reviewer action. No candidate is automatically verified. The study retains the action and UTC time. Editing an episode clears verification. A stored decision only reappears when the selected rule, observation and window still match. This records a review decision, not an independent replication or safety finding.

## Compare matched opportunities

Matching uses exact incident and road-condition codes in the current study. Keep codes and recording boundaries consistent. One eligible rule in one episode is one opportunity. An observable opportunity has either a supported candidate or complete absence of a match. The distinct run count deduplicates observable run codes per event. Compare this denominator with the eligible count, verified subset and separate counts of missing, censored and conflicting outcomes. Different windows and rules remain visible and are not automatically harmonized.

Optional intended stages are chosen in protocol order. The actual sequence is sorted by observed time. Equal-time entries have zero separation and do not establish priority. A missing stage requires a complete nonmatch. An extra stage is an observed candidate omitted from the intended list. Unknown and inapplicable stages are separate. No stage is assumed correct, and there is no driver ranking.

The optional authority comparison uses a directly elicited response from a `belief_`, `believed_` or `response_` field and a numeric `confidence` or `confidence_` field in percent on the same row. The first eligible response in the window is matched to logged lateral or longitudinal authority at that instant. An unlogged axis remains unknown. Untimed surveys, workload items, gaze and illustrative training responses do not populate this overlay.

**Export group CSV** records each matched rule, its eligibility, outcome, interval, native and aligned times, verification, intended stages and any authority comparison. Export row indices are zero-based. Save the complete study JSON for original tables, rule definitions, annotation history and audit entries.

## References and evidence limits

[LifeFlow](https://www.cs.umd.edu/projects/hcil/lifeflow/) motivates time-ordered sequence review and spacing. [Process Mining with ProM](https://promtools.org/process-mining-with-prom/) describes event logs and conformance analysis. [FAA FOQA](https://www.faa.gov/about/office_org/headquarters_offices/avs/offices/afx/afs/afs900/afs940/FOQA) provides context for operational data review. These are design references. No external framework, aircraft procedure or certification is implemented. [Mode confusion of human–machine interfaces for automated vehicles](https://doi.org/10.1093/jcde/qwac088) motivates examining longitudinal and lateral understanding independently.

Run `node tools/check-wet-episodes.mjs` with a current Pages build served locally on port 5199. All tests use fictional records. Physical controller timing, sensor accuracy, reviewer agreement, and real intervention outcomes remain unvalidated.
