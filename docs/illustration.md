# DriverScope 360° · E-Class sedan study

See the [feedback audit and methods](../V5-AUDIT.md) and [replay benchmark and v5 lab guide](../V5-REVIEW.md). Select **Tools → Scenarios → Synthetic drivers** and choose **Original** to export the fixed script or choose a profile and seed to replay a generated example.

[Open DriverScope](https://reubenask.github.io/driverscope/) on a phone, tablet or computer with a WebGL 2 browser. Press **Play** to begin. The viewer is a scripted demonstration and uses no webcam or live driver data.

The public web edition loads the models from this repository. Its **Vehicle** panel includes a rendered portrait. The original reference photograph, studio files and video exports stay in the local project.

For offline use, run `npm ci` and `npm run build`, then open **DriverScope.html**. If you have the studio ZIP, extract it first. To update the Pages site, run `npm run build:pages` and commit the regenerated **index.html** alongside your source changes. Pages serves the root of the main branch.

## Home view

Use **Inspect** on the left to frame a body part. Open **Driver signals** on the right for the live readings. The panel starts folded unless the URL includes `?signals=on`. **View** opens with a 360° auto-rotate switch and two folded groups. Choose **Camera views** for camera angles and split view. Open **Body close-ups** to switch between details without reopening the panel. **Whole driver** returns to the full figure. Play, pause, scrub or drag while the panel stays open. Tap the group again to fold it, or use **View**, × or Escape to close. On phones the panel temporarily folds Driver signals and restores them on close. The mode button shows the current choice, initially **Manual**. Open it for all four driver modes and a check beside the selection. **Warnings** sits next to it in all four modes. The **Layers** gear sits beside the tracking legend.

Open **Tools** in the top right and [choose one of the five topics](../README.md#tools). Review run & export, 4K presentation, Vehicle and Help remain available below the topics. The clock beside Play also opens run history.

## Replay a drive from CSV

[Open the synthetic 360° replay](https://reubenask.github.io/driverscope/?replay=synthetic&time=2) or choose **Tools → Signals & replay → Drive replay → Play example**. To try the import, choose **Download CSV** or save the [example file](../examples/synthetic-drive.csv), then choose **Import drive CSV** or drop it in that window. Files stay in this tab. The offline edition includes the same example.

The example has 481 samples at 20 Hz over 24 seconds. Look at the right hand at 7 s, the pedal transfer at 9 s, the first brake press at 10.5 s, the left hand at 14.5 s and the second brake press at 21 s. Tap a reading to frame that body part, drag to orbit or switch to split view. Previous and Next step to adjacent samples. Select the replay name to jump to a time, change files or end replay. The prior drive returns paused.

```csv
time_s,steering_deg,left_release_pct,right_release_pct,accelerator_pct,brake_pct,foot_to_brake_pct,speed_kmh
```

Use the columns in this order on one elapsed-time clock. Start at 0 s, increase strictly and leave no gaps longer than 0.25 s. Use 2–50,000 rows, at most 30 minutes and 4 MiB. Wheel rotation is −10° to +10°, positive right. Speed is 0–300 km/h. Each hand moves from 0% on the rim to 100% in the lap. This manual example requires a centered wheel while both hands are off. Each pedal travels 0–100%. The right foot moves from 0% at the accelerator to 100% at the brake. Both pedals must be released at both ends of each transfer step.

[Watch three right-hand releases](https://reubenask.github.io/driverscope/?replay=one-hand&view=torso&time=2) or import the [one-hand example](../examples/synthetic-one-hand.csv). The optional ninth column `steering_owner` takes `driver` or `system` at each capture. Eight-column files assume driver steering. The value holds until the next sample. System steering keeps a resting hand steady and allows the wheel to turn with both hands off. In both formats, the driver operates the pedals. Steering authority is independent of hand position. The run history export contains additional diagnostic columns and has a different format.

The player interpolates the supplied values linearly. One clock drives every camera, the controls and the readings. The model calculates joint positions and foot lift, keeps the left foot on its rest and simulates head motion, gaze and blinks. Mode and warning controls are suspended during replay. **Signal timing** retains its separate format for independent streams and can also open a complete drive CSV in this player. No live hardware, measured joint tracking or warning validation is involved.

## Review a drive

[Inspect a stopped vehicle from the driver’s seat](https://reubenask.github.io/driverscope/?view=cockpit&mode=Combined%20Support&warning=hands&weather=Day&inspect=stop). Choose **Emergency stop** on the event row or drag the timeline to 29 seconds. Speed should read 3.6 km/h. At 30 seconds the vehicle is stationary. Switch between **Driver’s eye** and **Upper body** without moving the clock.

Select the **clock** next to Play to open **Run history**. Choose a timestamp, replay the sequence or export **This run CSV**. The emergency event row replaces the standard chapters for the short drive. A continuous drive keeps the weather controls. The Previous and Next buttons step through recorded emergency stages on the short drive.

- Scrubbing restores the mode, hand contact, gaze, intervention and held brake. A driving input made in the past replaces later events. Camera changes only reframe the view.
- **Play** at the end replays the run. **Restart** starts a fresh drive in the selected mode. **New drive** clears the run and returns to zero paused. Reloading or replacing the driving scenario clears the in-memory history. Save your CSV first.
- The 360° CSV reconstructs the timeline from zero through the furthest reviewed point at 10 Hz with exact event times and one endpoint. A jump includes the intervening simulated samples. Speed is in km/h, travel from brake onset in metres, angles in degrees, pedal commands and physical travel in percent. The hazard flag describes activation throughout the flash cycle. Actual display phase follows wall time, so lamps can continue flashing while paused.
- Warning checks use a 60 Hz simulation clock plus exact input instants. A response made on a braking frame can return steering. The existing intervention retains brake authority. With overlapping lapses, the urgent cue may differ from the earliest deadline that triggers braking.
- **Interaction & HMI → Who is in control** runs a separate matched exercise. **Fixed mode CSV** applies one mode to all 380 samples. **This run CSV** includes switches after Play, from zero to the latest reviewed instant, plus changes between 10 Hz samples. Before Play, choosing a mode sets the initial condition. Each exercise specifies its own rule for the stop.

## Seating, visibility and signal tools

Open **Tools → Seating & posture** or press **E**. Driver visibility and Gaze analysis also have direct entries in **Cameras & visibility**. The main viewer pauses while the experiments use their own copy of the final eight seconds of the stop. Close with **Esc** or the × to return to the original view and playback position.

- [Driver visibility](https://reubenask.github.io/driverscope/?experiment=visibility&time=31.6) checks 12 target points on the illuminated rim from each eye. Try a 55° turn, lower the eye origin or change the seat position. **Sightlines CSV** exports points, gaze angle, geometry and blockers. The height offset moves the optical origin rather than scaling the driver. Light presets illustrate appearance. Clear paths cannot establish that a driver noticed a cue or that the cue was legible.
- **Driver visibility → Gaze analysis** opens a separate 38-second scripted replay. Under **Views**, choose **Driver’s eye**, **Observer** or both. **Restore** brings back both cameras. Toggle **Gaze data** to fold the readouts and tables while keeping the timeline. Drag and zoom each camera independently. **Expand** enlarges the workspace with your current choices. Scripted areas start on each time you open Gaze analysis, so both visit and fixation timers are visible. Select **Areas on** to switch to free gaze or **Show areas** to restore visit tracking. Append `?experiment=visibility&study=gaze&time=5.45` to the viewer URL to start at the rearview check. Switching back to Sightlines restores the separate stop timeline and setup.
- In **Tools → Scenarios → Environment & weather**, use **Driver view** above the road to choose the full body, upper body or legs and pedals, individually or in pairs. Try **Full + pedals** while watching the speed readout. The corner buttons focus one pane or hide it. Select the split icon to return to the previous pair. **Camera view** shows the simulated sensor lens separately. A comparison of sensor setups keeps both lenses visible.
- [Posture](https://reubenask.github.io/driverscope/?experiment=posture&time=32.52) switches between two editable setups at the same instant. Copy the current setup into the other slot to vary a single setting. Adjust the backrest and forward lean independently, hold the lean or use it only during braking, and select no added pad, lumbar or full back support. The backrest and wheel cues illustrate a possible response to a lean of at least 5°. No forces are measured.
- [Seat fit](https://reubenask.github.io/driverscope/?experiment=fit) scales the torso and limbs of a schematic driver from 155 to 195 cm. Adjust the head restraint vertically and horizontally or move the head back. The pad offset is positive when the center is higher than the modeled head center. The head gap is the estimated horizontal clearance. **Match pedal reach** shifts the seat to keep the same modeled spare leg reach as the 175 cm reference. It does not recommend a driving position. A shortfall means that the diagram cannot reach the nominal brake position, although the pedal animation still runs.
- [3D driver](https://reubenask.github.io/driverscope/?experiment=driver) lets you orbit the fixed reference mannequin. The rig supports seat travel from 20 mm back to 35 mm forward. Larger diagram offsets are limited to this range in 3D. Arm and leg solvers keep contact with the controls.
- [Over time](https://reubenask.github.io/driverscope/?experiment=period) compares time leaning at least 5° from the backrest, mean torso tilt and mean head gap across a hypothetical session. Each interval uses one eight-second stop with the initial pose for the remaining seconds. Lean is a chosen input. Changing a pad alone does not predict a health or comfort outcome.
- [Compare cameras](https://reubenask.github.io/driverscope/?lab=cameras) includes **Placement sketch** for four possible camera positions. Choose **Camera coverage** in the same Tools group to test 3D sightlines.
- [Signal timing](https://reubenask.github.io/driverscope/?lab=sync) includes **Twin signals**, which simulates a delayed camera, pedal position, speed and deceleration. Toggle channels or align by capture time. This is a separate timing example with the scripted foot path and no connected devices.

The **Posture CSV** export contains both setups, their session summaries and the scripted 30–38 s clip sampled at 100 Hz including both endpoints. The time samples describe the animation. The diagram uses simplified geometry and has no validated force, pressure, safety or clinical model. Edits stay in the current tab until reset or reload. The app does not read sensors or upload session data.

After building, run `node tools/check-seat-fit.mjs` and `node tools/check-experiments.mjs` to verify the rig and the interactive experiments. The second check uses Playwright and also accepts `--live` for the Pages deployment.

### Simulated gaze

The trace and **Gaze CSV** use 3,800 half-open 10 ms intervals. Horizontal and vertical angles and the fixation filter use a fixed reference eye at (0, 1.115, −0.02) m. Positive X points left, Y up and Z forward. The observer ray starts at the animated eye and the driver camera follows the head. Camera movements never change the exported target or events.

A fixation can begin before an area visit. At 5.45 s the mirror fixation totals 0.98 s, of which 0.97 s overlaps the visit. When you select a fixation, the image shows its midpoint and the durations stay at the original inspection time.

The illustrative filter groups open-eye samples with a change in direction of at most 10°/s for at least 100 ms. Its ring shows elapsed time within the precomputed fixation. **Show areas** adds approximate outlines and labels from the script. A visit is one uninterrupted run in a named area while the eyes are open and settled. Transitions, blinks and sustained closure interrupt visits. Free gaze omits area and visit assignments. Closed-eye intervals have no target or fixation. The study uses no recordings, pupil measurements or live tracker. It cannot establish that a participant noticed or understood an object.

With areas on, **Area totals** counts visits and distinct fixation IDs separately for the road, each mirror and the dashboard (Instruments in the CSV). Counts start at the first overlapping sample. Only elapsed samples with both a fixation and an area contribute fixation time. The bars show each area's share of mapped fixation time.

**Visit history** lists visits up to the playhead, newest first. Filter by area to review individual visits. Each row shows the visit start, elapsed duration, number of overlapping fixations and their summed time inside the visit. For example, the first road visit lasts 2.15 s and includes three fixations totaling 1.87 s. The remaining 0.28 s is movement within the same area. Seeking and replaying restore the counts and durations at the selected time.

Select any visit to pause and inspect the fixations observed up to that instant. Each row uses the fixation ID from the CSV and the duration inside this visit. Selecting a fixation moves both cameras to the middle 100 Hz sample of that interval. Angles describe the simulated target from the fixed reference eye, relative to straight ahead. A marker indicates a point on the scripted target plane, without identifying a real object. **Visits** restores the previous time, playback state and filter. **Play** continues from the displayed sample.

An example link with `?experiment=visibility&study=gaze&time=5.45&visit=1&fixation=2` opens the second fixation of the first road visit, with 5.45 s as the history cutoff and return time.

Run `node tools/check-gaze-study.mjs` for the event and CSV checks. After building, `node tools/check-gaze-view.mjs` checks synchronized playback and independent camera control on desktop and emulated phones.

## Inspect the driver

The **DriverScope** icon and name open the default 360° home view and restart the simulation. In landscape full screen, tap the arrow beside **Tracking** at the bottom right. Choose **Gaze** alone or combine **Arms** and **Legs**. **Eyes** controls the iris markers and **Hands** controls wheel contact markers. Options depend on the view. Tap **Clear** to start a new selection or **All** to show everything available. Tap outside the picker to dismiss it.

The **Tracking** switch starts off. It hides and restores your full-screen selection without changing the main viewer. Until you customize the selection, switching on uses your checked **Layers**. Choosing a subset hides target captions so you can isolate the selected marks. **All** brings the captions back wherever they fit, if enabled in Layers. The full-screen selection lasts until the page reloads.

**Landscape full screen on phones.** Turn the phone sideways and tap the four corners at the top right. Tap **Full body** beside the exit button to choose Full body, Upper body, Head, Eyes, Arms, Hands, Legs, Pedals or Driver’s eye. The button shows your current view. Tap another view to switch again or tap the same menu button to dismiss the list. Switching views keeps the same playback time and driving mode. You can also pause and examine the same moment from several views.

Choose **View → Camera views → Split view** or tap **Split** in landscape full screen. [Open a three-camera stop](https://reubenask.github.io/driverscope/?view=split&mode=Combined%20Support&warning=hands&weather=Day&inspect=stop). Press Play to replay it. The upper camera follows the modeled head from between the eyes, framed to include the road, hands, wheel lights and dashboard arrows. This is a simulated head-relative view, independent of eye rotations and blinks. The road can move out of sight when the driver looks down or turns. Tap **Driver’s eye** for a steady forward road illustration and **Road only** to return.

All three views share one clock. The upper body and pedals appear side by side in landscape and stack on narrow upright displays. Drag, pinch or tap **360°** in either lower view to adjust just that camera. Double-tap a view to reset its angle and zoom. Tap **Single** to return to your original camera or use the body picker for a different view. The split link fills the tab. Browser full screen requires a separate tap.

Drag the **horizontal divider** below the road to resize both lower views together during playback. Double-tap the handle to restore the starting height (45% in landscape, 38% in the stacked layout). Keyboard users can focus the divider and use ↑ or ↓, hold Shift for larger steps, or press Home to reset. Each layout remembers its size until the page reloads. If the controls are hidden, tap a lower view to bring them back.

[Try the rain example](https://reubenask.github.io/driverscope/?view=orbit&event=Rain&minutes=10&after=300&elapsed=298&response=modeled&mode=Manual&signals=off). Enter landscape full screen, select **Split** and press **Play**. The drive opens at 04:58, two seconds before the rain begins. Watch the speed and pedal motion as the simulated driver eases off the accelerator. Choose **Weather only** outside full screen to keep the original driving pattern during the same change. The 38-second script also works with fixed weather or a replay. Studio uses a clear daylight illustration above the unchanged studio lighting.

Drag to rotate, pinch to zoom, or use **360°** to orbit automatically. The tracking picker adapts to the selected body part. Tap the scene to dismiss an open menu, then tap to hide or restore the floating controls. The top-left exit button or turning upright restores your previous panels and keeps the selected view. On browsers that block native full screen the viewer fills the available tab.

On a phone, [open the orbit view](https://reubenask.github.io/driverscope/?view=orbit&mode=Combined%20Support&time=3.7&signals=off) and turn the phone sideways. Press **Play**, then drag or tap **360°**. Use the mode picker to switch between Manual, Steering Support, Pedal Support and Combined Support without stopping playback. Tap the pulse icon on the right for **Driver signals**.

1. Open **DriverScope.html** in a browser and press **Play**. Drag anywhere on the model to look around. Scroll or pinch to zoom. Choose **View → 360° Auto-rotate** to orbit the current selection. Drag to take over.
2. Click the driver or use the **Inspect** icons to focus on the head, eyes, upper body, arms, hands, lower body or feet and pedals. Click **Whole driver** to return. The left arrow in Inspect folds the labels away. Click it again to expand them.
3. Use **D** to toggle Driver signals. The eye image, Wheel contact and Pedal travel headings also select close-ups. **Expand driver** hides both side panels and enlarges the view. **Restore view** returns to the previous panel settings.
4. Open the scenario row beside Repeat and choose a scene. While playing, the simulation continues from that moment. While paused, it holds the pose so you can examine it from every angle. Dragging the timeline pauses the driver. **Braking** starts the eight-second stopping sequence.
5. Click a name or symbol in the legend to hide its line. Click the crossed-out item to show it again, even during playback. **Layers** mirrors your choices and also controls the belt, dashboard camera, seat and cockpit transparency.
6. Press **T** or switch off **Layers → Tracking overlays** for a clean look at the model. The gear stays available so you can restore your previous choices. You can zoom and rotate while playing or paused.

## Watch the steering and pedals together

Choose **Eyes closed** to see the time and simulated distance travelled during the sustained closure. The scenario button keeps the result visible until you rewind or restart. The calculation integrates scripted speed while the animation's lid closure exceeds 65% in this sequence, excluding normal blinks. This is an animation setting. It has no diagnostic meaning.

**Look down** aims through the opening in the steering wheel toward the centre of the instrument display. Run `node tools/check-sightlines.mjs` to check both sightlines against the wheel at 60 samples per second throughout the instrument glance.

On larger screens the graph under **Pedal travel** shows the full 38 seconds of accelerator travel in teal and braking in orange. The cursor follows the simulation. Drag across the graph to pause and inspect a moment, or hover over the main timeline to preview the upcoming scenario. Try **9.5 s** for a light brake press and **33.4 s** for the final stop in progress.

Press **Play** from **Road ahead**. The driver makes small steering corrections in both directions while checking the mirrors and instruments. The angle beside **Wheel contact** is the rotation of the steering wheel from the driver's perspective. The right mirror target sits outside the driver-side cutaway.

The mode button shows the current selection. Choose **Manual** or **Pedal Support** to see the hands turn with the rim. Follow the light center mark through the first right and left turns. The 360° switch moves the camera independently, so you can also rotate a paused pose. Choosing a mode at standstill sets up a new drive on the next Play. Export the completed drive first if you need its history. **Review run → Replay run** replays the original sequence of changes.

- Select **Hands** to compare grip positions. When the driver steers, the fingers follow the rim and the elbows adjust. Releasing both hands in this exercise lets the wheel ease to centre. During system steering, watch the spokes turn beneath steady hands.
- Choose **Feet & pedals** to watch the right foot move to the brake and back during two gentle slowdowns. The accelerator and brake bars follow pedal position. The modeled speed varies with both inputs.
- In **4K presentation**, **Auto camera** gives an over-the-shoulder view of the steering correction around 15 seconds. The final eight seconds still show the full stop.

## Compare camera coverage

[Open the two-camera demonstration](https://reubenask.github.io/driverscope/?coverage=dual&time=19.8) and press **Play**. At 20 seconds the right hand leaves the wheel as the right foot moves from accelerator to brake. Both camera feeds and the 3D model use the same animation frame, including during pause and scrubbing.

### Watch both cameras

Select **Coverage → Dual**. Camera **A** shows the driver's eyes and hands. Camera **B** shows the feet and pedals. Drag either letter on the model to move that camera independently. **Reset** restores both positions. The expand button beside Reset [enlarges both feeds](https://reubenask.github.io/driverscope/?coverage=dual&time=19.8&expand=1). Choose **Back to 3D** or press Escape to return without changing the playback time.

The counters show how many of the four upper and two lower points each camera can see. For example, an amber diamond marks where the wheel briefly hides the driver's right palm during release and return. Teal and orange corner marks follow the accelerator and brake pads under the right shoe. **Landmarks** toggles these overlays. Gaze, grip and pedal percentages come from the simulation and remain available even if a camera loses sight of a point.

### Inspect one camera

Select **Coverage** in the header or press **C**. Choose Dash, Mirror, Pillar or Footwell. The inset shows a simulated 16:9 camera fixed to the vehicle. Drag the main scene to orbit the driver while that camera stays in place. Playback, inspection, steering, pedal movements and hand controls remain available.

- [Trace the right palm from the pillar](https://reubenask.github.io/driverscope/?coverage=pillar&point=rightHand). The wheel blocks the sampled point even though some fingers are visible. Choose **Right off** in the wheel menu to see the sightline change.
- [Watch the right eye during a head turn](https://reubenask.github.io/driverscope/?coverage=pillar&point=rightEye&time=12.7). Press Play or step with the arrow keys. Compare with Dash at the same instant.
- [Watch the right shoe move to the brake](https://reubenask.github.io/driverscope/?coverage=footwell&point=rightFoot&time=31.5). Choose **Feet & pedals** to compare both angles.

Drag the camera icon to move it in the current viewing plane. When the icon has keyboard focus, the arrow keys move it by about 1 cm per step and Shift increases the step to 5 cm. The position sliders give precise control. On smaller screens, use **Adjust** to switch between settings and results. Set the vertical field of view and choose a fixed aim point. **Reset** restores the selected mount. The far edge of the teal cone illustrates its angle at the aim depth. Objects beyond that edge can still be in frame.

Select a result to trace the line from the lens to that landmark. Left and right follow the driver. The six samples represent the eye regions, palms and insteps. A solid dot means a clear sightline, a diamond marks an obstruction and an empty circle means the point lies outside the camera frame. **Field of view** and **Landmarks** toggle the overlays individually. Press **T** to hide or restore both. In **4K presentation**, save a PNG to capture both views and the results together.

These are estimates of geometric visibility. The test checks the camera projection and intersects sightlines with the equipment, a neutral head mesh and approximate body volumes. The transparent vehicle shell is excluded. A visible eye region can have closed eyelids. One visible sample cannot establish that a real sensor would reliably detect a body part. Free placement can move the camera inside an object.

## Change wheel contact

In **Steering Support** and **Combined Support**, the wheel turns beneath the hands resting on it. Both start on the wheel by default. [Try one hand off in Combined Support](https://reubenask.github.io/driverscope/?mode=Combined%20Support&hands=right&view=torso&time=1.62). The supporting hand stays steady in the cabin. The system keeps steering even when both hands are released. Sliding contact is illustrative and does not model force or friction.

In **Manual** or **Pedal Support**, select **Hand off** for the demonstration. From the default view the camera moves above the driver so you can see both hands and the rim. To keep your own angle, rotate or choose a view first.

In every mode, press **H** or click the wheel icon to choose **Both on**, **Left off**, **Right off** or **Both off**. This works in the full-screen split view too. The two hand cards in Driver signals also work as independent switches. A teal marker follows a grip, and an amber marker follows an open hand. Left and right refer to the driver. When changing from one hand to the other, the returning hand reaches the rim first.

Single-hand choices persist through mode changes. **Follow timeline** restores the original right-hand example between 20 and 25 seconds while the driver steers, or both hands on the rim while the system steers. Returning control to the driver ends a **Both off** exercise. Changing contact while paused keeps the simulation clock fixed. Scrubbing restores the choices recorded at that time.

**This run CSV** includes independent `left_on_wheel` and `right_on_wheel` flags plus `left_release_pct` and `right_release_pct` for the animation. Release above 12% counts as off in this model. That threshold describes a pose, not a sensor measurement. For later hardware studies, keep separate timestamps, per-hand validity and steering authority. Missing readings must remain unknown. The current drive importer requires complete rows.

## Automatic response in Pedal Support

Open **View → Camera views → Aerial** to watch the entire sedan from a fixed point above the lane. In landscape full screen choose **Aerial** in the top-left view picker. **Overhead** keeps its existing close view of the driver. This is a scale illustration of the simulated geometry. Each upper dimension is the smallest gap between an outer tyre and the corresponding paint centre across both axles. **Over** marks a crossing. The lower reading gives the vehicle centre offset, steering assistance when applicable and speed. Aerial uses the same position, heading and distance as the main drive, including on rewind. Runs without modeled lane position omit the lane markings and measurements.

Play [Manual](https://reubenask.github.io/driverscope/?view=aerial&mode=Manual&time=7) and [Pedal Support](https://reubenask.github.io/driverscope/?view=aerial&mode=Pedal%20Support&time=7) from the same point. Watch the right edge at 11 seconds and the left edge at 25.5 seconds. For a matched comparison start each mode at zero. A mid-drive switch retains the position and heading reached so far.

Select **Pedal Support** in the main 360° drive. The system controls the pedals and automatically helps the driver steer. One continuous response gently counters drift and strengthens as an outer tyre approaches either line. There is no second selection. The driver supplies the base steering command. **Driver signals** shows **Driver + assist** when a correction is applied. The wheel icon remains available for changing hand contact.

Try [Pedal Support at 10 seconds](https://reubenask.github.io/driverscope/?mode=Pedal%20Support&weather=Day&view=cockpit&time=10) and [Manual at 11 seconds](https://reubenask.github.io/driverscope/?mode=Manual&weather=Day&view=cockpit&time=11). At 11 seconds on the standard drive, the right tyre is about 0.46 m inside the line with Pedal Support and 0.11 m over it in Manual. Manual follows the same scripted drift silently. Review **This run** for the current clearance in either mode.

In Pedal Support, **Warnings** controls the amber indication and chime at 0.50 m clearance or less while moving. Turning off warnings leaves the path unchanged. The small car diagram continues to show position. The chime and light pulse also respect their individual preferences.

The illustration assumes a 3.60 m lane between marking centres, 1.80 m outer tyre span and 2.90 m wheelbase. A 100 m raised-cosine deviation starts at 75 m, reaches 1.10 m and repeats every 150 m on alternating sides. A distance-based controller adds up to 6° of steering-wheel rotation using a 15:1 ratio. Mode changes preserve position and heading. Leaving assistance removes its wheel command immediately and blends residual displacement into the scripted path.

**This run CSV** separates the primary steering owner, base angle, added angle, applied angle and warning state. Offset, heading and steering are positive to the right. Negative clearance means the projected tyre extent crosses a marking centre. Lane geometry fields are blank outside this exercise, including during an emergency stop. All dimensions, thresholds and results are illustrative. No physical lane sensors, measured vehicle dynamics or compliance conclusions are involved. The separate research scenarios retain their original definitions, and imported driving CSVs replay their own controls without added corrections.

## Driver warnings

### During a 360° drive

Open **Warnings → Timing profile** in any driving mode, even with alerts off. Each row gives elapsed seconds from a confirmed lapse. **Brake** is the start of simulated slowing. A dash means there is no separate takeover request. If both lapses occur, their clocks run independently.

| Profile | Lapse | Reminder | Urgent | Take over | Brake |
|---|---|---:|---:|---:|---:|
| Custom defaults | Either | 3 | 5 | 10 | 15 |
| UN R171 or GB 47955 | Both hands off | 5 | 15 | — | 25 |
| UN R171 | Eyes off | 5 | 8 | 13 | 18 |
| GB 47955 | Eyes off | 5 | 8 | 13 | 23 |

The fixed examples use the assumptions and sources in [Separate stopping trial](#separate-stopping-trial). Both model a combined-capable system with risk mitigation, even while only steering is assisted. New lapses start above 10 km/h and use the unextended hands reminder. The model starts slowing immediately at its chosen intervention time. These examples illustrate timing choices and do not establish compliance.

To open the controls directly, append `?mode=Combined%20Support&warningProfile=un&warnings=open` to the viewer URL. The profile values are `un`, `gb` and `custom`. The usual default is Custom. The viewer preserves both custom rows while switching profiles and restores the selected profile on rewind. The run CSV records the active profile in `warning_timing` and the deadlines for each row. During an active warning you can review the deadlines and change them after resolving the event.

Open the current mode beside **Warnings** and select **Steering Support** or **Combined Support**. Open **Warnings** beside it to switch monitoring on or off. With Manual or Pedal Support, hand and gaze monitoring stays on standby. Pedal Support has its own edge warning as described above. The switch and timing preferences follow the simulation clock. The review CSV includes the setting and each warning deadline. Switching off ends monitoring without moving the driver's hands or eyes. Switching it back on starts a new timer for any continuing lapse. A stop already underway always finishes.

Choose **Left off** or **Right off** in Warnings to simulate one-handed contact, then **Both hands off** or **Look away** to try a warning. Use the main Play button if paused. An ordinary mirror check, blink or single hand release does not trigger a warning. The hands timer starts only after both hands leave the wheel. Returning either hand clears the hands reminder before the takeover stage. Gaze runs independently. The most urgent current warning sounds, and the earliest unresolved braking deadline wins. The two small icons beside the switch control the chime and pulsing lights.

This zero-contact rule is a simulation choice. [UN R171, 01 series, §§5.5.4.2.3–6](https://eur-lex.europa.eu/legal-content/EN/TXT/PDF/?uri=OJ%3AL_202501899#page=22) describes driver disengagement and example warning symbols. The symbols do not establish mandatory grip positions. The demonstration cannot establish regulatory compliance.

In **Custom**, set three increasing times from 1 to 30 seconds for each row. **Brake** follows **Take over** by five seconds by default. Choose a different absolute time up to 60 seconds to override it. Choosing a time exactly five seconds after **Take over** restores the automatic gap. Use a continuous drive for longer settings. **Respond** restores attention and contact. After the third warning, use **Take over** to resume steering.

**Earlier example links.** The [hands-off replay](https://reubenask.github.io/driverscope/?view=orbit&mode=Combined%20Support&weather=Day&warning=hands) and [distraction in rain](https://reubenask.github.io/driverscope/?view=orbit&mode=Steering%20Support&warning=gaze&event=Rain&after=120&elapsed=120) keep their original schedules. These links begin with an example lapse, with braking after 25 s for hands or 18 s for gaze. For the new editable defaults, start on the main screen without a warning parameter.

The simulation samples the current speed and distance at intervention, releases the accelerator and brakes for five seconds. The driver’s right foot rests away from the pedals. Live speed and distance since braking began remain visible while rotating. **Take over** during braking returns steering while system braking continues. At zero speed the chime stops and the viewer holds the pose, even with Repeat enabled. **Restart** starts a fresh drive. Returning steering before the deadline prevents intervention. Sound and pulse preferences follow you between views.

**[Inspect the stopped vehicle](https://reubenask.github.io/driverscope/?view=orbit&mode=Combined%20Support&warning=hands&weather=Day&inspect=stop).** This shortcut assumes a confirmed lapse from the start of the short demo. Drag to see the amber strip around the front corner, the wing mirror repeater and the paired instrument arrows. The model contains only the driver-side front section. [Inspect the steering wheel](https://reubenask.github.io/driverscope/?view=hands&mode=Combined%20Support&warning=hands&weather=Day&inspect=stop) to see two simulated light strips on the rim. They stay visible in the upper pane of phone split view even when the cabin is hidden. The steering wheel lighting is a design concept.

The wheel, exterior lights, dashboard arrows and warning banner blink together from the start of emergency braking, including during pause and brake hold, with 400 ms on and 400 ms off independent of replay speed. **Warnings → Pulse** switches to steady lights. Reduced motion selects steady lights by default. Seeking restores the corresponding hazard state. Restart clears it. Routine braking leaves them off.

The 38 s demo keeps its scheduled final brake if it starts first at 32 s. A continuous run gives more time to trigger warnings. A stop already underway can finish beyond the selected end time. The last scripted pose then supplies the base pose. Speed follows a smooth cubic curve and travel is its integral, so a car entering at 36 km/h covers 25 m. Brake percentage is an illustrative command scaled to 4 m/s² and capped at 100%. Brake hold has no assigned pedal pressure. These events appear in the 360° run export. Other labs keep their separate scenario histories. No real sensor or vehicle is involved.

### Separate stopping trial

Open **Tools → Interaction & HMI → Warnings** for detailed trials. You can also reach the study from **Interaction**. Choose [Both hands off](https://reubenask.github.io/driverscope/?lab=warnings&trigger=hands) or [Look away](https://reubenask.github.io/driverscope/?lab=warnings&trigger=gaze). The camera can rotate during playback. Closing the trial returns to the previous drive. The trial runs on its own clock and does not change the original script, exports or weather.

Press **Start trial**. Green indicates engagement. After a one-second lead-in the simulated lapse starts at 0 s. Blue shows the observation timer, amber prompts a response and red signals urgency. A short two-part chime repeats every 3 s, 2 s and 1.6 s of playback as urgency increases. **Sound** and **Pulse** are independent. The pulse follows the browser's reduced-motion preference initially. Pausing, scrubbing, leaving the view or hiding the tab silences the alert.

Choose **Return hands** or **Look ahead** to simulate a response. Returning the hands takes 0.65 s. The gaze moves back in 0.4 s and stays on the road for 0.2 s before confirmation. Once a direct control alert appears, looking ahead alone leaves the alert active. **Take the wheel** transfers steering to the driver in 0.8 s. If braking has already begun, the system continues the simulated stop while the driver can resume steering. The slider replays the chosen response. Reset clears it for a new trial.

The table gives elapsed seconds since a single confirmed lapse at 36 km/h. Each example uses selected warning deadlines. The first reminder can move to 10 s only in the hands-only trial with continued visual engagement.

| Example | Reminder | Urgent | Take steering | Begin braking | Simulated standstill |
|---|---:|---:|---:|---:|---:|
| Both hands off, either profile | 5 | 15 | — | 25 | 30 |
| Hands off, verified road monitoring in the script | 10 | 20 | — | 30 | 35 |
| Eyes away, UN example | 5 | 8 | 13 | 18 | 23 |
| Eyes away, GB example | 5 | 8 | 13 | 23 | 28 |

The [UN R171 01 series, §§5.5.4.2.3–6](https://eur-lex.europa.eu/legal-content/EN/TXT/PDF/?uri=OJ%3AL_202501899#page=22) example counts 10 s from the first escalated request. The GB example uses the direct control alert or escalated hands warning as the start of that interval, following [the public consultation text, §4.8.3, pp. 21–22](https://picpolicy.mofcom.gov.cn/file/20250918/28361758181717694.pdf#page=21). [China's official record](https://openstd.samr.gov.cn/bzgk/std/newGbInfo?hcno=A606486C4B8AFC2BE009FE3705E31B2E) identifies GB 47955-2026. The final official wording has not been independently authenticated for this simulation.

The trial assumes a combined-capable system with risk mitigation. **Steering Support** is an illustrative steering-only phase. Independent steering products may have different monitoring and deactivation rules, including [UN R79 §5.6.2.2.5](https://eur-lex.europa.eu/eli/reg/2025/3/oj/eng/pdf#page=25). The example activates a hazard indicator at the start of braking. A smooth five-second speed curve travels 25 m with peak deceleration of 3 m/s². The standstill time, motion, colors and audio design are illustrative. No driver monitoring hardware, physical vibration, simultaneous lapses, repeat-event lockouts or approval tests are simulated. No claim of regulatory compliance.

Run `node tools/check-benchmark.mjs orbit-monitor warning-study warning-profiles`, then build and run `node tools/check-profile-player.mjs`, `node tools/check-orbit-alerts.mjs`, `node tools/check-orbit-stop.mjs` and `node tools/check-warning-lab.mjs` with Chromium or add `--webkit` for WebKit.

### Compare outcomes and test cues

In **Tools → Interaction & HMI → Warnings → Study**, [Compare outcomes](https://reubenask.github.io/driverscope/?lab=warnings&study=compare) starts from the same 36 km/h trial and measures delays from the first reminder. Compare an immediate response, 5 s, 10 s and no response. Each row opens the matching replay. The model separates the simulated response, confirmation and any automatic braking. Blank cells indicate events that did not occur.

[Cue trials](https://reubenask.github.io/driverscope/?lab=warnings&study=cues) record actual button input in the tab. Choose visual, sound and a visual proxy for vibration independently. The simulated vibration uses a screen cue. There is no physical haptic actuator. The browser times responses from the command to present a cue, without device-latency correction. Early, missed, unavailable and interrupted trials remain separate. Use the export before reloading. The matched simulations and participant inputs have separate CSV files and sources.

The 3D figure now includes small time-based breathing and settling movements, changes in finger posture, forearm compliance, braking motion and belt movement. The illuminated wheel produces a subtle local tint. These are authored visual approximations. They do not measure pressure, force, perception or fatigue.

## Present on a large screen

Select **4K presentation** or press **P** in the live viewer. Playback, camera angles, layers and body controls remain available. Starting from the default Orbit view starts a guided camera sequence. Drag, zoom or choose a body part for manual control. Choose **Auto camera** to rejoin the sequence. During a warning the automatic camera holds a driver-and-wheel view through the stop. A saved emergency frame includes hazard status and distance even on the dark half of a flash. The live 3D surface fits the available window within a 3840 × 2160 pixel budget. Playback speed depends on graphics hardware.

**Save 4K PNG** captures your current angle and the signals in a clean 3840 × 2160 layout. The exported framing can differ on a wide or narrow display. The separate **DriverScope 4K.mp4** is a recording with preselected angles for video playback. Only the HTML file supports interaction.

| Action | Key or control |
| --- | --- |
| Start or pause playback | Space |
| Next or previous scenario | Down or Up arrow |
| Step by 0.1 s | Right or Left arrow |
| Change angle manually | 1–8, or drag the view |
| Toggle the signals panel | D |
| Open or close camera coverage | C |
| Hide or restore all tracking overlays | T |
| Open or close wheel contact controls | H |
| Exit presentation | P or Escape |
| Show the driver portrait | Vehicle, then Driver portrait or Driver reference in the standard viewer |

## Compare the seating position

The **Vehicle** view places the same 3D driver at rest in a full-car side illustration. Choose **View in 3D** to inspect the current pose in the interactive driver-side cutaway. The exterior and seating geometry are illustrative estimates inspired by the [Mercedes-Benz E-Class sedan](https://www.mbusa.com/en/vehicles/class/e-class/sedan). The project uses no factory CAD or measured seat calibration.

In this model, the hip joint is 291 mm above the floor mat. The revised upper arms measure 312 mm between joint centres, up from 286 mm in v3. Each active grip stays in place during head turns. With the right foot on the accelerator the right elbow measures about 112° and the knee about 128°. The smallest sampled gap between the trousers and the wheel during transfer is about 40 mm. These values describe the example.

## Show the braking example

Select **Lower body** or click the L and R rows in Driver signals. Each dashed yellow line starts on its own thigh and follows the knee, ankle and shoe. Select **Overhead** to compare both legs. From directly beside the driver the far line fades behind the nearer leg. **Layers → Leg tracking** controls only those lines. On close approaches to the pedals the transparent bodywork fades away to keep the shoe and tread visible.

**L** and **R** refer to the driver's left and right. Each row pairs the current foot position with its cumulative number of pedal contacts. At the start the accelerator is already held and counts once. The footrest never counts as a pedal. The right foot touches the brake at 8.86 and 20.76 seconds, with peak travel of 14% and 11%. It returns to the accelerator at 10.90 and 22.93 seconds. It lands on the brake again at 31.98 seconds, bringing the running total to six contacts. Travel changes during a hold count as part of the same contact. Rewinding restores the count for that moment. This is a scripted demonstration.

Select **Braking** in the bottom row. The eight-second sequence starts in the footwell. Click **Whole driver** to see the same instant in the cabin. Click **Footwell** to return or **Replay** to start the approach again. A fixed footrest supports the left foot. The two moving pedals are the accelerator and brake. The automatic layout has no gear lever or clutch.

| Simulation time | What to watch |
| --- | --- |
| 30.0–31.0 s | The right foot releases the accelerator. The speed display starts at 36 km/h. |
| 31.0–32.0 s | The heel lifts and the shoe moves across. The car coasts with both pedal readings at zero. |
| 32.0–35.6 s | The shoe depresses the brake. Travel reaches 68% and eases as speed falls. |
| 35.6–38.0 s | Speed reaches zero. The right foot holds the brake at 32% travel. |

The percentages are fractions of the modeled pedal travel. The speed curve is scripted for this illustration. It cannot be used to infer braking force, stopping distance or regulatory compliance.

## Discuss attention and control

- Choose **Upper body** from the view menu, then **Mirror check**. Compare the solid teal gaze arrow to the dashed amber head direction. The close-up follows the face as the eyes turn.
- Select **Hand off** and compare **Left off**, **Right off** and **Both off**. Select **Both on** to return both hands to the rim. Select **Eyes closed** to see when gaze becomes unavailable.
- Use **360°** to inspect a paused or moving pose. Drag to stop rotation. Scroll or pinch to zoom. The seat fades when the viewing angle moves behind the driver. The **Layers** menu controls the overlays and cockpit opacity.
- Space toggles playback. Left and right arrows step by 0.1 seconds. Keys 1–8 select Orbit, Front, Side, Overhead, Face close-up, Dash camera, Upper body and Footwell. R resets the camera.

Every signal comes from the scripted movement. The dashboard camera is a virtual viewpoint. A real system would need separate measurements, calibration and validation. The driver is an animated character and remains stylized, particularly the hairline, facial expressions and fingers.

## Additional files in the local studio package

The interactive viewer, 4K movie and Blender scene share the same 38-second driving sequence. The separate vehicle concept is a static illustration.

- **DriverScope.blend** contains the editable 38-second animation at 24 fps with seven cameras, eight timeline markers, packed textures and 3840 × 2160 render settings. Select the timeline and press Space. The final stop sequence begins at frame 720. Camera 05 shows the footwell. Camera 07 shows the upper body. The browser and Blender share a rig and use different lighting and hair rendering.
- **DriverScope 4K driver.png**, **DriverScope 4K arms.png** and **DriverScope 4K portrait.png** show the web model with tracking overlays off. The other UHD stills are captured from the presenter with overlays.
- **DriverScope vehicle concept.png** is the full-car illustration. **assets/driver-reference.png** is the exact supplied image. The 3D head is an approximation reconstructed from the front and profile. The eyes, mouth, hair and surfaces outside those views are modeled.

## Development

After running both builds, use `node tools/check-benchmark.mjs` to run the regression checklist or pass `--model` or `--browser`. A named subset such as `node tools/check-benchmark.mjs orbit-run run-review history-labs` repeats individual checks. Inspect the results in `tools/.checks/benchmark`. See [the review record](../V5-REVIEW.md) for simulation assumptions and release checks.

Run `node tools/check-pages.mjs` to test the web edition locally or append `--live` to check the published site. Run `node tools/check-visibility.mjs` for the geometric visibility tests. After building the offline viewer, run `node tools/check-coverage.mjs` for camera placement, independent orbit, responsive controls, adjacent frames and 4K capture. Run `node tools/check-dual.mjs` to test both feeds during playback, independent movement, enlargement and export. Append `--live` to either browser check to test the published viewer. The animation authoring, source fitting and movie export scripts below are part of the separate studio package.

The HTML file opens directly. For a local browser link, run `node tools/serve.mjs` and open [the simulator](http://127.0.0.1:4186/) on the same computer. This optional server serves only DriverScope.html.

After building, run `node tools/check-motion.mjs` with Playwright Chromium installed. It captures close-ups and adjacent 30 fps samples under `tools/.checks/motion`, checks for sudden jumps in the mirror-check gaze marker, and reports pixel changes between frames for visual review. Use `node tools/check-pages.mjs` after the Pages build to test the web controls at desktop and phone sizes.

Run `npm ci` and `npm run build` in the source folder to rebuild the offline viewer. The movement schedule lives in `motion.js`. The skeleton, pedal motion, materials, cabin, wheel and overlays have separate modules. After changing fitted geometry, run `node tools/occlusion.mjs` before building to refresh the local contact shading. The existing baked data is included.

Run `node tools/check-contacts.mjs` for pedal counts and `node tools/foot-tracking.mjs` for the interactive overlay, views, screen sizes and PNG export. Pass `--stills` to the latter to refresh the two leg snapshots. Use `node tools/preview.mjs --stills` to refresh the guided 4K frames and `node tools/driver-views.mjs` for unmarked close-ups.

Use `node tools/check-hands.mjs` for both hands and pedal transfer, `node tools/hand-controls.mjs` for the live controls, `node tools/hand-stills.mjs` for the four wheel contact exports, `node tools/pose-check.mjs` for clean camera views, `node tools/check-arms.mjs` to test contact against the rim, `node tools/proportions.mjs` to inspect the seating geometry, `node tools/measure.mjs` for the 1,141-pose grip and gaze check and `node tools/check-pedals.mjs` for contact checks across the transfer. The latter tests 303 pedal samples and 2,281 samples across the full driving scenario. Use `node tools/check-legend.mjs` for individual line visibility and playback. Run `node tools/qa.mjs stills vehicle 1 verify` with Playwright Chromium available. Run `node tools/projection-check.mjs` to check the presenter and `node tools/interaction.mjs` to check selection, rotation, the timeline and touch controls. Generate the full-car illustration with `node tools/full-car.mjs`, copy `tools/.checks/full-sedan.png` to `DriverScope vehicle concept.png` and rebuild. Use `node tools/driver-views.mjs` for the clean stills. To generate the movie, run `node tools/preview.mjs` with FFmpeg installed. Run `sh tools/qa-uhd.sh` to inspect stream metadata and decode all frames. The studio helper prefers Chromium with Metal on macOS. Set SOFTWARE_GL=1 to force software rendering.

To regenerate the editable scene, run `node tools/companion.mjs`, then use Blender in background mode with `--factory-startup --disable-autoexec -P tools/companion.py -- --no-preview`. Use the same command with `-P tools/companion_verify.py -- --render --stop --side --portrait` to check the saved file and render all four stills. These scripts were tested with Blender 5.2.2.

### Character source and reproduction

The supplied `assets/driver.glb` already includes the fitted face. The supplied image contains a front portrait and a right-facing profile. The [CharBaby landmark detector](https://github.com/directed-games/charbaby/blob/cc93f6225e5e929a9e40f76e92c49c9fb28e04a9/src/charbaby/ingest/face_landmarks_v2.py) supplied 478 facial landmarks through its MediaPipe backend. The custom fit uses selected landmarks and manual profile points. The underlying rig retains 80 bones, separate animated eyes and 52 expression shapes. Hair is generated separately for the browser and Blender. DriverScope skips the original hidden hair texture in its smaller GLB. The comparison in `tools/check-hair-loading.mjs` uses commit `525b53f` as its reference. Use that original GLB if an external renderer needs the texture. The project uses the detector component of CharBaby. It includes no Humanoit character asset.

To reproduce the face fit, run `node tools/topology.mjs`, `python3 tools/fit/shape.py` with NumPy and SciPy, and `node tools/bake.mjs` with Playwright Chromium. Rebuild the contact shading and HTML afterward. The precomputed landmarks are included. Optionally, `python3 tools/fit/detect.py /path/to/face_landmarker.task` regenerates the landmarks with MediaPipe, OpenCV and the external face landmarker model. The reference crop and custom fitting points are specific to this character.

### Credits

Driver adapted from [Avatar Studio](https://github.com/memoriesrohit/avatar-studio) using the [Microsoft Rocketbox Avatar Library](https://github.com/microsoft/Microsoft-Rocketbox). Seat adapted from the supplied Mixamo Driving.blend. License notices are included in the project and in the viewer under Help.
