# AR windscreen | Research simulator

## Explore from the driver's seat

Choose **Illustration → Tools → Interaction & HMI → AR windscreen** or **View → Camera views → AR windscreen**. This changes the camera on the home driver. Select a scene, press Play and drag to look around. In the 38-second illustration, selecting an encounter seeks to an example moment. City drive keeps your current time. Continuous drives, imported replays and emergency interventions retain their clocks. Their events can fall at different times or outside the recording.

- **Route** places guidance on the street. **Map** substitutes a small navigation display, which yields to hazard alerts. **Off** hides the windscreen graphics. The physical dashboard and mirrors remain.
- **Expand drive** gives the road more space. Tap the road to hide or restore the controls. The weather icon beside the scene switches the fixed preview. A trace or timed drive manages its own weather. Exit the expanded view to change lighting or edit that drive.
- For a reproducible view append `?view=ar&scene=left&weather=day&condition=rain&expand=1` to the local app address. An explicit `time` in seconds overrides the example moment. The identifiers and times are in [ar-scenes.js](../ar-scenes.js).

### Reference walkthrough

| Illustration | What to inspect |
| --- | --- |
| City drive, Lakeside highway, Station approach | Follow the front car, compare distance bars with the speed and posted limit, then locate the destination pin. |
| Left lane preview, Right lane preview, Rear mirror | Watch the moving traffic in the physical mirrors. In the standard drive, look left at 9.40 s and right at 13.37 s. The suggested path disappears when the adjacent vehicle approaches. An amber triangle appears in that mirror. |
| Right turn preview, Lane closure, Overtaking car | Look for the curved path under the bridge, the barrier and cross over the closed lane, and a vehicle moving past on the left. |
| Pedestrian, Cyclist, Busy crossing, Deer crossing, Ambulance, Closing gap | Check the bounds of each marker and the changing gap. In Busy crossing the two actors are separate objects. |
| Speed & media, Trip & driver mode, Incoming call | Compare the prominence of routine information. Clock, station, range and caller are fictional examples. The speed and selected mode follow the player. |
| Early alert, Hidden crossing, Possible path | Test a report before an ambulance enters, an obstructed pedestrian, and an uncertain bicycle path. These are speculative cues. A missing marker says nothing about whether the road is clear. |
| Lane beacons, Call deferral, Tracking loss | Try edge cues with Fog. Compare the same pedestrian at 6.17 s with Incoming call and Call deferral. In Tracking loss the lead car continues while its marker and range disappear. |

The virtual camera follows the head pose. The script includes an eye-closure exercise, but the camera remains open like a mounted recorder. Mirror images are crops from one simulated rear camera. Guidance previews deliberately leave the original vehicle trajectory and steering unchanged, including at the indicated turn. Rain, snow and fog are rendered appearances. The illustration uses simulated geometry even when showing recorded commands. It does not record participant responses, measure gaze or model visibility from a real optical display.

### Verification

After both builds, serve the repository locally. Run `node tools/check-benchmark.mjs windscreen windscreen-weather` with `PREVIEW_URL` pointing to the server. These checks cover entry and exit, preserving the simulation clock, hiding graphics, matched actor paths, mirror timing and rewind, switching fixed weather, responsive controls and 144 scene and weather pairs. A rendered frame check alone cannot establish readability, human performance or safety.

## Separate study

Choose **Study setup** from the unexpanded AR view. The 60-second study uses its own controlled illustrations, four displays, questions and results. Its exports are specific to those trials. The Drive button returns to the 3D illustration.

