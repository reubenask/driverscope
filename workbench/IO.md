# Workbench data files

Workbench reads user-selected files in memory. Use synthetic data for demonstrations. Before opening an authorized study, remove direct identifiers from filenames, labels, cell values and annotations. Treat exported workbooks and JSON as sensitive. Both can include the complete raw tables, including unchecked fields.

On a private device, **Study → Auto-save & recovery → Enable auto-save** keeps one draft of confirmed study changes in IndexedDB. This can include raw data, filenames and annotations. Other users of the same browser profile and other pages on the same origin can access it. Linked videos and unfinished form entries are excluded. After a reload, choose **Restore draft** or **Delete draft**. Use **Resume auto-save** to keep saving after restoration. Turning off auto-save keeps the previous draft. Export a file for a portable backup. The draft has no version history.

## Import and restore

1. Keep the original file offline. Use one rectangular table per clock, sample rate and source type. Give the clock its own column and label every field. Choose the sheet and header row. The importer keeps mapped and unmapped fields in source order below that row.
2. Select the timestamp format, sample rate if known, channel names, measurement units and optional per-channel validity fields. Boolean validity accepts 1, true, yes, OK or valid. For continuous scores choose [Numeric quality](QUALITY.md), enter the score unit, choose the operator and specify the cutoff or inclusive limits. No score threshold is inferred. A measured zero can pass independently of a zero quality score.
3. Enter matched clock anchors in seconds. Use capture times. If the offset is unknown, leave the source unaligned. Distinguish frame numbers from elapsed time. Only convert frames directly to time for a verified constant rate. Use explicit timestamps for variable rates and discontinuities.
4. Save the study as JSON or XLSX. To reopen the same study, select the saved file. An exported workbook restores its versioned hidden snapshot. Editing the visible report sheets has no effect on that snapshot. To use edited values, save the edited source sheet separately as a fresh workbook or CSV, then map it as a new source. Reattach local video separately.

| Input | Interpretation | Bounds |
| --- | --- | --- |
| CSV or TSV | UTF-8. Comma, semicolon or tab. Quoting is supported. Fields stay as text, including leading zeroes. Short rows receive trailing nulls and a warning. | 48 MiB. Parsing proceeds in 256 Ki-character chunks after decoding the file in memory. |
| JSON records | An array of flat objects. Union of field names in first-seen order. Absent fields become null. Quote identifiers and nanosecond timestamps that exceed safe integer precision. | 48 MiB. Numeric literals use JavaScript number precision. |
| XLSX | Up to 64 sheets. A populated sheet can be selected. Numeric cells remain numbers. Text dates remain text. Excel date cells become ISO strings. Check the original clock and timezone before mapping. | 16 MiB archive, 64 MiB declared decompressed entries, up to 2,048 ZIP entries and 450,000 rectangular cells across sheets. No encrypted files, ZIP64 or legacy XLS. |
| Saved JSON study | Full source rows, mapping, anchors, provenance, annotations, audit and condition metadata. | 48 MiB. Prefer JSON for large studies. |
| Saved XLSX study | Study, Sources, Channels, optional Report and visible raw data sheets. A very hidden sheet carries the restorable JSON as indexed UTF-8 byte chunks encoded in Base64. This is not encryption. | XLSX limits apply, plus 59 sources, a 16 MiB snapshot and 32,767 characters per visible cell. |

The file reader checks up to 500,000 rows and 1,024 columns per table and 4 million cells per text table or study. Split larger recordings deliberately, carrying the clock anchors and documenting the boundaries. These limits are memory guards, not guarantees on low-memory devices. The ZIP preflight checks declared sizes only. Use trusted local files. The browser does not evaluate formulas or follow spreadsheet links. A formula cell contributes only its cached value, which may be stale. Missing results and spreadsheet errors become null. Keep identifiers as text in Excel before export. Neither lost leading zeroes nor rounded clock ticks can be recovered after numeric conversion.

## Schema

The study identifier is `driverscope.wet/1`. Column indexes are zero-based. The source clock and native units remain alongside the derived study timestamps. A source may be SIMULATED, RECORDED, LIVE, ESTIMATED or UNKNOWN. A file label records the declared provenance and does not establish how the values were acquired. A minimal synthetic study follows.

