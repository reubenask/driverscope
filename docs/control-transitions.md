# Control transitions

Open **Illustration → Driver mode → Dynamic driving**. The mode button shows the current selection, such as **Manual**. To edit the plan directly, open **Tools → Interaction & HMI → Control transitions**. Both entries use the same temporary workspace. Closing the layer restores the homepage camera, playback and drive. Reloading the page clears the transition workspace.

In **Drive**, choose a second camera or focus one view alongside **Workload**. [Compare views](flexible-views.md) explains how to restore the layout. Keep **Road** visible to report hazards. Takeover prompts stay available when the road is folded.

## Journey designer

Choose **Set up → Journey designer** to build a continuous route using the existing driver and gallery. The web edition also accepts `?transitions=designer` to open the editor and `?transitions=journey` to open the six-section drive.

1. Select a section to change its event, road, weather, target speed or traffic pace. Choose from the 78 gallery scenarios, including repeated events. Drag a handle or use its arrow keys to reorder events. Distances stay attached to the positions in the list.
2. Choose manual-only driving, retain the current mode, offer support to the driver, or schedule a change. The suburb requires manual driving. An offer expires when the section ends or conditions no longer permit it. Accepting, declining, ignoring and overriding have distinct records.
3. Set AR independently. Options include a low-contrast or unavailable display, a one-second cue delay, a misplaced marker, a missed detection or a deliberately incorrect steering label. The dashboard shows the simulated control roles. An automation sensor fault is a separate setting.
4. Under **Driver behaviour & competing cues**, try a scripted glance, a hand or foot moving away, an exit prompt or a competing message. A negative offset starts before the event. Timing is clipped to the section. These poses show possible behaviours. They provide no measurement of readiness, gaze or exertion.
5. **Save route** stores only a versioned JSON recipe. Use **Open route** to reuse it. **Load drive** applies the current draft. Save an edited route before leaving Set up.

| Starting point | What to try |
| --- | --- |
| Journey designer | Start in the suburb. Accept the highway offer between 32 and 55.1 seconds. Inspect low contrast inside the tunnel. At 91 seconds the roadworks prompt a takeover. Complete it to reach the two city events. |
| Competing cues | A planned switch starts conditional driving. Compare the exit cue and scripted downward glance at the 53-second request. |
| AR failure & recovery | Check the dashboard against a conflicting cue and then a blank display. Take control at the 67-second sensor fault. A fresh offer appears at 83.4 seconds on the original timeline. A late response delays that offer until the driver actually reaches the next section. |

The journey has 2–10 sections. The first event is at 60 m. Each gap is 100–1,200 m between event stations, with a section boundary halfway between the two. The destination is 54 m beyond the final station. Speed changes, braking and dwell periods use an illustrative distance model. Traffic pace adjusts the speed target. The model retains a shared lane layout through changing scenery. Gallery junctions use approach bends on this road. Use an individual full clip for a complete junction manoeuvre. The separate two- or three-event AR gallery builder still allows 30 m spacing.

**Steer** returns lateral control. **Brake** or **Accelerate** returns speed control. The buttons simulate inputs while the route sets the path and speed. During a request, returning just one axis leaves the deadline running. **Take control** or **T** confirms both. A missed or incomplete takeover can trigger a simulated stop. Taking control during braking preserves the current position and speed. At standstill on a shared road with route remaining, select **Resume manual** and press Play to continue. If the route has ended, rewind or start a new attempt.

## Inspecting the evidence

**Report hazard** or **R** records a button action against the most recent submitted road frame. **Check understanding** records role judgments with optional confidence, hazard type and cue recall. In **Review**, the table separates objects in the simulation, detections, displayed markers or lines, forward-view opportunities, overlapping cues and button reports. A repeated object appears once per column per section. Select a time to inspect a sampled frame.

**Frame CSV** and the simulated study snapshot preserve submitted frame changes, a roughly 10 Hz sample during playback, and individual reports. The browser submission clock differs from the simulation clock. Group timing uses consecutive submitted frames of the current section's object group. Pausing, gaps and seeking interrupt timing. A group can include occluded or peripheral objects. This interval is neither a validated reaction time nor evidence of attention. Forward-view eligibility uses projected size, field of view and modeled occlusion on individual frames. It imposes no minimum viewing duration. A dash means no qualifying record. Missing observations, skipped sections and absent markers cannot establish a missed hazard.

