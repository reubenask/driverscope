# Control transitions

Open **Illustration → Driver mode → Dynamic driving**. The mode button shows the current selection, such as **Manual**. To edit the plan directly, open **Tools → Interaction & HMI → Control transitions**. Both entries use the same temporary workspace. Closing the layer restores the homepage camera, playback and drive. Reloading the page clears the transition workspace.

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

The last mode is a hypothetical broad operating capability. It ignores the environmental exclusions in this illustration. Sensor faults, unknown sensor health and emergencies still matter. Pedal support uses the strict task allocation in this workspace. The original homepage lane-correction illustration remains available in its fixed mode.

## Designing a drive

Choose an existing gallery thumbnail to change scenes. A single scene uses the original 30-second trajectory. For two or three distinct scenes the existing event builder places the encounters 30–500 m apart on a shared city, highway or country road. These distances separate the event triggers. Full junction geometry and turns belong to the original individual scenes. Each scene can have its own weather. Between events, physical weather blends over the middle 60% of the distance and the operating category switches halfway. In a single scene an explicit block weather override takes effect at the block boundary.

Add a change to split a time block. Drag an edge, use arrow keys on the edge, or type a whole-second start time. Each block can request a mode or keep the current one. Mark a boundary **Known in advance** for a forecast. Open the operating conditions to inject a sensor fault, missing lane paint, an emergency or a change in map coverage. The visibility, markings, roadworks and map overrides are experimental assumptions. They do not generate new geometry. Gallery roadworks use approximate station ranges. The control model samples scene changes and speed limits at 100 ms intervals.

Both the weather list and the minimum visibility must pass. The default illustrative visibility values in metres are clear 800, cloudy 600, windy 500, rain 220, snow 120 and fog 55. Missing required evidence prevents engagement. A refusal preserves actual control. A driver takeover blocks later scheduled reactivation until the driver explicitly requests another mode.

## Request and stop logic

The example uses six seconds of advance notice and a six-second response interval. A planned request ends at the earlier of its response deadline and the operating boundary. An unexpected loss starts its own response interval. A manual command at the deadline still counts. If the driver does not respond, the simulated fallback takes both axes and applies 3 m/s² deceleration to zero. An immediate emergency during supported driving bypasses the countdown. System-managed modes handle the stop without a mandatory human response. The existing warning sound is optional and muted at entry.

During a stop the renderer eases the authored road clock down and retains the trigger reason. A late manual override rejoins the scripted trajectory. If the clip ends while a timer or stop is still active, its last frame holds while the simulation clock continues. There is no automatic restart. These choices describe a stationary illustration. They are neither regulatory timing profiles nor evidence about any real vehicle.

## Reading and exporting a run

- **Check understanding** records the four reported roles and optional confidence at one instant. Unsure is a distinct answer. The current controls and dashboard are visible before this voluntary check. This is an exploration tool and does not provide a blinded comprehension test.
- **Workload** shows the existing fictional D01 matched-control signals. Whole-display VWI uses four eye indicators. Regional PWR uses head, upper and lower body signals. The estimates use the most recent six seconds, with at least two complete seconds required. Each allocation change starts a fresh segment at the next whole second. Physical estimates update on two-second boundaries. The template repeats every 38 seconds. No estimate is produced during an automatic stop.
- Driving modes with both actuators under system control use the combined-support signal template. This does not estimate a person's response to automation or weather. The illustrative wheel and shoe poses follow the road script. They are independent of the fictional eye and body data used for scoring. No personal records, physiological observations, hardware or subjective workload ratings are required.
- **Review** aligns actual roles, explicit check-ins and workload estimates. A five-second window before each event excludes the event time. The next five seconds include it and exclude the end. Each physical endpoint counts once. Gaps remain missing and partial windows are labelled. No causal or inferential comparison is performed.
- **Event CSV** contains the event journal, reports and one-second samples. **Study JSON** preserves the recipe, inputs, decisions, assumptions and summary. **Open in Workbench** transfers that simulated study to another tab on the same web origin. The receiving tab removes the temporary copy after validated import. Save JSON for later use. The four fixed-condition comparisons leave higher automation and system stops unassigned. Workbench also preserves the snapshot through its Excel round-trip.