```json
{
  "schema": "driverscope.wet/1",
  "name": "Fictional wheel check",
  "code": "S-01",
  "sources": [{
    "id": "wheel",
    "label": "Generated wheel samples",
    "filename": "synthetic.csv",
    "sheet": "wheel",
    "provenance": "SIMULATED",
    "headers": ["capture_ms", "command", "valid"],
    "rows": [[100, -125, 1], [150, null, 0], [200, 0, 1]],
    "timeIndex": 0,
    "timeUnit": "ms",
    "rateHz": 20,
    "channels": [{"column": 1, "key": "applied_steer", "unit": "deg", "validityIndex": 2}],
    "anchors": [{"local": 0.1, "study": 0}]
  }],
  "annotations": [],
  "audit": [],
  "conditions": []
}
```

Time units are `s`, `ms`, `us`, `ns`, `iso` with zone, `clock` for elapsed hh:mm:ss.sss, `excel` for raw serial days or `frame` with an explicit positive rate. Unknown rate uses null. Unknown offset uses an empty anchor list. Channel keys are unique within a source and use lowercase letters, digits and underscores, beginning with a letter. Inspect units during mapping. Use distinct sources for different clocks. Compare original and corrected times before drawing conclusions. A successful file read alone does not validate alignment.

## Converted instrument tables

These are fictional mapping examples. They do not establish native format compatibility. Keep the original equipment and software versions, calibration, export settings and conversion code with the study.

**Tobii.** Use a sample-level table or a documented conversion, preserving the original timestamp unit, coordinate frame, validity and event IDs. An AOI or interval summary lacks the sample sequence needed for replay. [Tobii export formats](https://connect.tobii.com/s/article/Metrics-export-formats?language=en_US)

```csv
time_us,gaze_x_px,gaze_y_px,gaze_valid,aoi,fixation_id,pupil_mm,pupil_valid
1000000,812,445,1,Road,001,3.2,1
1020000,818,443,1,Road,001,,0
1040000,,,0,,,,0
```

Map time to microseconds. Map gaze X and Y in pixels, AOI and fixation ID as labels with the supplied gaze flag, and pupil in millimetres with its own flag. Use separate flags or channels when the source differentiates eyes or event validity. Record the scene dimensions, coordinate origin, eye selection, calibration and area mapping. A point on a head-worn camera image does not identify a fixed road object by itself. Preserve supplied labels separately from any future projected intersections. Compare visit definitions before comparing counts. [Tobii Pro Lab metrics](https://connect.tobii.com/s/article/understanding-tobii-pro-lab-eye-tracking-metrics?language=en_US)

**Xsens.** Export a spreadsheet or convert MVNX outside Workbench. Keep acquisition timestamps, original frame IDs and segment definitions. Explicitly record coordinate axes, reference pose, rotation order, units and any frame skipping. Keep calibration frames separate from trial frames. [Xsens exporter options](https://base.xsens.com/article?article=Exporter-Types&lang=en_US)

```csv
time_ms,frame,head_yaw_deg,head_pitch_deg,right_wrist_x_m,pose_valid
2500,150,12,-2,0.44,1
2516.667,151,13,-2,0.45,1
2550,153,,,,0
```

Map capture time in milliseconds and the frame channel as a frame index. Map yaw and pitch only after a documented conversion to the desired reference frame. Use a custom channel for wrist position in metres. Apply the validity flag to the three pose fields. A wrist coordinate alone does not establish wheel contact. Do not equate head direction with gaze.

## Reproduce the checks

Run `node --test tools/check-wet-io.mjs` for pure file checks. Run `node tools/check-wet-io.mjs --browser` for the additional offline Chromium round trip. The browser test checks raw study equality and literal formula-like strings without network requests. Workbook ZIP timestamps can differ between exports. Compare the restored study, not binary ZIP bytes. This check covers generated files only.

The local bundle uses ExcelJS 4.4.0 and Papa Parse 5.7.2. The build includes their license texts. No data service is required.

### Run identity and validity

Each synchronized timeline is for one participant, one session and one run. Keep sessions separate even when their clocks both start at zero. When recognized participant, session or run columns or identifier metadata conflict, import and restore reject the combination. Leading zeroes in text codes matter. The planned trial code and the observed run identifier are distinct. Missing identifiers cannot confirm a match. Verify these manually, especially for custom headers. Group summaries, rosters and as-run logs remain separate from this timed join.

Raw cells retain unavailable labels. Text markers such as `unknown`, `not recorded`, `missing`, `invalid`, `unavailable`, `N/A`, `null` and `NaN` are unavailable observations in derived channels. If these are meaningful categorical responses in your instrument, declare and document a distinct response code during conversion before using this version.
