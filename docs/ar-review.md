# AR windscreen | Research simulator

Start with the [AR research pilot and verification](ar-pilot-research.md). It covers visual exposure, matched clips, the optional reporting task, timing evidence and device alignment. The classic 60-second demonstration remains available.

## Explore from the driver's seat

Choose **Illustration → Tools → Interaction & HMI → AR windscreen** or **View → Camera views → AR windscreen**. This changes the camera on the home driver. Select a scene, press Play and drag to look around. In the 38-second illustration, selecting an encounter seeks to an example moment. City drive keeps your current time. Continuous drives, imported replays and emergency interventions retain their clocks. Their events can fall at different times or outside the recording.

- **Route** places guidance on the street. **Map** substitutes a small navigation display, which yields to hazard alerts. **Off** hides the windscreen graphics. The physical dashboard and mirrors remain.
- **Expand drive** gives the road more space. Tap the road to hide or restore the controls. The weather icon beside the scene switches the fixed preview. A trace or timed drive manages its own weather. Exit the expanded view to change lighting or edit that drive.
- For a reproducible view append `?view=ar&scene=left&weather=day&condition=rain&expand=1` to the local app address. An explicit `time` in seconds overrides the example moment. The identifiers and times are in [ar-scenes.js](../ar-scenes.js).

### Reference walkthrough

| Illustration | What to inspect |
| --- | --- |
| City drive, Lakeside highway, Station approach | Follow the front car, compare distance bars with the speed and posted limit, then locate the destination pin. |
| Left lane preview, Right lane preview, Rear mirror | Watch the mirrors at 9.40 s on the left or 13.37 s on the right. The highlight identifies the lane to check. It disappears when the adjacent car comes within 16 m from behind. The display reads **Wait** until the rear of that car clears the entire 27.2 m preview. The camera car stays in its lane. |
| Right turn | The illustration opens in the right-turn lane at 6.1 s. The car slows and follows the bend from about 8.9 to 12.0 s. The countdown measures distance to the start of steering. The side street opens between the flyover supports. Test the same turn in Route, Map and Off. |
| Lane closure, Overtaking car | Look for the barrier and cross over the closed lane, and a vehicle moving past on the left. |
| Pedestrian, Cyclist, Busy crossing, Deer crossing, Ambulance, Closing gap | Check the bounds of each marker and the changing gap. In Busy crossing the two actors are separate objects. |
| Speed & media, Trip & driver mode, Incoming call | Compare the prominence of routine information. Clock, station, range and caller are fictional examples. The speed and selected mode follow the player. |
| Early alert, Hidden crossing, Possible path | Test a report before an ambulance enters, an obstructed pedestrian, and an uncertain bicycle path. These are speculative cues. A missing marker says nothing about whether the road is clear. |
| Lane beacons, Call deferral, Tracking loss | Try edge cues with Fog. Compare the same pedestrian at 6.17 s with Incoming call and Call deferral. In Tracking loss the lead car continues while its marker and range disappear. |

The virtual camera follows the head pose. The script includes an eye-closure exercise, but the camera remains open like a mounted recorder. Mirror images are crops from one simulated rear camera. The left and right lane previews illustrate a check for approaching traffic and keep the vehicle in its lane. Right turn uses one scripted curve for the road movement, mirrors and ribbon. The turn changes the simulated speed, steering and look direction in this illustration only. The underlying run journal and pedal script stay unchanged. Imported replay retains its recorded speed and commands on a fictional street. Rain, snow and fog are rendered appearances. The illustration uses simulated geometry even when showing recorded commands. It does not record participant responses, measure gaze or model visibility from a real optical display.

### Verification

