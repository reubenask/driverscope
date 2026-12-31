# CARLA observer logs for Analytical Workbench

## Available offline

Open Sources → CARLA. Download the example or play the mock stream. The stream delivers synthetic packets to this tab without a server. Select Add source, then review the data on study time. Open JSON log accepts the bridge format below, not a simulator recorder binary. Existing flat exports can instead use the ordinary source mapper.

This is a receiver for exported snapshots. No client, socket, simulator installation, actor control, real participant or physical hardware was used in development. A recorded simulator run is evidence of simulator output only.

### File contract

Use one unencrypted UTF-8 JSON object per episode, map, vehicle and clock. Limit files to 32 MiB and 100,000 unique capture frames. The version and schema are exact. Missing values use JSON null or an absent optional field. Each frame needs a nonnegative integer frame ID and nonnegative elapsed seconds. The following fictional record shows a single frame with no logged authority and an unknown clock offset.

```json
{
  "schema": "driverscope.carla/1",
  "version": "0.9.16",
  "map": "Synthetic example",
  "actor_id": 7,
  "provenance": "SIMULATED",
  "rate_hz": 20,
  "anchors": [],
  "frames": [{
    "frame": 120,
    "elapsed_seconds": 6,
    "arrival_seconds": 6.015,
    "vehicle_x": 68,
    "vehicle_y": -7,
    "vehicle_z": 0.4,
    "speed": 12,
    "control_frame": 120,
    "applied_steer": -0.5,
    "applied_throttle": 0.18,
    "applied_brake": 0,
    "lateral_authority": null,
    "longitudinal_authority": null,
    "sun_altitude_angle": -15
  }]
}
```

