# Sensor agreement

The optional **Analyze → Sensor agreement** panel compares one scalar quantity from two synchronized sources. This is a descriptive check. It cannot certify a device, establish interchangeability or estimate performance in an unobserved setting.

## Choose a defensible pair

1. Load both streams, check provenance, map the same numeric channel code and declare units. Verify that conversions lead to the same canonical unit. A normalized steering command and wheel angle are different quantities.
2. Check trial codes, confirm both streams measure the same event in the same coordinate system and document how each sensor was calibrated. Align their capture clocks independently. An unknown clock excludes a source. The tool accepts two recorded streams or two simulated streams and keeps those cases separate.
3. Choose a reference, a candidate, the maximum permitted absolute time difference in milliseconds and the maximum acceptable absolute error in the channel unit. Define these tolerances before inspecting the result. A reference designation alone does not establish ground truth.
4. Optionally select the condition breakdown. The overall denominator includes all reference rows with a usable timestamp. A condition requires both paired times in its half-open interval. Overlapping conditions can share a pair.
5. Export the pair CSV and results JSON. Saving the comparison to a study retains its settings, clock anchors and descriptive results. Keep the study and original sources with the exported files.

## Matching and interpretation

Each timestamp must be the unique nearest neighbor of its counterpart in both directions. The time difference must be within the chosen tolerance and both readings must be valid. A tied nearest timestamp remains unmatched. A failed nearest observation cannot be replaced with a farther observation. Samples are never reused or interpolated. The overall pair is selected by reference time, even when a matched candidate timestamp falls slightly outside the reference span.

The difference is candidate minus reference. Bias averages the signed differences. Mean absolute error averages their magnitudes. Within-tolerance counts include the exact tolerance boundary. Coverage divides the valid pair count by the reference row count, including invalid readings with usable timestamps. Missing timestamps are reported separately. An empty set of pairs has no defined mean error or within-tolerance fraction.

The plot shows difference against the mean of each pair. A dashed line indicates observed bias, and a shaded band indicates the analyst's chosen tolerance. It draws up to 1,800 evenly spaced pairs in time order and computes the displayed results from all valid pairs. Agreement is evaluated through paired differences. Correlation alone cannot establish agreement. [Bland and Altman, 1986](https://doi.org/10.1016/S0140-6736%2886%2990837-8)

Repeated observations from one driver are clustered. The panel omits independent-observation limits of agreement, confidence intervals and significance tests. A follow-up study should address repeatability, operator, device, geometry and environment, use independent participant units and choose methods appropriate to repeated measurements. [Bland and Altman, 2007](https://doi.org/10.1080/10543400701329422) · [NIST measurement process characterization](https://itl.nist.gov/div898/handbook/mpc/section4/mpc41.htm)

## Fictional check

Open the sample and choose **Analyze → Sensor agreement → Use synthetic pair**. Both sources are fictional 10 Hz speed logs. The candidate timestamps are 20 ms later, one capture is absent and one reading is invalid. With a 25 ms time tolerance, the result is 38 valid pairs from 40 reference rows. The expected bias is 30/38 km/h, and mean absolute error is 39/38 km/h. Of the 38 pairs, 28 fall within ±1 km/h. Setting the time tolerance to 0 ms leaves no matches. These examples do not establish suitable tolerances for a physical device.

Run `node tools/check-wet-agreement.mjs` for the deterministic checks. Add `--browser` to test the generated Workbench at desktop and phone widths. The synthetic sources stay separate from the user's study. No physical sensors or participant data were tested.
