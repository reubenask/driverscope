# Comparing synchronized views

To see the driver and steering wheel beside workload, open **Driver workload → Live drive**. In **Views**, select **Steering** alongside **Driver**. Choose **PWR** to see head, upper-body and lower-body workload, or switch to the eye metrics. Use the menu on the second camera to change it to **Pedals**. Drag either view to inspect a different angle.

## Resizing the two cameras

In **Driver workload** and **Control transitions**, open two driver cameras together. Drag the grip between them left or right, or up and down when they stack on a phone. Each camera keeps at least 30% of the available space. The graph area has its own size, and stays open with the same selection and timeline. On a phone, scroll down to see the graphs below the cameras.

- Double-click or double-tap the grip for an even split. Focusing a camera and returning restores your split.
- With the grip focused, use the arrow keys to move it by 5 percentage points. Hold Shift for 1 point. Home and End move to either limit. Enter restores equal sizes.
- The same grip is available in the homepage **Split view → Views → Whole driver + steering** when side by side. In portrait the homepage keeps its existing vertical layout and height control.

## Choosing a layout

| Workspace | Original layout | Available choices |
| --- | --- | --- |
| Illustration → Split view | Road, upper body and feet | **Views → Whole driver + steering** opens that pair directly. Mix the road with up to two driver cameras. The five views are road, whole driver, upper body, steering and feet with pedals. |
| Driver workload | One camera beside the graphs | One or two cameras. Choose from driver, face, eyes, arms, steering, legs and pedals. Size the workspace using the existing dividers. |
| Control transitions → Drive | AR road and whole driver | Road alone, either driver camera, or two views together. Toggle **Workload** independently. |
| Driver visibility → Gaze analysis | Driver’s eye and observer | Focus on either or keep both. **Views → Gaze data** folds the measurements independently of playback. |
| Environment | Full driver or a preset split | Choose full body, upper body, legs and pedals, or any two. **Stack** changes orientation for expanded portrait pairs. The existing camera comparison preserves the calibrated pair. |
| Analytical Workbench → Review | Available video, reconstruction and instruments | With multiple visuals, focus on one or select a pair. **Restore** brings back the original layout, including all available visuals. **Signal graphs** controls the traces independently. |

- **Focus** fills the camera area with one view. Use the same corner button again to return to the previous layout. **−** hides a pane. At least one visual stays open. **Restore** brings back the original layout with the chosen angles. In Environment, use the driver view selector to return to **Full body**.
- Pick an inactive view to add it. In Control transitions and Review, adding another view to a pair keeps the most recently selected view. The homepage picker asks you to hide a driver camera first if both driver slots are in use.
- Graphs remain open when you focus a camera. In Workload and Control transitions, **Timeline** can also be folded separately. Play, pause and elapsed time stay available. On small screens, scroll below the cameras for graphs. Pairs stack where space allows. Gaze analysis can keep a compact pair above its data on short phones.
- Tab to a button, then use Enter or Space. In Workload and Control transitions, focus a camera and use arrow keys to rotate, or Home to reset its angle. Use the angle selectors to change presets deliberately. Layout choices are temporary and reopening a lab can restore its default layout.

## What the display changes

Each driver pair uses the same 3D model, pose and playhead. Layout controls leave the scenario, signals, scoring, graph selection and previous results in place. The driver remains illustrative even when the graphs show imported observations. Review offers only attached video and the views supported by the chosen reconstruction source. It does not join sources or fill missing measurements.

In Journey designer, folding the road disables hazard reporting. New frames during hidden-road playback have no available visual evidence. Takeover prompts remain reachable. A visible simulated road is not proof of where someone looked. For comparable participant exposure, keep the road visible and the layout fixed throughout a study.

The dedicated AR participant run, matched AR display comparisons, fixed sensor comparisons and single-camera inspectors retain their existing controls. A focus change in a research workspace does not alter those study displays.

## Try a layout

- [Driver and steering with workload graphs](https://reubenask.github.io/driverscope/index.html?workload=pwr&time=26.8&hold=1&panes=driver,steering) opens the paused mirror check.
- [Journey with the road and pedals](https://reubenask.github.io/driverscope/index.html?transitions=journey&charts=1&panes=road,pedals) includes workload graphs. Tap **Play** to start.
- [Homepage split view](https://reubenask.github.io/driverscope/index.html?view=split&time=12&hold=1) opens the original layout. Select **Views** to choose cameras.

## Local checks

Run `npm run build:pages` and `npm run build` to refresh the two editions. With the preview server running locally, use `PREVIEW_URL=http://127.0.0.1:5286/ node tools/check-benchmark.mjs flexible-views paired-driver home-panes lab-panes wet-review` for the focused browser checks.

Use `node tools/check-view-links.mjs` and `node tools/check-view-links.mjs --webkit` with the corresponding Playwright browsers installed. These verify the paired driver and steering views in Workload and Control transitions at 390 and 1370 pixels, then restore and play the 3D road. The six-section journey previously triggered a WebKit compiler crash during terrain generation. Indexed traversal now visits the same terrain vertices in the same order.