After both builds, serve the repository locally. Run `node tools/check-benchmark.mjs ar-turn windscreen windscreen-weather` with `PREVIEW_URL` pointing to the server. These checks cover entry and exit, preserving the simulation clock, hiding graphics, matched actor paths, mirror timing and rewind, switching fixed weather, responsive controls and 144 scene and weather pairs. The right-turn check samples the approach, bend and exit every 5 cm of input travel. At 25 cm intervals it compares the rendered ribbon centre with the scripted path and casts upward rays against the flyover mesh. It checks a 4.8 × 2 m footprint against the curb lines throughout the manoeuvre. It also checks the five gallery junctions every 10 ms and the lane-closure cone clearance in all four driving modes. A rendered frame check alone cannot establish readability, human performance or safety.

## Separate study

Select **Gallery** beside the scene picker in either normal or expanded AR view. **Study setup → Scenarios** also opens it. The searchable gallery opens at `?lab=ar&scene=gallery`. Each of the 78 tiles shows a frame from one independent 3D study. Other sections retain the 24 home illustrations and 28 concept sketches. Each study has its own clock, fixed camera, scripted road users, four display options, questions and results. The expand button beside the timeline enlarges the current study. **Drive** returns to the home simulation.

### One scenario

- **View → Driver’s eye** is the default for all 78 gallery cards. The fixed forward camera uses the home driver, steering wheel and dashboard. Steering follows the scripted vehicle path. Hands follow the wheel during manual steering and rest on the rim during steering support. These are illustrative poses. Only explicit participant inputs and answers can be interpreted as responses.
- **View → Road only** restores the earlier camera without changing time, actors or weather. Compare, unscored practice, the participant run and replay follow the chosen view. A saved driver-view setup includes `scene.cockpit = "driver"`. Earlier recipes omit it and keep the original camera and setup ID. Results identify the view, and CSV records `camera_view`.
- The cockpit shifts the road horizon and rear mirror. The exposure grid approximates the dashboard, mirror and left pillar. A close target’s ground marker can reach the lower edge of the windscreen. In that case it preserves horizontal position and the display reason includes “lower edge”. Compare recall within the same view. Geometric exposure does not establish what someone saw.

- Choose a card to preview the encounter. Play starts the 30-second clip from the beginning. Scrub to a specific time to resume there. **Replay approach** jumps to the lead-in. Under **Build your scene**, change lighting, weather or study duration. The 15-, 30- and 60-second options take different windows of the same script at the same speeds. Pauses inside the new window retain their script times. Pauses outside it are removed. Check the schedule after editing. CSV includes the clip duration and source offset.
- **Compare** holds the road, clock and actor positions constant while changing the display. Under **Scene events**, change presence, simulated detection and cue permission separately. **Start participant run** begins the masked study from the beginning. The original demonstration and four-period study retain their 60-second designs.
- Try **A door opens in a queue** at `?lab=ar&scene=doors`. The AR ring follows the opening edge. During recall, **Open car door** is distinct from **Car** when the scripted opening reaches 5% of its travel. This is a coding convention. The continuous opening fraction travels with the record. A queue counts as one group.
- In the three van-reveal cases, a plan-view segment from the camera to the primary target centre tests the van's rectangular footprint. While blocked, the target remains in the world and the simulated detection is off. Removing the van removes that obstruction. This simplified test ignores height and partial visibility. A scheduled object may be hidden or outside the view. Review those pauses separately before interpreting recall. Weather changes rendered appearance only.

- In **Turning across a cycle path**, the cyclist is present from the sidewalk on one side of the street to the opposite sidewalk. The scheduled passage is bounded at 15.5 m either side of the avenue centreline to keep the actor clear of the buildings. The default 30-second clip includes the complete turn. The shorter 15-second window can end during the manoeuvre.

### From a concept to a study

