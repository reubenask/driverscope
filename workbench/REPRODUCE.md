# Reproduce a numeric analysis offline

Select one numeric channel, time interval and optional group filter. Download **Selected rows CSV**, **Recipe JSON** and **Offline Python script** together. Keep the original raw study separately. The selected rows already reflect clock correction, validity flags, unit conversion and filtering.

With Python 3.8 or later, run the following in the folder containing those three local files. The basic check requires no installation or network.

Numeric quality mappings add four fields to the original six-column CSV. They preserve the raw value, raw score, screening status and rule label. The script requires these fields when the primary channel declares a numeric predicate. It rejects accepted scores that contradict that predicate. It checks final numeric statistics on exported rows. Verify rejected samples and source data against the study file separately.

```sh
python3 reproduce.py analysis.csv recipe.json
```

The program prints JSON. It computes the total rows, valid numeric count, excluded count, minimum, quartiles, median, maximum, interquartile range, mean and sample standard deviation. It also reports valid counts in consecutive two-second windows from the selected start. Windows include the left edge and exclude the right. A partial final interval is retained. The timestamp comparison uses the same floating-point tolerance as the browser.

Quartiles interpolate between neighboring sorted values at zero-based rank (n − 1) p. Standard deviation uses denominator n − 1 and is unavailable for fewer than two observations. With zero observations all descriptive values are null. Blank invalid samples never become zero.

If the recipe includes the browser summary, the comparison block lists differing numeric fields using absolute and relative tolerances of 1e−10. Inspect these before reporting agreement. This check covers the selected primary channel. It does not recompute clock alignment, original validity reasons, duration coverage, correlations, event comparisons or participant-level inference. The selected rows alone cannot recover why a sample was unavailable.

### Optional plot

If matplotlib is already available, choose a new output filename.

```sh
python3 reproduce.py analysis.csv recipe.json --plot check.png
```

The scatter plot leaves gaps between individual readings. The lower plot shows valid sample counts per window. Existing PNGs are protected from overwrite.

### Verification

Run `node tools/check-wet-python.mjs --plot` from the candidate directory to compare the script with the browser's real export and analysis functions using only synthetic rows. Omit `--plot` for standard-library checks. The fixtures test exact boundaries, null statistics, out-of-order and duplicate rows, invalid values, wrong groups and deliberately mismatched summaries.
