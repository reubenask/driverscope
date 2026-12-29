"""Recompute numeric Workbench statistics from two explicit local exports.

Usage: python3 reproduce.py ANALYSIS.csv RECIPE.json [--plot CHECK.png]
Basic statistics need only the Python 3.8+ standard library.
"""
import argparse
import csv
import json
import math
import re
from pathlib import Path
import statistics
import sys

HEADER = ["time_s", "row_index", "valid", "value", "paired", "group"]


def require(condition, message):
    if not condition:
        raise ValueError(message)


def before(a, b):
    # Match the browser's tolerance at bin boundaries after clock correction.
    return a < b - 4 * sys.float_info.epsilon * max(1.0, abs(a), abs(b))


def read_recipe(path):
    with path.open(encoding="utf-8-sig") as file:
        recipe = json.load(file)
    require(isinstance(recipe, dict), "Expected an analysis recipe object.")
    for key in ["key", "unit", "sourceId"]:
        require(isinstance(recipe.get(key), str), "Missing recipe field " + key)
    for key in ["start", "end"]:
        value = recipe.get(key)
        require(type(value) in (float, int) and math.isfinite(value), "Check recipe " + key)
    start, end = float(recipe["start"]), float(recipe["end"])
    require(before(start, end), "Recipe end must be after start.")
    require(end - start <= 500000, "Split this analysis into shorter exports.")
    require(recipe.get("version", 1) == 1 and recipe.get("windowSeconds", 2) == 2,
            "Use a version 1 recipe with two-second windows.")
    summary = recipe.get("summary", {})
    require(isinstance(summary, dict) and summary.get("type", recipe.get("type")) != "categorical",
            "Choose a numeric primary channel.")
    return recipe


def describe(values):
    count = len(values)
    if not count:
        return {key: None for key in ["min", "q1", "median", "q3", "max", "iqr", "mean", "sd"]}
    ordered = sorted(values)

    def quantile(p):
        rank = (count - 1) * p
        lo, hi = math.floor(rank), math.ceil(rank)
        return ordered[lo] + (ordered[hi] - ordered[lo]) * (rank - lo)

    q1, q3 = quantile(.25), quantile(.75)
    return dict(min=ordered[0], q1=q1, median=quantile(.5), q3=q3, max=ordered[-1],
                iqr=q3-q1, mean=statistics.fmean(values),
                sd=statistics.stdev(values) if count > 1 else None)


def numeric_rule(recipe):
    channels = recipe.get("columns", [])
    require(isinstance(channels, list) and all(isinstance(c, dict) for c in channels),
            "Check the channel mappings.")
    matched = [c for c in channels if c.get("key") == recipe["key"]]
    require(len(matched) <= 1, "Duplicate primary channel.")
    if not matched or "qualityRule" not in matched[0]:
        return None
    rule = matched[0]["qualityRule"]
    require(isinstance(rule, dict) and rule.get("kind") == "numeric" and
            isinstance(rule.get("unit"), str) and rule["unit"].strip() and
            rule.get("op") in (">", ">=", "=", "<", "<=", "between"),
            "Invalid quality rule.")
    for key in (["threshold", "upper"] if rule["op"] == "between" else ["threshold"]):
        require(type(rule.get(key)) in (int, float) and math.isfinite(rule[key]),
                "Enter a finite quality bound.")
    require(rule["op"] != "between" or rule["upper"] >= rule["threshold"],
            "Invalid quality range.")
    return rule


def passes_quality(raw, rule):
    # Source strings beginning with + or - are escaped in CSV exports.
    if raw.startswith("'") and raw[1:].lstrip().startswith(("+", "-")):
        raw = raw[1:]
    if not re.fullmatch(r"[+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:[eE][+-]?[0-9]+)?", raw.strip()):
        return False
    x, limit = float(raw), rule["threshold"]
    if not math.isfinite(x):
        return False
    if rule["op"] == "between":
        return limit <= x <= rule["upper"]
    return {">": x > limit, ">=": x >= limit, "=": x == limit,
            "<": x < limit, "<=": x <= limit}[rule["op"]]