**Review → Road, detection & driver reports → Compare displays** opens a read-only replay of the inspected drive. Switch at the same instant among the original display design, takeover priority and no AR. Takeover priority keeps the hazard line and suppresses marker labels and extra cues during the request. The takeover alert remains available. Road motion and driver inputs stay fixed. This comparison cannot predict a person's response to the alternate display. Entering a different control command after rewinding discards superseded later records after confirmation when applicable.

## Workload sources

**Drive → Workload** separates visual workload (VWI) and the three regional PWR components. The fictional driver is the default. **Test an AR assumption** lets you specify a pupil shift in millimetres and percentage changes to regional movement indicators while AR is enabled and available. These assumptions change inputs before scoring. The prototype assigns no benefit or penalty to a cue, display policy or takeover by itself. Use complete two-second intervals when comparing phases. The example requests align to whole seconds. An edited route can leave a two-second response without a complete interval.

**Local metrics file** accepts one participant aligned to simulation seconds. Download the fictional JSON under **Input format and alignment**. Supply explicit units and logged allocation, use null for unknowns and omit missing seconds. The avatar, poses, gaze guides, weather and control roles remain simulated. Higher automation profiles, stops and unknown or conflicting allocations cannot supply recorded workload estimates.

- **Four matched conditions** uses the original VWI and regional PWR calculations with aligned Manual, ACC, LKA and NOP inputs and supplied pooled scales. An unavailable eye or body input can leave its own result blank. Other usable regions remain available.
- **Single trajectory** plots a selected one-second observation over the latest 60 completed seconds, with gaps. In each row use `observation` in place of `conditions`, or fill just the recorded condition and leave the three others null. The raw trace remains available without calibration. Review the quality label even when there is a visible raw point.
- **Independent reference** is optional. Supply `scales` and a `reference` header containing `kind: "independent"`, matching provenance and `centers` for V, head, upper and lower in the model indicator order. The physical indicators use log(1 + two-second mean). The app fixes means and positive pooled standard deviations at import and displays the average signed standardized deviation per component. Reference independence and calibration quality require researcher verification. This separate contrast cannot replace a missing matched condition.

### Eye data quality

