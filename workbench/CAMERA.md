# Camera observations in Analytical Workbench

## Available without a camera

- **Import landmarks** opens the Body motion mapper. Select the timestamp and units, per-channel validity fields, reference frame, axes and calibration status. Preserve source-specific quality flags. Leave the pose unknown when the calibration or necessary coordinates are unavailable.
- **Choose local video** uses the existing local clip importer. The clip needs a known duration. Study files carry timing metadata. The media itself must be reattached on reopening. Align the clock explicitly and compare against a known event. Video alone does not populate any landmark field.
- **Add simulated landmarks** creates 119 observations over six seconds at a nominal 20 Hz. Head observations at frames 21–25 are intentionally occluded. Frame 47 is absent. Frame 64 has a stale measurement retained in the raw rows and excluded from derived head and wrist values. Six corrupted head measurements, one absent frame and one stale wrist produce independent coverage. The synthetic neutral yaw is adjustable. The three coarse zones use a demonstration band of ±15° around that value. No physical calibration, visual attention, wheel contact or gaze is inferred.

## Optional preview

Access starts only after checking the consent box and pressing Start preview. Permission requests are video-only. The browser requests a modest 640 × 360 view and a preferred 15 frames/s, capped at 20. The preview keeps only the latest timing record and a skipped-callback counter in memory. It does not record, upload, run inference, store device identifiers or append live observations to the study. Stop, collapsing the section, leaving the view, hiding the page and disconnection release the preview. A late permission grant after dismissal releases the returned tracks immediately.

Where supported, the browser provides media time in seconds and a count of presented frames. Capture time may be absent. A discontinuity in presentation counters indicates callbacks missed by the observer. It does not establish hardware frame loss. The status updates four times per second. A muted stream or more than 750 ms without a new callback marks the preview stale. This is a chosen interface diagnostic, with no safety interpretation. [Frame callback metadata](https://developer.mozilla.org/en-US/docs/Web/API/HTMLVideoElement/requestVideoFrameCallback) [Track release](https://developer.mozilla.org/en-US/docs/Web/API/MediaStreamTrack/stop)

## Model bootstrap — NOT TESTED

There is no installed local MediaPipe runtime, WebAssembly distribution or model bundle in this candidate. The preview makes no network request for them. The pins below are proposed for a separate offline integration review. They identify published sources. They do not assert local binary verification, compatibility, model performance or redistribution approval.

Use source release [MediaPipe v0.10.21](https://github.com/google-ai-edge/mediapipe/releases/tag/v0.10.21) for the initial review and lock a matching vision runtime and WebAssembly build only after verifying the exact package contents and notices. The source repository lists [Apache License 2.0](https://github.com/google-ai-edge/mediapipe/blob/v0.10.21/LICENSE). Review each bundle's own terms, provenance, notices and third-party components separately. The model cards linked below report Apache 2.0, FP16 assets and upstream version 1. Generation IDs and expected sizes are from those cards.

| Proposed task and web guide | Model card and file | Published generation | Bytes |
| --- | --- | --- | ---: |
| [Face](https://developers.google.com/edge/mediapipe/solutions/vision/face_landmarker?tab=Web) | [face_landmarker.task](https://huggingface.co/litert-community/MediaPipe-FaceLandmarker) | 1683136941468629 | 3,758,596 |
| [Pose lite](https://developers.google.com/edge/mediapipe/solutions/vision/pose_landmarker?tab=Web) | [pose_landmarker_lite.task](https://huggingface.co/litert-community/MediaPipe-PoseLandmarker-Lite) | 1682624738331272 | 5,777,746 |
| [Hand](https://developers.google.com/edge/mediapipe/solutions/vision/hand_landmarker?tab=Web) | [hand_landmarker.task](https://huggingface.co/litert-community/MediaPipe-HandLandmarker-Full) | 1682480005356399 | 7,819,105 |

The proposed assets total approximately 17.36 MB before the runtime. No assets were downloaded. Before any pilot, verify bundle digests against the published manifests offline, record all licenses and vendor the approved files locally. Keep network access disabled. Run vision in a worker with one in-flight frame and discard stale outputs. Start with a synthetic video before considering an authorized recorded clip. Measure cold start, memory, median and high-percentile latency, callback loss and invalid landmark fraction independently for each device. Validate head axes and neutral calibration against known target poses. Keep occlusion and invalid outputs explicit. A participant camera pilot requires separate authorization.

## Verification

Run `node --test tools/check-wet-camera.mjs` for six synthetic tests. The additional `node tools/check-wet-camera.mjs --browser` check uses a fake, non-replaceable media interface on a blank page. It exercises explicit opt-in, closing, tab hiding, denial and exit, with no actual camera or microphone access. These checks cover permission handling and simulated data integrity. They cannot establish sensor validity or browser performance with real hardware.
