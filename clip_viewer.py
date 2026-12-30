import streamlit as st
import librosa
import librosa.display
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
import io
from datetime import datetime, timezone

st.set_page_config(page_title="CWS Clip-Review Workflow", layout="centered")
st.title("CWS Bioacoustics — Clip Viewer (Prototype)")
st.caption("Uses permitted sample inputs only. Confidential recording locations are strictly redacted.")

# Load permitted sample audio (no confidential GPS/site metadata)
uploaded_file = st.file_uploader("Upload permitted sample clip (.wav / .mp3)", type=["wav", "mp3"])
clip_id = st.text_input("Anonymized Clip ID", value="CWS-SMP-001")
reference_label = st.text_input("Reference Label (if available)", value="Unknown")

if uploaded_file is not None:
    audio_bytes = uploaded_file.read()
    st.audio(audio_bytes, format=uploaded_file.type)

    # Generate and display spectrogram
    y, sr = librosa.load(io.BytesIO(audio_bytes), sr=None)
    fig, ax = plt.subplots(figsize=(10, 4))
    S = librosa.feature.melspectrogram(y=y, sr=sr, n_mels=128)
    S_dB = librosa.power_to_db(S, ref=np.max)
    img = librosa.display.specshow(S_dB, x_axis="time", y_axis="mel", sr=sr, ax=ax)
    fig.colorbar(img, ax=ax, format="%+2.0f dB")
    ax.set(title=f"Mel Spectrogram — {clip_id} (Location Redacted)")
    st.pyplot(fig)

    # Reviewer metadata view (safeguarded)
    st.info(f"**Clip ID:** {clip_id} | **Location:** REDACTED | **Source:** Permitted Sample")
