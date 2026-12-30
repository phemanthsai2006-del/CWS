# Task 4 — Subtask 1: Agreed Test Cases Checklist

**Project:** CWS Bioacoustics — Identifying Species by Sound (Team Sparkshift)  
**Scope:** Bounded clip-review workflow (`clip_viewer.py`), exported redacted records (`review_records.csv`), and classifier comparison checks where checked reference labels exist.  
**Privacy Rule:** Uses permitted sample inputs only (`CWS-SMP-XXX`). No GPS coordinates, site names, or confidential audio locations are copied into shared test notes or records.

---

## 1. Permitted Test Inputs & Reference Label Status

| Anonymized Clip ID | Input Type | Provenance Source | Reference Label | Label Status | Eligible for Classifier Metrics? |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `CWS-SMP-001` | Permitted sample audio | `permitted_sample_dataset` | `Malabar Whistling Thrush` | `checked` | Yes |
| `CWS-SMP-002` | Permitted sample audio | `research_team_curated` | `Spotted Dove` | `checked` | Yes |
| `CWS-SMP-003` | Permitted sample audio | `field_validation_redacted` | `NA` | `unavailable` | No (excluded from precision/recall) |

> **Note:** Only rows with `label_status = checked` and a non-empty reference label are included in classifier accuracy checks (precision/recall). `uncertain` and `unavailable` rows are kept for workflow testing only.

---

## 2. Agreed Test Checklist

### A. Review Workflow Checks (`clip_viewer.py`)
- [ ] **TC-01 (Open & Play Clip):** Upload permitted sample clip (`CWS-SMP-001`) → audio player loads and plays without errors.
- [ ] **TC-02 (Spectrogram Display):** Mel spectrogram renders clearly with anonymized Clip ID and `Location: REDACTED` banner visible.
- [ ] **TC-03 (Decision Controls):** All four decision options (`Confirm`, `Correct`, `Uncertain`, `False Positive`) are selectable and respond properly.
- [ ] **TC-04 (Incomplete Record Guard):** Selecting `Correct` with an empty corrected species label blocks saving and displays an error.
- [ ] **TC-05 (Record Retrieval):** Section 3 retrieves and filters saved entries from `review_records.csv` by anonymized `clip_id`.

### B. Exported Record & Privacy Checks (`review_records.csv`)
- [ ] **TC-06 (Schema Completeness):** Exported CSV contains all 12 agreed columns (`clip_id`, `reference_label`, `reviewer_decision`, `corrected_label`, `reviewer_id`, `review_timestamp`, `model_version`, `provenance_source`, `label_status`, `confidence_score`, `notes`, `location_redacted`).
- [ ] **TC-07 (Missing Reference Handling):** Saving `CWS-SMP-003` with a blank reference label writes `NA` cleanly without breaking CSV column alignment.
- [ ] **TC-08 (Provenance Traceability):** Every row records `reviewer_id`, ISO UTC `review_timestamp`, `model_version`, and `provenance_source`.
- [ ] **TC-09 (Confidential Location Redaction):** Every exported row has `location_redacted=true` and contains no GPS coordinates, site names, or confidential recording locations in any field (including `notes`).

### C. Classifier Comparison Checks (Where Reference Labels Allow)
- [ ] **TC-10 (Eligibility Filter):** Exclude `CWS-SMP-003` (`label_status=unavailable`) before computing TP, FP, FN, precision, or recall.
- [ ] **TC-11 (Outcome Counting):** For checked clips (`CWS-SMP-001`, `CWS-SMP-002`), count True Positives (TP), False Positives (FP), and False Negatives (FN) per species by comparing classifier prediction against checked reference label / reviewer decision.
- [ ] **TC-12 (Metric & Limitation Check):** Compute per-species precision ($\text{TP}/(\text{TP}+\text{FP})$) and recall ($\text{TP}/(\text{TP}+\text{FN})$) only where the denominator is non-zero; explicitly note small sample limits (`n = 2` checked clips).

---

## 3. Sign-off / Next Step
- This checklist feeds directly into **Subtask 2 (Run tests and inspect exported records)** and **Subtask 3 (Analyse classifier results and report errors)**.
