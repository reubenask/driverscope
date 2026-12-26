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

[Start a session](http://127.0.0.1:5195/?lab=comprehension). Choose compact or detailed status text, with or without visual alerts. Training gives immediate feedback per scenario. Assessment withholds answers and export until all four decisions are submitted. It keeps the last completed run separate from the training history. Switching tabs or closing the lab cancels an unfinished run. Reloading clears all answers. Export each mode separately to keep its responses.

Each trial records three actual choices against a fictional answer key, a separate confidence rating and elapsed browser time including reading and any interruptions. No answers are inferred from pose or gaze. The fourth scenario specifies a hypothetical handover at standstill. Its question is before standstill. These four exercises are illustrative and have no established psychometric validity.

## Signal synchronization

[Compare raw and aligned streams](http://127.0.0.1:5195/?lab=sync). Choose a channel, add a transport delay, reduce its rate or remove samples. Use the time slider or click a trace to inspect the source timestamp behind each value. The existing Experimental → Twin signals view also opens a temporary synthetic comparison with its time, camera delay and enabled inputs. Return to dataset restores the prior data.

The local import accepts the exact column order below. The CSV schema disclosure in the app describes the input rules. Use only permitted, de-identified data. Imported data remains in memory in this tab and never drives the avatar.

```csv
channel,timestamp_s,clock,offset_ms,rate_hz,unit,value,status,source
brake,32.45,device,250,40,fraction,0.12,ok,synthetic
brake,32.475,device,250,40,fraction,,missing,synthetic
```

Use [synthetic clean](examples/synthetic-clean.csv) or [synthetic gaps](examples/synthetic-gaps.csv) to reproduce the inputs. Both have 720 samples across foot transfer, brake travel, speed and deceleration at 20, 40, 10 and 20 Hz. Each timestamp is relative to its channel clock. The offset is device time minus scenario time. Raw timestamps include the added delay. Aligned time removes that delay and the declared offset. The resampler holds a valid sample for strictly less than one effective period and stops at explicit gaps. Decimation keeps every second or fourth source observation. Samples outside the 30–38 s window can still supply the start of a valid hold. A blank device offset leaves that channel unaligned. Missing, unavailable, dropped and unaligned inputs have distinct statuses and blank values in the output.

The output is a comparison on 160 half-open bins at 20 Hz, with clock, rate, units, origin and applied settings. It is separate from the raw input schema. No offset estimation, drift correction, live hardware, camera access or external service is involved.

## Proposed physical validation

1. Use a parked mock-up and survey two camera locations, their orientations, intrinsics, lens distortion, seat geometry, driver pose and marker offsets in one coordinate system. Document the mismatch between the mock-up and the stylized model before comparison.
2. Reproduce fixed poses and a timed transition with visible target markers. Synchronize frames, reserve unseen trials and have independent reviewers label each point without seeing the predictions. Keep uncertain frames separate.
3. Compare point-by-point visibility and blind intervals with timing tolerances stated up front. Prioritize false-visible cases, report disagreements and repeat with plausible mount and pose perturbations. Unmatched footage cannot validate the geometry.
