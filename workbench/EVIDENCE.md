# Evidence review · J15 and J16

**Scenario matching** asks which runs meet the same study conditions. **Event rules** ask whether two observed events meet a timing criterion. You can use either independently. A scenario exclusion leaves the source timeline and event counts unchanged.

## Open the local example

Open [Web preview](http://127.0.0.1:5199/workbench.html?example=evidence&step=evidence) on the computer running the private preview. Switch between **Event rules** and **Scenario matching** at the top. The example uses fictional data only. Save your changes before reloading or opening another study.

If the preview is offline, run `npm run build:pages` and then `node tools/serve-workbench.mjs` from the candidate directory with dependencies installed. These commands build the files locally and serve them on this computer. They do not publish anything.

## Check comparable runs · J15

1. In **Analytical Workbench → Compare → Scenario matching**, select **Define criteria**. Name conditions A and B before entering runs. Their labels lock once runs exist. Choose within-person or parallel groups and the required origin, simulated or recorded.
2. Describe the context expected in **both** conditions. Use one ledger per common context. Record the route, incident, outdoor weather, traffic, simulator or source, version, cue time and indoor light. Set cue tolerance in milliseconds and light tolerance in lux. Use a common time origin across runs. Keep outdoor weather separate from measured room illumination.
3. Select **Add run**. Enter de-identified codes, the condition as run, actual observations and an evidence reference such as a file and row. Copying planned codes fills identifiers only. Leave missing measurements blank. Zero means an observed zero, and 0 ms uncertainty asserts exact timing. Document any deliberate exclusion.
4. Inspect the **Context** and **Cohort** columns separately. Select **Inspect** for the underlying values or the run code to correct an entry.

Text labels must agree after trimming spaces. A cue passes if the entire interval around its measured time fits within tolerance. An interval wholly outside tolerance is a mismatch. A partial overlap leaves timing unknown. Room light uses the absolute difference from the expected lux value. A known mismatch takes precedence over missing evidence. Without a mismatch, a missing observation, origin, cue uncertainty or evidence reference leaves the context **Unknown**.

Only comparable, unexcluded runs can enter the cohort. Within-person comparisons require one eligible run per condition for the same code. Resolve repeated attempts under the study's stated policy. In parallel groups, a person recorded in both arms is excluded even when one run fails a context check or carries an explicit exclusion. Check the separate A and B counts before comparing groups.

**Try the [fictional run ledger](http://127.0.0.1:5199/workbench.html?example=evidence&step=scenarios).** Three of six runs are comparable. Only R01 and R02 form a pair. R03 lacks a matching partner because R04 has heavier traffic. R05 lacks a room light measurement. R06 is 95 ms late with ±10 ms uncertainty, so its possible deviation reaches 105 ms against a 100 ms tolerance. On this fictional copy, change R04 to Light traffic and save. The included count should rise from two to four.

The ledger relies on entered metadata. Check the original logs independently. A context match cannot establish equal groups, exposure history or causal effects. Keep timed files for different participants and runs in separate studies.

## Check event timing · J16

1. Import a timed source, map channel names, units and validity, then [align its clock](TIMING.md). Use a supported sampling rate and direct measurements. A controller's applied brake command alone cannot identify a human brake request.
2. Open **Review → Explore episodes**. Define an [episode](EPISODES.md) with an incident code, time window and two eligible stages. Select a direct signal and test for each. A coded annotation can help inspect the episode, but the timing rule needs source samples.
3. Open **Protocols → Event rules → New rule**. Select the stages, then copy eligible definitions from an episode or enter them manually. Check the required origin, source, channel, aligned unit, test and value. The incident code selects episodes across all road and mode labels. Use distinct incident codes for distinct scopes.
4. Supply each event's absolute timing uncertainty in milliseconds. Include clock and capture error. Leave unsupported bounds blank. Enter the inclusive start and exclusive end of the response window. Save the rule and select a result timestamp to inspect the sample in Review.

The rule uses the **first matching sample of each stage inside the episode**. A response already present before the trigger can produce a negative delay. The search does not restart at the trigger. Choose an onset test when a change into a value matters. A threshold test alone cannot establish when a person began an action.

Delay equals response time minus trigger time. The interval extends by the sum of both uncertainty bounds on each side. For a window of `[0, 2000)` ms, an exact 2,000 ms delay falls outside. An interval crossing that deadline leaves the result unknown.

| Result | Interpretation |
| --- | --- |
| Met | The full delay interval fits inside the rule window and event order is established. |
| Not met | The full interval lies outside the window, or complete observation through the deadline shows no match. |
| Unknown | Evidence cannot settle the rule. Check gaps, eligibility, units, clock alignment, provenance, conflicting sources, time bounds and event order. |
| Ineligible | A stage is out of scope or a fully observed episode has no trigger. |

Using one signal cell for both observations leaves the result unknown. Reusing the same trigger across eligible episodes for one rule also leaves the affected results unknown. Check overlapping windows and copied episodes before interpreting counts.

### Worked example

The fictional 50 Hz stream tests the first `tor = 1` and the first `human_brake > 5%` in each block. The window is `[0, 2000)` ms. Each event has an illustrative ±15 ms bound.

| Block | Evidence | Result |
| --- | --- | --- |
| 1 | Cue at 1.00 s, brake at 1.60 s. Delay 570–630 ms with uncertainty. | Met |
| 2 | Delay 2,070–2,130 ms with uncertainty. | Not met |
| 3 | A gap precedes the observed brake sample. An earlier match could be missing. | Unknown |
| 4 | The nominal delay is 1,980 ms. The interval extends from 1,950 to 2,010 ms. | Unknown |
| 5 | No cue during a fully observed block. | Ineligible |

**Two of five episodes are evaluable. One meets the rule.** Count only Met and Not met in the evaluable denominator. Report unknown and ineligible counts separately. Episodes can come from the same person. A rule result cannot establish causation, safety or regulatory compliance.

## Save and reproduce

- **Save study** retains definitions, edits and source rows. Use **Protocols → Freeze analysis plan** to preserve a local snapshot. Check for changes to source metadata, alignment and definitions, then document any deviations. The snapshot cannot verify who supplied the data or when collection occurred.
- **Ledger JSON** retains criteria, run observations and matching results. **Cohort CSV** summarizes inclusion and exclusions. **Results JSON** includes rule definitions, supporting observations, delay bounds and decisions. The screen numbers data rows from one and the JSON observation index starts at zero.
- **Export → Study pack ZIP** includes `study.json` and, when available, `scenarios.json`, `episode-evidence.csv` and `evidence-rules.json`. Reopen `study.json` to reproduce the review. These files can contain raw observations and notes. Keep them within the study's authorized storage.

Run `node tools/check-wet-evidence.mjs` for the fictional checks. Add `--browser` with the local preview running to exercise navigation, form edits, source inspection and exports on desktop and phone layouts.
