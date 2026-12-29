# Measurement what-if · J17

**Research question**

How much evidence would remain if an instrument missed observations, used a different detection rule or reported a shifted clock? The input run, driver, control commands, environment and annotations remain fixed. This exercise cannot predict a response to a changed stimulus, establish actual sensor accuracy or measure a safety outcome.

## Try it locally

1. Open the fictional shared control study. Select **Analyze → Measurement what-if** and choose **Vehicle controls → speed**. For an imported file, align its clock in Synchronize first.
2. Keep the 24 s interval. Enter 4 for **Drop every Nth valid capture**, 250 ms for the clock shift and 46 km/h for the original cutoff. Leave the copy cutoff empty to reuse 46. Choose **Compare measurements**.
3. At 60 Hz the baseline has 1,440 valid captures. The 250 ms delay moves 15 past the exclusive end. Of the 1,425 remaining in the window, 356 are every fourth valid capture. The copy has 1,069 valid readings and about 74.24% time coverage. Try changing one input at a time.
4. Choose **Eye samples → aoi** and enter the exact label `Road`. The built-in gap spans [7.5, 8) s. With zero delay, restricting the window to that gap gives no valid observations, so the number of matches is unavailable. A missing capture is never counted as a negative detection.
5. **Results JSON** downloads the current comparison. **Save comparison to study** keeps one comparison in the working study. Export the study JSON, Excel workbook or Study Pack before closing the page. Download a prior comparison before replacing it.

## Calculation

- The panel uses one mapped, aligned source channel. It initially selects the active Analyze signal when available. Choose the interval and settings separately here. The other charts' grouping, filters and intervals do not apply.
- The original and copy use the same half-open study interval [start, end). A capture must have a usable timestamp. Duplicate times, absent readings, unknown labels and failed validity flags follow the shared channel validity policy. The engine sorts indices by aligned time without rewriting rows.
- The optional hide interval acts on original capture timestamps in study seconds. It models loss of entire captures. It does not truncate support midway through a sampling period, calculate line of sight or assign a cause to missing data.
- Every Nth dropout counts **originally valid** captures from the start of the full source, including hidden captures. Zero disables this operation and one removes every valid capture. A capture matching both masks counts once as hidden. This is a deterministic stress case, with no assumed random failure rate.
- Add the offset in milliseconds divided by 1,000 to the copied timestamps and support endpoints. Positive shifts are later. A capture may leave or enter the fixed comparison interval. Original source times and calibration stay unchanged.
- Coverage divides valid time support by the full selected duration. Support ends at the earlier of the next capture or one nominal sample period adjusted by the fitted clock slope. Gaps remain unfilled. An earlier capture can support a fraction of the interval without counting as an in-window sample. With unknown sample rate the coverage is unavailable.
- The mean uses valid numeric captures inside the interval, without time weighting. Numeric rules use **greater than or equal to** in the displayed canonical unit. An optional copy cutoff changes only the match rule. Categorical matching uses the same case-sensitive label for both sides. A blank rule shows the first valid reading. Matches count samples, not independent episodes, response times or people.
- With no valid observations, a mean, match count and first match are all null. If observations exist and none satisfy the chosen rule, matches are zero. The first matching row can differ between sides. Its time difference describes the observations only.

## Reproduction and limits

The report schema is `driverscope.measurement/1`. Its provenance is SIMULATED. The source retains its original badge. Each report carries the source ID, label, clock anchors, nominal rate, units, rule and loss settings, interval, both summaries and input SHA-256 fingerprints. The first qualifying row has its zero-based data index, local seconds, original aligned seconds and comparison seconds. The interface displays one-based data rows.

The application hashes the UTF-8 bytes of `JSON.stringify(source)` for each source in study order. It then hashes `JSON.stringify({schema,name,code,sources})` where `sources` is the ordered list of these hexadecimal hashes. This covers the study identity and all serialized input tables, including mappings and clock anchors. Annotations, derived results, external video bytes and original workbook formatting are outside this scope. The fingerprints can detect changes to these exact serialized inputs. They cannot establish authorship, a participant's identity or measurement validity.

Reopen the saved study and expand the panel to recompute the comparison. A mismatch, missing channel, lost alignment or out-of-range interval marks the old comparison as historical. The archived result remains downloadable. Study Pack includes `measurement.json` and a verification note in `README.txt`. A standalone result requires the matching source study for reproduction. Handle exports locally as study material.

Run `node tools/check-wet-measurement.mjs` for deterministic fixtures. Add `--browser` with the local candidate running at port 5199 for the Analyze and reopen flow at widths 1440, 390 and 320. All fixtures are fictional.
