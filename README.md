# DriverScope

[Open Illustration](https://reubenask.github.io/driverscope/) · [Open Analytical Workbench](https://reubenask.github.io/driverscope/workbench.html)

**Illustration** shows a simulated drive. Press Play, drag to orbit and choose a body part under Inspect. Open Driver signals for the live readouts. The vehicle, driver and warning examples demonstrate how the system works. They do not measure a person or establish regulatory compliance.

**Analytical Workbench** lets you import authorized data, map channels, synchronize clocks, review evidence and export a study. Choose **Explore sample** to try it with fictional data. To keep one recovery draft on a private device, enable auto-save under **Study → Browser recovery**. It starts off. A draft can contain raw measurements, filenames and notes. Other pages on the same origin can access it. Save a study file for a portable backup and reattach videos separately.

## Tools

Open **Tools** in Illustration and expand one topic at a time.

| Topic | What you can do |
| --- | --- |
| Cameras & visibility | Move cameras, compare placements, inspect driver sightlines and explore gaze visits and fixations. |
| Seating & posture | Compare postures, adjust seat fit, inspect the 3D driver and examine changes over time. |
| Interaction & HMI | See who is in control, try warning trials and test comprehension. |
| Signals & replay | Compare signal timing or replay synchronized controls from a drive CSV. |
| Scenarios | Change weather and lighting or generate a reproducible synthetic drive. |

Run review and export, 4K presentation, Vehicle and Help are available directly in Tools. Press **E** for Posture, **C** for Camera coverage and **P** for presentation. Use the arrow keys to navigate Tools and **Esc** to return.

Older camera and signal links open **Compare cameras** and **Signal timing**. Choose **Placement sketch** or **Twin signals** inside those tools for the original demonstrations.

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