Set the two cutoffs before analysis. The provisional defaults require at least 80% valid scheduled eye samples per second and at least three usable 200 ms pupil bins out of five. These choices allow limited sample loss while requiring a majority of bins over the second. They are adjustable screening assumptions for exploration. Validate them against the device and task, then check sensitivity. Reporting sample loss and screening invalid inputs follow the principles in [eye-tracking reporting guidelines, item A12](https://pmc.ncbi.nlm.nih.gov/articles/PMC11225961/) and [pupillometry preprocessing guidelines](https://pmc.ncbi.nlm.nih.gov/articles/PMC6538573/). Neither source establishes these particular cutoffs.

Set `eyeHz` to the scheduled sample rate. The example uses 100 Hz. Each usable bin needs at least one distinct valid sample, so 1% of 100 samples cannot support five bins. The whole-second fixation fraction cannot exceed valid coverage. Unknown coverage, missing channels or inconsistent counts interrupt visual scoring. Adjusting cutoffs re-evaluates the whole trace without changing the original observations or the thesis equations.

**Live input → Stream example** feeds fictional completed seconds. **Listen in this tab** opts into a local adapter. It listens for the `driverscope:workload` event on the same window. An adapter sends a `start` detail with the example header excluding rows, successive `second` details each containing one `row`, then an `end` detail. The interval [t, t + 1) must have ended, and the drive clock must be earlier than t + 3. Rewinding stops input. The app opens no sensor or network connection. Device timestamps and alignment need independent verification.

When using either local input path, only the observed workload timeline is available. **Save scores & audit** exports a separate local JSON file with provisional estimates, one-second observed summaries, calibration, optional reference contrasts, thresholds, coverage, valid counts and reasons for unavailable measures. Treat this file as research data. The simulated study export and hypothetical replays are unavailable. Switching sources, loading a new drive or closing the layer clears the local input. Verify any real deployment against consented laboratory data first. No hardware validation is implied.

## Suburb to highway with AR

Choose **Set up → Starting point → Suburb to highway · AR → Load drive** or open [the commute](https://reubenask.github.io/driverscope/index.html?transitions=commute). Press Play. The same driver, wheel, instruments and road clock continue across the whole drive.

| In the default example | What you can try |
| --- | --- |
| Suburb, from 0 s | The driver steers, controls speed and monitors the road. Look for the pedestrian around 10 s. A request for assistance here is declined, even for the future concept. |
| Highway, at 24.1 s and 150 m | The script requests conditional driving. The dashboard shows who actually took control. Look for the overtaking car around 34 s. |
| Fog ahead, at 37 s | Take control or let the six-second countdown expire. If the driver responds, the drive continues to slow traffic in fog. Otherwise the simulated car brakes to a stop. |

In **Set up**, choose **On highway entry** to try any mode, including staying in manual. A specific mode request timed exactly at entry takes precedence. The entry follows the start of the second leg, halfway between the first two event stations on the 100 ms road clock. Changing the gap moves the boundary. An over-road sign may sit beyond a junction to leave the crossing clear. The original gallery speeds and distances are illustrative. A highway setting does not imply highway-speed traffic.

**Windscreen AR at start** sets the initial display. The AR menu above the road switches between off, line only, one marker or all eligible markers during playback. The dashboard and the separate takeover alert remain available with AR off. Changing the display preserves the control allocation and workload windows. Seeking restores the setting at that time. Changing it after a seek leaves later recorded changes in place. Review flags edits made after rewinding. Study JSON retains the original display setting at each driver command and check-in. Matched response replays retain display changes on the simulation clock.

**Review** separates the road, AR setting and actual mode. CSV and Workbench include the selected settings at event and sample times. A selected setting cannot establish which objects were detected or seen. No workload effect is assigned to an AR choice. The illustrative workload signals have no measured response to the display.

## Try the same drive twice

1. In **Set up**, select **Fog ahead** and **Load drive**. Press Play. Manual changes to combined support at 5 s, then conditional driving at 10 s. Both systems steer and control speed. The responsibility for road monitoring changes.
2. The example announces a limit at 15 s. At 21 s the weather switches to fog. Press **Take control** or **T** during the countdown. On returning to clear weather, support becomes available. It stays off until requested.
3. Choose **Review** and export the study if you want to keep it. Choose **New attempt**, press Play and leave the request unanswered. Compare the braking and stop with the earlier response.
4. Try **Driver chooses** for a drive with no scheduled mode changes. Use **Change mode** while it plays. **Three scenes on one road** demonstrates changing weather and event spacing.

The clock is simulated. Seeking, pausing, browser performance and repeated exposure affect the experience. A timestamp difference between a request and a button press cannot establish real reaction time or stable control of a vehicle. An operator can inspect past events and return to Review without discarding later entries. Entering a new command after rewinding can replace later responses with confirmation.

## Four separate responsibilities

| Mode | Steers | Controls speed | Watches the road | Handles a limit or failure |
| --- | --- | --- | --- | --- |
| Manual | Driver | Driver | Driver | Driver |
| Steering support | System | Driver | Driver | Driver |
| Pedal support | Driver | System | Driver | Driver |
| Combined support | System | System | Driver | Driver |
| Conditional driving | System | System | System | Driver on request |
| Automated driving | System | System | System | System |
| Fully automated driving | System | System | System | System |

The last mode is a hypothetical broad operating capability. It ignores ordinary environmental exclusions. The manual-only suburb still applies. Sensor faults, unknown sensor health and emergencies still matter. Pedal support uses the strict task allocation in this workspace. The original homepage lane-correction illustration remains available in its fixed mode.

## Designing a drive

Choose an existing gallery thumbnail to change scenes. A single scene uses the original 30-second trajectory. For two or three distinct scenes the existing event builder places the encounters 30–500 m apart on a shared city, highway, country or suburb-to-highway road. These distances separate the event triggers. Full junction geometry and turns belong to the original individual scenes. Each scene can have its own weather. Between events, physical weather blends over the middle 60% of the distance and the operating category switches halfway. In a single scene an explicit block weather override takes effect at the block boundary.

Add a change to split a time block. Drag an edge, use arrow keys on the edge, or type a whole-second start time. Each block can request a mode or keep the current one. Mark a boundary **Known in advance** for a forecast. Open the operating conditions to inject a sensor fault, missing lane paint, an emergency or a change in map coverage. The visibility, markings, roadworks and map overrides are experimental assumptions. They do not generate new geometry. Gallery roadworks use approximate station ranges. The control model samples scene changes and speed limits at 100 ms intervals.

Both the weather list and the minimum visibility must pass. The default illustrative visibility values in metres are clear 800, cloudy 600, windy 500, rain 220, snow 120 and fog 55. Missing required evidence prevents engagement. A refusal preserves actual control. A driver takeover blocks later scheduled reactivation until the driver explicitly requests another mode.

## Request and stop logic

The example uses six seconds of advance notice and a six-second response interval. A planned request ends at the earlier of its response deadline and the operating boundary. An unexpected loss starts its own response interval. A manual command at the deadline still counts. If the driver does not respond, the simulated fallback takes both axes and uses a nominal deceleration of 3 m/s². An immediate emergency during supported driving bypasses the countdown. System-managed modes handle the stop without a mandatory human response. The existing warning sound is optional and muted at entry.

On a shared road, simulation seconds govern inputs and deadlines. The integral of speed gives distance, which selects the corresponding authored road frame, hazards, section and operating conditions. Braking, a stationary hold and return to manual delay future route events without moving their stations. The default recovery ramp accelerates at 2.1 m/s² until speed and station match the original trajectory. A nearer mandatory stationary event or destination can require stronger braking. The event record includes the effective deceleration, road time and distance. A legacy drive that ends while moving can continue its last stretch through a pending request or stop. Existing road objects keep their final world stations. A fixed single-scene clip has no shared odometer and retains its original playback timing. These are research illustrations, with no physical vehicle or validated fallback.

**AR failure & recovery** gives a reproducible check. With no input, braking starts at 73 s at 85.0138 km/h. The vehicle stops at 80.87165 s after 92.9443 m. Take control at 78 s instead to resume from 31.0138 km/h. The next offer then arrives at about 85.75 s.

## Reading and exporting a run

- **Check understanding** records the four reported roles and optional confidence at one instant. Review counts fully correct reports, any incorrect answer, any unsure and any unknown out of all check-ins. A mixed report has at least two of the latter three flags, which can overlap. Confidence applies to the whole check-in. The descriptive ≥80% indicator uses only incorrect check-ins with a rating in its denominator. The current controls and dashboard are visible before this voluntary check. This is an exploration tool and does not provide a blinded comprehension test.
- **Workload** shows the existing fictional D01 matched-control signals. Whole-display VWI uses four eye indicators. Regional PWR uses head, upper and lower body signals. The estimates use the most recent six seconds, with at least two complete seconds required. Each allocation change starts a fresh segment at the next whole second. Physical estimates update on two-second boundaries. The template repeats every 38 seconds. No estimate is produced during an automatic stop.
- Driving modes with both actuators under system control use the combined-support signal template. This does not estimate a person's response to automation or weather. The illustrative wheel and shoe poses follow the road script. They are independent of the fictional eye and body data used for scoring. No personal records, physiological observations, hardware or subjective workload ratings are required.
- **Review** aligns actual roles, explicit check-ins and workload estimates. A five-second window before each event excludes the event time. The next five seconds include it and exclude the end. Each physical endpoint counts once. Gaps remain missing and partial windows are labelled. No causal or inferential comparison is performed.
- **Event CSV** contains the event journal, reports and one-second samples. **Study JSON** preserves the recipe, inputs, decisions, assumptions and summary. **Open in Workbench** transfers that simulated study to another tab on the same web origin. The receiving tab removes the temporary copy after validated import. Save JSON for later use. The four fixed-condition comparisons leave higher automation and system stops unassigned. Workbench also preserves the snapshot through its Excel round-trip.

## Comparing takeover workload

Open **Control transitions → Review**. Choose **2 s**, **5 s** or **No response** to include or remove scripted outcomes on the same drive. Enter a delay in seconds and select **+ Add** to try a custom time. Compare the selected outcomes for one phase or use **All phases** to see each response across time. **Reset** restores the suggested delays for this request. **Replay** opens a read-only view from three seconds before the request. **Back to comparison** restores the original playhead and journal. **Try this drive** starts at the beginning so you can make your own choice. A direct link ending in `index.html?transitions=compare` opens the example.

For each request, the comparison uses three intervals.

| Phase | Start | End |
| --- | --- | --- |
| Before | Up to 5 or 10 seconds before the request | Request |
| During | Request | Manual confirmation or automatic braking |
| After | Confirmation or braking | Up to 5 or 10 seconds later |

The intervals are half-open. A partial drive or another request can shorten them. An unanswered request stays pending until an actual timeout occurs. A confirmation at the deadline is on time. An override after braking has started is late and ends the braking interval. A restart after standstill is separate. An emergency can interrupt a request. A system-managed stop without a request does not count as an unanswered request.

The signed scores use the existing four-condition calibration on complete, non-overlapping two-second blocks. Before and After use the grid starting at the first whole second of each mode. During uses the first whole second at or after the request as the start of its first block. The same one-second signal data and matched calibration are used throughout. Earlier exports with a mode-only grid are unchanged. Any block crossing a phase or mode boundary is excluded. The VWI is for the whole display. Head, upper-body and lower-body PWR remain separate. **Change from before** preserves each row's baseline and subtracts it from the During and After means. A dash indicates an unavailable estimate. Braking and standstill have no workload source. The simulator still reports braking time, initial speed and observed standstill.

For **Fog ahead**, the request occurs at 15 s with a deadline at 21 s. The simulator plays these examples on one road with matching weather and inputs before the request.

| Response delay | Event | Complete waiting blocks |
| --- | --- | --- |
| 2 s | Manual at 17 s | 15–17 s |
| 5 s | Manual at 20 s | 15–17 and 17–19 s |
| No response | Braking at 21 s and standstill at about 23.47 s | 15–17, 17–19 and 19–21 s |

A 5 s wait contributes four seconds to its estimate. Partial seconds and incomplete blocks are excluded. A short request may have no complete block. Differences between means can arise from window length alone. The same illustrative manual signals restart at takeover, so After scores can match across different delays. This example cannot establish a person's response to a hazard.

You can add a positive delay up to the current response deadline, in hundredths of a second. For a shorter deadline the suggested times are limited to that interval. An exact-deadline response counts. Emergency interruptions are kept distinct from a timeout. Replaying a scripted delay never changes the current attempt.

**Whole phases** describes each outcome over its own intervals. **Matched time** uses a prespecified interval of 2, 4, 6 or 10 seconds starting at the request. Each component uses the intersection of complete two-second blocks with identical elapsed boundaries and a valid value in every selected case. The panel lists included times and counts, flags partial coverage and leaves an empty intersection unscored. Elapsed time can span different allocations. Inspect the trajectories to see where roles differ. In Fog ahead the first two seconds give the same VWI (−0.091) in all three scripted examples. A response at +1.75 s leaves no common complete first block.

The trajectories stop at +10 s, the next request, braking or the available end. The transfer summary distinguishes first control input, each axis returning and full transfer. An already retained axis has no return time. Stabilization is unmeasured. Conditional and higher modes reuse the NOP template, and manual control restarts its template. These examples cannot identify AR effects or causal workload changes.

**Comparison CSV** follows the selected view. It includes case IDs, actual time support and counts by component, missing reasons, trajectories and transfer times. **Study JSON** and the Workbench handoff keep the actual attempt and a separate selected comparison snapshot. The rolling event table still uses five-second windows around individual events.

## Future validation

Separate participant-only study controls, independent operating-domain profiles, a verified sensor bridge and a controlled comparison of competing AR designs remain future work. Before drawing conclusions, validate event alignment and display timing on the target equipment and pilot the protocol with consent.
