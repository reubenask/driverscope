# DriverScope tool audit

**Scope.** The Illustration Tools menu and the [Workbench topic guide](../workbench.html?guide=1) share [five categories](../README.md#tools) and 15 destinations. Two older diagrams remain available within their corresponding tools. Opening a demonstration does not transfer study data.

**How to read the decisions.** KEEP preserves a distinct job. COMBINE recommends a shared route for related tasks. RELOCATE identifies the better home for a particular workflow. DEFER marks a capability that still lacks evidence or an implementation. The last three are recommendations unless the row names a current entry. The links below use the original Illustration handlers.

## Demonstrations by topic

| Tool | Decision and practical route | Inputs | Outputs and limits |
| --- | --- | --- | --- |
| [Camera coverage](../index.html?coverage=dual) | KEEP the 3D editor for positioning lenses. | Two camera poses, aim and field of view | Live geometric preview of six landmarks. |
| [Compare cameras](../index.html?lab=cameras) | KEEP the time comparison alongside Camera coverage. | Two setups, required landmarks and simulation time | Coverage, blind intervals, blockers, comparison and CSV. Six points cannot establish sensor recognition. |
| [Driver visibility](../index.html?experiment=visibility) | KEEP separate from camera coverage. This asks what the driver could see. | Eye position, head turn, grip and wheel light | Geometric paths to 12 rim points per eye and obstruction labels. A clear path does not prove perception. |
| Placement sketch | COMBINE under Compare cameras. | Illustrative mount and posture choices | Schematic proposal. Use Camera coverage to move a lens in 3D. |
| [Gaze analysis](../index.html?experiment=visibility&study=gaze&time=5.45&visit=1&fixation=2) | KEEP under Driver visibility. RELOCATE recorded analysis to Workbench Import, Review and Compare. | Simulated gaze track, area labels, visit and fixation selection | Driver and observer views, visit counts, fixation details and simulated trace export. No wearable measurement or empirical AOI calibration. |
| [Seat fit](../index.html?experiment=fit) | COMBINE the ergonomics entry with Posture and 3D driver. | Stature, seat position and support geometry | Illustrative clearance and reach. A reach gap does not prevent the demonstration from braking. |
| [Posture](../index.html?experiment=posture) | KEEP as the starting ergonomics diagram. | Two setup choices at matched instants during a stop | Relative posture and hypothetical forces. No pressure mat or measured joint loading. |
| [3D driver](../index.html?experiment=driver) | COMBINE navigation with Seat fit while retaining the rotatable view. | Seat and support settings, viewpoint | Visual inspection of the fixed 175 cm illustration. Stature adjustments in Seat fit are separate. |
| [Over time](../index.html?experiment=period) | KEEP as an optional duration view. DEFER health interpretation. | Selected posture, interval and duration | Modelled time spent leaning. Changing a support label cannot establish a health benefit. |
| [Who is in control](../index.html?lab=interaction) | KEEP for explaining control allocation. Use Workbench for logged commands. | Four assistance conditions and common script time | Scripted channel allocation and response. Contact does not prove authority or effort. The main Illustration also applies a lane intervention in its Pedal Support example. Research pedal-only assigns steering to the human. |
| [Warnings](../index.html?lab=warnings) | KEEP quick activation in Illustration and detailed trials in the lab. | Trigger, mode, profile, response and cue settings | Example escalation and stopping sequence. No approval, legal finding or proof of a real vehicle response. |
| [Comprehension](../index.html?lab=comprehension) | KEEP the tutorial. RELOCATE structured study records to Workbench Protocols. | Scenario information, alerts, explicit answers and confidence | Response times, answer checks and response export. Scores refer to the scripted capability key. Animated gaze supplies no answers. |
| Twin signals | COMBINE under Signal timing. | Simulated footwell delay and channel switches | A short introduction to aligning recorded times. |
| [Signal timing](../index.html?lab=sync) | KEEP for controlled delay, dropout and rate demonstrations. RELOCATE general clock work to Synchronize. | Example or supported foot, brake, speed and deceleration channels | Raw and corrected comparison. The specialized demo accepts a narrower schema than Workbench. |
| [Drive replay](../index.html?replay=synthetic) | KEEP the matched animation. RELOCATE unrestricted research signals to Import. | The link selects a 24 s, 20 Hz synthetic example. The replay tool also accepts a constrained CSV. | Synchronized rig, wheel and pedal movement. Driver movement constrained by this animation is unsuitable as independent motion evidence. |
| [Environment & weather](../index.html?lab=environment) | KEEP for simulated scenario design. | Appearance, cabin settings, trace or override, time and response mode | Visual comparison and scripted or modelled response. Rendered weather does not measure cabin illumination, perception or real control effects. |
| [Synthetic drivers](../index.html?lab=synthetic) | KEEP for reproducible teaching and regression. | Profile, seed and scripted frame | Simulated 38 s behavior and metrics. The profile label is not a diagnosis, outcome forecast or population estimate. |

## Other existing entry points

| Tool | Decision | Inputs | Outputs and limits |
| --- | --- | --- | --- |
| [Illustration home](../index.html) | KEEP the uncluttered 360° presentation, Inspect, split views, layers, warning state and folded signals. | Script, view controls and optional overlays | Presentation and visual explanation. Changing the viewpoint adds no independent measurement. |
| Workbench sample and partial examples | KEEP in Study for a quick check before importing data. | Shared control, vehicle-only or body-and-gaze synthetic fixture | Demonstrates independent observability. Vehicle channels alone do not supply joint coordinates. |
| Import and Synchronize | KEEP as the source of analytical timing. | Local tables, video, explicit channels, units, validity and anchors | Preserved readings and separate corrected clocks. Unknown clocks cannot establish event order. |
| Review, Analyze, Compare and Export | KEEP as the path from evidence to reproducible results. | Aligned observations, annotations, conditions, recipes and declared summary measures | Source-specific replay, descriptive outputs and study files. Retain the original media separately. |
| Protocols and [Experimental Design Planner](../workbench.html?step=plan) | KEEP planned assignments apart from actual commands. | Coded participants, factors, outcomes, allocation rules and observed attempts | Manifest and audit. Planned treatment does not verify control authority or determine statistical power. |
| Camera and CARLA inputs | DEFER model-based capture and a live simulator connection. The current offline and mock paths remain available. | Authorized local files, simulated fixtures and optional device preview | Preview or mapped observations. No unattended camera access, production detector or connected simulator validation. |

## Route verification

The shared catalogue in `tool-groups.js` powers both menus. Run `node tools/check-tool-groups.mjs` to open all 15 tools and check the legacy queries `?experiment=cameras` and `?experiment=signals`. Each opens the corresponding tool and preserves the 32.5 s test time when switching to its diagram. Set `PREVIEW_URL` to the local web server to also check all Workbench links.

These checks use browser automation. 3D tools still depend on device graphics support.
