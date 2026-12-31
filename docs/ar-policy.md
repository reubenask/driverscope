# AR cue experiments

Open [the cyclist example](https://reubenask.github.io/driverscope/?lab=ar&scene=blindcycle), or choose **AR windscreen → Setup → Cue experiments → Connected perception → Load cyclist behind van**. This loads a separate 30-second single drive. It preserves the gallery numbering. The road and roadside messages are synthetic.

Use **Compare** and set **Compare by** to cue policy, roadside message or cue location. A keeps the study settings and B changes only the selected factor. Changing B does not edit the setup or show a second condition to a participant. Compare display styles separately. Save each chosen study condition as its own setup. The four-drive schedule balances display styles, without balancing these additional factors.

## Adaptive windscreen

**Question.** With the same scripted objects and detector, what happens to recall of secondary road users when a display limits cues during a hazard? Consider reports of uncued and cued objects separately. Check confidence, steering and pedal judgements, button responses and self-reported effort as separate endpoints. No performance benefit is presumed.

| Setting | Rule applied after gating by detection and display permissions |
| --- | --- |
| Always on | Keep every allowed cue. The selected style determines which have markers. |
| Prioritize hazards | Keep the main warning and every urgent cue. Hide lower priorities. The existing 1.5 s equal-priority hold applies to local main warnings. |
| Adapt to gaze zone | Forward keeps allowed cues except routine items during an active warning. Away uses the priority rule. Unknown or quality below 80% falls back to all allowed cues. No policy turns a cue back on when No AR is selected. |

The gaze input is a synthetic state. The alternating fixture switches from forward to away at 8 s and back at 12 s, repeating. A state must persist for 750 ms before it changes the policy. A new urgent object can still pre-empt a lower priority warning. Thresholds are example factors to pilot. Scripted gaze does not establish attention, measured workload, readiness or competence.

The experiment adapts a research question about the trade-off between persistent and context-sensitive information. [Detjen et al., AutomotiveUI 2022](https://www.uwe-gruenefeld.de/pub/takeover-paper.pdf) studied gaze and context during simulated takeover requests. [Euro NCAP](https://www.euroncap.com/on-road-driving/) describes linking driver-state information with assistance sensitivity. Neither source validates these example thresholds or this implementation.

## Connected perception

**Question.** Can a person distinguish an external report from what the local sensor detected? Does a report influence recall of an occluded cyclist or belief in local sensing?

At 15 s the cyclist's centre lies behind a van. Local detection is false. A simulated roadside observer can relay a cyclist report. At 17 s both sources can agree. The first probe still counts as a world event even when the forward exposure rule excludes it. Treat a report of that cyclist as possibly prompted by a cue. The detector belief question concerns the local detector. Do not interpret a reply about the relay as proof of direct sight.

* The scoring target is sampled at 5 Hz in the clip clock. Message ID, object ID, capture, receipt, expiry, confidence and age travel separately from local detection and current world position. An external-only cue uses the captured target point. No motion compensation is applied.
* The default 100 ms delivery delay and 600 ms lifetime are editable. Lifetime starts at capture. At 15.000 s, the latest received packet was observed at 14.800 s, received at 14.900 s and expires at 15.400 s. Its age is 200 ms. At expiry it is ineligible. The display can lag behind the decision. Check `staleAtDisplay` separately from the fusion state.
* Message conditions include local only, uncertain, high confidence, identity conflict, missing and a two-second outage. The outage skips captures in [14, 16) s in every 30-second block. Missing messages have no invented age or confidence. An explicit uncertain flag overrides confidence, and a score below 80% also makes a message uncertain.
* Additional cues may be hidden, limited to confirmed messages, or allowed for uncertain messages. Display permissions, minimum confidence, cue policy and field still apply. A conflict or expired message cannot add a cue. Local detections remain available. Matching local and accepted high-confidence reports use the local position and score. Agreement is a scripted ID match.
* The original display uses a relay caption for an external main warning. Matched marker tiles use R for an external report and ? for an uncertain one. Line-only cues do not identify a relay. Researcher diagnostics and exports preserve source and age.

The object/time split follows the general concept in [ETSI TS 103 324 V2.1.1, section 7.1.8](https://www.etsi.org/deliver/etsi_ts/103300_103399/103324/02.01.01_60/ts_103324v020101p.pdf). This fixture uses local clip axes and synthetic IDs. It has no standard packet encoder, physical sensor simulation, real transmitter, network client, trust verification or standard-conformance claim.

## Digital cockpit and optics

**Question.** Does location change type and location recall when cue content is held constant? Compare the same symbols on the cluster, fixed HUD, low band and spatial display. The original display has different captions and graphics and should be a separate design factor.

Matched layouts replace captioned cues with icons and line-only content with bars. Spatial cues require a forward target. Fixed and spatial displays therefore require a common exposure check before comparing placements. An instrument cluster uses a fixed dashboard position and bypasses glass field and alignment. Marker field and simulated display faults remain in **Display & detection**. A wide low band and a separate head-up display are inspired by [BMW's product description](https://www.bmwgroup.com/en/company/neue-klasse/details-bmw-panoramic-idrive.html). The [ZEISS QuadAlliance announcement](https://www.zeiss.com/corporate/en/about-zeiss/present/newsroom/press-releases/2026/quadalliance.html) describes optical manufacturing goals. Those sources describe concepts and products, with no independent efficacy validation here.

The calculator takes explicit eye right, eye height and seat forward offsets in millimetres. After using Seat fit or Sightlines in the same tab, copy the last displayed offsets when appropriate. The copy button lists the available values. It does not estimate an eye position from body height or camera placement. Links to the original tools open isolated example tabs.

The camera and world are fixed to allow a paired comparison. The illustration applies relative marker displacement only. For screen height 100 and width W = 1600/9, the focal scale f = W × 0.46 × 1.75. Let (u, v) be the reference marker relative to the horizon centre, D the chosen virtual plane depth, Z the target depth in metres, and (x, y, z) eye right, eye up and seat forward in metres. Define k = 1/(D − z) − 1/(Z − z). For the fixed projected layouts the second term is zero. The simulated offsets are

- Horizontal (u × z − f × x) × k + f × tan(yaw)
- Vertical (v × z + f × y) × k

Yaw is entered in degrees and converted to radians. Offset signs are right and down. Marker coordinates in the stimulus are screen fractions. Decision offsets are scene units. The separate 3° display fault adds a horizontal shift. Bright wash reduces opacity by a factor of 0.55, and glare by 0.24. The backgrounds are screen tints. This is a geometric and compositing illustration. Actual eye-box, focal accommodation, luminance, optical contrast, gaze and legibility require independent measurements.

## Audit and checks

The optional `opt.labs` object is version 1. Old setups preserve their original IDs. Workbench stores `ar.policyDecisions` reconstructed at 10 Hz through the last shown time and including that endpoint. It records changes, packet receipts and cue actions, including suppressions. The trace cannot prove frame delivery. Use the browser presentation log for submission timing. Local detection, displayed cue and exposure eligibility remain separate on each scored CSV row. Physical alignment with recorded sensors is unverified.

| Check | Evidence |
| --- | --- |
| `node tools/check-ar-policy.mjs` | Passed legacy identity, 12 invalid settings, state hold and fallback, three matched clips, receipt and expiry boundaries, outages, conflicts, delayed graphics, backward seeking, 1,204 matched physical samples and CSV/Workbench evidence checks. |
| `node tools/check-ar-policy-ui.mjs` with the local preview URL | Passed setup, hidden and revealed cyclist, comparison, save/reopen and four distinct cockpit renderings at five desktop and phone-sized layouts. Inspected screenshots from Chromium. |

No people, real vehicles, sensors, physical phones or optical equipment were tested. If the participant must identify a specific message source, pilot the chosen cue vocabulary and remove conditions where that distinction is unavailable.