[Set up a trial](https://reubenask.github.io/driverscope/?lab=ar) · [Compare displays](https://reubenask.github.io/driverscope/?lab=ar&compare=displays) · [Analytical Workbench](https://reubenask.github.io/driverscope/workbench.html) · [Evidence and pilot plan](ar-evidence.md)

## A two-minute review

1. Open **Compare** at 26 seconds. A highlights a cyclist and shows a low cue for a motorbike. B starts with no AR. Change B to **Line + all markers** and scrub or play. The controls and road scene stay synchronized. A alone defines the participant display.
2. In **Setup**, select **Single drive → Scenario → Missed pedestrian**. At 39 seconds a person is crossing even though there is no corresponding cue. Compare with **False alarm**. The road item is now absent, yet the display shows a cue. A missing cue does not mean the road is clear.
3. Try **Misplaced marker** at 26 seconds. Look at where the cyclist label points. In **Display & detection**, switch to a fixed symbol to see why an object association requires a road marker.
4. Choose **Assist request declined**. The dashboard acknowledges the request without changing who steers or operates the pedals. Open **Questions & study order** to try the accepted case. Both command axes then change at the same scripted moment.
5. For a synthetic dry run, enter a disposable code such as TEST01. Review the session and condition codes. Select **Start participant run** before handing over the screen. Only the road and common instruments appear during playback. Recall uses the last moment of the drive before each pause. The questions also cover the car's knowledge, the two control axes, confidence and intended action. The scripted drive lasts 60 seconds plus question time.
6. After **Finish**, use **Researcher · Review results**. Compare presence, detection, display, report and belief for each stop. Use **Workbench study** to export one run, then **Analytical Workbench → Open file** to inspect it. Use **Save all as CSV** for item records. **Save backup** downloads all run records as JSON. **Open setup** reads a setup recipe only.

## Review what someone reported

Open **Results → Explore an example**, or use the [local example](http://127.0.0.1:5247/?lab=ar&review=example) while the preview is running. The four responses are fictional. They stay outside the run list and study backups. Choose **Exit example** to return to the selected study run.

- At **26 s**, compare **Road scene** with **AR display**. Both a motorbike and a cyclist are present. Switch to **Detections**. The car detected both, withheld the motorbike cue and marked the cyclist. The example participant reported only the cyclist.
- At **39 s** the participant reported a person the car did not detect. At **54 s** the participant reported an ambulance that was absent. **Pause details** opens the item records. **Replay** returns to the matching pause.
- The detector image illustrates the simulated detection flags. The display is a reconstruction of the paused frame using the saved setup and frame time. The map places each reported object in one of five directions. Multiple reports in a direction show a count. Distance, gaze and attention are unknown. Beliefs come only from the participant’s explicit answers.

**Recall by cue** groups opportunities by the cue emitted for each road user at each answered pause. A type match counts even when direction differs. A marker takes precedence over the line for an object that has both. A misplaced marker follows its intended identity and carries a separate wrong-placement flag. An unmarked object can reflect a missed detection, a withheld cue, timing or display settings. Speed signs, absent objects, extra reports and unanswered pauses do not add opportunities. The same road user at two pauses counts twice.

**All pauses** in the example gives 2 of 2 cued and 1 of 2 uncued road users reported. **Mixed pauses** restricts the comparison to scenes containing both kinds. Only the 26 s pause qualifies, with 1 of 1 and 0 of 1. A dash means no opportunity. These counts do not isolate an effect of AR. Roles, object types and visibility can differ within the same scene.

**Cue CSV** exports the selected run with its row-level evidence, including excluded rows. Filter on `included=yes` to reproduce the current chart. Inspect `selection`, `mixed_pause`, `cue_group`, `exclusion`, `wrong_lock`, `delayed` and `cue_after_exit` for audit. Example files mark both scene and response sources as simulated. This export does not mark other runs as backed up.

## Running a four-drive study

Choose **4-drive study** and open **Questions & study order**. Set a study seed and a different roster slot for each participant. Select period 1 and verify the drive letter, display and four pause times. Enter a participant code. The optional practice clip has no scored or saved answers. The next period loads after a completed drive. Use **Single drive** to return to the setup you were exploring before the study.

**Copy setup link** and **Save setup** include the drive, display, question times and response format. They omit the roster assignment, participant and session codes, practice option and storage choice. Reopening a setup therefore starts outside the study order. Selecting a demo scenario after a different drive restores the demo display and question times. Switching examples within the demo keeps the current display and pauses. Earlier town-60 links retain their original timing.

## Study design decisions

- **Compare one change at a time.** The four display conditions are No AR, Line only, Line + one marker, and Line + all markers. Both preview canvases use the same time and setup apart from display style. A marker can be fixed or projected onto a road object. The first-person scene is a stylized browser rendering.
- **Keep the road independent of the display.** The car, speed sign, motorcycle, bicycle, pedestrian and ambulance each have separate presence, detection and display-permission switches. A modeled confidence threshold can suppress a detected cue. A stale cue can outlive an object. Narrow field and eye-box settings limit markers only. The dashboard speed limit follows the sign rule even while isolating a different item. No AR, isolation and low contrast do not change who controls the two axes.
- **Keep uncertainty visible.** Confidence is a chosen illustrative detector setting shared across detections. Participants give separate confidence about the missed-item answer. Unsure responses carry no confidence score. Unreported items have unknown beliefs. A visual region indicates where the drawing may appear. It cannot establish visibility, attention or gaze.
- **Separate recall from belief.** Match by kind first, using the nearest horizontal location for ties. A remaining report within 0.1 of a remaining item's normalized location can be paired as a wrong kind. Score location separately. Recall denominators count present items in submitted probes, including items outside the forward view. The nominated target is independent of the item isolated for inspection. Select it deliberately. Other road users exclude speed signs. Count false cues and extra reports separately. No eligible observation is a dash.
- **Counterbalance without promising learning control.** The seed and roster position generate four periods. Blocks of four balance display position and immediately preceding display. Blocks of sixteen balance display and drive pairs. Study drives A to D differ in order, sides and pause times. Each has four pauses: two road users where only one gets a cue, one road user the car misses, a cue for nothing, and an empty road. Across the four drives, every kind of road user takes every role once and every moment takes every position once. A role is tied to one drive, so compare displays, not single road users. People may still learn that each drive holds these four moments. Use separate first exposures when learning matters. The original drive remains as the demonstration and is never scheduled. The 18 road sketches and 10 concepts are a separate library, outside this study.
- **Same words and a practice clip for everyone.** The opening screen explains the line and the ring in every condition and says the car can make mistakes. That sentence tells people errors are possible, so keep it identical for all. The practice clip uses the display of the coming period and a car ahead, which never appears in drives A to D. Practice answers are not recorded. The CSV states whether practice was offered.
- **Preserve circumstances.** Move the slider and select **Add** to set a question pause. Select its time to preview that moment. One to six pauses can be scheduled in 0.1 s steps between 1 and 59 s. Use a code instead of a name. Keep a single seed and a unique roster position per person. Record any custom condition code. Changing the seed or roster slot requires a fresh period selection before starting. Changing an assigned display, object, scoring target or pause requires restoring the period or explicitly choosing **Use as single drive**. A setup link omits participant codes and the roster assignment.
- **Supervise handoff.** The participant screen hides settings, the comparison, answers and results. The review button is a facilitator handoff with no authentication. A finished period loads the next one and keeps the participant code. A stopped period stays loaded so it can be repeated. The page asks before closing when answers are neither exported nor kept in the browser. Turn off browser storage on shared computers. A hidden tab or stopped trial can leave a partial record. Export before reload. Storage is opt-in per attempt. JSON and CSV may contain study codes.

## Exports and clocks

Use the structured fields for analysis. The wording of the interpretation column may change between versions. CSV includes setup, run and stop identifiers, type of moment, detection confidence, stale or withheld cues, stimulus and report locations, authority, response timing and interpretation. Use one row per item or unmatched report. Empty stops and attempts with no submission are preserved. Group by run and stop before calculating probe measures. The confidence error is mean squared error between stated certainty in [0,1] and correctness in {0,1} for definite missed-item answers only. A single answer cannot establish calibration.

Workbench imports a full run as 600 **SIMULATED** samples on the 10 Hz interval [0,60) and a sparse **RECORDED** browser-response stream at the corresponding freeze frames. Automated test answers are fictional. The simulated signal grid reconstructs the script. It does not record physical screen exposure. Browser milliseconds from Begin include questions. Clip time pauses for questions and advances by at most 100 ms per animation step. Results flag extended playback. First response time measures the probe, never a driving reaction. An interrupted frame may be exported separately. Control authority describes a scenario and does not measure effort or physical input.

For later integration, capture shared start, freeze, resume and end markers on each logger and keep native frame IDs and clocks. Estimate offset and drift separately for each source and check held-out synchronization markers. Align around pauses piecewise, retain uncertainty and leave gaps unmatched. Use separate calibration for eye-to-display mapping, segment poses and simulator coordinates. The current export cannot establish CARLA, Tobii or Xsens alignment.

## Verification

Browser review led to a compact tool switcher, larger instrument labels, distance-based road texture, dedicated participant masking, a separate results handoff, explicit recall timing and a clearer mobile comparison. The road, marker and answer layers share one presentation model.

| Check | Evidence |
| --- | --- |
| Road and switches | 23,232 sampled combinations of time, item, isolation and switch settings. Higher urgency wins. Equal-priority ties respect the hold time. |
| Display and faults | 14,424 presentation snapshots. Checked missed and phantom objects, threshold equality, delayed cues after exit, wrong-object fallback, field and eye-box limits, double image, drift, contrast and world versus screen placement. |
| Authority | Five drives × four displays × six role scenarios. The role transition is independent of cue latency. |
| Schedule and scoring | Four seeds × 16 slots. Balanced display order and pairs. Balanced roles and moments across drives. Tested missing, unsure, empty, incorrect, unmatched and interrupted cases, malformed links and the confidence calculation. |
| Pixel check | 16 adjacent comparisons at 0.1 s either side of 26 and 39 s. Eight return seeks matched pixel for pixel. All six display pairs differed at 26 s. This samples two intervals and cannot rule out every rendering artifact. |
| Scheduled periods | Practice, one complete study drive with its four moments, the next period, the leave warning, the saving choice and a steady answer line under the pointer. |
| Setup and recovery | Invalid roster and seed inputs, changed periods, custom drives, previous links, pause editing, form focus and expanded controls at seven viewport sizes. |
| Researcher comparison | Matched A and B against the single display at the same time. Tested moving playback, scrubbing, display changes, freeze jumps, preserved recipe, keyboard navigation and tool switching. |
| Participant flow | Entered via the home menu. Exercised both recall formats, 28 library choices, early exit, two complete probes, result denominators, explicit review, optional persistence, reload, CSV and backup. A complete scripted run was opened through the Workbench file picker. |
| Responsive checks | Local Chromium at 320, 390, 844, 1024 and 1440 px, including 844 × 390 landscape. Checked for horizontal overflow, fitting playback controls and equal display widths. |

To reproduce with Node, npm and Playwright Chromium installed, build and serve from the project directory.

```sh
npm run build
npm run build:pages
PORT=5247 node tools/serve-workbench.mjs
```

In another terminal in the same directory, run the focused checks or the full benchmark. The summary reads the last saved outcome per script.

```sh
export PREVIEW_URL=http://127.0.0.1:5247/
node tools/check-benchmark.mjs drive ar-study ar-presentation ar-workbench ar-lab ar-pilot ar-periods ar-frames ar-compare ar-setup ar-recall ar-replay-frame ar-cue-recall tool-groups pages
node tools/check-benchmark.mjs
node tools/check-benchmark.mjs --summary
```

## Validation still required

These checks use synthetic inputs and browser automation. There were no human participants, road tests, optical measurements, physical phones, live sensors or head-up display hardware. Real-world attention, comprehension, crash risk and safety benefit remain untested. The next step is a consented, stationary pilot with independent stimulus labels, an extra practice scene, explicit exposure criteria, calibrated display timing and review of missed or delayed frames. See the [evidence notes](ar-evidence.md) before choosing an experimental contrast.
