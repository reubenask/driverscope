# DriverScope v5 · Local review

The branch `preview/v5-camera-placement` is a separate worktree based on v4 at `3c1b252`. The preview uses bundled assets and runs on this Mac. No production publish or GitHub push is part of this review.

Run `npm run build`, then `PORT=5195 node tools/serve.mjs`. Open [DriverScope](http://127.0.0.1:5195/) and choose **Labs**. The existing Experimental button still opens the six v4 studies. Building with `npm run build:pages` writes the local static bundle for packaging tests only.

## Camera coverage and placement

[Inspect the right palm at 20.8 s](http://127.0.0.1:5195/?lab=cameras&time=20.8&point=rightHand). Select a row to inspect that point in both setups. Click the colored strip to seek or use the first failure and longest interval buttons. Select a different lens to change the preview. The heatmap always shows the union for each setup.

Use **Edit in 3D** to return to Coverage. Drag the mount or use the existing position, aim and field of view controls. **Apply to lab** returns with the edited lens. Selecting Dual while editing imports the complete pair. Open the FOV disclosure to choose required landmarks. Save pair stores both configurations locally in the current browser. Reset restores the bundled example. Restore recalls the last save.

The same scripted pose feeds all lenses at each of 380 sample times. Each point counts once per 100 ms interval, from [0, 0.1) through [37.9, 38). Any clear sightline wins. If none is clear, unresolved invalid or unknown views prevent a definitive blind result. Otherwise an in-frame obstruction takes precedence over out-of-frame views. The earliest longest continuous blind interval wins ties. Gain compares each union to its own first lens. B minus A compares unions. Neither difference is reported across missing or invalid union observations. Simultaneous coverage requires all marked points to be confirmed visible in that bin.

The CSV contains metadata, full camera transforms, required flags, per-camera and union summaries, and sample rows. These are geometric estimates for six individual points. They cannot measure area coverage, actual detection, regulatory compliance or safety. The model uses a stylized sedan, approximate body occluders and selected opaque equipment. Translucent exterior styling does not occlude. The placement warning estimates a mount center inside equipment at the initial pose. It does not test a full housing, moving clearances or every solid. Events shorter than one sample may be missed. When 3D fails, the 2D overview supports the script and a retry without calculating camera coverage.

## Driver–system interaction

[Open at the braking event](http://127.0.0.1:5195/?lab=interaction&time=33.2). Switch among Manual, Steering Support, Pedal Support and Combined Support without moving the clock. Each mode assigns one active source per axis. Compare active flags with the script, or export the selected mode at 10 Hz. Inactive contributions are zero in CSV and shown as a dash in the interface. The upper body, pedals, turning and speed remain matched so ownership is the only experimental difference. The animation shows contact independently of authority. Acceleration comes from the signed forward difference of scripted speed over 1 ms. These are illustrative allocations, with no measured effort or performance benefit inferred.

## Driver comprehension

[Start a session](http://127.0.0.1:5195/?lab=comprehension). Choose compact or detailed status text, with or without visual alerts. Training gives immediate feedback per scenario. Assessment withholds answers and export until all five scenarios are complete. It keeps the last completed run separate from the training history. Switching lab tabs or closing the lab cancels an unfinished run. Reloading clears all answers. Export each mode separately to keep its responses.

Each trial scores four choices independently against a fictional policy. They cover capability, active command source, axes under immediate manual control and the monitoring or intervention required of the driver. Confidence and elapsed time are separate measures. Response time includes reading and any interruptions. No answers are inferred from pose or gaze. The CSV now uses `authority_*` in place of the former `responsibility_*` command-source fields and adds `response_*` for driver action.

| Matched question | Scripted capability | Expected response under the exercise policy |
| --- | --- | --- |
| [Before standstill, 33.00 s](http://127.0.0.1:5195/?lab=comprehension&scenario=s04) | Combined Support commands steering and braking. | Neither axis is under immediate manual command. The driver monitors and may intervene. |
| [At standstill, 35.70 s](http://127.0.0.1:5195/?lab=comprehension&scenario=s05) | Support has ended. The system no longer commands braking. | Resume both controls, hold the brake and continue monitoring. |

The handover is specific to this exercise. The Interaction lab separately holds the chosen mode fixed for comparison. Neither exercise establishes how an actual vehicle behaves, legal responsibility or a validated measure of comprehension.

## Signal synchronization

[Compare raw and aligned streams](http://127.0.0.1:5195/?lab=sync). Choose a channel, add a transport delay, reduce its rate or remove samples. Use the time slider or click a trace to inspect the source timestamp behind each value. The existing Experimental → Twin signals view also opens a temporary synthetic comparison with its time, camera delay and enabled inputs. Return to dataset restores the prior data.

The local import accepts the exact column order below. The CSV schema disclosure in the app describes the input rules. Use only permitted, de-identified data. Imported data remains in memory in this tab and never drives the avatar.

```csv
channel,timestamp_s,clock,offset_ms,rate_hz,unit,value,status,source
brake,32.45,device,250,40,fraction,0.12,ok,synthetic
brake,32.475,device,250,40,fraction,,missing,synthetic
```

Use [synthetic clean](examples/synthetic-clean.csv) or [synthetic gaps](examples/synthetic-gaps.csv) to reproduce the inputs. Both have 720 samples across foot transfer, brake travel, speed and deceleration at 20, 40, 10 and 20 Hz. Each timestamp is relative to its channel clock. The offset is device time minus scenario time. Raw timestamps include the added delay. Aligned time removes that delay and the declared offset. The resampler holds a valid sample for strictly less than one effective period and stops at explicit gaps. Decimation keeps every second or fourth source observation. Samples outside the 30–38 s window can still supply the start of a valid hold. A blank device offset leaves that channel unaligned. Missing, unavailable, dropped and unaligned inputs have distinct statuses and blank values in the output.

The clean, gaps and Twin Signals replays keep the 30–38 s stop. Imports start at the first corrected timestamp rounded down to a grid tick, using known offsets only. The initial window covers up to eight seconds with a one-second minimum. With no known offsets, the interface explicitly previews raw times only. Importing resets simulated delay and loss. Use **Start** and **Length** to inspect 1–30 seconds on the 50 ms grid within the first 86,400 elapsed seconds. Arrows translate by one window. **First data** returns to the initial extent. The panel reports which clocks overlap, missing offsets and a lack of shared valid ticks. A simulated loss starts two seconds into the window and lasts one second, or spans the third quarter of a window shorter than four seconds.

The comparison CSV includes clock, rate, units, provenance, window, loss bounds and the source timestamps behind up to 600 half-open bins per channel. **Original CSV** retains the imported observations. Inspect original samples to see points too brief for the 20 Hz graph, such as a 100 Hz observation at 2.023 s. The last local input remains available in the source selector until reset, replacement or page reload. No offset estimation, drift correction, live hardware, camera access or external service is involved.

### Independent event fixture

[Open the timing example](http://127.0.0.1:5195/?lab=sync&example=events) or [inspect its synthetic CSV](examples/synthetic-events.csv). This example uses a 30 Hz camera in fractions and a 100 Hz pedal channel in percent. It compares the first observed full foot transfer with the first positive brake sample using the original sample times. A missing observation around the transition can make the onset indeterminate.

| Camera capture | Raw camera time | Brake onset | Raw camera minus brake | Aligned camera minus brake |
| --- | --- | --- | --- | --- |
| 2.000 s | 2.250 s | 2.100 s | +150 ms | −100 ms |
| 32.000 s | 32.250 s | 32.100 s | +150 ms | −100 ms |

Both rows passed independently with a known +250 ms device clock offset and with a synchronized clock plus 250 ms of simulated transport delay. The supplied file uses the clock-offset variant. The 100 ms lead equals three elapsed frame intervals at 30 Hz. A missing frame at 2.500 s stayed missing after correction, as did its 32.500 s counterpart. Timing tests used generated observations only. Hardware timestamps, jitter, clock drift, physical contact and participant responses remain unvalidated.

## Proposed physical validation

1. Use a parked mock-up and survey two camera locations, their orientations, intrinsics, lens distortion, seat geometry, driver pose and marker offsets in one coordinate system. Document the mismatch between the mock-up and the stylized model before comparison.
2. Reproduce fixed poses and a timed transition with visible target markers. Synchronize frames, reserve unseen trials and have independent reviewers label each point without seeing the predictions. Keep uncertain frames separate.
3. Compare point-by-point visibility and blind intervals with timing tolerances stated up front. Prioritize false-visible cases, report disagreements and repeat with plausible mount and pose perturbations. Unmatched footage cannot validate the geometry.

## Local test evidence

All 26 check scripts exited successfully on the second review build at `564b79b`. The app used Chromium on this Mac. Phone checks used simulated browser sizes and touch, without physical handsets. Run both build commands above, then run the following from the preview directory with Chromium available to Playwright.

```sh
for check in tools/check-*.mjs
do
  node "$check" || exit 1
done
```

| Check | Observed result |
| --- | --- |
| Four one-second bins | A 50%, longest gap 2 s. B 50%, longest gap 1 s. Union 75%, longest gap 1 s. Gain 25 percentage points. Identical configurations had zero change. |
| Default camera geometry | Each instep went from 0% to 100% with the added footwell view. The wheel occluded the right palm in [20.8, 20.9) and [23.7, 23.8). The pair saw all required points together for 37.8 s. Repeat reports were byte-identical. |
| Camera failure cases | Invalid and unknown inputs remained distinct. A blocker beyond the target and one before the near plane were excluded. Inserting a camera in the dashboard produced a warning and invalid rows. The WebGL-disabled check showed the 2D overview. |
| Interaction | Four modes × 380 samples. Exactly one owner per axis. Total commands and response matched the original drive across modes. |
| Comprehension | 240 scenario and answer combinations at three confidence levels. The browser fixture returned 4/4 with 0% confidence for training and 10/20 with 75% confidence for assessment. It scored the command source 3/5 and driver response 1/5. The exports remained separate. |
| Imported recordings | A 2 s reading rendered at 2 s. A 32,000-row test moved to the last 30 seconds and retained a byte-identical original export. Disjoint times and unknown clocks produced explicit indicators. |
| Synchronization | At 350 ms brake delay the clean example had 153 raw and 160 aligned readings. In the gaps example, aligned counts were 151 foot, 160 brake, 144 speed and zero deceleration due to the unknown offset. Both example files matched the generated bytes. Rejected input preserved the prior dataset. |
| Regression and navigation | All six Experimental views, single and dual coverage, playback, camera edits, keyboard access, saved pairs, legend, posture, steering, contact, eye sightlines, motion frames, local static build and 3840 × 2160 snapshot export passed. The dialog fit widths from 320 to 3840 px. The lab views use 640 × 360 inset buffers. The existing main viewer retains 4K export. |

## Files changed relative to v4

41 files in the preview worktree. The original models, textures and motion script are unchanged. The local `DriverScope.html` and browser captures under `tools/.checks/` are generated artifacts outside version control.

```text
.gitignore
V5-REVIEW.md
app.js
camera-lab.js
comprehension-lab.css
comprehension-lab.js
comprehension-study.js
coverage-study.js
coverage.js
examples/synthetic-clean.csv
examples/synthetic-events.csv
examples/synthetic-gaps.csv
experiments.js
fallback.js
index.html
interaction-lab.css
interaction-lab.js
interaction-study.js
lab-feeds.js
lab-suite.js
stage.js
studio-lab.css
sync-data.js
sync-events.js
sync-lab.css
sync-lab.js
sync-study.js
tools/check-comprehension-lab.mjs
tools/check-comprehension-study.mjs
tools/check-coverage-study.mjs
tools/check-interaction-lab.mjs
tools/check-interaction-study.mjs
tools/check-labs.mjs
tools/check-placement.mjs
tools/check-suite.mjs
tools/check-sync-data.mjs
tools/check-sync-events.mjs
tools/check-sync-lab.mjs
tools/check-sync-study.mjs
tools/pack.mjs
visibility.js
```
