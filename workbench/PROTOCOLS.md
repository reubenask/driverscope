# Study protocols

Use a study code and fictional data for a dry run. Choose **Protocols** to open four independent workflows. Save the study as JSON to resume. Excel includes an embedded copy, and the analysis report lists the recorded fields. Trials, visibility labels and evidence notes remain local until you export a file.

## Comprehension

Set a positive integer seed and a transfer delay in seconds. Each seed selects a training arm with or without feedback and shuffles four cases per phase. Assign seed values prospectively and balance the training arms before collecting responses. A seed reproduces the prompts and order. The program does not enforce group balance across studies.

The task asks who commands each axis in a simulated case. Manual assigns both axes to the human. Steering only assigns steering to the system and pedals to the human. Pedal only assigns the reverse. Combined assigns both to the system. The four transfer cases describe a change of state. These task definitions are independent of any demonstrated vehicle. They do not measure responsibility, actual control effort or driving ability.

After selecting **Show next case**, choose both controllers, rate confidence from 0 to 100 and submit. The timer spans the browser prompt through submission, including the confidence entry. Switching away interrupts an unanswered case and resets its timer on re-entry. Repeated exposure is possible. Keep the task in the foreground and document interruptions. The transfer delay uses the computer clock from the last training submission. Transfer never gives trial feedback. The results list both-axis correctness, mean confidence and mean response time separately. Raw answers include each axis. A demonstration with delay zero exercises the workflow without testing retention.

## Observability

Declare one binary criterion, capture instant, target and setup per paired label. Code the reference independently before entering the prediction. The tool records the pair but cannot enforce blinding or verify source alignment. Use a manual image label for a geometric visibility claim. The other options support a mapped area hit or a pose threshold after independent alignment. A device name identifies the analyst's chosen reference and does not connect to it.

Record simulated outdoor weather separately from measured cabin illuminance. A blank lux field stays unknown. A measured value of zero remains zero. The table keeps setup, target, criterion, method, light, weather, eyewear, occlusion and source type separate. The false-positive fraction uses false positives divided by all paired reference negatives. Unknown pairs are reported separately. An empty denominator displays a dash. For a visibility study, audit false-visible cases first. Retain the original files and eligibility decisions for independent verification.

## Event windows

Select an annotation or enter an event time. The default windows use two seconds before and two seconds after. The event sample belongs to the after window. Both windows exclude their right endpoint. Logged authority, mode and override use known label counts. Individual timestamped NASA-TLX items use means of valid responses. The interface shows valid readings over available rows and valid time coverage where a nominal rate was supplied. Untimed ratings stay in **Compare**.

Each saved snapshot preserves the event, window width, source IDs, rates, anchors and results. Later clock changes do not revise prior snapshots. Recompute a snapshot after any correction. Save the original source study with each analysis. Interpret overlapping windows as shared observations. No composite workload score or statistical inference is produced.

## Regulatory evidence

Record the OEM and exact variant, software version, market, document edition, clause and source identifier. Keep unsupported entries unknown. An observed item requires a written observation and a retrievable artifact reference. Review applicability, test conditions and evidence quality separately with a qualified reviewer. The register does not verify references, perform certification or issue compliance decisions.

## Verification

Run the deterministic checks with `node tools/check-wet-design.mjs`. For the generated Workbench, add `--browser` to exercise the sample, all four workflows and JSON export at desktop and phone widths. These checks use scripted entries and fictional examples. Participant comprehension, hardware timing, sensor performance and regulatory applicability remain untested.