Open the [28 concept studies](https://reubenask.github.io/driverscope/?lab=ar&scene=gallery&collection=concepts) or choose **Open 30-second scenario** under a five-second sketch. A new setup starts at the authored question point. Play from the beginning to see the approach, encounter and resolution. The short preview keeps its own controls. Check the study display, weather, detection and questions before starting. Old links to sketches still open the short preview.

Use **Study series** to choose any two or three distinct cards across the gallery. Reorder them, select **Set up series**, and review each drive. Each clip lasts 30 seconds, excluding questions and breaks. **Save series** exports the order, setups and task choices as JSON. Use **Open series** to reuse that plan. It contains no answers. The order is researcher-selected. Balance it across participants when the study design requires it.

Start each trial separately, keeping the same participant and session codes. After the first start, keep the planned settings or restore the drive. An interruption leaves the same trial next. Review incomplete runs before analysis. Each result has its own clip clock and setup ID. Group the CSV rows by series_id and period, retaining the run ID for retries. The Workbench package carries the assignment under ar.assignment.

The simulation scripts the vehicle and its steering handbacks. The auxiliary graphics, including the mock score and the directional attention cue, are experimental display treatments. They provide no measurement of driving performance or gaze. The optional concept_graphic and concept_phase_s fields describe the scripted overlay. Geometric exposure estimates cover modeled road objects and standard cues. They cannot verify that a supplementary graphic was seen.

The ar-concept-motion, ar-concept-study, ar-gallery, ar-series and ar-concept-sequence checks cover scripted geometry and timing, export and import, gallery playback, study order and compatible events. Use synthetic pilot answers to check the flow before collecting data.

### Continuous drive

[Open the builder](https://reubenask.github.io/driverscope/?lab=ar&scene=gallery&continuous=1) or select **Scenarios → Continuous drive**. Choose two or three different gallery cards. The default **Events on one road** puts the first event at 60 m. Enter the distance between successive events in whole metres from 30 to 500. The arrows change the order and keep the gaps in place. Choose **Set up drive** and press **Play** once.

[Try the pedestrian, roadworks and opening door](https://reubenask.github.io/driverscope/?lab=ar&scene=journey&scenes=walker,construction,doors&gaps=30,30). With two 30 m gaps the simulated driver reaches the three triggers at 60, 90 and 120 m. The distance follows the lane around bends. Waiting for a crossing adds time only. The crossing line, works board and parked car centre in this example are each 12 m beyond their trigger. The driver can see upcoming objects and earlier ones in the mirror. The distance refers to the scripted event, so visibility, detection, marker latency and the time of a participant's response can all differ.

**Environment** applies to the entire drive. Choose **City road**, **Highway** (the original lakeside route) or **Country road** in the builder or above the preview. Switching environments preserves the current preview position, event timing, gaps, weather, lighting and question times. This lets you compare surroundings while holding the scripted motion constant. The country road uses wide paved shoulders to accommodate the same vehicles and work zones.

Use `&environment=city`, `&environment=highway` or `&environment=country` on a journey or continuous builder link. Earlier journey links default to the highway. Saved setups, CSV and Workbench use `city`, `alpine` and `country` in the shared route field. Each source clip keeps its original map in the recipe. Save each condition separately for comparison.

**Weather** defaults to one preset for the whole road. Choose **By event** in the builder or above the preview, then set Clear, Cloudy, Windy, Rain, Snow or Fog beside each event. Reordering keeps weather with its event and distances with their positions. Choosing a single preset applies it everywhere. [Try clear → rain → fog](https://reubenask.github.io/driverscope/?lab=ar&scene=journey&scenes=walker,construction,doors&gaps=30,30&environment=city&weather=clear,rain,fog). Journey links accept one preset or a comma-separated list matching the events, for example `&weather=clear,rain,fog`.

Weather follows distance. The first and last 20% of each gap hold the adjacent preset. The middle 60% blends the two with a smooth curve, `3x² − 2x³`, where x goes from 0 to 1 over that interval. With 30 m gaps the transitions run from 66 to 84 m and 96 to 114 m. Waiting holds the mix. Replay and seeking use the same distances. The sky, road, windscreen, precipitation and visibility are simulated. The script keeps speed, actor paths, detection settings and question times fixed for comparisons.

Each event reuses the gallery objects on the selected road, with the same light setting, windscreen and camera throughout. The car stays in the through lane. The encounters are adapted for spacing. For example, shorter work sites fit between nearby hazards, turns show the approach conflict, a lane obstacle can occupy the adjacent lane and a ramp manoeuvre can involve a nearby vehicle. Original clip lengths and complete manoeuvres are available with **Full clips**. Check the chosen combination before a pilot. These scripted encounters do not model a traffic network or validate vehicle dynamics, driver perception or detector performance.

Select an event on the timeline to see its preview. The dot marks the trigger and the question tick can be later while the driver waits for a moving hazard. **Scenario settings** controls lighting for the whole road and detection for each event. **Edit order & gaps** returns to the builder. Preview playback continues through all events. A participant run starts once, with an optional question per event. **Skip all question pauses** allows continuous playback. The active report task records one first qualifying target for the entire run. The optional effort question appears at the end.

**Save setup** retains order, spacing, weather, display settings and question times. Results and CSV distinguish the current section from each object's source event. Event station is the driver's odometer at the trigger. The reference station is the road plane 12 m farther along, which moving objects may cross at different times. The Workbench package keeps the shared clock, trigger times and section boundaries. Geometric exposure for a distributed work zone or uncertain obstruction stays unknown. Repeated objects of one answer type share a slot and have separate observation intervals. Use the portable JSON setup for replay. This route has no OpenDRIVE conversion.

With **By event**, the manifest records the weather plan. Results CSV distinguishes the current section’s target (`event_weather`), the reported object’s source (`item_event_weather`) and the simulated mix at the displayed pause. Frame timing CSV and the 10 Hz Workbench timeline include `weather_from`, `weather_to`, `weather_blend` (0–1) and five relative preset levels (0–100). At steady weather both names match and blend is zero. The fog level is a preset parameter. Rendering blends the visibility effects of fog, rain and snow. These visual settings cannot establish what a participant perceived.

**Full clips** retains each complete 30-second script and places a tunnel of the selected length between clips. Existing saved drives with no spacing field retain that behaviour. For a link to this mode add `&spacing=clips` to a journey link. Use **Study series** for separate trials.

The ar-weather, ar-precipitation, ar-event-weather and ar-weather-evidence checks cover preset combinations, distance transitions, playback, mobile layouts, older setups, results and exports. Set `AR_EVENT_WEATHER=1` to exercise changing weather in ar-event-gallery and ar-same-road-ui. The ar-event-road check enumerates ordered pairs and triples, verifies timing and tests representative motion and spacing. The ar-event-gallery browser check opens 26 triples and captures all 78 event previews. Set `AR_ENVIRONMENT=city` or `AR_ENVIRONMENT=country` to check those surroundings. The ar-road-environments test compares the windscreen at matched distances and checks selection, saved settings, direct links and small screens. The ar-same-road-ui and ar-road-evidence checks cover controls, simulated responses, saving, reloading, interruption and export. The ar-journey and ar-continuous-ui checks retain coverage of full clips.

### Build by event

Open **Build by event** or use **Event builder** to find starting events. Choose up to three distinct events on one lakeside route. Seven new pedestrian variants are available here. They share the continuous route and its weather. A drive can contain up to two distinct pedestrian crossings. The builder supports pedestrian, bicycle, dog and deer crossings, a stopped car, a door opening, construction and an interchange. Reusing an event takes its type and side into a new route. For example, the door from the queue is a single parked car in the builder. The builder does not concatenate recordings.

The first distance starts at the beginning of the drive. Later gaps start at the end of the preceding event. A crossing takes one point along the road. Construction includes a 15 m taper and a 35 m work area. A door takes 5 m, a breakdown 17 m and an interchange 42 m. First crossings can have a curved approach. Select an event to change its position, type or side. The preview time, scripted speed envelope, stops and question pauses update with each route change. Set custom questions after arranging events. Shorten gaps if the calculated drive exceeds 60 seconds.

Use `?lab=ar&scene=bend-works-door` for the worked example. A pedestrian crosses at 54 m at the end of a right bend. Construction starts at 84 m and ends at 134 m. A driver opens a door at the parked car beginning at 164 m. The resulting drive lasts 41 simulated seconds. **Play drive** runs it from zero. The vehicle waits for the crossing and the door. Its response is scripted and independent of display settings.

### Construction options

**Road construction** is an independent study. Choose the city or lakeside road, light, weather, closed lane, first cone distance, work area length, boundary and equipment. The striped interval on the timeline shows when the vehicle passes the site. **Replay approach** begins about 38 m before the first cone. Construction counts as a single lane barricade in the standalone study and sequence builder.

**Construction with traffic** adds scenery to the original 60-second traffic exercise. Here the site is excluded from recall scoring. The editor checks nominal actor positions every 50 ms against the closed lane and blocks a participant run on a potential overlap. **Find a clear stretch** changes the site position while keeping the actors. This is a conservative layout check, without traffic physics or engineering validation. The assigned four-drive study keeps its fixed scene. Practice omits construction.

### Origins and checks

The catalogue includes 24 independent interpretations of the [CARLA Leaderboard descriptions](https://leaderboard.carla.org/scenarios/), including the three lettered variants. The implementation uses original Three.js scenes. It has no CARLA dependency or claim of matching CARLA routes, scoring or physics. Background references for categories and parameterized scenarios include [ScenarioRunner](https://scenario-runner.readthedocs.io/en/latest/list_of_scenarios/), [AdaptIVe](https://www.adaptive-ip.eu/index.php/highway_scenarios.html) and [AutoSceneGen](https://github.com/Ezharjan/AutoSceneGen). Slow traffic in fog, a work-zone queue and a night crossing illustrate themes from the [Calhoun](https://www.ntsb.gov/investigations/Pages/DCA91MH001.aspx), [Cranbury](https://www.ntsb.gov/investigations/AccidentReports/Reports/HAR1502.pdf) and [Tempe](https://www.ntsb.gov/investigations/Pages/HWY18MH010.aspx) investigations. All movements, speeds and cues are invented examples. None recreate a crash, estimate crash risk or measure sensor performance.

Run `node tools/check-benchmark.mjs ar-gallery ar-encounters ar-sequence ar-builder ar-door-recall` after rebuilding. To refresh the images, first build and serve the Pages version, run `node tools/check-ar-gallery.mjs --capture` against that preview with PREVIEW_URL set, then rebuild the offline file. Gallery images load on demand on the web.

**Save setup** preserves the road in a version 2 setup file. The same settings travel with the setup link, Results replay and Workbench export. CSV records the placement in metres. Opening a version 1 file retains the original illustration and setup identifier. A browser without an available WebGL 2 context cannot run a 3D trial. Use **Original illustration** in a single drive for the older view. Run `node tools/check-ar-builder.mjs` after building to exercise the editor.

[Set up a trial](https://reubenask.github.io/driverscope/?lab=ar) · [Compare displays](https://reubenask.github.io/driverscope/?lab=ar&compare=displays) · [Analytical Workbench](https://reubenask.github.io/driverscope/workbench.html) · [Evidence and pilot plan](ar-evidence.md)

## A two-minute review of the original 60-second study

1. Open **Compare** at 26 seconds. A highlights a cyclist and shows a low cue for a motorbike. B starts with no AR. Change B to **Line + all markers** and scrub or play. The controls and road scene stay synchronized. A alone defines the participant display.
2. In **Setup**, select **Single drive → Scenario → Missed pedestrian**. At 39 seconds a person is crossing even though there is no corresponding cue. Compare with **False alarm**. The road item is now absent, yet the display shows a cue. A missing cue does not mean the road is clear.
3. Try **Misplaced marker** at 26 seconds. Look at where the cyclist label points. In **Display & detection**, switch to a fixed symbol to see why an object association requires a road marker.
4. Choose **Assist request declined**. The dashboard acknowledges the request without changing who steers or operates the pedals. Open **Questions & study order** to try the accepted case. Both command axes then change at the same scripted moment.
5. For a synthetic dry run, enter a disposable code such as TEST01. Review the session and condition codes. Select **Start participant run** before handing over the screen. Only the road and common instruments appear during playback. Recall uses the last moment of the drive before each pause. The questions also cover the car's knowledge, the two control axes, confidence and intended action. The scripted drive lasts 60 seconds plus question time.
6. After **Finish**, use **Researcher · Review results**. Compare presence, detection, display, report and belief for each stop. Use **Workbench study** to export one run, then **Analytical Workbench → Open file** to inspect it. Use **Save all as CSV** for item records. **Save backup** downloads all run records as JSON. **Open setup** reads a setup recipe only.

## Review what someone reported

Open **Results → Explore an example**, or use the [example](https://reubenask.github.io/driverscope/?lab=ar&review=example). The four responses are fictional. They stay outside the run list and study backups. Choose **Exit example** to return to the selected study run.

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
- **Separate recall from belief.** Match by kind first, using the nearest horizontal location for ties. A remaining report within 0.1 of a remaining item's normalized location can be paired as a wrong kind. Score location separately. **All present** includes items outside the forward view. **Forward exposure** uses the [pilot geometry criteria](ar-exposure.md). Select the nominated target independently from the item isolated for inspection. Other road users exclude speed signs. Count false cues and extra reports separately. A dash means no eligible observation.
- **Counterbalance without promising learning control.** The seed and roster position generate four periods. Blocks of four balance display position and immediately preceding display. Blocks of sixteen balance display and drive pairs. Study drives A to D differ in order, sides and pause times. Each has four pauses: two road users where only one gets a cue, one road user the car misses, a cue for nothing, and an empty road. Across the four drives, every kind of road user takes every role once and every moment takes every position once. A role is tied to one drive, so compare displays, not single road users. People may still learn that each drive holds these four moments. Use separate first exposures when learning matters. The original drive remains as the demonstration and is never scheduled. The 18 road sketches and 10 concepts are a separate library, outside this study.
- **Same words and a practice clip for everyone.** The opening screen explains the line and the ring in every condition and says the car can make mistakes. That sentence tells people errors are possible, so keep it identical for all. The practice clip uses the display of the coming period and a car ahead, which never appears in drives A to D. Practice answers are not recorded. The CSV states whether practice was offered.
- **Preserve circumstances.** Move the slider and select **Add** to set a question pause. Select its time to preview that moment. The 60-second drive allows up to six pauses in 0.1 s steps between 1 and 59 s. The reporting task can run without pauses. Use a code instead of a name. Keep a single seed and a unique roster position per person. Record any custom condition code. Changing the seed or roster slot requires a fresh period selection before starting. Changing an assigned display, object, scoring target or pause requires restoring the period or explicitly choosing **Use as single drive**. A setup link omits participant codes and the roster assignment.
- **Supervise handoff.** The participant screen hides settings, the comparison, answers and results. The review button is a facilitator handoff with no authentication. A finished period loads the next one and keeps the participant code. A stopped period stays loaded so it can be repeated. The page asks before closing when answers are neither exported nor kept in the browser. Turn off browser storage on shared computers. A hidden tab or stopped trial can leave a partial record. Export before reload. Storage is opt-in per attempt. JSON and CSV may contain study codes.

## Exports and clocks

Use the structured fields for analysis. The wording of the interpretation column may change between versions. CSV includes setup, run and stop identifiers, type of moment, detection confidence, stale or withheld cues, stimulus and report locations, authority, response timing and interpretation. Use one row per item or unmatched report. Empty stops and attempts with no submission are preserved. Group by run and stop before calculating probe measures. The confidence error is mean squared error between stated certainty in [0,1] and correctness in {0,1} for definite missed-item answers only. A single answer cannot establish calibration.

In the original 60-second task, Workbench imports a full run as 600 **SIMULATED** samples on the 10 Hz interval [0,60) and a sparse **RECORDED** browser-response stream at the corresponding freeze frames. Automated test answers are fictional. The simulated signal grid reconstructs the script. Physical screen exposure remains unknown. Browser milliseconds from Begin include questions. Clip time pauses for questions and advances by at most 100 ms per animation step. Results flag extended playback. Questionnaire response time measures the probe. The optional event report has its own clock and can run without questions. Neither measures braking. An interrupted frame may be exported separately. Control authority describes a scenario and does not measure effort or physical input.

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
PORT=5257 node tools/serve-workbench.mjs
```

In another terminal in the same directory, run the focused checks or the full benchmark. The summary reads the last saved outcome per script.

```sh
export PREVIEW_URL=http://127.0.0.1:5257/
node tools/check-benchmark.mjs drive ar-study ar-presentation ar-workbench ar-lab ar-pilot ar-periods ar-frames ar-compare ar-setup ar-recall ar-replay-frame ar-cue-recall tool-groups pages
node tools/check-benchmark.mjs
node tools/check-benchmark.mjs --summary
```

## Route and cue regression checks

The home dashboard and windscreen share the same turn, mirror check and hazard state. The forward ribbon ends before the rear of the leading car or the destination, whichever comes first. A hazard temporarily replaces the directional arrow. Hidden crossing uses the line from the camera to the pedestrian’s centre against a rectangular footprint for the parked SUV. It ignores window transparency and partial visibility. All clearances and timing choices are illustrative.

| Check | Scope |
| --- | --- |
| `ar-route-audit`, `ar-route-player` | 24 home views sampled every 0.25 m over 660 m. Straight-road traffic and camera-car footprints in four modes, HUD bounds, repeat crossings, 20 crossing variants, six original scripts and 28 concept sketches. Browser checks include forward and reverse seeks, dashboard and HUD labels, gallery access and junction exits. |
| `ar-turn`, `ar-junctions` | Turn geometry, bridge clearance and actual road surfaces in both directions for gallery cases 02, 03 and 06. The side streets continue past the end of the displayed manoeuvre. |
| `ar-highway-clearance` | 34 highway traffic cases plus merge, exit and interchange at 60 Hz. Includes the full 60-second ramp approach and departure and the road underneath the exiting car. |
| `ar-clearance`, `ar-sequence` | Changing rail openings, cached layouts, interchange supports, construction lifetime and custom sequence geometry. |
| `ar-presentation`, `drive` | Stable fixed cue positions, separate caption rows, display faults, detection switches and original study assignments. A false alarm has no physical footprint. The operator can still deliberately simulate a misplaced or missed cue. |

The 28 five-second concept sketches use the gallery’s 3D cockpit by default. They remain outside participant runs, results and exports. Use **Scenarios → Concept sketches** to play or expand a loop. Switch to **Original sketch** to compare the same time point and display settings. The 3D version anchors roadside objects to the pavement and adjusts the approach speed or distances where the diagram compresses them. Only steering authority is scripted. The hands and steering display illustrate the concept and provide no evidence of participant actions or pedal authority. The `ar-sketch-frame` and `ar-sketch-cockpit` checks cover timing, scene geometry, controls and isolation from study state. Their turn and exit previews end on approach. A detected conflict suppresses a turn arrow. Use the 30-second 3D junction studies to see the vehicle complete the manoeuvre.

## Validation still required

These checks use synthetic inputs and browser automation. There were no human participants, road tests, optical measurements, physical phones, live sensors or head-up display hardware. Real-world attention, comprehension, crash risk and safety benefit remain untested. The next step is a consented, stationary pilot with independent stimulus labels, an extra practice scene, explicit exposure criteria, calibrated display timing and review of missed or delayed frames. See the [evidence notes](ar-evidence.md) before choosing an experimental contrast.
