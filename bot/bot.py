import sounddevice as sd
import numpy as np
import requests
import re
import scipy.io.wavfile as wav
import tempfile
import os
from faster_whisper import WhisperModel

SAMPLE_RATE = 16000
DEVICE = 1
THRESHOLD = 0.001
FASTAPI_URL = "http://localhost:8000/command"
COMMAND_PATTERNS = {
    "pause":  re.compile(r"\b(pause|stop|hold on|wait|freeze)\b", re.I),
    "play":   re.compile(r"\b(play|resume|continue|unpause|start)\b", re.I),
    "rewind": re.compile(r"\b(rewind|go back|back up)\b", re.I),
    "mute":   re.compile(r"\b(mute|silence|quiet)\b", re.I),
    "unmute": re.compile(r"\b(unmute|sound on|audio on)\b", re.I),
}

def parse_command(text: str) -> str | None:
    for action, pattern in COMMAND_PATTERNS.items():
        if pattern.search(text):
            return action
    return None

def is_silent(audio: np.ndarray) -> bool:
    return np.abs(audio).mean() < THRESHOLD

print("Loading Whisper model...")
model = WhisperModel("base", compute_type="int8")
print("Model loaded. Listening for commands...")
print("Say: pause, play, rewind, mute, unmute\n")

while True:
    audio = sd.rec(
        int(3 * SAMPLE_RATE),
        samplerate=SAMPLE_RATE,
        channels=1,
        dtype="float32",
        device=DEVICE
    )
    sd.wait()

    audio_flat = audio.flatten()
    level = np.abs(audio_flat).mean()
    print(f"[MIC] level: {level:.5f}", end="\r")

    if is_silent(audio_flat):
        continue

    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as f:
        tmp_path = f.name

    try:
        wav.write(tmp_path, SAMPLE_RATE, audio_flat)
        segments, _ = model.transcribe(tmp_path, language="en")
        text = " ".join(s.text for s in segments).strip()

        if not text:
            continue

        print(f"\n[STT] {text}")

        action = parse_command(text)
        if action:
            try:
                requests.post(FASTAPI_URL, json={"action": action}, timeout=2)
                print(f"[CMD]Sent: {action}")
            except requests.exceptions.ConnectionError:
                print("[CMD]FastAPI not running")
        else:
            print("[CMD] No command matched")

    finally:
        os.unlink(tmp_path)