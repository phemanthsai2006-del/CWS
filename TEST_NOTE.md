# End-to-End Review Flow — Test Note (Subtask 3)

**Scope:** Connected `clip_viewer.py` playback/spectrogram viewing, label decision controls, redacted `review_records.csv` persistence, and saved-record retrieval into one workflow. Tested on the permitted sample set (`CWS-SMP-001` to `CWS-SMP-003`).

## Test Cases & Results

| Test Case | Input / Action | Expected Result | Status |
| :--- | :--- | :--- | :--- |
| 1. Open & Play Clip | Upload permitted sample clip (`CWS-SMP-001`) | Audio player and Mel spectrogram render with `Location: REDACTED` banner | Pass |
| 2. Confirm Label | Select `Confirm` and click `Save Review Record` | Row appended to `review_records.csv` with all 12 provenance columns | Pass |
| 3. Correct Label Validation | Select `Correct` with empty corrected species box | Error shown; incomplete record blocked from saving | Pass |
| 4. Correct Label Save | Select `Correct`, enter `Emerald Dove`, save (`CWS-SMP-002`) | Saved with `corrected_label=Emerald Dove` and `location_redacted=true` | Pass |
| 5. Missing Reference Label | Leave reference label blank (`CWS-SMP-003`), save as `Uncertain` | Saved cleanly with `reference_label=NA` | Pass |
| 6. Retrieve Saved Record | Search `CWS-SMP-002` in Section 3 | Displays matching saved row from `review_records.csv` | Pass |
| 7. Privacy Check | Inspect all saved rows in `review_records.csv` | No GPS coordinates or confidential site names; `location_redacted=true` on all rows | Pass |

## Fixes Applied During Check
- Added validation to block empty `clip_id` or missing `corrected_label` when `Correct` is selected.
- Enforced fixed 12-column schema (`EXPECTED_COLUMNS`) so appended rows never misalign.
- Added Section 3 (`Retrieve Saved Review Records`) with `clip_id` search and redaction check summary.
