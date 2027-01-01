# DriverScope

[Open Illustration](https://reubenask.github.io/driverscope/) · [Open Analytical Workbench](https://reubenask.github.io/driverscope/workbench.html)

**Illustration** replays a simulated drive. Press Play, drag to orbit and choose a body part under Inspect. Open Driver signals for live readouts. The examples cannot establish real driver behaviour or regulatory compliance.

**[Compare views](docs/flexible-views.md)** to watch the driver and steering wheel together, focus on a single camera or check pedals beside synchronized graphs. Try **Split view → Views → Whole driver + steering** on the homepage.

**[Driver workload](https://reubenask.github.io/driverscope/?workload=pwr&time=26.8&hold=1)** opens a simulated mirror check. Press Play to continue or select a workload component to inspect its indicators on the 3D driver. **By area** tracks mirror and instrument visits separately from the whole-screen visual index. **Drive summary** compares the three physical regions across support conditions. The example uses fictional signals and illustrative scales.

**[Control transitions](docs/control-transitions.md)** lets you switch modes during a drive. Choose **Manual → Dynamic driving** or **Tools → Interaction & HMI → Control transitions**. Try a planned limit or an unexpected fault, then review responsibilities, responses and illustrative workload together. [Drive from suburb to highway with AR](https://reubenask.github.io/driverscope/index.html?transitions=commute) to try a manual-only neighborhood and choose the highway mode independently of the windscreen. [Compare takeover outcomes](docs/control-transitions.md#comparing-takeover-workload) to replay 2 s, 5 s, custom and unanswered requests on the same road.

**Analytical Workbench** aligns authorized data for review, comparison and export. Choose **Explore sample** to try a fictional study. Under [Protocols](workbench/PROTOCOLS.md), set up coded assessments, find potential mismatches with **Confusion Hunter** and compare simulated explanations with **Theory Duel**.

On a private device, **Study → Auto-save & recovery** can keep one local draft. Saving starts off. Drafts may include raw data, filenames and notes. [Review storage and privacy](workbench/IO.md) before enabling it. Export a file for a portable backup and reattach videos separately.

## Tools

Open **Tools** in Illustration and expand one topic at a time.

| Topic | What you can do |
| --- | --- |
| Cameras & visibility | Move cameras, compare placements, inspect driver sightlines and explore gaze visits and fixations. |
| Seating & posture | Compare postures, adjust seat fit, inspect the 3D driver and examine changes over time. |
| Interaction & HMI | Simulate changes in control, try warning trials, compare AR windscreen displays and test comprehension. |
| Signals & replay | Compare signal timing or replay synchronized controls from a drive CSV. |
| Scenarios | Change weather and lighting or generate a reproducible synthetic drive. |

Find **Review run & export**, **4K presentation**, **Vehicle** and **Help** below the five topics. Press **E** for Posture, **C** for Camera coverage and **P** for presentation. Use the arrow keys to navigate Tools and **Esc** to return.

The original **Placement sketch** is inside **Compare cameras**. Find **Twin signals** inside **Signal timing**. Old links still work.

### AR windscreen

[Explore the 28 concept studies](https://reubenask.github.io/driverscope/?lab=ar&scene=gallery&collection=concepts). Each has its own 30-second drive in the 78-scenario gallery. For a quick look, open [Concept sketches](https://reubenask.github.io/driverscope/?lab=ar&scene=gallery&sketch=several&sketchAt=82). Choose **Open 30-second scenario** to set up the full study.

**[Journey designer](docs/control-transitions.md#journey-designer)** is in **Control transitions → Set up**. Build a 2–10 section route, accept or decline offers, try partial takeovers and compare windscreen displays at the same moment. Compare takeover outcomes over the same elapsed time. Inspect eye quality and separate regional workload, or plot a single local trace without inventing other conditions. See [how the evidence is recorded](docs/control-transitions.md#inspecting-the-evidence).

[Build a continuous drive](https://reubenask.github.io/driverscope/?lab=ar&scene=gallery&continuous=1) with two or three of the 78 gallery scenarios. **Events on one road** measures 30–500 m from one event trigger to the next. Choose **City road**, **Highway** or **Country road** under **Environment**. Keep one weather setting or use **Weather → By event** to choose a preset for each scenario. Select **Set up drive** and press Play. [Try clear weather at the pedestrian, rain at the roadworks and fog at the opening door](https://reubenask.github.io/driverscope/?lab=ar&scene=journey&scenes=walker,construction,doors&gaps=30,30&environment=city&weather=clear,rain,fog). Conditions change gradually between the 60, 90 and 120 m triggers. Switching weather or environment preserves the event order, timing and distances. Events use a shared road and condensed approaches. **Full clips** retains the original 30-second scenes and connecting tunnels. **Study series** runs separate trials.

[Scenario gallery](https://reubenask.github.io/driverscope/?lab=ar&scene=gallery) · [Right turn](https://reubenask.github.io/driverscope/?view=ar&scene=turn&expand=1) · [Hidden cyclist](https://reubenask.github.io/driverscope/?lab=ar&scene=blindcycle) · [Matched pilot](https://reubenask.github.io/driverscope/?lab=ar&study=exposure)

Open **Illustration → Tools → Interaction & HMI → AR windscreen**. Select a scene, set the weather and press Play. Switch between **Route**, **Map** and **Off**. The scene picker holds 24 illustrations. Select **Right turn** to follow the bend. Choose **Gallery** beside the picker for 78 individual 3D studies. Each opens in **Driver’s eye** with the homepage hands, steering wheel and dashboard. Choose **View → Road only** to use the earlier camera. Each starts at 30 seconds. Set 15, 30 or 60 seconds, choose weather and lighting, then compare displays on the same road. **Build by event** lets you order up to three compatible events and adjust gaps in metres. Only the participant run records answers. [AR guide](docs/ar-review.md) · [Research pilot and verification](docs/ar-pilot-research.md) · [Research notes](docs/ar-evidence.md).

## Run locally

With Node.js and npm installed, run the following in the project directory.

```sh
npm ci
npm run build
npm run build:pages
node tools/serve-workbench.mjs
```

Open [Illustration](http://127.0.0.1:5199/) or [Workbench](http://127.0.0.1:5199/workbench.html). The offline simulation is `DriverScope.html`. Edit the source and templates, then rebuild both web pages. Run `node tools/check-tool-groups.mjs` with Playwright Chromium installed to check navigation, or `node tools/check-benchmark.mjs` for the regression suite.

[Illustration guide and model credits](docs/illustration.md) · [Workbench guide](WORKBENCH.md) · [Methods](V5-AUDIT.md) · [Review record](V5-REVIEW.md)
