"""CPU inference using MTG MusiCNN embeddings and pretrained DEAM/voice heads.

Model metadata and preprocessing references: https://essentia.upf.edu/models.html
Independent NumPy implementation of the published MusiCNN input representation:
16 kHz mono, 512 Hann window, 256 hop, 96 Slaney/area-normalized power mel
bands, log10(1 + 10000 * bands), 187-frame patches with a 93-frame hop.
The models are estimates; arousal is mapped to MoodFlow energy, not a Spotify score.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys

os.environ.setdefault("TF_CPP_MIN_LOG_LEVEL", "3")
os.environ.setdefault("CUDA_VISIBLE_DEVICES", "-1")
os.environ.setdefault("TF_ENABLE_ONEDNN_OPTS", "0")

MODEL_DIR = Path(__file__).parent / "models"
MODEL_VERSION = "musicnn-deam-voice-v1"
SAMPLE_RATE = 16000


def verify_models(folder):
    manifest = json.loads((Path(__file__).parent / "models.json").read_text())
    for name, metadata in manifest.items():
        model = folder / name
        if not model.is_file() or hashlib.sha256(model.read_bytes()).hexdigest() != metadata["sha256"]:
            raise ValueError("Missing or invalid model. Run npm run setup:audio-analysis in backend.")


def mel_patches(audio):
    import numpy as np
    # Centered frames, with zero-padding at the edges, as in the training frontend.
    frames = np.lib.stride_tricks.sliding_window_view(np.pad(audio, (256, 256)), 512)[::256]
    spectrum = np.abs(np.fft.rfft(frames * np.hanning(512), axis=1)) ** 2
    max_mel = 15 + np.log(8000 / 1000) / (np.log(6.4) / 27)
    mel = np.linspace(0, max_mel, 98)
    edges = np.where(mel < 15, mel * (200 / 3), 1000 * np.exp((mel - 15) * (np.log(6.4) / 27)))
    frequencies = np.fft.rfftfreq(512, 1 / SAMPLE_RATE)
    lower = (frequencies[None, :] - edges[:-2, None]) / (edges[1:-1] - edges[:-2])[:, None]
    upper = (edges[2:, None] - frequencies[None, :]) / (edges[2:] - edges[1:-1])[:, None]
    filters = np.maximum(0, np.minimum(lower, upper)) * (2 / (edges[2:] - edges[:-2]))[:, None]
    bands = np.log10(1 + 10000 * (spectrum @ filters.T)).astype(np.float32)
    if len(bands) < 187:
        bands = np.pad(bands, ((0, 187 - len(bands)), (0, 0)), mode="edge")
    return np.stack([bands[start:start + 187] for start in range(0, len(bands) - 186, 93)])


def run_graph(tf, model_path, values, output):
    graph = tf.Graph()
    definition = tf.compat.v1.GraphDef()
    definition.ParseFromString(model_path.read_bytes())
    with graph.as_default():
        tf.import_graph_def(definition, name="")
    config = tf.compat.v1.ConfigProto(intra_op_parallelism_threads=1, inter_op_parallelism_threads=1)
    with tf.compat.v1.Session(graph=graph, config=config) as session:
        return session.run(graph.get_tensor_by_name(output + ":0"),
                           {graph.get_tensor_by_name("model/Placeholder:0"): values})


def analyze(input_file, models, ffmpeg):
    import numpy as np
    import tensorflow as tf
    verify_models(models)
    # Only local media and pipes are allowed; playlists cannot make decoder network requests.
    result = subprocess.run([
        ffmpeg, "-nostdin", "-v", "error", "-protocol_whitelist", "file,pipe",
        "-i", str(input_file), "-t", "60", "-threads", "1", "-ac", "1", "-ar", str(SAMPLE_RATE),
        "-f", "f32le", "pipe:1",
    ], capture_output=True, timeout=40, check=True,
        creationflags=subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0)
    audio = np.frombuffer(result.stdout, dtype="<f4")[:60 * SAMPLE_RATE]
    if len(audio) < 3 * SAMPLE_RATE or not np.isfinite(audio).all():
        raise ValueError("Audio must contain at least 3 seconds of valid samples.")
    if float(np.sqrt(np.mean(audio ** 2))) < 1e-5:
        raise ValueError("Audio is silent; no features were estimated.")
    patches = mel_patches(audio)
    embeddings = run_graph(tf, models / "msd-musicnn-1.pb", patches, "model/dense/BiasAdd")
    emotion = run_graph(tf, models / "deam-msd-musicnn-2.pb", embeddings, "model/Identity")
    voice = run_graph(tf, models / "voice_instrumental-msd-musicnn-1.pb", embeddings, "model/Softmax")
    valence, arousal = np.mean(emotion, axis=0)
    instrumental = float(np.mean(voice[:, 0]))
    if not np.isfinite([valence, arousal, instrumental]).all():
        raise ValueError("Model produced non-finite features.")
    percent = lambda value: int(round(float(np.clip(value, 0, 100))))
    return {
        "energy": percent((arousal - 1) / 8 * 100),
        "valence": percent((valence - 1) / 8 * 100),
        "instrumentalness": percent(instrumental * 100),
        "is_estimated": True, "model": MODEL_VERSION,
        "sample_seconds": round(len(audio) / SAMPLE_RATE, 2),
    }


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", type=Path)
    parser.add_argument("--models-dir", type=Path, default=MODEL_DIR)
    parser.add_argument("--ffmpeg", default="ffmpeg")
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    try:
        if args.check:
            import numpy
            import tensorflow
            verify_models(args.models_dir)
            subprocess.run([args.ffmpeg, "-version"], capture_output=True, timeout=10, check=True,
                           creationflags=subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0)
            output = {"ready": True, "model": MODEL_VERSION}
        elif args.input:
            output = analyze(args.input, args.models_dir, args.ffmpeg)
        else:
            raise ValueError("Missing --input")
        print(json.dumps(output), flush=True)
    except Exception as error:
        # Keep subprocess stdout machine-readable; never print media URLs or credentials.
        print(json.dumps({"error": str(error)[:300]}), flush=True)
        sys.exit(1)


if __name__ == "__main__":
    main()
