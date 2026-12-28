# DriverScope v5 · Simulation review

## Replay and warning benchmark

Starting revision [791ec46](https://github.com/reubenask/driverscope/commit/791ec46). These checks concern the behavior of the simulator. The older local preview reports below describe earlier iterations.

**Latest result per check after corrections — 80 of 80 passed.** The 35 model checks and 45 browser checks include the existing studies, continuous weather drive, camera placement, motion, touch controls and 4K output. Two older tests now open the folded scenario row on small screens before using it. A four-pixel overflow in the portrait signals panel was corrected and checked in Manual and Combined Support. The additional WebKit emergency-stop run verified on/off/on counts of 397/0/397 amber pixels on the front lamp and 2357/0/2357 on the wheel in the held preview. Counts depend on viewport and rendering settings.

[Review the emergency stop](https://reubenask.github.io/driverscope/?view=cockpit&mode=Combined%20Support&warning=hands&weather=Day&inspect=stop) · [Inspect sightlines](https://reubenask.github.io/driverscope/?experiment=visibility&time=31.6) · [Compare outcomes](https://reubenask.github.io/driverscope/?lab=warnings&study=compare) · [Try cue trials](https://reubenask.github.io/driverscope/?lab=warnings&study=cues)

| Review item | Acceptance check and result | Test |
|---|---|---|
| Rewind during an intervention | **Passed.** Scrubbing back from the stop previously discarded the intervention. Now 30 → 29 → 30 s restores 0 → 3.6 → 0 km/h, the hazard state and brake hold. Clock and chapters follow the actual endpoint. | orbit-run, orbit-stop |
| Replay and export | **Passed.** Select the clock for event inspection, replay, a new drive or CSV. Repeated replay and simulated update rates from 2 to 144 Hz yield identical CSV for the same inputs. A new driving input after rewind replaces later events. Camera changes preserve them. | orbit-run, run-review, history-labs |
| Control ownership | **Passed.** Driver and system commands remain distinct. The Interaction lab can export a fixed mode or a run with switches between samples. A response exactly at brake onset retains intervention braking. | interaction-study, interaction-lab, run-review, history-labs |
| Driver view and rim visibility | **Passed.** The driver’s-eye camera is available in full screen. Two eye origins each sample 12 points. All 24 paths are clear in the default fixture. Turning the wheel can introduce a hand blocker. Lowering eye height can introduce a rim blocker. Appearance changes preserve geometry. | driver-visibility, eye-sightlines, phone-views |
| Warning studies | **Passed.** Twelve matched scenarios with four response choices, including no response, produce 48 outcomes. Seven cue combinations distinguish button input, early response, timeout, interruption and audio failure. Separate files preserve the origin of each result. | warning-research, warning-research-lab |
| Physical detail | **Passed.** Reviewed hand contact, hand return, finger posture, breathing, lids, restraint and braking. The test pose moves the head forward 6.76 mm. The six previously blocked palm frames stay unchanged after the motion adjustment. | body-response, visibility, interaction-poses |
| Presentation and small screens | **Passed.** Stop review keeps the driver in the 4K frame. Saved PNG dimensions are 3840 × 2160. Checked run history and controls at 320, 390, 568 and 844 CSS pixels wide. Both Interaction cameras fit in landscape. | run-review, interaction-poses |
| Lamp synchronization | **Passed.** Entering full screen during a flash could clear a frame. Resizing now occurs on a render frame. Checked bright, dim and bright again on the vehicle and steering wheel, including brake hold and steady motion preference. | orbit-stop |

### Second pass

An independent review identified five cases to repeat. The tests now cover overlapping lapses with different deadlines, a takeover exactly at braking, a fractional stop time, returning from camera edits and Environment, and replacing the scheduled stop with the actual intervention chapters. Additional checks caught a change in palm occlusion, a narrow-screen camera crop and a transient blank frame. Both exports also have a regression fixture for a control change at 0.1 + 0.2 seconds. It must appear exactly once at 0.3 seconds even if that is the endpoint. The affected tests were repeated after each correction.

### Reproduction

After installing dependencies and the project's browser, run `npm run build` and `npm run build:pages`. From the project root run `node tools/check-benchmark.mjs --model` and `node tools/check-benchmark.mjs --browser`. The runner continues after failures and exits unsuccessfully if any check fails. For a focused repeat, use the test names above, for example `node tools/check-benchmark.mjs orbit-run orbit-stop run-review`. Run `node tools/check-benchmark.mjs --summary` to check the latest local result for every test. Logs in `tools/.checks/benchmark` are local and span reruns. Rerun both suites after a change to establish a fresh baseline.

### Limits

The rig, warning policy, vehicle, command signals and stopping distances are simulated. The sightline study samples geometry and cannot establish perception. The vibration cue is visual. Button times include browser and device latency. Browser viewport checks do not replace physical phone tests. Validation with a measured cabin, instrumented controls and participants remains separate. These checks do not establish compliance or real-world performance.

## Earlier local preview review

The branch `preview/v5-camera-placement` is a separate worktree based on v4 at `3c1b252`. The preview uses bundled assets and runs on this Mac. No production publish or GitHub push is part of this review.

Run `npm run build`, then `PORT=5195 node tools/serve.mjs`. Open [DriverScope](http://127.0.0.1:5195/) and choose **Labs**. The existing Experimental button still opens the six v4 studies. Building with `npm run build:pages` writes the local static bundle for packaging tests only.

## Expand the driver views

[Open Upper + lower](http://127.0.0.1:5195/?lab=environment&drive=continuous&minutes=10&event=Rain&after=300&elapsed=298&view=split&expand=0) · [Fill the preview panel](http://127.0.0.1:5195/?lab=environment&drive=continuous&minutes=10&event=Rain&after=300&elapsed=298&view=split&expand=1)

Select **Upper + lower** and click **Expand** at the bottom right. A single forward road spans the screen above the driver. Press Play at 04:58 to see rain start at 05:00 and the modeled driver ease off the accelerator. The road, simulated speed and both views share the same playback clock. Drag or zoom either side to inspect the driver while the road stays facing forward.

On a portrait screen, **Stack** gives each camera the full width and keeps the road at the top. Select **Side by side** to restore the horizontal layout. The tracking toggle, reset and playback controls remain available.

Use **Collapse** or **Esc** to return to the lab with both angles and playback intact. **Full body** also supports expansion. Browsers require a user gesture for native full screen. A direct expanded link fills the tab, as does the fallback when the browser denies the request.

## Inspect the whole driver

[Full body](http://127.0.0.1:5195/?lab=environment&drive=continuous&minutes=10&event=Rain&after=300&elapsed=298&view=full) · [Upper + lower](http://127.0.0.1:5195/?lab=environment&drive=continuous&minutes=10&event=Rain&after=300&elapsed=298&view=split) · [Camera view](http://127.0.0.1:5195/?lab=environment&view=camera)

In **Labs → Environment & scenario**, use the driver view menu above the road. Both playback modes open in **Full body** by default. **Upper + lower** shows the face, arms and steering wheel alongside the legs, feet and pedals. The panes share one simulated driver, time, lighting and weather. Switching the view keeps the clock running. The split view hides the transparent shell for a closer look.

Drag or use arrow keys to rotate each pane independently. Zoom with the wheel or pinch. Double-click or press Home to restore a pane. The reset button restores all visible angles and zoom. **Tracking** toggles the simulated landmarks and direction lines. Display preferences stay in the tab until reload.

**Camera view** shows the installed lens model. A1 is the first lens in setup A. B1 is the first lens in setup B, which also includes B2 in the footwell. The two upper cameras start in exactly the same place. Single viewing groups identical lenses under one label. Different poses or fields of view produce distinct choices. The side-by-side comparison retains explicit lens IDs. Observer rotation, zoom and tracking leave the selected lens, sightlines and CSV camera fields unchanged. See **Cabin & camera → Camera geometry & sightlines** for the selected lens.

## Compare a rainy drive with dry conditions

[Open at 04:58](http://127.0.0.1:5195/?lab=environment&drive=continuous&minutes=10&event=Rain&after=300&elapsed=298) · [Inspect the speed curves](http://127.0.0.1:5195/?lab=environment&drive=continuous&minutes=10&event=Rain&after=300&elapsed=298&compare=data)

1. In **Labs → Environment & scenario**, choose **Continuous drive**. It starts with one ten-minute simulation. Keep **Rain**, **300 s** and **Modeled**, then choose **Preview rain** and press Play. The shortcut leaves two seconds before the change. Duration accepts whole minutes from 1 to 30. A scheduled change needs 45 seconds. Changing duration resets elapsed time and supplies a valid onset.
2. The speed strip compares the running simulation with a dry version of the same drive at the same elapsed time. The dry drive shares the lighting, vehicle, command mode, cruise fluctuations and planned glances. The model varies throttle, steering corrections and glance durations. It keeps brake input at zero. Selecting **Weather only** keeps the driving pattern fixed and shows zero speed difference from dry throughout. The short **38 s replay** also holds behaviour fixed when weather changes.
3. **Compare data** pauses playback and opens the speed curves around the rain. Drag or use arrow keys to inspect pairs at 0.2 s intervals. **Full drive** includes the entire timeline. Shading indicates positive simulated rain. The table covers the complete drive in both zoom levels. Changes use unrounded test minus baseline values. The test and matched dry setup share elapsed time and can cover different distances.
4. Choose **Speed CSV** for both curves, their difference, and both rain settings. **Table CSV** exports aggregate measures. To reuse an individual simulation in a comparison, use **Scenario files → Export analysis CSV**. Only complete continuous drives of the same duration are compared. A saved baseline is kept separately for each duration. With an imported test, **Editor dry drive** follows the editor's settings, which may differ from the imported file.
5. **360° view** transfers the active run and elapsed time. **Labs** brings it back. The 360° response toggle compares two responses to the same weather. The lab speed strip always compares against dry conditions. Returning to **38 s replay** retains the original replay timeline and its independent baseline.

The modeled response is an authored hypothesis. The continuous editor has no observed weather, measured commands, or participant data. The JSON format `driverscope.continuous.v1` stores simulation source, seconds, elapsed time, mode and a complete configuration with duration, target, onset, seed, response and appearance. It excludes camera placement. The continuous analysis CSV (`drive-v1`) stores invariant setup, lens transform and authority metadata in row zero and one sample per half-open 200 ms interval. Each file has a 2 MiB limit. Parsing checks consistency and cannot authenticate a source. The paired speed and table exports are for analysis only.

## One scenario at a time

[Open the single scenario](http://127.0.0.1:5195/?lab=environment) · [Open the data comparison](http://127.0.0.1:5195/?lab=environment&compare=data)

**Labs → Environment & scenario** opens one driver in full view. A new scenario holds clear daylight for the entire 38-second drive. Changing an appearance setting pauses at the current frame and creates a replay event. Choose settings at frame zero for a constant run. To introduce rain halfway through, seek to 19 seconds and select Rain. Expand **Weather & lighting** or **Cabin & camera** only when you need the detailed adjustments. **360° view** carries the current frame, playback state and appearance to the orbit viewer.

**Scenario files** contains New scenario, Open replay JSON, Save replay JSON and Export analysis CSV. Save your edits before starting a new scenario, opening another file or reloading. Replay JSON preserves the environment timeline and source details. The analysis CSV includes the entire script, even if you played only part of it. The selected mode and camera apply to every row of that export.

## Comparing fixed 38-second replays

Select **Compare data**. The editor pauses and the table compares all 1,140 frames. The default baseline is a clear day with manual control. The test is your current scenario. You can compare sequential runs in two ways.

- **Within a session**, choose **Use current as baseline**. Start the next scenario under **Scenario files**. Compare data keeps the first summary fixed while you change the test. The saved baseline is a summary held in this tab until reload.
- **Across sessions**, export the analysis CSV for each run. In the Baseline and Test lists, choose **Open CSV file…**. The files stay local. Invalid files leave the current comparison intact. **Table CSV** exports the comparison at full precision.

The table subtracts baseline from test. It summarizes road-ahead gaze, eyes closed excluding blinks, mean speed, total absolute steering travel, time with a positive brake input and peak brake percentage. It reports exposure to rain separately. Durations count half-open frame intervals at 30 Hz. The 38-second script keeps behaviour fixed when appearance changes, so changing clear weather to rain alone produces no driving differences. These synthetic summaries cannot establish a human response or a safety outcome.

The analysis reader accepts DriverScope simulation CSVs of up to 2 MiB, with the original header, script version, consistent camera, authority, units and frames 0–1139. It checks format and values. It cannot authenticate a file. The 38-second comparison accepts no live sensors, real participant data or continuous-drive files. Unknown source fields, arrival times and cabin illuminance remain **not recorded**. Replay JSON retains free-text provenance separately.

## Optional visual inspection

[Open the paired lighting example](http://127.0.0.1:5195/?lab=environment&compare=views&example=transition&frame=119) · [Choose B for visual differences](http://127.0.0.1:5195/?lab=environment&baseline=B&example=transition&frame=180)

The previous paired camera tool is under **Scenario settings & replay method → Side-by-side preview**. A and B name the two replays. A1, B1 and B2 identify camera setups. Both cameras share the script clock. Only the optional lighting example schedules a switch at F120. **Single view** returns to the selected scenario.

- **Explore** gives the two scenarios equal status. Expand the settings row below the cameras to see both values without signed differences.
- **With baseline** adds a baseline selector and a signed column. Pick A to show B − A, or B to show A − B. Neither choice freezes a frame or changes a scene. The most recent choice returns when you re-enable this mode.
- **Editing A** or **Editing B** identifies the scenario that receives detailed adjustments, file imports and exports, and the 360° handoff. You can edit either scenario even while it is the baseline. Changing a condition pauses playback at that frame. Switching the editor or baseline keeps playback running.
- **Try a weather comparison.** Use Day and A1 on both sides. Choose Clear on A and Rain on B. The Rain setting changes from 0% to 80%, so the difference is +80 percentage points with A as the baseline and −80 with B. Changes in these settings describe the rendering. They cannot establish an actual effect on driving, visibility or detection.

## Source weather and replay edits

[Open the missing-weather example at F119](http://127.0.0.1:5195/?lab=environment&example=missing&frame=119) · [Synthetic JSON](examples/synthetic-missing-weather.json) · [Ten-minute continuous drive](http://127.0.0.1:5195/?weather=Day&minutes=10&event=Rain&after=300&elapsed=298)

In **Labs → Environment & scenario**, open **Source details → Try missing weather**. The example temporarily replaces the selected scenario. Choose **Restore my scenarios** to restore both replays, the frame, camera selections and comparison settings. Export any example edits you want to keep before returning, resetting, importing another file or leaving the page.

| Select | Original weather | Selected replay | Camera arrival |
| --- | --- | --- | --- |
| F119 at 3.966667 s | not recorded | Night override from F0 | 4.100 s |
| F120 at 4.000000 s | Day, 0% rain | Day, 0% rain | 4.020 s |
| At F120 choose Dusk and 72% rain | Day, 0% rain | Dusk override, 72% rain | 4.020 s |
| Return to F119 | not recorded | Night override from F0 | 4.100 s |

**Source details** shows supplied values and the editable replay for the current capture frame. Blue shading marks differences. Use **First change** to step across a transition. **360° view** transfers this replay to the main viewer and retains access to original weather in the menu. Camera arrivals never determine the weather.

## Continuous drive

[Play the approach to rain](http://127.0.0.1:5195/?weather=Day&minutes=10&event=Rain&after=300&elapsed=298) or [start a 3-minute surprise run](http://127.0.0.1:5195/?weather=Day&event=Surprise&minutes=3&seed=8). Press Play. In the weather menu, open **Continuous drive**, select any whole number of minutes from 1 through 30 and start a drive. The camera, vehicle, driver, weather, pedal chart and exported screenshot use a single elapsed time. Previous and Next jump to glances. Press **38 s demo** to restore the demonstration chapters. The Environment lab can inspect this drive. The other labs retain their original scenarios.

- **Steady** keeps the current weather. The modeled driver starts at a speed adjusted for the initial conditions.
- **Scheduled weather** starts clear. Select Cloudy, Rain, Snow, Fog or Windy. Set the start in elapsed seconds, leaving at least 45 seconds for the event. A blue band marks the interval under the scrubber. **See onset** starts playback two seconds before the change.
- **Surprise** chooses intermittent events. Their bands appear as the events unfold. **Next change** advances through the run. **Replay** reuses the sequence. A new surprise drive draws another sequence.
- **Modeled response** is the default. For a matched comparison, select **Weather only**. The viewer pauses at the same instant, swaps complete simulated trajectories and shows both speeds. The same head-turn opportunities, lighting and weather are used across modes. Speed changes affect distance, so the two versions can be at different positions on the road. The comparison does not estimate a causal effect from participant data.

### Interpreting the response

The cruise profile uses small variations about 48.5 km/h and integrates speed to obtain distance. After a modeled 1.1 s delay, the driver eases off the accelerator over a 10.4 s transition. The same timing governs recovery. The intended speed difference in km/h uses the largest of 0.125 × rain, 0.16 × snow, 0.17 × (fog − 10), 0.07 × (wind − 20) and zero, capped at 13.2. Inputs are the authored slider percentages for the selected event. A weather category starts a timed change. Instantaneous pixel brightness never determines speed. The cloudy preset has no speed effect.

For the scheduled rain example, peak reduction is 10 km/h relative to Weather only. At 05:12, modeled speed is 40.5 km/h and the comparison speed is 50.5 km/h. The model uses a simplified resistance curve to derive accelerator travel from speed and acceleration. The right foot stays on the accelerator as it eases off. No brake input is needed in these authored cruise examples. Deliberate braking remains in the 38-second demonstration.

Mirror and instrument glances, wheel corrections and blinks use separate reproducible timing sequences. The response gently reduces steering excursions and shortens glances away from the road. This is an illustrative hypothesis. Timing, speed, steering, glance duration and pedal coefficients have no participant calibration. The simulation has no measured tire grip, lane dynamics or live traffic. It cannot establish a safe speed or predict a person's reaction. For validation, collect matched simulator runs with synchronized event onset, speed, pedal position, steering angle and eye tracking. Compare reaction delay, maximum speed change and recovery on held-out drives against the fixed-driving baseline.

## Weather in the 360° viewer

[Open two seconds before the rain](http://127.0.0.1:5195/?weather=Day&event=Rain&after=300&elapsed=298) and press Play. Drag the driver to orbit or select **360°** for automatic rotation. [Try snow in daylight](http://127.0.0.1:5195/?weather=Day&condition=Snow&time=5.45), [wind at dusk](http://127.0.0.1:5195/?weather=Dusk&condition=Windy&time=5.45) or [a repeatable surprise sequence](http://127.0.0.1:5195/?weather=Day&event=Surprise&seed=1). These are local links for this Mac.

- **Fixed conditions** — Open the weather icon next to 360°. Choose lighting and weather independently. Clear, Cloudy, Windy, Rain, Snow and Fog set five sliders together. Adjust them to mix conditions. The original view opens in Studio. Weather changes leave the scripted controls, driver pose and monitoring geometry alone. The visor is a separate physical occluder.
- **Follow scenario** uses the selected 38-second lab timeline. The 360° button transfers the lab frame and playback state. **Apply to scenario** writes a fixed look at the current driver frame in memory. Save the replay JSON in the lab to keep it. Main-view hand overrides are local to that viewer.
- **Continuous drive** uses the same 360° view. Weather and driver motion progress across the full selected duration. Only the optional Repeat button restarts a completed drive.
- **How to interpret it** — A scheduled event lasts 45 seconds, including four-second fades. Surprise events use a seeded sequence with variable onset and duration. Cloud travel and precipitation offsets integrate wind over elapsed time. The same simulated distance drives the road and wheels. Choosing a different time of day within a run changes the lighting alone.
- **Replaying an example** — The URL accepts `weather=Day` (or Dawn, Dusk, Night, Trace), optional fixed `condition=Snow`, `event=Steady`, `event=Rain&after=300&elapsed=298` or `event=Surprise&seed=1`. Event start and elapsed position use whole seconds. Set `minutes=10` for duration and `response=fixed` for Weather only. The 38-second lab JSON format remains separate. **End run & hold weather** returns to the demo with the current appearance. Applying that look to the trace saves only the single state. A newly generated surprise sequence lasts in memory until replaced or reloaded.

## Camera coverage and placement

[Inspect the right palm at 20.8 s](http://127.0.0.1:5195/?lab=cameras&time=20.8&point=rightHand). Select a row to inspect that point in both setups. Click the colored strip to seek or use the first failure and longest interval buttons. Select a different lens to change the preview. The heatmap always shows the union for each setup.

Use **Edit in 3D** to return to Coverage. Drag the mount or use the existing position, aim and field of view controls. **Apply to lab** returns with the edited lens. Selecting Dual while editing imports the complete pair. Open the FOV disclosure to choose required landmarks. Save pair stores both configurations locally in the current browser. Reset restores the bundled example. Restore recalls the last save.

The same scripted pose feeds all lenses at each of 380 sample times. Each point counts once per 100 ms interval, from [0, 0.1) through [37.9, 38). Any clear sightline wins. If none is clear, unresolved invalid or unknown views prevent a definitive blind result. Otherwise an in-frame obstruction takes precedence over out-of-frame views. The earliest longest continuous blind interval wins ties. Gain compares each union to its own first lens. B minus A compares unions. Neither difference is reported across missing or invalid union observations. Simultaneous coverage requires all marked points to be confirmed visible in that bin.

The CSV contains metadata, full camera transforms, required flags, per-camera and union summaries, and sample rows. These are geometric estimates for six individual points. They cannot measure area coverage, actual detection, regulatory compliance or safety. The model uses a stylized sedan, approximate body occluders and selected opaque equipment. Translucent exterior styling does not occlude. The placement warning estimates a mount center inside equipment at the initial pose. It does not test a full housing, moving clearances or every solid. Events shorter than one sample may be missed. When 3D fails, the 2D overview supports the script and a retry without calculating camera coverage.

## Driver–system interaction

[Open the main 360° view in Combined Support](http://127.0.0.1:5196/?view=orbit&mode=Combined%20Support&time=3.7) or [try it in rain](http://127.0.0.1:5196/?view=orbit&mode=Combined%20Support&event=Rain&after=120&elapsed=150). Press Play. Drag to orbit or turn on 360°, then open the current driving mode beside Weather. The four choices preserve the view, camera rotation, drive time and playback state. Expand driver hides the signals panel. The main view and the Interaction lab share the selected mode and keep independent clocks.

In the main 38-second view, Manual retains the original Eyes closed exercise. Support modes substitute a mirror recheck. Continuous drives keep their own gaze, speed and weather timelines. When the system steers, the manual grip controls are suspended until the driver steers again. When the system operates the vehicle's accelerator and brake, the signal panel displays the system command and the foot rests clear of both pedals. The contact totals are for a fixed scripted mode and do not track a live history of switches.

`node tools/check-orbit-motion.mjs` checks scripted and continuous drive poses. `PREVIEW_URL=http://127.0.0.1:5196/ node tools/check-orbit-support.mjs` checks rendered pose changes, camera rotation during playback, switching between labs and the main view, and touch controls.

[Open Combined Support before the first mirror check](http://127.0.0.1:5196/?lab=interaction&mode=Combined%20Support&time=3.7). Press Play and try changing modes as the driver looks around. [Compare the four poses during braking](http://127.0.0.1:5196/?lab=interaction&time=33.2) with the clock paused.

| Mode | Hands | Right foot |
|---|---|---|
| Manual | Steer, with one scripted right-hand release | Operates the pedals |
| Steering Support | Steady contact as the wheel turns beneath the hands | Operates the pedals |
| Pedal Support | Steer, with one scripted right-hand release | Rests on the floor |
| Combined Support | Steady contact as the wheel turns beneath the hands | Rests on the floor |

[Check the grip at 21.75 s](http://127.0.0.1:5196/?view=orbit&mode=Steering%20Support&time=21.75&signals=off). Compare Manual with Steering Support. The right hand releases only when the driver steers. In landscape phone full screen tap **Split** and change to Combined Support to see the foot move to rest with the grip maintained. Each camera has independent rotation, zoom and reset. The browser test is `tools/check-phone-split.mjs`.

[Watch the spokes in Combined Support](http://127.0.0.1:5196/?view=hands&mode=Combined%20Support&time=1.62&signals=off&tracking=off). Compare the right turn at 1.62 s with the left turn at 6.37 s. The hands stay fixed relative to the cabin during supported steering. In Manual and Pedal Support they move with the wheel. The checks in `tools/check-hands.mjs` compare the wrist, palm, contact and finger positions in each coordinate system for the short script and a 10-minute rain drive. This is a geometric illustration of sliding contact. The simulation does not measure grip force or steering torque.

Selecting a mode before Play or seeking shows its settled pose immediately. During playback the command source switches immediately and each affected limb eases into position over 0.8 seconds of script time. The wheel follows the applied steering command. In this illustrative arrangement the system can accelerate and brake while the physical pedals remain at rest. All modes preserve the same vehicle response, breathing, blinking, instrument checks and mirror scans. In the Interaction lab all four modes include the rearview check at 26.84 s. These poses illustrate supervision and do not measure attention or effort.

The chart and 10 Hz CSV describe the selected mode over the full 38 seconds. They do not log live switches. Each axis has one active source. Inactive contributions are zero in CSV and shown as a dash in the interface. Acceleration comes from the signed forward difference of scripted speed over 1 ms.

Run `node tools/check-interaction-motion.mjs` for the four pose sequences and interrupted transitions, `node tools/check-rest-foot.mjs` and `node tools/check-hands.mjs` for mesh clearances, and `node tools/check-interaction-poses.mjs` for the two rendered camera feeds, live switches and mobile touch layouts.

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

## Environment & scenario

[Open the paired replay just before the change](http://127.0.0.1:5195/?lab=environment&compare=views&example=transition&frame=119) or use **Side-by-side preview** under the replay method notes. This fifth lab uses the same driver, 38-second script, lighting rig, camera projections and landmark checks as the rest of v5. All work since `f47bb81` is local to the preview branch.

1. **Match the views.** Start with A1 in both panels. **Conditions → Edit separately** is the default. Optionally choose **Match A** or **Match B** to temporarily copy the edited side onto the other view. **Auto** keeps the same weather, swaps Night for Day and pairs other periods with Night. Choosing a period keeps the editor’s weather. A weather preset keeps its lighting. A linked preview holds the independent replay in memory. Choose **Edit separately** to restore it. The forward panorama above each driver is separate from the monitoring lens. The shaded side margins are outside its 16∶9 image. Select B2 for the default footwell view.
2. **Change the environment.** Select a preset or adjust the sun, weather, glare and lamps. Each change pauses playback and inserts or replaces a complete replay state at that frame. Seeking back retrieves the state then in force. Time-of-day buttons change the sun, glare and lamps. Weather buttons change cloud, rain, snow, fog and wind. Both retain the cabin. Bearing is relative to the driver. The altitude scale is compressed in the panorama. Fog changes distant contrast. Snow, wind and wet-looking roads are illustrative. The road scrolls using midpoint integration of scripted speed. This 38-second replay holds driving behaviour fixed. For a modeled response, choose Continuous drive in this lab or the main 360° viewer.
3. **Inspect the cabin.** Change interior fill, dashboard light or shirt color. Relative brightness controls do not produce calibrated illuminance. Lowering the visor adds a physical occluder to that scenario. A linked preview shares the obstruction. The geometry panel shows each point and each camera mount and aim. The visor check uses a box around the rounded mesh on otherwise clear segments, from the camera near plane to the sample. Its corners are approximate. The camera center inside the visor yields an invalid view. Counts refer to individual geometric sightlines. They cannot measure detection, visible area, infrared response or driver performance.
4. **Check the shared script.** The two panels use one sample of the script and one authority allocation per frame. Changing the mode explicitly shares the selection with Interaction. Human and machine labels indicate scripted commands. Actual participant data, controller telemetry and detection rates are unavailable. Lens IDs follow Camera coverage. Viewer lenses are available when the main 3D coverage view is active. The main viewer can follow the selected replay, including clothing and visor settings. Other labs retain their baseline.
5. **Replay or exchange.** Export each scenario separately before resetting or reloading. Both files keep their original sources and replay edits. Reset restores both synthetic examples, the first frame, A1 lenses, independent conditions and Explore mode. The selected Interaction mode and saved camera configurations remain available. Import replaces the selected scenario and seeks to frame zero. The transition buttons follow the active editor. For a late first observation, they bracket that observation. Otherwise they bracket the first period change or the next event. Record the camera choices, comparison mode, link and command mode separately when reproducing a comparison.

### Environment trace v2

`driverscope.environment.v2` keeps the v1 frame clock, units, metadata, arrivals and complete replay settings described below. UTF-8 JSON may be up to 2 MiB for both streams. The viewer reads both versions. Unedited v1 input continues to export as v1. The first replay edit copies the original settings into v2 **before** changing any replay values. The JSON export uses fixed field order and preserves valid input timestamp precision, including rounded microseconds.

| Field | Meaning and constraints |
| --- | --- |
| `source`, `provenance` | Supplied origin and context for the original observations. Editing replay appearance never rewrites these fields or labels edited settings as source observations. |
| `sourceWeather` | Required read-only list of zero to 1,140 snapshots with `frame`, `time` and `settings` in strictly increasing capture order. It can start after F0. An empty array means no weather observations. A null `settings` value starts an explicit gap. A nonempty partial snapshot replaces the preceding snapshot. Omitted fields remain unknown. | Cabin-only values are retained without implying that any outdoor weather was observed.
| `beforeFirstObservation` | Literal `not recorded`. The last supplied snapshot holds until the next snapshot or gap. There is no backward fill or inference from rendered pixels. |
| `eventsRole` | Literal `replay appearance`. |
| `events` | Full rendering states, including a required initial appearance at F0. An override has `edited: true` and lasts until the next replay event. It can span a source change. An unedited event must match a complete observation at that exact frame and time, and cannot run past a subsequent source change. |
| `arrivals` and `cabinLux` | Camera receipts remain indexed by capture frame. Lux remains an exact-frame reading on the replay row, independent of all appearance controls. Missing values remain unavailable. |

For a recording without a weather sidecar, supply `sourceWeather: []` and a complete F0 replay override. The [missing-weather example](examples/synthetic-missing-weather.json) becomes that case by removing the source observation and the second replay event. No binary log support is implied. Importing a v1 file with prior edits preserves its replay, marks each previously overwritten source event as unknown until the next intact observation and exports v2. Lost originals cannot be reconstructed. The viewer protects source values within an editing session. It cannot authenticate an external file or recover information the file never contained.

### Environment trace v1

[Open the synthetic JSON example](examples/synthetic-environment.json). The same file is available under **Scenario settings & replay method**. Use UTF-8 JSON up to 1 MiB. Unknown fields, malformed settings, invalid units and mismatched times are rejected before replacing the active trace. Export uses a fixed field order with no current wall clock. Native CARLA logs require a separate conversion step.

| Field | Meaning and constraints |
| --- | --- |
| `schema`, `fps`, `frameCount` | `driverscope.environment.v1`, 30, 1140. Frame indices 0–1139 represent half-open intervals in [0,38) seconds. The nominal sample rate does not guarantee a device can draw every frame in real time. |
| `timeUnit`, `angleUnit`, `levelUnit`, `cabinLuxUnit` | `s`, `deg`, `%`, `lx`. |
| `source`, `provenance` | Required nonempty single lines of at most 96 and 240 characters. These describe the supplied trace. New edits export v2. Use only authorized, de-identified material. |
| `events` | One to 1140 complete states ordered by unique increasing integer frame, starting at 0. Each has `frame`, `time`, `settings`, `cabinLux` and optional Boolean `edited` defaulting to false. Capture time must equal frame divided by 30 within 0.5 µs. Settings hold until the next event. |
| `settings` | Required `period` is Day, Dawn, Dusk or Night. `azimuth` is 0–360° clockwise from vehicle forward and `altitude` is −90° to 90°. `cloud`, `glare`, `rain`, `fog`, `snow`, `wind`, `interior` and `dash` are finite 0–100 controls. `lamps` and `visor` are Boolean. `shirt` is Rust, Slate or Ivory. |
| `cabinLux` | Null when absent, otherwise an explicitly supplied 0–1,000,000 lx on this exact frame. Never held across frames or fed back into lighting. Include a full state at every supplied measurement. |
| `arrivals` | Optional array in unique increasing capture-frame order. Each entry contains `frame`, `time` and `arrival` in the same seconds clock, from capture time to 86,400 s. An absent record has no implied delivery time. Delivery order can differ from capture order. |

### No-hardware timing check for the optional v1 lighting example

| Capture | Simulated camera arrival | Active event | Appearance |
| --- | --- | --- | --- |
| F119 at 3.966667 s | 4.100 s | F0 at 0 s | Day |
| F120 at 4.000000 s | 4.020 s | F120 at 4 s | Night |

Delivery order is F120 then F119. Selecting F119 after F120 restores Day. Both comparison images sample the same frame on each draw. The driver continues the script between adjacent frames. Invariance is tested by changing only the light **at a fixed frame**. The default upper-body view at F119 has four clear samples in either light. Lowering the visor blocks the two eyes, leaving two clear palms and two out-of-frame insteps.

### Proposed read-only CARLA adapter

Check the producer version and actual recorded fields before assigning weather. The 0.9.16 packet list and writer do not show an explicit weather packet. Later UE5 format documentation lists weather as packet 24. For older logs without independent observations, leave source weather unknown. [0.9.16 recorder header](https://github.com/carla-simulator/carla/blob/0.9.16/Unreal/CarlaUE4/Plugins/Carla/Source/Carla/Recorder/CarlaRecorder.h#L45-L71), [0.9.16 writer](https://github.com/carla-simulator/carla/blob/0.9.16/Unreal/CarlaUE4/Plugins/Carla/Source/Carla/Recorder/CarlaRecorder.cpp#L480-L522), [UE5 packet list](https://carla-ue5.readthedocs.io/en/latest/ref_recorder_binary_file_format/#packet-24-weather).

No CARLA installation surfaced in the local application and workspace checks. The default Python environment had no importable `carla` module or distribution. No local CARLA session logs, control inputs or version manifest were available for this check. No connection, sensor, controller or hardware change was attempted. The following is a design for the requested **0.9.16 documentation baseline**.

- Start from an authorized recorded run. Capture run ID, client and server versions, map, vehicle identity, time-step configuration, camera intrinsics and extrinsics, coordinate conventions and clock units. Record initial weather and each subsequent observed change with simulation frame and elapsed seconds. Retain raw fields, relevant vehicle and world lighting and the originating source. If the weather read straddles two frames, flag the change boundary as uncertain. Never infer a transition from the most recently received image. [CARLA client](https://carla.readthedocs.io/en/0.9.16/python_api/#carlaclient), [world](https://carla.readthedocs.io/en/0.9.16/python_api/#carlaworld) and [vehicle](https://carla.readthedocs.io/en/0.9.16/python_api/#carlavehicle).
- Join sensor samples by episode, capture frame and simulation timestamp. Retain receipt time in a separately identified clock. Buffer out-of-order camera samples and flag missing or ambiguous associations. GPU output can arrive late. Preserve native times and observed gaps in the source archive. Export a 38 s, 30 Hz review window only with a documented mapping to native frames. Never copy a world-space sun azimuth directly into the driver-relative bearing. [Sensor data](https://carla.readthedocs.io/en/0.9.16/core_sensors/) and [synchrony](https://carla.readthedocs.io/en/0.9.16/adv_synchrony_timestep/).
- Keep measured cabin lux, human motion, gaze, observed vehicle commands and controller inputs in separate timestamped channels. Preserve unavailable states and record any chosen rendering defaults as assumptions. A controller consuming RGB pixels could respond to a lighting change. One using map or simulator state might receive unchanged inputs. Verify the actual data path before interpreting a difference. The documented 0.9.16 weather settings act on the RGB rendering without directly changing actor physics or other sensors. Snow here is an illustration. [CARLA weather parameters](https://carla.readthedocs.io/en/0.9.16/python_api/#carlaweatherparameters).
- Validate first against an offline run with independently marked weather and lighting changes. Compare exact event frames before and after delivery reordering, dropped samples, frame-rate conversion and reverse seek. Check controller input provenance and measured cabin lighting separately. Neither the synthetic trace nor footage from an unmatched cabin establishes physical or behavioural accuracy.

## Proposed physical validation

1. Use a parked mock-up and survey two camera locations, their orientations, intrinsics, lens distortion, seat geometry, driver pose and marker offsets in one coordinate system. Document the mismatch between the mock-up and the stylized model before comparison.
2. Reproduce fixed poses and a timed transition with visible target markers. Synchronize frames, reserve unseen trials and have independent reviewers label each point without seeing the predictions. Keep uncertain frames separate.
3. Compare point-by-point visibility and blind intervals with timing tolerances stated up front. Prioritize false-visible cases, report disagreements and repeat with plausible mount and pose perturbations. Unmatched footage cannot validate the geometry.

## Local test evidence

### Expanded views

The [3840 × 2160 layout](tools/.checks/environment-expand/3840x2160.png) passed the road width and height checks with presentation zoom active. A separate [2× pixel density playback check](tools/.checks/environment-expand/rain-high-dpi.png) at 1920 × 1080 produced a 3840 × 490 road and two 1918 × 1400 driver canvases. From 04:58.0 to 05:05.1, the simulation moved from clear to rain and accelerator input fell from 31% to 19%. This tests the modeled response in Chromium, without measuring a human driver or physical display.

The expanded road uses the display pixel ratio up to 3,840 pixels wide. The [clear frame at 04:58](tools/.checks/environment-expand/desktop-clear.png) shows 49.9 km/h. The [rain frame at 05:12](tools/.checks/environment-expand/desktop-rain.png) shows 40.5 km/h. The check compares sky pixels separately from the moving lane markings, verifies that each timestamp reproduces the same sampled road pixels after seeking, and confirms that rotating either driver view leaves the paused road unchanged. The road remains visible above the panes in both side-by-side and stacked layouts. See `tools/.checks/expanded-road/` for regression logs.

`tools/check-environment-expand.mjs` checks rotation during playback, independent changes in each pane, restoring both angles, both playback clocks, native full screen and a simulated refusal, keyboard exit, slider input and the tracking overlay. Captures include [desktop](tools/.checks/environment-expand/desktop-rain.png), [landscape](tools/.checks/environment-expand/844x390.png), [portrait](tools/.checks/environment-expand/390x844.png) and [stacked](tools/.checks/environment-expand/stacked-390.png). Logs are in `tools/.checks/expand-review/`. The browser checks use Chromium with emulated screen sizes. They do not test physical phones.

### Full body and synchronized details

Both local builds and 22 targeted checks passed for this change. The replay test found a mean RGBA change of 39.54 after orbiting and zero after recentering. At F281 both split views changed from F225 and reproduced the paused pose after a backward seek. The 0.1 s samples at the rain transitions had peak mean RGBA changes of 2.20 for the road and 0.60 for the full-body driver. The existing dual-camera and legend checks also passed, including the main viewer’s 4K export.

`tools/check-environment-views.mjs` enters from the main Labs button, checks the driver views during the scripted replay, then opens the continuous rain example on desktop, tablet and phone layouts. It checks rotation, recentering, tracking visibility, independent pane controls, shared playback, synchronized reverse seek, the original camera choices and direct entry. See [full body](tools/.checks/environment-views/desktop-full.png), [split](tools/.checks/environment-views/desktop-split.png), [tablet](tools/.checks/environment-views/tablet-split.png) and [phone](tools/.checks/environment-views/phone-direct.png). These checks use Chromium with emulated viewport sizes. Test logs for this change are under `tools/.checks/body-review/`.

### Matched continuous drives

The synthetic 600 s check uses 3,000 samples at 5 Hz. Rain is scheduled from 05:00 to 05:45. Intensity starts at zero and rises over four seconds. The 224 positive samples give 44.8 s of exposure. The first sampled 10 km/h deficit occurs at 05:11.6. By 05:56.6 both speeds match again. The mean speed difference is −0.75 km/h. The weather-only control gives zero change in speed, throttle, road gaze and steering travel.

| Elapsed | Dry (km/h) | Modeled rain (km/h) | Change (km/h) |
|---|---:|---:|---:|
| 04:58 | 49.90 | 49.90 | 0.00 |
| 05:06 | 50.32 | 45.86 | −4.46 |
| 05:12 | 50.53 | 40.53 | −10.00 |
| 05:57 | 47.10 | 47.10 | 0.00 |
| Whole-drive mean | 48.51 | 47.76 | −0.75 |

[Desktop](tools/.checks/continuous-lab/desktop.png) · [Chart](tools/.checks/continuous-lab/desktop-comparison.png) · [Tablet](tools/.checks/continuous-lab/tablet.png) · [Phone](tools/.checks/continuous-lab/phone.png) · [Phone chart](tools/.checks/continuous-lab/phone-comparison.png) · [Sample speeds](tools/.checks/matched-drive/rain-vs-dry.csv) · [Sample drive setup](tools/.checks/matched-drive/rain-at-five-minutes.json)

The browser test opens Labs through the main viewer, plays across onset, seeks both ways, changes durations, compares snow with weather only, restores the exported setup, checks speed CSV values and rejects a different-duration baseline or test. It checks returning from 360° both paused and playing, including an edit followed by closing and reopening the lab. Chromium used simulated desktop, tablet and phone sizes on this Mac. The numerical test exercises all seven weather programs and four command modes, with malformed CSV and setup rejections. Neither test establishes a real person's response or a recommended speed.

Both local builds and 46 check scripts passed. The transition check sampled 0.1 s on either side of 300, 302, 304, 343 and 345 s. The largest mean absolute RGBA changes were 2.11 levels for the road and 0.52 for the cabin on a 0–255 scale. At each repeated timestamp after a reverse seek the mean change was below 0.1 levels. These checks cover selected samples and do not measure display performance on other devices. Local logs and exit codes are in `tools/.checks/matched-drive/`.

### Single scenario and baseline data

The new entry tests cover opening the lab, creating a run at F0, playing and seeking, editing at F180, exporting all 1,140 frames, loading the replay, switching cameras and returning from 360°. The comparison tests save the current run as a baseline and load two CSVs separately through the file chooser. Reversing wet and dry tests gives +38.00 s and −38.00 s of rain exposure, with zero change in scripted mean speed. A synthetic file with a known 25 km/h mean changes the table and its export. Invalid import tests preserve the previous values.

- [Single driver](tools/.checks/single/desktop-default.png) · [Phone view](tools/.checks/single/phone.png) · [Files menu at 320 px](tools/.checks/alignment/single-files-320.png)
- [Baseline data](tools/.checks/baseline-data/desktop.png) · [Phone comparison](tools/.checks/baseline-data/phone.png) · [Rejected CSV](tools/.checks/baseline-data/phone-rejected.png)

The numeric tests exercise all four control modes, missing source weather, measured zero lux, a hand-calculated signal fixture and 53 rejected inputs. Camera calibration or physical behaviour was outside this software check.

Both local builds and 44 checks passed for this revision. Logs and exit codes are in `tools/.checks/scenario-final/`. The browser checks used Chromium on this Mac with simulated phone and tablet viewports. They cover the entry through Labs, camera handoff, keyboard dismissal, the real file chooser in the comparison, nonzero behaviour differences, rejected inputs and desktop and phone layouts.

### Paired scenarios

The deterministic fixture in `tools/check-scenario-study.mjs` checks all 1,140 capture frames with no baseline, A and B. It covers signs, circular bearings, temporary links, missing source values, reverse seek and reset. The browser fixture in `tools/check-scenario-pair.mjs` enters through Labs, checks per-side exports and visor occlusion, switches modes during playback and returns from B in 360°. See [Explore](tools/.checks/scenarios/desktop-explore.png), [B as baseline](tools/.checks/scenarios/baseline-link.png), [phone](tools/.checks/scenarios/phone-baseline.png) and [signed differences](tools/.checks/scenarios/phone-difference.png). These are scripted local tests using synthetic inputs.

Both builds and 40 checks passed in this revision. The paired replay test loaded an independent B file whose first lighting change was at F180, while A changed at F120. Forward and reverse seeks recovered both settings and both JSON exports retained their source events. The comparison checks used Chromium with simulated desktop and phone viewports. The local logs and exit codes are in `tools/.checks/pair-final/`. No physical sensor, participant or road test was run.

### Control alignment

[Open the viewer](http://127.0.0.1:5195/) or [check Environment dropdowns](http://127.0.0.1:5195/?lab=environment&frame=119). Native selection, keyboard input and the system arrow in forced-colors mode remain available. The new `tools/check-alignment.mjs` checks the icon artwork, logo, button centers, arrow placement and longest built-in option labels across 29 selects in the viewer and five labs. Chromium passed at 320, 360, 390, 501, 720, 844, 1024 and 1440 CSS pixels with a 2× device scale. See the [weather menu](tools/.checks/alignment/weather.png), [compact viewer](tools/.checks/alignment/viewer-844.png) and [phone controls](tools/.checks/alignment/environment-320.png). The latest alignment log is in `tools/.checks/body-review/`.

### Source weather revision

Both local builds and all 37 checks passed during the source weather revision. I reran the nine environment, weather and continuous-motion checks affected by the final label review on `2e567cd`. I also checked all 37 exit files and nonempty logs. Chromium ran on this Mac. Mobile checks used simulated browser sizes and touch. The example uses synthetic data only. No physical phone, real CARLA recording, measured cabin illumination or live driver response was validated.

On the earlier continuous-drive build `515c18d`, an uninterrupted one-minute playback at 2× completed at 01:00 with no rewinds and 0.70 simulated km. The 1,784 observed time changes included easing off, slowing, holding speed and recovery. Longer browser checks used targeted seeks and playback across boundaries. The in-app browser opened the 10-minute example at 04:58 with Modeled response enabled. For the current checks, run both build commands above and leave the local preview server running. In another terminal, run the following from the preview directory with Chromium available to Playwright.

```sh
export PREVIEW_URL=http://127.0.0.1:5195/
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
| Environment clock and trace | All 1,140 frames, late arrival and reverse seeks, stable JSON bytes, exact-frame zero and missing values, 47 invalid trace cases plus malformed or oversized payloads. A synthetic 12.5 lx reading at F180 was absent at F181. A rejected file preserved the previous trace. |
| Source and replay | The new source suite checked all 1,140 frames in reverse order, the first observation at F120, no observations, legacy overwritten rows, source gaps, partial settings, zero lux and rounded timestamp retention. Eighteen inconsistent inputs were rejected. A dense 1,080,683-byte v2 export reimported with identical bytes. |
| Missing weather in the viewer | Desktop direct entry at F119 showed Night over an unknown source. After editing F120 to Dusk and 72% rain, the original remained Day and 0% rain. JSON reimport, a rejected timestamp, a source-only transition during a constant replay, cabin-only data and the mobile menu path passed. The in-app preview showed F119 → F120 → F119 with receipt times of 4.100, 4.020 and 4.100 s. |
| Environment rendering | Matched F119 views differed by 5.97 mean absolute RGBA levels across day and night. Holding the reference at Night gave successive changes of 0.045, 0.063 and 0.067 on frames 118–121. Measurements used downsampled 128 × 72 buffers on this Mac. They are software checks only. Light and shirt state were restored after both successful and deliberately failed renders. Visor tests included finite segments, near clipping and invalid mounts. |
| Main 360° | Day and Night differed by 52.29 mean absolute RGBA levels on the 144 × 90 sample. Camera dragging and automatic orbit worked during playback. The 119 → 120 → 119 seeks, dual camera counts, matching lab feeds, transfer back to 3D and 3840 × 2160 night export passed. |
| Changing weather | The scheduled shower starts at 300 s, reaches its 80% slider value at 304 s and clears by 345 s. At 267 and 305 seconds the driver no longer repeats the earlier pose. Rewinding to 305 s reproduced the image and telemetry. Across 303.9 → 304 s the sampled image changed by 1.459 mean absolute RGBA levels. The clock passed through 304 s without restarting. |
| Replay and clocks | Five scheduled conditions, 257 surprise seeds, 18,001 weather and wind samples in both directions, and integration checks across fades passed. The 600 s run ended at 10:00. |
| Longitudinal motion | 77,910 samples including 60, 137, 600 and 1,800 s runs. Checked speed and distance derivatives, accelerator range, transfer state, response delay, forward and reverse replay and continuity at the old 38 s boundaries. Rain from 300 s gave 49.55, 45.86, 40.53, 41.11 and 47.75 km/h at 300, 306, 312, 350 and 360 s. |
| Driver pose | 54,001 samples at 30 Hz over 30 min. 201 glances, 387 blinks. Peak adjacent yaw and steering steps were 3.83° and 0.50°. Checked the former loop boundaries and repeatable reverse seeks. |
| Continuous viewer | Started 1, 5, 10, 17 and 30 minute drives through the menu. Checked values at selected times and played through each end. The 10-minute rain example covered 7.96 simulated km. Tested 320–1440 px layouts, 4K PNG at 29:46, simultaneous cameras, orbit during playback, assisted camera framing, response switching, matched time and restoration of the original demo. |
| Environment workflow | Entered from the root preview via Labs, played, paused and sought the script. Changed outdoor and cabin settings, verified unchanged commands and sightlines, compared the upper body with the footwell, switched labs and returned, edited the A1 field of view to 68° in 3D and verified both A1 and Viewer1 at F120. Reopened the direct link in the in-app browser and checked F119 → F120 → F119. |
| Regression and navigation | All six Experimental views, single and dual coverage, playback, camera edits, keyboard access, saved pairs, legend, posture, steering, contact, eye sightlines, motion frames, local static build and 3840 × 2160 snapshot export passed. The dialog fit widths from 320 to 3840 px. The new RGB preview canvases are 800 × 450, copied from the shared viewport at the available display scale. They do not promise 4K camera images. The existing main viewer retains 4K export. |

The final check logs and exit statuses are in `tools/.checks/source-final/`. The new local captures show [F119](tools/.checks/provenance/desktop.png), [F120 after editing](tools/.checks/provenance/edited.png), [the field comparison](tools/.checks/provenance/comparison.png), [phone](tools/.checks/provenance/phone.png) and [the phone comparison](tools/.checks/provenance/phone-comparison.png). Other screenshots include [desktop](tools/.checks/environment/desktop.png), [phone](tools/.checks/environment/phone.png), [landscape](tools/.checks/environment/landscape.png), [visor](tools/.checks/environment/weather.png), [sightlines](tools/.checks/environment/geometry.png) and [braking](tools/.checks/environment/braking.png). I also checked 320 × 690, 740 × 580 and 1920 × 1080. After the first review, the automatic reference is explicitly labeled, point counts sit outside the driver image and the short landscape layout fits both camera views.

Additional local captures show [weather controls](tools/.checks/changing-weather/desktop.png), [the same frame in rain and clear weather](tools/.checks/changing-weather/comparison.png), [snow](tools/.checks/changing-weather/Snow.png), [mobile](tools/.checks/changing-weather/run-390.png), [dual coverage](tools/.checks/orbit-environment/coverage-1440x900.png) and [4K night render](tools/.checks/orbit-environment/night-4k.png). These visual checks do not validate real camera response, measured light or changes in driving performance.

## Matched continuous drive changes since ebcc676

- `continuous-run.js`, `weather-session.js`, `interaction-study.js` and `environment-study.js` share the motion, settings validation and command allocation across views.
- `app.js`, `lab-suite.js`, `environment-lab.js`, `environment-road.js`, `scenario-lab.css` and `tools/viewer.template` connect the lab and 360° playback. `index.html` is the locally generated browser bundle.
- `continuous-analysis.js`, `environment-results.js`, `continuous-chart.js` and `continuous-chart-lab.css` implement matched dry comparisons, interactive speed curves and CSV exchange.
- `tools/check-continuous-analysis.mjs`, `tools/check-continuous-lab.mjs`, `tools/check-alignment.mjs` and `V5-REVIEW.md` cover verification and usage.

## Single scenario and data comparison changes since c24bdb6

- `app.js` and `environment-clock.js` provide the steady default. The earlier transition fixture is available with `example=transition`.
- `environment-lab.js`, `environment-lab.css`, `icons.js` and `orbit-environment.js` provide the editor, collapsed controls, optional dual preview and single-camera rendering.
- `environment-analysis.js` exports the timed simulation table. `environment-summary.js` validates and summarizes the file. `environment-results.js` handles the baseline and test choices, deltas and download.
- The four new checks cover analysis, numeric summaries, single-scenario playback and baseline comparison. Existing lab and timing checks explicitly select the dual view or the scheduled transition when needed. `index.html` is a local rebuild.

## Source weather changes since cf99b2c

- `environment-study.js` preserves observations and checks v1 and v2 files. `environment-lab.js`, `environment-lab.css` and `orbit-environment.js` separate the original source from replay controls. `index.html` is the regenerated local static build.
- `examples/synthetic-missing-weather.json`, `tools/check-environment-source.mjs`, `tools/check-environment-provenance.mjs` and `tools/check-orbit-environment.mjs` provide the new fixture and coverage. This review records the schema, test outcomes and limitations.

## Continuous drive changes since 456868d

[Desktop](tools/.checks/continuous-drive/1440x900.png), [phone](tools/.checks/continuous-drive/390x844.png), [dual cameras](tools/.checks/continuous-drive/dual.png) and [4K capture](tools/.checks/continuous-drive/continuous-4k.png) are local artifacts.

- `continuous-pose.js`, `continuous-speed.js`, `weather-sequence.js` and `weather-session.js` provide the driver, speed, duration, events and comparisons.
- `app.js`, `drive-lab.css`, `orbit-environment.js`, `orbit-lab.css`, `orbit-road.js`, `overlay.js`, `presentation.js`, `tools/viewer.template` and generated `index.html` connect the live 3D controls and output.
- `tools/check-continuous-drive.mjs`, `tools/check-continuous-pose.mjs`, `tools/check-continuous-speed.mjs`, `tools/check-weather-playback.mjs`, `tools/check-weather-sequence.mjs` and `V5-REVIEW.md` cover verification and documentation.

## 360° and weather changes since b4162f4

- `app.js`, `stage.js`, `cabin.js`, `coverage.js`, `icons.js`, `lab-suite.js`, `tools/viewer.template` and generated `index.html` connect playback, live views, export and UI.
- `environment-clock.js`, `environment-lab.js`, `environment-light.js`, `environment-weather.js`, `orbit-environment.js`, `orbit-lab.css`, `orbit-road.js`, `orbit-sky.js`, `weather-sequence.js` and `weather-session.js` implement appearance, comparisons and the longer demonstration.
- `tools/check-orbit-environment.mjs`, `tools/check-weather-playback.mjs`, `tools/check-weather-sequence.mjs` and `V5-REVIEW.md` provide the checks and report.

## Environment milestone changes since f47bb81

- `lab-suite.js`, `camera-lab.js`, `lab-feeds.js`, `stage.js` and the generated local `index.html` connect the fifth tab, shared cameras and per-view lighting.
- `environment-lab.js`, `environment-lab.css`, `environment-light.js`, `environment-road.js` and `environment-study.js` implement the controls, paired graphics and time model.
- `examples/synthetic-environment.json`, `tools/check-environment-lab.mjs`, `tools/check-environment-light.mjs`, `tools/check-environment-study.mjs` and `V5-REVIEW.md` contain the example, verification and review notes.

## Files changed relative to v4

97 files in the preview worktree. The original models, textures and 38-second motion script are unchanged. The local `DriverScope.html` and browser captures under `tools/.checks/` are generated artifacts outside version control.

```text
.gitignore
V5-REVIEW.md
app.css
app.js
cabin.js
camera-lab.js
comprehension-lab.css
comprehension-lab.js
comprehension-study.js
continuous-analysis.js
continuous-chart-lab.css
continuous-chart.js
continuous-pose.js
continuous-run.js
continuous-speed.js
coverage-study.js
coverage.js
drive-lab.css
environment-analysis.js
environment-clock.js
environment-lab.css
environment-lab.js
environment-light.js
environment-results.js
environment-road.js
environment-study.js
environment-summary.js
environment-views.js
environment-weather.js
examples/synthetic-clean.csv
examples/synthetic-environment.json
examples/synthetic-events.csv
examples/synthetic-gaps.csv
examples/synthetic-missing-weather.json
experiments.js
fallback.js
icons.js
index.html
interaction-lab.css
interaction-lab.js
interaction-study.js
lab-feeds.js
lab-suite.js
orbit-environment.js
orbit-lab.css
orbit-road.js
orbit-sky.js
overlay.js
presentation.js
scenario-lab.css
stage.js
studio-lab.css
sync-data.js
sync-events.js
sync-lab.css
sync-lab.js
sync-study.js
tools/check-alignment.mjs
tools/check-baseline-data.mjs
tools/check-comprehension-lab.mjs
tools/check-comprehension-study.mjs
tools/check-continuous-analysis.mjs
tools/check-continuous-drive.mjs
tools/check-continuous-lab.mjs
tools/check-continuous-pose.mjs
tools/check-continuous-speed.mjs
tools/check-coverage-study.mjs
tools/check-environment-analysis.mjs
tools/check-environment-expand.mjs
tools/check-environment-lab.mjs
tools/check-environment-light.mjs
tools/check-environment-provenance.mjs
tools/check-environment-source.mjs
tools/check-environment-study.mjs
tools/check-environment-summary.mjs
tools/check-environment-views.mjs
tools/check-interaction-lab.mjs
tools/check-interaction-study.mjs
tools/check-labs.mjs
tools/check-orbit-environment.mjs
tools/check-placement.mjs
tools/check-scenario-pair.mjs
tools/check-scenario-single.mjs
tools/check-scenario-study.mjs
tools/check-suite.mjs
tools/check-sync-data.mjs
tools/check-sync-events.mjs
tools/check-sync-lab.mjs
tools/check-sync-study.mjs
tools/check-weather-playback.mjs
tools/check-weather-sequence.mjs
tools/pack.mjs
tools/viewer.template
views-lab.css
visibility.js
weather-sequence.js
weather-session.js
```
