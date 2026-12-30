import streamlit as st
import librosa
import librosa.display
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
import io
import os
from datetime import datetime, timezone

st.set_page_config(page_title="CWS Clip-Review Workflow", layout="centered")
st.title("CWS Bioacoustics — End-to-End Clip-Review Workflow")
st.caption("Uses permitted sample inputs only. Confidential recording locations are strictly redacted.")

REVIEW_LOG_PATH = "review_records.csv"
EXPECTED_COLUMNS = [
    "clip_id",
    "reference_label",
    "reviewer_decision",
    "corrected_label",
    "reviewer_id",
    "review_timestamp",
    "model_version",
    "provenance_source",
    "label_status",
    "confidence_score",
    "notes",
    "location_redacted",
]

# --- 1. Clip Input, Playback & Spectrogram ---
st.header("1. Open Clip & Inspect Spectrogram")
uploaded_file = st.file_uploader("Upload permitted sample clip (.wav / .mp3)", type=["wav", "mp3"])
clip_id = st.text_input("Anonymized Clip ID", value="CWS-SMP-001")
reference_label = st.text_input("Reference Label (leave blank if unavailable)", value="")
model_version = st.text_input("Model Version", value="birdnet-v2.4-sample")
confidence_score = st.slider("Model Confidence Score", 0.0, 1.0, 0.85, 0.01)

if uploaded_file is not None:
    audio_bytes = uploaded_file.read()
    st.audio(audio_bytes, format=uploaded_file.type)

    y, sr = librosa.load(io.BytesIO(audio_bytes), sr=None)
    fig, ax = plt.subplots(figsize=(10, 4))
    S = librosa.feature.melspectrogram(y=y, sr=sr, n_mels=128)
    S_dB = librosa.power_to_db(S, ref=np.max)
    img = librosa.display.specshow(S_dB, x_axis="time", y_axis="mel", sr=sr, ax=ax)
    fig.colorbar(img, ax=ax, format="%+2.0f dB")
    ax.set(title=f"Mel Spectrogram — {clip_id} (Location Redacted)")
    st.pyplot(fig)

    st.info(f"**Clip ID:** {clip_id} | **Location:** REDACTED | **Source:** Permitted Sample")

# --- 2. Label Decision & Provenance ---
st.header("2. Submit Label Decision & Save Record")
reviewer_decision = st.radio(
    "Select Label Decision",
    options=["Confirm", "Correct", "Uncertain", "False Positive"],
    horizontal=True,
)

corrected_label = ""
if reviewer_decision == "Correct":
    corrected_label = st.text_input("Corrected Species Label", placeholder="Enter corrected species name")

reviewer_id = st.text_input("Reviewer ID", value="REV-01")
provenance_source = st.selectbox(
    "Provenance Source",
    options=["permitted_sample_dataset", "research_team_curated", "field_validation_redacted"],
)
label_status = st.selectbox(
    "Label Status",
    options=["checked", "uncertain", "unavailable"],
)
notes = st.text_area("Reviewer Notes (do NOT include GPS coordinates or site names)")

if st.button("Save Review Record", type="primary"):
    if not clip_id.strip():
        st.error("Clip ID cannot be empty.")
    elif reviewer_decision == "Correct" and not corrected_label.strip():
        st.error("Please enter a corrected species label before saving.")
    else:
        record = {
            "clip_id": clip_id.strip(),
            "reference_label": reference_label.strip() if reference_label.strip() else "NA",
            "reviewer_decision": reviewer_decision,
            "corrected_label": corrected_label.strip() if reviewer_decision == "Correct" else "",
            "reviewer_id": reviewer_id.strip(),
            "review_timestamp": datetime.now(timezone.utc).isoformat(),
            "model_version": model_version.strip(),
            "provenance_source": provenance_source,
            "label_status": label_status,
            "confidence_score": round(confidence_score, 4),
            "notes": notes.strip(),
            "location_redacted": "true",
        }
        df_new = pd.DataFrame([record], columns=EXPECTED_COLUMNS)
        if os.path.exists(REVIEW_LOG_PATH):
            df_new.to_csv(REVIEW_LOG_PATH, mode="a", header=False, index=False)
        else:
            df_new.to_csv(REVIEW_LOG_PATH, index=False)
        st.success(f"Saved redacted review record for **{clip_id}** to `{REVIEW_LOG_PATH}`.")

# --- 3. Retrieve & Inspect Saved Review Records ---
st.header("3. Retrieve Saved Review Records")
if os.path.exists(REVIEW_LOG_PATH):
    df_saved = pd.read_csv(REVIEW_LOG_PATH)
    filter_id = st.text_input("Search by Clip ID (optional)", value="")
    if filter_id.strip():
        df_display = df_saved[df_saved["clip_id"].astype(str).str.contains(filter_id.strip(), case=False, na=False)]
    else:
        df_display = df_saved
    st.dataframe(df_display, use_container_width=True)
    st.caption(f"Total saved records: {len(df_saved)} | Location redacted in all rows: {(df_saved['location_redacted'].astype(str).str.lower() == 'true').all()}")
else:
    st.info("No review records saved yet. Submit a decision above to create `review_records.csv`.")
