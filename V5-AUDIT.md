# DriverScope · Feedback audit and synthetic driver methods

The original review used `d99b8ad`. The navigation and asset notes below reflect the subsequent Tools update. Synthetic runs can exercise the software. They cannot establish how real drivers behave, how often a physical sensor fails or whether a system is safe.

## Try it

1. Select **Tools → Scenarios → Synthetic drivers**. **Original** replays the fixed 38-second script, independent of manual overrides or continuous weather runs. **Full CSV** works without playing through it first.
2. Select **Distracted**, enter seed **42** and select **Phone target**. Drag to rotate. The gaze target is illustrative and the driver never operates a device.
3. Jump to **Lead car brakes** and press **Play**. Look for the red cue on the road and the subsequent brake command. Jump to **Brake onset** to inspect the first positive sample. Use the arrow keys on the slider to step one frame at a time.
4. Switch to **Attentive** with the same seed. Compare the files by frame. Select **Drowsy** to inspect the held closure. Change the seed to generate another example. Closing the tool restores the main player's time.

The local [brake cue](http://127.0.0.1:5196/?lab=synthetic&profile=Distracted&seed=42&frame=900) and [original script](http://127.0.0.1:5196/?lab=synthetic&profile=Original&frame=0) use the review server. To reproduce it after installing the locked dependencies, run `npm run build` and `PORT=5196 node tools/serve.mjs`.

## Decisions on the feedback

| Suggestion | Decision | Evidence or reason |
|---|---|---|
| 1. Space | Implemented | The previous shortcut intercepted native button presses. The new handler preserves buttons, links, input controls, summaries and editing. Held Space toggles once in the main view. |
| 2. Time-only links | Implemented | Main script links like `?time=5.45` now work without a view parameter. Time is bounded to the script. Experiments, Labs and continuous drives keep independent clocks. |
| 3. Contrast | Implemented | Increased contrast of muted controls and time labels. This was a targeted readability pass. A full accessibility review remains open. |
| 4. Favicon and preview | Implemented locally | The existing eye mark and a real 1200 × 630 viewer capture are packaged for sharing. The production image URL can only be checked after publishing. |
| 5. Error message | Implemented | The existing 2D fallback keeps working. Recovery text distinguishes downloading the web models from opening a self-contained file. |
| 6. Help | Implemented | Three first steps, keyboard-accessible disclosures, advanced topics near the end and retained credits. |
| 7. Small phones | Implemented in the main viewer | Increased small text in app.css, kept Help reachable and folded secondary controls at startup under 600 px high. The six lab tabs wrap on narrow screens. |
| 8. Loading and textures | Implemented | Removing the hidden Hair mesh's unused opacity image reduced `assets/driver.glb` from 6,560,440 to 5,599,012 bytes. The visible hair and face textures are unchanged. Five paired browser renders matched in `tools/check-hair-loading.mjs`. These sizes cover the driver model alone. |
| 9. Likeness and wheel marks | Wheel logos removed · portrait provenance unverified | [4452973](https://github.com/reubenask/driverscope/commit/4452973ddbd7244ed6531844b12caed147d8e5d3) removed both wheel logos from the sedan drawing and its 4K image. The vehicle and driver remain the same. The model notices do not establish permission for the supplied likeness. |
| Simplification | Stages 1 and 2 implemented | Illustration and the Workbench guide share [five topics](README.md#tools). **Compare cameras** contains the placement sketch. **Signal timing** contains Twin signals. Older links open the corresponding tool and retain the selected time. |
| Gaze timing | Clarified | A fixation can begin just before the visit is counted. At 5.45 s the mirror fixation totals 0.98 s and overlaps its visit for 0.97 s. The calculation is unchanged. |
| Workbench recovery | Opt-in | **Study → Auto-save & recovery** stores one local draft of confirmed edits. It can contain raw data. Reattach videos separately. See [file handling](workbench/IO.md). |
| Full CSV | Implemented | Every field returned by the motion sample, including nested foot contacts, target vector and optional closed-eye travel, plus metadata and derived signals. Other labs keep their own exports and import formats. |
| Research measures | Implemented with definitions | Separate mirror, downward, unclassified and closed-lid states. Explicit cue required for a brake interval. No inferred attention score. |
| Synthetic drivers | Implemented as fixtures | Three reproducible variations and the original script. Keep the optional local Signal sync import for testing authorized data and independent validation. No real data is required. |
| Events | Implemented in this lab | Simulated lead vehicle and brake lamps, a phone-directed target and a prolonged closure. Each has a frame address. They are separate, scheduled events. |
| Sensor problems | Defer new error rates | Signal sync already exercises missing channels, rate changes and delay. Environment simulates appearance and geometric occlusion. Inferring a camera miss from darker RGB pixels would require a sensor model. A useful next test would inject labelled faults into a copy of the signal, retaining the clean source and the exact missing-frame mask. |
| Methods | Implemented | The lab includes a collapsible methods section with source links. Detailed assumptions and reproduction checks follow. |
| Visual overhaul | Defer | Preserve the existing face, groom, driver, cabin and presentation. Compare matched close-up frames before further changes to skin or hair. |
| Publication | Separate step | Build from source and templates. Verify the generated `index.html`, `workbench.html` and model files before updating Pages. |

## What the numbers mean

The `driverscope.synthetic.v1` CSV has 47 columns and 1,140 data rows. Each row represents the half-open interval from frame `i / 30` until `(i + 1) / 30` seconds. Frames run from 0 through 1,139. Seek, playback speed, rendering load and camera angle do not change the export. Numeric serialization uses 11 significant digits to suppress differences in the last bits of trigonometry between engines. `NA` means unavailable or inapplicable. Use `frame` as the join key.

| Signal group | Definition |
|---|---|
| Source | `source=simulated`, schema version, profile, integer seed from 1 through 999999 or NA for Original, rate and duration. `chapter_index` is the zero-based time segment of the original script. Use actual signal columns to determine events. |
| Gaze | Count only open eyes with a labelled target. Time away includes mirrors and downward targets. Scanning, blinking, closed and unavailable frames are unclassified and interrupt a glance. Longest glance is the longest uninterrupted run away. The target coordinates are cabin-space metres. Positive X points toward the driver's left, Y up, Z forward. |
| Eyes and face | `lid_fraction` combines blinks and the long closure. The summary counts samples strictly above 0.65 over all 1,140 frames. `held_closure` excludes brief blinks. `closed_travel_s` and `closed_travel_m` integrate the held episode only, then retain its total. These are animation parameters. No aperture measurement, clinical drowsiness score or PERCLOS estimate is available. Jaw, brow and settled are dimensionless animation weights. |
| Wheel and hands | Wheel, head yaw and head pitch are in radians. A hand is off when its release exceeds 0.12. Time with either off counts the union once. Left and right flags allow separate totals. The profiles retain the same right-hand release to isolate that part of the script. |
| Pedals and motion | Pressure, transfer and lift are normalized animation values. A contact starts on reaching a pad. Pressure can start later. Speed is km/h and distance is the trapezoidal integral of sampled speed in metres. The final stop reuses the eased brake curve with a changed transfer interval and recalculated deceleration gain. |
| Cue | Generated runs illuminate the lead car at frame 900. Onset is the first zero-to-positive brake transition on or after the cue. A brake already held does not qualify. `cue_to_brake_s` stays NA until onset. Frame quantization adds up to 1/30 s. The interval stays NA throughout Original. The lead car is an illustration with a 22 m initial gap and a three-second stop from 10 m/s. |

## Evidence and design choices

No participant data was imported. A seeded generator draws all parameters before playback. The ranges below are deliberate test inputs. Study means from separate tasks do not describe the distribution of individual drivers.

* **Glances.** Two condition means of 0.69 and 0.93 s and a 2 s analysis threshold informed the short holds and longer stress case. [On-road glance study](https://pmc.ncbi.nlm.nih.gov/articles/PMC4917911/). The instrument hold is sampled between those means. The phone target uses 2.0–2.4 s. Transitions into and out of a target affect its labelled frame duration.
* **Blinks.** A laboratory resting-blink experiment measured a mean of about 148 ms. [Blink experiment](https://pmc.ncbi.nlm.nih.gov/articles/PMC7545084/). The base animation lasts 150–190 ms, scaled by 1.04 for Distracted and 1.8 for Drowsy. A separate simulator study reported closure episodes in a 1–3 s grouping. [Prolonged closure study](https://pmc.ncbi.nlm.nih.gov/articles/PMC4957187/). The Drowsy example adds a 1.0–1.9 s hold with eased transitions.
* **Braking.** A small simulator study reported condition means including 0.88, 0.95, 1.14 and 1.18 s. [Smartphone and braking experiment](https://pmc.ncbi.nlm.nih.gov/articles/PMC4757568/). This example interpolates between the first two for Attentive and the last two for Distracted. Drowsy deliberately reuses the slower fixture for a matched test. The study did not establish that value for drowsiness. No preceding glance or closure causes the programmed response.
* **Steering.** The original wheel curve supplies the shape. A seeded factor of 0.94–1.06 multiplies the curve, with another factor of 1.12 for Distracted or 0.78 for Drowsy. Those choices make playback easy to distinguish. They have no empirical calibration and do not simulate lateral vehicle dynamics.

## Reproducible checks

For seed 42, changing only the profile should give the following readings. These are expected outputs of the code. They cannot demonstrate a behavioural effect.

| Profile | Away | Longest away | Lid weight above 65% | Brake onset | Cue to brake |
|---|---:|---:|---:|---:|---:|
| Original | 4.60 s | 1.37 s | 7.0% | NA | NA |
| Attentive | 4.60 s | 1.37 s | 2.3% | 929 | 0.97 s |
| Distracted | 5.93 s | 2.33 s | 2.5% | 936 | 1.20 s |
| Drowsy | 4.60 s | 1.37 s | 8.0% | 936 | 1.20 s |

Run `npm run build` and `npm run build:pages`. Run `node tools/check-synthetic-study.mjs` for independent fixtures and all exported fields. Run `node tools/check-synthetic-lab.mjs` for the browser downloads, frame boundaries, playback and screen sizes. The startup, mobile, controls and packaging checks are `node tools/check-audit.mjs`, `node tools/interaction.mjs`, `node tools/check-alignment.mjs` and `node tools/check-pages.mjs`.

### Verification in this review

* Compared the original motion to `d99b8ad` at 240 Hz including the endpoint. All 9,121 states matched exactly.
* Checked every exported field in four runs. Downloaded all four files in Chromium and compared them byte for byte with the numerical model. The lab test also checks seed validation, replay, rotation, event jumps, returning from another lab and eleven screen sizes.
* Confirmed the last frame with both hands on is 610 and the first frame with the right hand off is 611. The brake lamps are off at 899 and on at 900. With seed 42 the first positive brake sample in Distracted is 936. The UI shows even pressure below 0.1%.
* Rebuilt from a clean copy of the proposed files with `npm ci --offline`. Both web and offline builds matched the local outputs byte for byte. The web packaging test served a local copy under the Pages path.
* Browser tests used Chromium with desktop, touch and phone-sized viewports. No physical phone, Safari, Firefox, public crawler or real sensor was tested.

Before studying real behaviour, predefine the cue, gaze categories, sensor clock, missing-data policy and minimum brake threshold. Compare independent human labels with the exported classifications on authorized recordings. Evaluate timing error and missingness separately. A scripted run can establish software correctness only.
