# Analysis sensitivity

Use **Analyze → Analysis sensitivity** to check how specific choices change a descriptive result. Plan plausible alternatives before reading the outcomes. Record the reasons, the source of each assumption and any later revisions alongside the exported recipe.

Steegen and colleagues describe how a family of plausible processing decisions can expose fragile results. [Increasing Transparency Through a Multiverse Analysis](https://doi.org/10.1177/1745691616658637)

Simonsohn, Simmons and Nelson distinguish specifying defensible analyses, displaying results and conducting joint inference. This tool covers the planning and descriptive display steps only. It provides no joint inference, significance test or correction for selective analysis. [Specification Curve Analysis](https://doi.org/10.1038/s41562-020-0912-z) · [Author-hosted article](https://faculty.wharton.upenn.edu/wp-content/uploads/2016/11/33-Simonsohn-Simmons-Nelson-2020.pdf)

## Reproduce the timing example

1. Open the fictional study. Select **Analyze**, **Vehicle controls** and **speed**.
2. Enter a fixed event at 2.1 study seconds. Enter source marker row 120. Row indices start at zero and exclude the header. In this example the marker is a timing probe at 2.0 seconds.
3. Keep the two-second baseline and one-second alternative. An additive 250 ms shift moves the marker from 100 ms before the event to 150 ms after it. This illustrates clock sensitivity only.
4. Choose **Run all variants**. The baseline appears first. The default changes one factor at a time. Crossing the choices runs their Cartesian product. Exact duplicates are removed, and requests above 64 specifications are rejected in full. All included specifications remain in plan order regardless of outcome.
5. Download **Recipe and results JSON**. Use **Save test to study** to retain the latest test with the study, then save the study itself. Keep earlier recipes separately if replacing a saved test. The standalone recipe records source identity, clock metadata, mappings and results. The study also contains the raw rows.

## What changes

The calculation copies the selected recipe. It uses only the primary outcome, study interval and active categorical filter. Pairing is for the main scatterplot. The fixed event belongs to the study clock. The marker belongs to the selected source. For each alternative, the tested timestamp is

    corrected = aligned + offset_ms / 1000 + (aligned − first_aligned) × drift_ppm / 1000000

The same transform applies to both ends of each supported sample interval. The study clock, raw data, source alignment and event remain unchanged. A blank marker makes ordering unknown. Use a source row tied to a documented event for any substantive interpretation.

The two analysis windows are [event − width, event) and [event, event + width), clipped to the selected analysis interval. Numeric outcomes use the after mean minus the before mean. A categorical outcome uses the percentage-point change in the share of valid samples bearing the specified label. Each side reports valid samples over selected rows. Time coverage divides the valid duration by the clipped interval length, using at most one declared sample period per value. Coverage is unknown without a declared rate. Missing values never contribute zero to a mean.

A direction is described only when both sides contain valid observations and meet the specified coverage threshold. Threshold changes never repair a failed source validity flag. A supported direction describes the observed means only. Repeated samples from one person cannot substitute for independent participants.

When the chosen channel is **aoi**, a separate option tests a fixed rectangle against supplied gaze coordinates. X and Y must share pixel or normalized units. Confirm they use the same fixed image frame as the proposed region. Left and top are included, right and bottom excluded. Missing coordinates stay unknown. This simple intersection does not derive fixations, model moving objects or validate the original area coding.

## Pair versus pooled scale

The optional display uses a fixed, externally supplied A − B confidence interval and four independent groups. Document the outcome, confidence level, interval method, sample unit, scale rationale and multiplier before using it. Do not enter frame counts, paired observations or repeated conditions on the same people as independent group sizes.

For a chosen set of groups, the reference SD is the square root of the within-group variance pooled by degrees of freedom.

    SD = sqrt(sum((nᵢ − 1) × SDᵢ²) / sum(nᵢ − 1))
    symmetric margin = ± multiplier × SD

Two rows show A and B alone, then A through D. The A − B interval stays fixed. The geometric indicator requires both interval endpoints to fall strictly inside the margin. A zero scale gives no indicator. The display makes no equivalence claim. For a fictional check with 12 independent units in each group, SDs 1, 1, 3 and 3, multiplier 0.5 and interval [−0.2, 0.8], the pair margin is ±0.5 and the pooled margin is ±1.118. Only the latter contains both endpoints. Adding groups has changed the scale, with no change in evidence about A versus B.

## Verification

Run `node tools/check-wet-sensitivity.mjs` for deterministic fixtures. Add `--browser` after building the local Workbench for the desktop and phone workflows. The tests use fictional inputs only. They do not establish population effects, calibrated sensor accuracy or suitability of a threshold for any actual study.