- **Capture clock.** `elapsed_seconds` is the world snapshot time. Keep `arrival_seconds` on its own documented clock. Do not subtract these values unless both clocks are independently aligned. The row order preserves delivery order. The analysis index uses capture time. `rate_hz` is the source rate or null for unknown. Each anchor is a pair of local and study seconds. Use `[]` if alignment is unavailable. An unused frame number in the range is an absent frame. Intentional subsampling may produce absent frames too.
- **Origin.** Use SIMULATED for the example, RECORDED for a logged simulator run or UNKNOWN if uncertain. The file-level label does not authenticate a device. Split additional human measurements by their native clocks and provenance. The imported world coordinate declaration only describes a simulator frame. It does not calibrate a physical camera.
- **World.** Position uses `vehicle_x`, `vehicle_y`, `vehicle_z` in metres in CARLA's left-handed Z-up frame. Optional `vehicle_yaw` is in degrees. Supply `speed` as a nonnegative velocity magnitude in m/s. Preserve raw velocity components in a separate source if needed. [CARLA rotation](https://carla.readthedocs.io/en/0.9.16/python_api/#carlarotation) [Actor snapshot](https://carla.readthedocs.io/en/0.9.16/python_api/#carlaactorsnapshot)
- **Commands.** Prefix `steer`, `throttle` or `brake` with `applied_`, `human_` or `machine_`. Steering is normalized from −1 to 1. Pedals are independently normalized from 0 to 1. Applied fields require a matching `control_frame`. CARLA's get_control returns the last applied tick's control. It does not identify who requested it. Human and automation requests and authority require independently logged experiment signals matched to that frame. Use human, machine or unknown for each authority axis. Preserve optional logged `mode` and `override` as distinct text fields. [Vehicle API](https://carla.readthedocs.io/en/0.9.16/python_api/#carlavehicle) [VehicleControl](https://carla.readthedocs.io/en/0.9.16/python_api/#carlavehiclecontrol)
- **Weather.** Optional `weather` is a source label. The observer log supports `cloudiness`, `precipitation`, `fog_density` in percent and `sun_altitude_angle`, `sun_azimuth_angle` in degrees. Version 0.9.16 documents weather as affecting RGB appearance directly. An image-based controller may respond differently. Do not infer controller changes, human responses, cabin illumination or physical vehicle behavior from a weather field. [Weather parameters](https://carla.readthedocs.io/en/0.9.16/python_api/#carlaweatherparameters)

## Future lab host adapter

1. Use a separate approved GPU simulator host. Match the simulator and Python API to 0.9.16 and record the map, episode, actor, output rate and trial code. The packaged targets are Windows and Ubuntu. No simulator installation is required on the browser computer. [Platform requirements](https://carla.readthedocs.io/en/0.9.16/start_quickstart/)
2. Keep the existing experiment owner as the sole tick source. Supply an observer with a copy of each already-produced snapshot. It must not issue ticks, change settings, spawn actors or apply controls. Derive frame and elapsed seconds from the same world snapshot. Resolve the study actor within that snapshot. Skip absent actors as missing observations. [Synchrony](https://carla.readthedocs.io/en/0.9.16/adv_synchrony_timestep/) [WorldSnapshot](https://carla.readthedocs.io/en/0.9.16/python_api/#carlaworldsnapshot) [Timestamp](https://carla.readthedocs.io/en/0.9.16/python_api/#carlatimestamp)
3. Preserve the capture IDs of delayed sensor frames. Save initial observed weather and changes with matched frames. Leave unobserved values missing. Join only controls that can be attributed to the same tick. Validate control delay and frame association against independently logged owner data. Reject duplicate frame IDs and start a new source after resets.
4. Test offline files on synthetic inputs before any live integration. Only a later authorized pilot should evaluate a host-local read-only stream. Keep transport off the public network. Compare capture timestamps with independent event markers, test delayed packets and disconnections and verify the observer does not change run timing or control. No live adapter is enabled here.

## Test evidence

Run `node --test tools/check-wet-carla.mjs`. The built-in 20 Hz fixture covers frames 90 through 149 with frame 121 deliberately absent. Frame 119 arrives after 120. Seeking from 1.50 s back to 1.45 s returns day after night. Frame 125 lacks applied commands while the separate machine request remains. Other cases exercise normalized commands, unknown clocks and authority, schema rejection, cancellation, and source restoration. These assertions validate the offline contract, not CARLA performance.

## Scenario exchange

Open Analytical Workbench → Import → CARLA log → Scenario exchange. The [direct link](https://reubenask.github.io/driverscope/workbench.html?step=carla) also opens this panel directly.

**Problem and research question.** Can another researcher recover the planned scene or the observer's capture sequence without mistaking one for the other? A delayed delivery should not change the order of simulated events, and an AR design should not be mistaken for observed vehicle movement.

**Procedure.** Choose **Use log above** for the loaded log or synthetic example. Alternatively use **Open scenario JSON** to select one local AR **Save setup** file, one observer log or a previous package. Only include files approved for this use. **Save scenario package** stores a single source, including its original values. Reopening validates the source and recomputes the mapping. Use **Extract AR setup** with **Open setup** in AR windscreen or **Add log to study** to review a log on its own clock. There is no automatic pairing. Independent alignment evidence is required before comparison.

**Contract.** A UTF-8 JSON object with schema `driverscope.scenario/1` has a UTC package creation time, kind (`recipe` or `observer`), declared provenance, clock, optional setup ID, conversion metadata and a complete embedded payload. An AR script also describes clip duration, clip offset, authored item intervals and planned switches. These are design parameters. Detection, cue visibility and response must be evaluated separately. Observer metadata retains CARLA 0.9.16, actor, map, nominal rate, anchors and packet order. File import is limited to 32 MiB. Reopening checks derived fields against the current implementation. It cannot authenticate the source or prove unmodified custody.

**Optional XML.** View **ASAM export and limitations** before exporting.

- [OpenSCENARIO XML 1.3 trajectories](https://publications.pages.asam.net/standards/ASAM_OpenSCENARIO/ASAM_OpenSCENARIO_XML/v1.3.0/06_general_concepts/06_09_trajectories.html) use a [catalog](https://publications.pages.asam.net/standards/ASAM_OpenSCENARIO/ASAM_OpenSCENARIO_XML/v1.3.1/generated/content/Catalog.html) of open polylines with timed XYZ world positions. The catalog holds only ego positions. It contains no storyboard or executable simulator task. It omits orientation, weather, control, perception and other actors. No [OpenSCENARIO DSL](https://www.asam.net/standards/detail/openscenario-dsl/) interpretation, XML import or live networking is implemented.
- The observer conversion sorts by capture frame, uses native elapsed seconds and converts left-handed XYZ to right-handed X, −Y, Z. Gaps in capture IDs, absent XYZ or intervals exceeding 1.5 nominal periods break the polyline. Segments shorter than two samples stay only in JSON. Non-increasing capture times or an unknown nominal rate disable XML. In-segment interpolation is a consumer choice. Frame IDs, arrival times, unmeasured values and anchors remain in JSON. Never equate these clocks. [CARLA synchrony](https://carla.readthedocs.io/en/0.9.16/adv_synchrony_timestep/)
- The AR conversion targets selected straight lakeside scenes and straight lakeside work zones. The supported traffic IDs are 01, 13, 16, 17, 18, doors, backlog, mist, hiddenqueue, leftwalk and unlit. Local X is distance from the initial station, Y is negative right offset, and the flat road uses Z = 0. Samples are computed every 0.1 s including the endpoint, independently of the browser display rate. The optional [OpenDRIVE 1.8 road](https://publications.pages.asam.net/standards/ASAM_OpenDRIVE/ASAM_OpenDRIVE_Specification/v1.8.1/specification/09_geometries/09_02_road_reference_line.html) approximates six 3.6 m [lanes](https://publications.pages.asam.net/standards/ASAM_OpenDRIVE/ASAM_OpenDRIVE_Specification/1.8.0/specification/11_lanes/11_06_lane_geometry.html) separated by a 0.35 m border each side of the reference line. Junctions, ramps, bends, road furniture, grades, signals and georeferencing are outside this subset. CARLA poses alone cannot establish a road map.

**Checks.** `node tools/check-scenario-exchange.mjs` covers 39 traffic recipe round trips, 11 straight layouts, source clock, gaps, unavailability and malformed packages. `node tools/check-modal-exchange-ui.mjs` exercises saving a gallery setup, exchanging it, checking both XML documents for parseable structure, reopening the observer and rejecting an unknown schema. Full schema and receiving-tool conformance, live simulator behavior and optical equivalence remain untested.
