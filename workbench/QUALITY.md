# Quality screening in Analytical Workbench

Open the [fictional pupil example](http://127.0.0.1:5199/workbench.html?example=quality&step=analyze). The example has a known numeric predicate so it can be reproduced. A new import leaves the numeric settings blank. The example uses simulated values and coded events throughout.

## Map an instrument field

1. Under **Import** select the data category and choose the authorized local file, sheet, header, time format and rate.
2. In the row for the measurement, select its separate validity column. Leave that column available in the raw table. You can also map it as an independent signal to plot it. Different measurements can have different rules.
3. Choose **Boolean labels** for a validity flag. A legacy mapping with only `validityIndex` still accepts the number 1, Boolean true and the trimmed case-insensitive strings 1, valid, true, yes or OK. A fractional confidence score cannot pass as a true label. The mapper warns when a column includes other numbers.
4. Choose **Numeric quality** for a score. Enter the original scale, such as unitless or percent. Choose >, ≥, <, ≤, = or an inclusive range. Supply a threshold or both limits. Use the instrument documentation and analysis plan to justify that choice. No threshold, direction, unit or conversion between percentages and fractions is assumed.
5. Check the preview and save the mapping. A preset can restore the settings when headers and column order agree. Check each run’s origin, clock anchors and spatial calibration separately.

### Example of an explicit mapping

The column numbers in this JSON are zero-based. The fictional study declares a measurement unit of metres and a separate unitless quality score. The threshold is chosen solely for this regression check.

```json
{
  "column": 1,
  "key": "pupil",
  "unit": "m",
  "type": "scalar",
  "validityIndex": 2,
  "qualityRule": {"kind": "numeric", "unit": "unitless", "op": ">", "threshold": 0}
}
```

For an inclusive range use `"op": "between"`, with numeric `threshold` and `upper`. Time and measurement columns cannot serve as their own numeric quality field. Numeric literals accept decimal and scientific notation. Empty, infinite or reversed bounds are rejected.

## What the numbers mean

- **Raw** counts readable measurements before any quality predicate. Means in the raw and screened comparison use the original measurement unit. The raw file and original tokens remain available even for malformed cells. Labels have no mean.
- **Screened** retains readable measurements passing their channel's predicate. Missing means a blank reading or required quality field. Unknown indicates unavailable observations or unrecognized quality tokens. Invalid includes malformed measurements or scores outside the requested bounds. A zero reading with passing quality stays zero.
- **Timed analysis** also checks timestamps, rejects ambiguous duplicates, applies the selected interval and group filter, and converts mapped measurement units. The example shows a small value in metres in the source comparison and a value 1,000 times as large in millimetres on its chart. They describe the same diameter. Visit **All channels and data quality** for the complete source. Time windows include their left edge and exclude their right edge. Counts refer to samples, not independent drivers.
- **Review** shows the rule and original quality cell next to the measurement. Rejected samples cannot drive reconstruction. The event inspector retains exclusion counts and a source link for the first excluded row of each reason. Missing evidence cannot establish first response time.
- **Analysis sensitivity** keeps the original predicate as the baseline. Add alternate rules in the same score unit. Report every choice. Quality screening determines which samples pass, while minimum time coverage governs how a summary can be interpreted. Threshold sensitivity cannot validate a cutoff or estimate an intervention effect.

## Save and reproduce

Study JSON and Excel retain raw cells, column mappings and clocks. The Excel Channels sheet describes the rule. The Study pack adds `quality.json` with pre-timing source summaries and predicates, as well as a report with window results. Selected numeric-quality analysis CSVs include the raw reading, quality value, status and rule. CSV escaping can prefix a spreadsheet-sensitive string with an apostrophe. Use study JSON for exact cell tokens. The six-column analysis format remains available for legacy mappings. The [offline check](REPRODUCE.md) verifies accepted quality scores and recomputes numeric statistics. Check the study and file hashes separately for source integrity.

### Numerical fixture

The [private example](http://127.0.0.1:5199/workbench.html?example=quality&step=analyze) uses an invented wave and made-up quality values. The test deliberately matches the reviewer's aggregate targets. No source observations were copied. The 256 Hz clock here is a **shared grid**, with 3,840 rows over [530, 545) s.

| Check | Expected synthetic result |
| --- | --- |
| Raw pupil | 3,840 readable samples, mean 0.0033975052533665754 in source units |
| Quality > 0 | 3,797 retained, 43 rejected, screened mean 0.0033906821630043846 |
| Zero-quality rows | All 43 preserve the raw value 0.004 |
| Boolean mapping of the same scores | No accepted samples, because no synthetic score is an affirmative label |
| Request code 14 → 3 | Source 535.79296875 s, episode time 0 |
| First mode change to −1 | Source 539.890625 s, +4.09765625 s or 1,049 grid steps |
| Mode change to 0 | Source 539.9921875 s, +4.19921875 s or 1,075 grid steps |
| Human command and calibrated gaze ray | Unavailable |

The old `check-wet-grid.mjs` uses rounded hypothetical transition delays and its own missingness. The new `check-wet-quality.mjs` checks the exact timestamps above. The two fixtures have different purposes.

## Independent evidence and limits

The reviewer reported a genuine [manD excerpt](https://doi.org/10.7910/DVN/SG9TMD) check on the earlier **04bf6ed** engine in a separate environment. The reported bundle SHA-256 was `a2a8124eaddab0f4439024e3daa657b3e783f875b4ac1e95d1125f7c6247d1dc`. The three source CSV hashes matched the supplied manifest. The programmatic reader and replay engine parsed 3,840 rows each with 12, 45 and 37 columns. The shared clock covered 0 to 15 seconds with no reported time gaps, duplicate, missing or out-of-order timestamps. The reported request, mode transitions and pupil aggregates are the targets above. The reviewer observed that mapping a continuous quality score as a Boolean flag excluded all rows.

**Not tested here** · The genuine excerpt was unavailable in this workspace. The revised predicate still needs a rerun against that excerpt. The prior check was programmatic, with no genuine browser file-picker test. Browser file selection, Excel, CSV, replay and negative cases here use synthetic inputs. No physical sensors, controlled participant behavior, clinical thresholds, or safety outcomes were tested. The 0 cutoff illustrates a choice, and has no validation as a general threshold.
