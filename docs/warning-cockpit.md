# Matched cockpit cue pilots

[Open warning trials](https://reubenask.github.io/driverscope/?lab=warnings&study=cues) · Driver warnings → Study → Cue trials

## Research question

With the same programmed reminder, how do response timing, missed cues and separate steering and pedal judgments vary by display location and channel? [Yu et al. (2025)](https://pubmed.ncbi.nlm.nih.gov/40628088/) studied both information type and modality in conditional automation. Their task differs from this stationary acknowledgment task. Compare conditions experimentally and pilot the apparatus before making claims.

## Procedure

1. Select the scripted assistance and reminder. Choose codes only. Switch on **Compare cues in a simulated cockpit** for every condition in a matched comparison. The same background, indicators and response controls appear regardless of channel.
2. Select light, chime, simulated haptics, AR windscreen, dashboard or local speech. At least one is required. Deselect the default light to isolate other channels. Speech requires an English voice the browser reports as local. No online voice is selected. The haptic proxy uses visual lines and never activates vibration.
3. All selected cues share one browser update. The text and speech use “Hold the wheel” or “Look at the road”. Light, chime and haptic graphics signal onset only. The steering and pedal symbols show the programmed assistance. A press acknowledges a cue and leaves the programmed controls unchanged.
4. The default seed varies by participant, session, condition and attempt. An explicit integer seed repeats hidden waits and catch slots at a matched trial count and timing. Identical schedules invite learning, so use them for technical checks or between-person matching. Plan independent schedules and counterbalance order for within-person pilots.
5. Optionally ask both authority questions after each completed trial, including no-cue trials. The participant can select Unsure. The cockpit disappears before questioning. A closed or interrupted form retains the original trial and no answer. Responses measure belief about command allocation only.
6. Export the selected block before closing. Compare cue and catch trials separately. Keep early, interrupted and unavailable attempts explicit. Treat repeated trials as clustered within people. Record confidence, workload, takeover and gaze independently if required.

## Evidence and limits

The CSV separates programmed assignment, browser command status, callback times, participant press, authority form duration, beliefs and per-axis matches. Browser timings are monotonic milliseconds relative to trial start except for the separate form duration, response interval and scheduling delay. Unsure leaves the match blank. A requested visual update, chime schedule or speech callback cannot establish physical delivery, perception or braking. The illustrated windscreen is a fixed text overlay. Screen projection, vibration and acoustic calibration require separate hardware tests.

Run `node tools/check-warning-modalities.mjs` for all 63 nonempty channel combinations across two triggers and two modes, timing matching, callback availability, interruptions, catch trials and missing answers. Run `node tools/check-modal-exchange-ui.mjs` for the participant flow and exported rows with a silent simulated local voice. These tests provide no participant outcomes.
