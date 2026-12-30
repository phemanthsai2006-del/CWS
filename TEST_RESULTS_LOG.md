# Task 4 — Subtask 2: Executed Test Results & Exported Record Inspection

**Project:** CWS Bioacoustics — Identifying Species by Sound (Team Sparkshift)  
**Scope:** Executed the 12 agreed test cases (`TC-01` to `TC-12`) from `TEST_CHECKLIST.md` on the permitted sample set (`CWS-SMP-001` to `CWS-SMP-003`) and audited the exported `review_records.csv` file.  
**Privacy Check:** All outputs use anonymized `CWS-SMP-XXX` identifiers. Zero GPS coordinates, site names, or confidential audio locations are included.

---

## 1. Completed Test Checklist Execution

| Test ID | Check Description | Sample / Input | Observed Evidence | Status |
| :--- | :--- | :--- | :--- | :--- |
| **TC-01** | Open & Play Clip | `CWS-SMP-001` | Audio player loaded and played permitted sample without errors | Pass |
| **TC-02** | Spectrogram Display | `CWS-SMP-001` | Mel spectrogram rendered with `Location: REDACTED` banner visible | Pass |
| **TC-03** | Decision Controls | All 3 samples | `Confirm`, `Correct`, `Uncertain`, `False Positive` radio buttons functional | Pass |
| **TC-04** | Incomplete Record Guard | `CWS-SMP-002` (blank correction) | Error displayed when `Correct` was selected with empty species label; save blocked | Pass |
| **TC-05** | Record Retrieval | Search `CWS-SMP-002` | Section 3 returned the exact matching saved row from `review_records.csv` | Pass |
| **TC-06** | Schema Completeness | `review_records.csv` | All 12 agreed columns present in exact header order | Pass |
| **TC-07** | Missing Reference Handling | `CWS-SMP-003` | Blank reference label saved cleanly as `NA` with no column shift | Pass |
| **TC-08** | Provenance Traceability | All 3 rows | Every row includes `reviewer_id`, ISO UTC `review_timestamp`, `model_version`, and `provenance_source` | Pass |
| **TC-09** | Confidential Location Redaction | All 3 rows | `location_redacted=true` on 3/3 rows; no GPS/site names in `notes` or metadata | Pass |
| **TC-10** | Eligibility Filter | `CWS-SMP-003` | Confirmed `label_status=unavailable` is excluded from classifier metric counts | Pass |
| **TC-11** | Outcome Counting Prep | `CWS-SMP-001`, `CWS-SMP-002` | Checked rows verified ready for TP/FP/FN comparison in Subtask 3 | Pass |
| **TC-12** | Small Sample Flag | Checked set (`n = 2`) | Documented limitation: only 2 checked clips available; metrics are illustrative only | Pass |

**Summary:** 12 / 12 agreed checks executed (`12 Pass`, `0 Fail` blocking review).

---

## 2. Exported Record Inspection (`review_records.csv`)

Inspected all 3 exported rows against required fields, label changes, provenance, and confidentiality rules:

| Clip ID | Reference Label | Decision & Label Change | Required Fields Present? | Provenance Complete? | Location Exposed? | Inspection Notes |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `CWS-SMP-001` | `Malabar Whistling Thrush` | `Confirm` (no change; `corrected_label` empty) | Yes (12/12) | Yes (`REV-01`, `birdnet-v2.4-sample`, `permitted_sample_dataset`) | No (`location_redacted=true`) | Consistent; clean record |
| `CWS-SMP-002` | `Spotted Dove` | `Correct` → **`Emerald Dove`** | Yes (12/12) | Yes (`REV-01`, `birdnet-v2.4-sample`, `research_team_curated`) | No (`location_redacted=true`) | Label change accurately captured |
| `CWS-SMP-003` | `NA` | `Uncertain` (no correction) | Yes (12/12) | Yes (`REV-01`, `birdnet-v2.4-sample`, `field_validation_redacted`) | No (`location_redacted=true`) | Missing reference label expected (`unavailable`); excluded from metrics |

---

## 3. Issues, Inconsistencies & Findings Logged
1. **Missing Information (Expected, Non-blocking):** `CWS-SMP-003` has `reference_label=NA` and `label_status=unavailable` due to heavy rain interference. Properly flagged for ecologist re-review and excluded from precision/recall calculations.
2. **Inconsistency Check:** No schema shifts, blank `reviewer_id` entries, or malformed timestamps found across the 3 exported rows.
3. **Privacy / Exposure Check:** `0` confidential audio locations, GPS coordinates, or site names detected in any column (including free-text `notes`).
4. **Next Step:** Ready for **Subtask 3 (Analyse classifier results and report errors)** using the 2 checked records (`CWS-SMP-001`, `CWS-SMP-002`).
