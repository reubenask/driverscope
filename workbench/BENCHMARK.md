# Workbench evidence review

This desk review compares documented methods with the local Workbench design. It does not report a head-to-head product trial. No participant recordings, commercial software, hardware, simulator sessions or external datasets were used for the checks. The reported I/O tests use generated files. All proposed laboratory checks below remain untested.

## Synchronization and review

| Public reference | What it documents | Workbench boundary and a useful next test |
| --- | --- | --- |
| [iMotions Lab](https://imotions.com/products/imotions-lab/) | The product describes integrated sensor acquisition, synchronization and review on a shared timeline. | Workbench brings exported source tables onto study time. It does not establish hardware simultaneity. Feed the same pulse into two instruments, withhold one pulse from the alignment fit and report its signed timing error. |
| [LSL and XDF clock synchronization](https://labstreaminglayer.readthedocs.io/info/time_synchronization.html) | The recorder retains native timestamps and repeated clock-offset measurements. Importers can correct constant drift using a fitted line. | Workbench uses explicit pairs of matched events. One pair estimates offset. Two determine a line. Test residuals on independent events across the run. Split clock resets into separate sources. There is no native LSL or XDF adapter in this file workflow. |
| [BORIS features](https://www.boris.unito.it/features/) | BORIS distinguishes instantaneous events from states with duration and supports offset playback of multiple media files. | Workbench records points, bounded states, rater codes and an edit history. Have two blinded raters mark the same clip. Match points using a predefined tolerance, compare state overlap and inspect unmatched marks. The existence of an audit trail does not establish rater agreement. |
| [DReyeVR paper, section E](https://harplab.github.io/harplab.deploy/assets/pubs/dreyevr_arxiv.pdf) | The authors describe CARLA and VR replay with recorded world state and driver inputs. | Workbench aligns logged channels. The separate Illustration cannot supply missing driver evidence. Replay a synthetic route with a known control change. Check capture frame IDs, timestamps and applied commands before and after backward seeks. Compare against the simulator log rather than visual resemblance. |

## Gaze, camera observability and evidence

**Tobii Pro Lab.** Its visit metric spans qualifying fixations in an area and excludes the transition into and away from that area. An analysis interval may be one of several occurrences of the same time of interest. [Metric definitions](https://connect.tobii.com/s/article/understanding-tobii-pro-lab-eye-tracking-metrics?language=en_US) [Export formats](https://connect.tobii.com/s/article/Metrics-export-formats?language=en_US)

Workbench's area-run counts use consecutive valid supplied area labels inside the selected interval. Its fixation count uses distinct supplied identifiers. A run can contain multiple fixations or no fixation at all. For example, a 600 ms run with two 180 ms fixations includes 240 ms outside those fixations. It does not establish a 600 ms fixation. Split an example across a two-second boundary, add a missing sample and repeat an ID across the boundary. Report the two window counts separately. Recompute the full interval from source rows instead of summing window counts. Compare exported event boundaries against the same filter, area geometry, validity policy and time interval. No vendor-equivalent metric or automatic mapping of moving scene objects is claimed. [Converted table examples](IO.md)

**openpilot.** The project identifies lighting, camera obstruction and a face outside the image as potential monitoring limitations. It cautions against treating the monitor as an exact alertness measure. [Project limitations, DM section](https://github.com/commaai/openpilot/blob/master/docs/LIMITATIONS.md#limitations-of-openpilot-dm)

For Workbench, retain distinct labels for missing frames, unusable observations and observed behavior. At a stationary rig, compare a clear view, an obstructed view and an off-axis face. Record the camera setup and measured cabin lighting separately from rendered weather. Report false-visible errors among independently labeled invisible targets, plus missing and unknown counts. A missing landmark is not evidence that the driver's hand left the wheel.

**Euro NCAP.** The Driver Engagement protocol addresses variation in driver characteristics and occlusion, including eyewear. SD 202 guides repeatable laboratory spot checks against manufacturer-provided information. [Driver Engagement v1.2, section 1.1.1](https://cdn.euroncap.com/cars/assets/Euro_NCAP_Protocol_Safe_Driving_Driver_Engagement_v1_2_ebce03a443.pdf) [SD 202 v1.2, introduction](https://cdn.euroncap.com/cars/assets/SD_202_Driver_Monitoring_Test_Procedure_v1_2_d3420cb629.pdf) [Protocol index](https://www.euroncap.com/safe-driving/)

A review record should identify vehicle variant, software version, market, document version and clause, observed setup, supporting file and unresolved evidence. Keep observations separate from manufacturer declarations. Reviewable evidence and simulated examples do not constitute a rating, regulatory finding or approval. Do not copy illustrative timeout settings into an evidence checklist as measured facts.

**NASA human systems integration.** The handbook considers the people, processes and data around hardware and software across a system's life cycle. [NASA HSI Handbook, NASA/SP-20210010952](https://ntrs.nasa.gov/citations/20210010952)

Assess the workflow itself. Ask a researcher to map a new source, detect a clock error, compare conditions, reopen an export and explain an unknown channel. Track wrong mappings, recovery time and unrecognized uncertainty. Repeat with an independent reviewer. Keep perceived workload responses separate from control commands or gaze.

## Candidate validation datasets

| Candidate | Potential use | Limit of inference |
| --- | --- | --- |
| [manD 1.0, Scientific Data](https://doi.org/10.1038/s41597-024-03137-y) | The paper describes 50 participants and five scenarios in a static simulator, with multiple modalities and a sensor availability report. Subject to access and reuse terms, first compare per-stream completeness and timing on a small permitted extract. | Laboratory data from a different setup cannot validate an unmatched vehicle, sensor placement, driver population or real-road response. Confirm the dataset terms separately from the article license. |
| [Drive&Act project and terms](https://driveandact.com/) | The project documents multiple calibrated viewpoints, annotated activities and pose information. With permission for the intended research, test whether an independently coded action can be recovered from different views. | The site restricts usage to research. Action labels alone cannot verify gaze fixations, control authority or physical contact. Do not redistribute recordings with the app. |

## Mapping designs for controlled validation

These are proposed conversions based on project documentation. Column spellings below in code style denote Workbench keys unless they are file names. Neither dataset was downloaded, imported or validated. The actual workbooks, row types and time origins remain to be checked under the relevant permissions.

### manD 1.0

Treat `DataInfoSheet.xlsx` as the field dictionary. Look up meaning, unit, range and coded values before mapping each channel. Cross-check sensor availability and scenario order in `AvailableData.xlsx`. Separate assessment scores and participant descriptors from time series. A DES score cannot be reclassified as a NASA-TLX rating. [Paper, Data Records section](https://www.nature.com/articles/s41597-024-03137-y) [University project structure](https://rst.etit.tu-dortmund.de/forschung/datensaetze/mand-10/data-structure/)

| Published module | Proposed conversion for one de-identified trial |
| --- | --- |
| EnvironmentState | Keep surrounding traffic, lead distance and reported time to collision as separate custom streams or channels. Retain the source unit and reference object. A simulator observation does not measure cabin illumination. |
| VehicleState | Map ego speed to `speed` after unit checks. Keep acceleration, lateral shift and crossing indicators separate. Preserve logged mode names and cue times. An automation label alone cannot fill actual lateral or longitudinal authority. |
| DriverState | Split eye, physiological, pressure and task tables by sensor clock. Map head rotation, pupil and observed object only when their frames, validity and units are known. Attach authorized video separately. Retain activity intervals as source labels or reviewed annotations. A missing sensor file yields no observations. |

Convert selected text tables outside Workbench to UTF-8 CSV or TSV. Document the delimiters, clock anchors and invalid-value policy. Report discrepancies against the availability sheet per trial before aggregating. [manD project dataset](https://doi.org/10.7910/DVN/SG9TMD)

### DCPT v2

The authors document Excel eye and head recordings, first-person and upper-body footage, takeover timing, and a separate set of fixations mapped to a static simulator image. The recording extract begins 30 seconds before the request. The mapped fixation subset covers five seconds either side. An empty field denotes missing data. [DCPT v2 technical metadata](https://zenodo.org/records/17354775)

| Source fields | Proposed mapping and required checks |
| --- | --- |
| Recording time, sensor and event | Use the recording clock in milliseconds. Resolve any repeated timestamp headers against actual cells. Split by sensor and rate. Anchor the logged takeover request at study second 0 only after checking the event. Preserve pre-event time. Check `Takeover-Time.xlsx` separately. The filename suffix uses tenths of a second and is not the recording clock. |
| Gaze, pupil and validity | Map binocular gaze to `gaze_x` and `gaze_y` in scene-camera pixels. Keep left and right pupil estimates in millimetres as separate custom channels with eye-specific validity. Document any rule for a combined value. Retain unknown validity independently of zero. |
| Movement category, type index, filter, duration and fixation point | Build `fixation_id` only for fixation events using trial, type and index. Retain the filter and duration in ms. Count each event once, even if its duration repeats across samples. Keep fixation coordinates distinct from raw gaze points. |
| Mapped fixation coordinates | Keep `mapped_fixation_x` and `mapped_fixation_y` in reference-image pixels alongside the snapshot identifier. Define any AOI polygons in that same frame and log ambiguous overlaps. Outside the documented subset, report mapping unavailable. |
| Head inertial data and video | Keep angular velocities in degrees per second and accelerations in metres per second squared. Neither supplies absolute head angles alone. Synchronize footage using capture landmarks. Do not equate media arrival, first visible movement, a takeover cue and applied authority. |

Validate a fictional trial first. Put the request at local 30 s, set its anchor to study 0 s, and check that local 29.9 s becomes −0.1 s. Verify a repeated fixation ID counts once within a chosen interval. Mask a mapped point and verify that the raw scene-camera sample remains independently available.

## Decision before a pilot

First establish time agreement independently of behavior. Then evaluate observation availability independently of the behavior classifier. Only compare conditions after declaring the relevant denominator, missingness rule, clock uncertainty, event definitions and analysis interval. Hold back participants or sessions for validation when fitting anything. Preserve individual source clocks and study-level provenance in every review. None of these materials establishes an internal design at a particular manufacturer.

## Additional workflow comparisons

These are design comparisons against public documentation. None of the linked tools needs to be installed. No code, proprietary vehicle logic, externally hosted processing or product performance comparisons are involved.

| Reference | Workbench application | Boundary |
| --- | --- | --- |
| [CARLA ScenarioRunner metrics](https://scenario-runner.readthedocs.io/en/latest/metrics_module/) and [dSPACE ModelDesk Testing](https://www.dspace.com/en/pub/home/products/sw/automotive_simulation_models/produkte_asm/modeldesk/modeldesktesting.cfm) | Keep the event definitions independent of the run. Review evidence after capture. | The Workbench CARLA reader accepts an explicit snapshot export. A rendered trajectory cannot stand in for the measurement used to validate it. |
| [CarMaker](https://www.ipg-automotive.com/solutions/product-portfolio/carmaker) and [ASAM OpenSCENARIO parameters](https://publications.pages.asam.net/standards/ASAM_OpenSCENARIO/ASAM_OpenSCENARIO_XML/v1.3.0/09_reuse_mechanisms/09_03_parameter_distribution.html) | Reuse a parameterized design across a planned set of runs, with the specific factor combination retained per trial. | An exported planner manifest describes a study. It cannot run an OpenSCENARIO file or establish that a scene was realized as intended. |
| [SCANeR Human Factors](https://www.avsimulation.com/en/scaner/add-ons/human-factors/) and [recorded scenario reconstruction in MATLAB](https://www.mathworks.com/help/driving/ug/overview-of-scenario-generation-from-recorded-sensor-data.html) | Preserve the observation's clock and coordinate frame. Make the cue, measured gaze, vehicle commands and controller ownership separately inspectable. | Replays cannot trigger a physical experiment or recreate a missing external actor. |
| [PlotJuggler](https://github.com/PlotJuggler/PlotJuggler), [Foxglove events](https://docs.foxglove.dev/docs/data/events) and [ASAM OpenLABEL](https://www.asam.net/standards/detail/openlabel/) | Give transformations, event times, annotators and the original source row explicit identities. Link charts to replay. | The recipe and annotation formats are local. Native compatibility has not been tested or implemented. |

## Adaptations from other fields

- [Episode review](EPISODES.md) separates eligible opportunities, missing observations, threshold candidates and explicit reviewer confirmation. Context and observation duration matter when comparing runs. The ledger displays sequence differences without imposing a universal order. This adapts ideas from [aviation data review](https://www.faa.gov/documentLibrary/media/Advisory_Circular/AC_120-82.pdf) and [process conformance analysis](https://promtools.org/process-mining-with-prom/).
- [Sensor agreement](AGREEMENT.md) checks paired differences against a stated tolerance. A participant contributes clustered measurements. Keep the denominator, invalid observations and pairing tolerance visible. [NIST measurement characterization](https://itl.nist.gov/div898/handbook/mpc/section4/mpc41.htm)
- [Design planning](PLAN.md) separates a hypothesis, prospective assignments and the observed order. Freezing an analysis saves a timestamped local copy with a digest and a separate deviation log. A file can be edited outside this app. A digest neither authenticates the author nor establishes a registration date. [Open Science Framework preregistration](https://www.cos.io/initiatives/prereg)
- [Analysis sensitivity](SENSITIVITY.md) preserves results under every selected setting, including alternatives whose data are unavailable. Decide on credible options before reviewing outcomes. An event can change order when only the alignment correction changes.