def calculate(path, recipe):
    start, end = float(recipe["start"]), float(recipe["end"])
    a, windows = start, []
    while before(a, end):
        b = min(end, start + (len(windows) + 1) * 2)
        require(before(a, b), "Time origin is too large for two-second windows.")
        windows.append(dict(start=a, end=b, count=0))
        a = b

    seen, times, values = set(), [], []
    previous, index = start, 0
    with path.open(encoding="utf-8-sig", newline="") as file:
        reader = csv.reader(file, strict=True)
        header = next(reader, None)
        quality_fields = ["raw_value", "raw_quality", "quality_status", "quality_rule"]
        predicate = numeric_rule(recipe)
        require(header == (HEADER + quality_fields if predicate else HEADER),
                "Choose the exported analysis CSV with fields matching the quality rule.")
        rule = (recipe.get("summary", {}).get("screening") or {}).get("rule")
        for row in reader:
            message = "Line " + str(reader.line_num) + " — "
            require(len(row) == len(header), message + "wrong number of fields.")
            timestamp, original, valid, value, _, group = row[:6]
            if header != HEADER:
                status, label = row[8:]
                require(rule and label in (rule, "'" + rule), message + "quality rule does not match recipe.")
                require(status in ("valid", "missing", "unknown", "invalid") and
                        (valid != "1" or status == "valid"), message + "invalid quality status.")
                if status == "valid":
                    require(passes_quality(row[7], predicate), message + "quality score fails the stated rule.")
            require(original.isascii() and original.isdigit(), message + "invalid original row.")
            number = int(original)
            require(number not in seen, message + "duplicate source row.")
            seen.add(number)
            require(len(seen) <= 500000, "Split this analysis into smaller files.")
            t = float(timestamp)
            require(math.isfinite(t) and not before(t, start) and before(t, end),
                    message + "timestamp outside the selected interval.")
            require(not before(t, previous), message + "timestamps out of order.")
            previous = t
            label = recipe.get("filterValue")
            if label is not None and str(label).strip():
                # CSV formula escaping can add a leading apostrophe to labels.
                safe = str(label)
                if safe.lstrip().startswith(("=", "+", "-", "@")) or safe.startswith(("\t", "\r", "\n")):
                    safe = "'" + safe
                require(group in (str(label), safe), message + "group does not match recipe.")
            require(valid in ("0", "1"), message + "valid must be 0 or 1.")
            if valid == "0":
                require(value == "", message + "invalid samples must have empty values.")
                continue
            v = float(value)
            require(math.isfinite(v), message + "expected a finite primary value.")
            while not before(t, windows[index]["end"]):
                index += 1
            windows[index]["count"] += 1
            times.append(t)
            values.append(v)
    summary = dict(n=len(values), valid=len(values), total=len(seen), excluded=len(seen)-len(values),
                   **describe(values))
    metadata = {k: recipe.get(k) for k in ["sourceId", "key", "unit", "start", "end",
                                           "groupBy", "filterValue", "pairKey"]}
    result = dict(recipe=metadata, summary=summary, windows=windows)
    if "summary" in recipe:
        expected = recipe["summary"]
        differences = []
        for key in ["total", "valid", "min", "q1", "median", "q3", "max", "iqr", "mean", "sd"]:
            value, reference = summary[key], expected.get(key)
            if value is None:
                matches = key in expected and reference is None
            else:
                matches = type(reference) in (float, int) and math.isclose(
                    value, reference, rel_tol=1e-10, abs_tol=1e-10)
            if not matches:
                differences.append(key)
        result["comparison"] = dict(agrees=not differences, differences=differences)
    return result, times, values


def plot(path, results, times, values):
    require(path.suffix.lower() == ".png" and not path.exists(), "Use a new PNG filename.")
    try:
        import matplotlib
        matplotlib.use("Agg")
        import matplotlib.pyplot as plt
    except ImportError as error:
        raise ValueError("Plotting needs local matplotlib. Omit --plot for statistics.") from error
    metadata = results["recipe"]
    fig, axes = plt.subplots(2, 1, figsize=(10, 5), sharex=True, constrained_layout=True)
    axes[0].scatter(times, values, s=6, color="#00776f")
    axes[0].set_ylabel(metadata["key"] + " (" + metadata["unit"] + ")")
    axes[0].set_xlim(metadata["start"], metadata["end"])
    windows = results["windows"]
    axes[1].bar([w["start"] for w in windows], [w["count"] for w in windows],
                width=[(w["end"]-w["start"])*.96 for w in windows], align="edge", color="#507ac0")
    axes[1].set_ylabel("Valid samples")
    axes[1].set_xlabel("Study time (s)")
    fig.savefig(path, dpi=150)
    plt.close(fig)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("analysis", type=Path)
    parser.add_argument("recipe", type=Path)
    parser.add_argument("--plot", type=Path, help="Optional new PNG file using local matplotlib")
    args = parser.parse_args()
    try:
        result, times, values = calculate(args.analysis, read_recipe(args.recipe))
        output = json.dumps(result, indent=2, allow_nan=False)
        if args.plot:
            plot(args.plot, result, times, values)
        print(output)
    except (ValueError, OSError, csv.Error, OverflowError) as error:
        parser.error(str(error))


if __name__ == "__main__":
    main()
