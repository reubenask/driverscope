# What was available to see?

A scripted pedestrian can be in front of the driver and hidden behind a van at the same instant. The original road inventory counted every present item, including those classified as forward candidates when the van blocked the centre. The research question is whether recall differs with and without a cue **among items with a specified opportunity for forward exposure**. Keep both analyses. A report can reflect an earlier glimpse, a mirror view, the cue itself or a guess.

## Review one submitted pause

In **AR windscreen → Results**, choose a run or open the [synthetic example](https://reubenask.github.io/driverscope/?lab=ar&review=example). Compare **All present** with **Forward exposure** under **Recall by cue**. Choose **Mixed pauses** to restrict the comparison to pauses with both a cued and an uncued item satisfying the selected rule. A cue means a line or marker associated with the item's ID. A late cue or a misplaced marker can still qualify. The marker and line counts are separate. Inspect **Pause details** and expand the item for the reason and measurements. Use **Cue CSV** for the current selection and **Workbench study** for the full run.

## Two denominators

- **All present** counts every simulated item present at an answered pause, once per pause. The type must match one-to-one. Direction agreement is evaluated separately on matching reports with a direction. Reports with unknown direction stay unknown. Cue charts exclude speed signs, false detections and extra reports. The per-pause scene inventory includes signs.
- **Forward exposure** applies the same report matching to a subset of the inventory. The centre must be unobstructed, at least half the modelled area exposed in the forward view and horizontal angular width at least 0.5° continuously over the last 250 ms of clip time. The 250 ms rule requires the submitted frame and five preceding 50 ms samples to pass. Only the active-report task uses the first qualifying submitted frame with no persistence requirement.
- These thresholds are explicit pilot choices, frozen as `forward-grid/1`. Change the version and register any revision before analysing responses. Each freeze is a repeated opportunity. Comparisons should account for participant and scenario clustering, cue assignment, exposure quality, timing flags and design order. A zero denominator has no recall rate.

## Geometry and time

For each item the model samples an 11 × 7 upright rectangular envelope centred at the scripted position. Height and body length are nominal. Orientation changes projected width. The moving door uses its hinge and outer edge from 5% open. Closed-car exposure cannot transfer to the opening panel. Rays from the model camera terminate at the samples. Oriented, opaque traffic boxes between the camera and those points can mask them. The model uses the study camera and approximate cabin masks. It separately projects behind-camera objects into the rear mirror. Mirror-only and outside views are excluded from the forward measure. A distributed construction site or unsupported geometry has unknown exposure.

Cue settings, car detection and weather do not determine geometric eligibility. Marker overlap counts the fraction of exposed sample points inside **any** displayed marker footprint, including its interior. An ellipse uses its radii and a fixed tile uses its square bounds. The measure omits caption text and ambient lines. Zero exposed points leaves overlap undefined. It does not measure opaque pixels. The model omits detailed silhouettes, road furniture, transparent surfaces, optical effects and contrast. Camera-space angular width is a simulated scene angle. Physical visual angle, perception, gaze and participant attention remain unknown. Validate against frame labels before using the model for an experiment.

The history covers at most two seconds before the submitted frame. Sample the final frame for current eligibility. For cumulative prior time, each earlier passing left endpoint contributes 50 ms, excluding the final endpoint. For continuous time, stop at the first gap, blocked view, change from open to closed door, absent item or failed criterion. Ignore questionnaire time and use the submitted clip time over the scheduled time. This reconstruction cannot recover skipped renders, prior build differences, off-screen windows or physical display latency. Inspect recorded capture flags separately.

## Export and review

- `world_n`, `world_recalled`, `exposed_n`, `exposed_recalled`, `exposure_unknown_n` repeat on rows belonging to one answered pause. Group by run ID and stop before summing. An interrupted attempt without answers leaves the counts empty.
- `view_channel` retains the original direction candidate. Use `exposure_view`, `exposure_eligible`, `exposure_reason`, `centre_blocked`, `centre_blocker`, `visible_fraction`, `angular_size_deg`, `exposure_ms`, `prior_exposure_ms`, `history_unknown_ms` and `cue_overlap_fraction` for reconstructed geometry. Missing values are blank. `kind_match` and `zone_match` grade separate aspects of the report.
- `false_detection` means a current detection without a present object. `display_false_alarm` means a displayed cue for an absent simulated object with no real source. `display_stale_after_exit` means the object was present at capture and has since departed. `delayed` also covers cues for objects still present.
- The Workbench file preserves item-level evidence in `ar.probeEvidence` and the rule in `ar.exposureRule`. Runs with an experiment manifest have an additional estimated exposure stream. Older stored runs remain unchanged. Their reconstruction uses the current analytical model.

## Reproduction

The original three cases at their exact submitted timestamps all gave zero reports out of one target when answered with only the van. The same response now retains that world measure while giving zero qualifying target opportunities. Across both objects the fixture gives 1/2 world recall and 1/1 forward recall.

| 30 s gallery clip | Submitted time | Estimated area exposed | Prior qualifying time | Centre |
|---|---:|---:|---:|---|
| CARLA 18 | 10.75 s | 35 / 77 | 500 ms | Blocked by van |
| Pedestrian behind a van on the left | 11.75 s | 0 / 77 | 800 ms | Blocked by van |
| Van reveals a stopped queue | 6.75 s | 0 / 77 | 0 ms | Blocked by van |

Run `node tools/check-benchmark.mjs ar-exposure ar-exposure-ui ar-replay-frame ar-study ar-cue-recall ar-workbench` against a freshly built preview. Pure checks cover 638 centre-blocked samples at 60 Hz across the three clips, marker overlap, finite sightlines, mirrors, missing geometry, the 250 ms boundary, delayed false cues and stale real cues. Browser checks use only isolated synthetic saved records, verify downloads, reimport Workbench files and compare the CARLA 18 detector image pixel-for-pixel with a van-only rendering. Testing includes 320, 390, 844, 1024 and 1440 px browser layouts. This is a software check. No human responses, physical phone, road footage or hardware were used.
