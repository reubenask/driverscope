# Timing comparison

Open **Synchronize → Compare clocks**. The [fictional example](../workbench.html?example=1&step=sync&timing=1) shows how a small clock drift can reverse the apparent order of two events.

## Using study data

1. Match capture events on a source clock to events on the study clock. Enter pairs in seconds and select **Apply alignment**. Use capture times when available. Arrival times include transport delay.
2. Select **Compare clocks** beside a source. Select a raw data row or type a source event time in seconds. Rows start at 1 in original import order, excluding the header. Choosing a row retains its native timestamp. Typing a source time disconnects the row.
3. Select a study annotation or enter a reference event in study seconds. The annotation option uses its start time. Enter descriptive names for the events. Selecting a timestamp alone gives no evidence that a specific behavior occurred.
4. Enter a total absolute uncertainty bound in milliseconds for each event, accounting for capture, clock mapping and annotation error where applicable. Leave unsupported bounds blank. Zero asserts an exact time. An optional check pair must be withheld from clock fitting.
5. Inspect both results. **Export comparison CSV** exports the displayed pair of models. **Save comparison** adds a snapshot to the study. Use **Save study** to retain it on disk. Saved snapshots remain tied to their original inputs when a clock, source or annotation changes. **Export all CSV** includes all saved comparisons.

Only applied pairs enter the comparison. The clock editor still controls replay, windows and other analyses. Comparing methods leaves playback and raw source cells unchanged.

## Definitions

| Model | Mapping from local seconds to study seconds | Requirements |
| --- | --- | --- |
| Offset only | Earliest pair's study time plus elapsed local time since that pair | At least one pair. Slope is fixed at 1. |
| Affine | Ordinary least squares on all pairs, centered around the earliest pair | At least two pairs. Both clocks must increase strictly together. |

Drift in ppm is `(slope − 1) × 1,000,000`. This sign describes the mapping from source to study. An event beyond the observed pair interval requires extrapolation. The software marks these events. Two points define a line exactly. Fit RMS is reported only with at least three pairs and describes discrepancies on those same pairs. Independent accuracy requires separate evidence. A check pair reports mapped minus expected study time for one withheld event. Its independence and timestamp quality still require verification. A device reset or nonlinear drift may require separately aligned segments.

The signed difference is mapped source time minus reference time, expressed in milliseconds. A negative value means earlier. The displayed interval extends in each direction by the sum of the two supplied absolute bounds. This conservative interval assumes no error cancellation and has no probability interpretation. The two clock methods use the same event bounds. If the models need different error budgets, save separate comparisons and document the reason.

| Status | Meaning |
| --- | --- |
| Before or after | The whole interval is strictly earlier or later. |
| Simultaneous | Both bounds are explicitly zero and the times coincide exactly. |
| Ambiguous | The interval touches or crosses zero, subject to floating-point precision, except for exact simultaneity. |
| Unknown | At least one bound is unavailable. The nominal difference is still shown. |
| Unestablished | The clock model lacks sufficient alignment pairs. The mapped time and difference stay blank. |

An earlier timestamp alone does not establish a causal response. A scheduled or animated event can be compared only as a simulation.

## Reproducible fictional case

Two camera-to-study pairs in seconds are 0.250 → 0 and 120.274 → 120. Foot movement on camera at 90.268 source seconds is compared with brake onset at 90.010 study seconds. Both have illustrative ±6 ms bounds. The separate check pair is 60.262 → 60 seconds.

| Model | Mapped time | Nominal difference | Difference interval | Status | Check residual |
| --- | ---: | ---: | ---: | --- | ---: |
| Offset only | 90.018 s | +8 ms | −4 to +20 ms | Ambiguous | +12 ms |
| Affine | 90.000 s | −10 ms | −22 to +2 ms | Ambiguous | 0 ms |

The nominal order reverses. Both uncertainty intervals still include zero. No real sensor or participant was used. The invented bounds are for teaching only.

## Saved data and checks

Existing studies need no migration. The optional `study.timing` field has `version: 1` and an ordered `comparisons` array. Each snapshot stores source ID, label, provenance, native unit, sample rate, applied anchors, event labels and times, optional 1-based data row with raw timestamp, optional annotation ID, bounds, optional check pair, span status and both method results. The importer recomputes results from the snapshot and rejects inconsistent calculations. It cannot authenticate the event labels, prove that snapshots were collected independently or verify their physical origin.

The study JSON and embedded Excel snapshot preserve each saved comparison. The study pack also includes `timing.json` and `timing.csv` with two rows per comparison. Use JSON for original typed values. CSV uses blank unavailable numbers and includes explicit status columns.

- `node tools/check-wet-timing.mjs` checks the fictional reversal, inclusive uncertainty bounds, clock availability, invalid anchors and checks, real row selection in the generated study, field preservation, JSON, Excel and pack exports.
- `node tools/check-wet-timing.mjs --browser` checks the direct example, the Workbench sample entry, live edits, snapshots, CSV and desktop/mobile widths against a running local preview on port 5199. Set `PREVIEW_URL` to change the preview root.
- `node tools/check-wet-time.mjs` and `node tools/check-wet-analysis.mjs` cover replay and analysis regressions.
