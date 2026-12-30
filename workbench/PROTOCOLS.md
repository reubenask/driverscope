# Study protocols

Open **Analytical Workbench → Protocols**. Use fictional codes for a dry run. The Workbench stores studies in memory unless you enable browser recovery or export a file. Download JSON to resume on another device. Excel embeds a copy. Keep the study and exports under researcher control. A participant screen is a supervised handoff on a shared device, with no login or access control.

## Comprehension

1. Paste one roster of participant codes, separated by spaces or commas. Start a code with a letter or digit and use at most 32 characters. Dashes and underscores may follow. Keep codes as text to preserve leading zeroes. Leave names and contact details outside the app.
2. Set the delay to transfer and prepare the roster. A randomized initial seed can be replaced with a prespecified one. Each complete block of eight assigns four people to feedback and four to no feedback. Within each group, all four conditions occupy each position once and all directed adjacent pairs occur once per phase. Incomplete blocks and attrition can leave imbalance. A separate seed per participant draws from eligible orders. Save and reuse this roster across sessions.
3. Choose a participant, enter a session code and hand over the participant screen. Each of four training and four transfer cases presents an event and the dashboard before and after it. The facilitator key is in **Allocation and display key**. Filled, outlined and dashed indicators distinguish active, available and unavailable functions. The simulated system can be ready while the driver still has control. The steering and speed questions concern command authority. They establish neither legal responsibility nor measured effort.
4. Collect each response and confidence. **Unsure** stays separate and is excluded from accuracy for that item. Both-axis correctness requires two definite choices. The first selection for each item and the final submission are timed separately from the browser presentation command. Physical screen latency is unknown.
5. The delay uses the computer clock from the last training submission. Transfer provides no feedback. A zero delay exercises the workflow without demonstrating retention. Leaving an unanswered case creates an interrupted attempt. Reopening it records a new exposure. Older v1 records remain read-only with their original scoring and timings.

## Confusion Hunter and Theory Duel

Choose **Confusion Hunter** for predicted mistakes or **Theory Duel** for disagreement. The tools share a case and the same two editable rules. The default models assume the participant trusts the initial indicator. Model A takes a silent ON request as successful. Model B keeps the previous belief until confirmation. Both initially overlook unconfirmed dropouts. The default percentages are deliberately extreme examples. They have no empirical fit.

- The 72 case configurations cross steering and speed control with 12 sequences and three displays. Some have identical visible cues. The other control stays manual. The simulated ON button makes a request even on a second press. Cancel, loss and override deactivate the selected function. Recovery restores availability. This is a fictional policy.
- **See accepted case** and **See declined case** keep the initial view and action matched. A silent request can be declined by a hidden lockout. The actual command differs while participants see the same stimulus. In a separate sequence, missing lane markings precede two steering requests. **State confirmed** supplies a control case.
- For each model let p be its predicted probability of a System answer, conditional on a definite response. On a request, set p to p + (1 − p)q. Cancel sets p to p(1 − q). The update probability q is set separately for silence and button receipt. Loss or override uses the loss probability toward zero. Confirmation sets p to the true state. The rules have no prediction for Unsure.
- Hunter scores the larger predicted error across A and B. Error is p under driver control and 1 − p under system control. Ties favor shared mistakes. Duel ranks |pA − pB| in percentage points. Neither automatically establishes which explanation is true. A scenario can have high predicted error and zero separation.
- Scrub or select an event to inspect the actual command and the intermediate beliefs. The main bars are always the final predictions. **360° replay** opens the same events and authority transitions next to a rotatable scripted driver. The inset represents requests and road cues. The body is illustrative. The link carries only the public scenario key.
- Save cases to the study plan, then freeze the analysis in Protocols. Revisions to saved cases, rules or roster are flagged against the snapshot. Predefine controls and allocation separately. Single-case trials here are selected by the researcher. They do not automatically use the comprehension roster.
- **Run participant trial** requires participant, session and condition codes. Hand over the device at the ready screen. The participant sees the scene, then a Driver, System or Unsure question with confidence. Allow at least two seconds per scene state. Exported browser frame commands and probe time are relative to trial start. First and final times are relative to the probe. An interruption stays distinct from a submitted answer.
- **All scenarios CSV** exports all current configurations, even when filtered. **Responses CSV** includes all attempts with their own frozen rule values, first and submitted answers, and confidence. The study pack includes both files, the audit and study JSON. Interpret repeated trials within participants and keep different conditions separate.

## Illustration sessions

The standalone exercises under **Tools → Interaction & HMI** keep coded attempts only while the page is open. Export each required block or assessment before refreshing or closing. They do not share the Workbench auto-save.

- **Comprehension** uses a shared ordered roster. A complete block of six balances the six positions and immediate predecessor pairs. One matched pair separates assistance availability from active command. Training gives feedback. Assessment feedback is reserved for facilitator review. The numerator and number asked remain visible alongside accuracy among definite answers.
- In the warning study, **Cue trials** assigns a deterministic shuffled block from participant, session, condition and attempt. One quarter of slots have no cue. A concealed 0–4 second wait precedes the selected reminder time. Profile deadlines in the demonstration are unchanged. During the three-second response window, timing starts at the browser cue command. A no-cue press is a false alarm. Waiting through a no-cue trial is a correct rejection. Misses, early presses, unavailable cues and interruptions have separate labels. A click measures a browser response, with no claim about physical cue onset or a real takeover.

## Observability

Declare one binary criterion, capture instant, target and setup per paired label. Code the reference independently before entering the prediction. The tool records the pair but cannot enforce blinding or verify source alignment. Use a manual image label for a geometric visibility claim. The other options support a mapped area hit or a pose threshold after independent alignment. A device name identifies the analyst's chosen reference and does not connect to it.

Record simulated outdoor weather separately from measured cabin illuminance. A blank lux field stays unknown. A measured value of zero remains zero. The table keeps setup, target, criterion, method, light, weather, eyewear, occlusion and source type separate. The false-positive fraction uses false positives divided by all paired reference negatives. Unknown pairs are reported separately. An empty denominator displays a dash. For a visibility study, audit false-visible cases first. Retain the original files and eligibility decisions for independent verification.

## Event windows

Select an annotation or enter an event time. The default windows use two seconds before and two seconds after. The event sample belongs to the after window. Both windows exclude their right endpoint. Logged authority, mode and override use known label counts. Individual timestamped NASA-TLX items use means of valid responses. The interface shows valid readings over available rows and valid time coverage where a nominal rate was supplied. Untimed ratings stay in **Compare**.

Each saved snapshot preserves the event, window width, source IDs, rates, anchors and results. Later clock changes do not revise prior snapshots. Recompute a snapshot after any correction. Save the original source study with each analysis. Interpret overlapping windows as shared observations. No composite workload score or statistical inference is produced.

## Regulatory evidence

Record the OEM and exact variant, software version, market, document edition, clause and source identifier. Keep unsupported entries unknown. An observed item requires a written observation and a retrievable artifact reference. Review applicability, test conditions and evidence quality separately with a qualified reviewer. The register does not verify references, perform certification or issue compliance decisions.

## Verification

Run the deterministic checks with `node tools/check-wet-design.mjs` and `node tools/check-belief.mjs`. Set PREVIEW_URL to your preview root and run `node tools/check-belief-lab.mjs` for the two scenario tools. For the generated Workbench, add `--browser` to exercise the sample, all four workflows and JSON export at desktop and phone widths. These checks use scripted entries and fictional examples. Participant comprehension, hardware timing, sensor performance and regulatory applicability remain untested.
