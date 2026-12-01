from __future__ import annotations

import os
import sys
import threading
from pathlib import Path

from huggingface_hub import snapshot_download

MODEL_ID = os.getenv("HF_MODEL_ID", "Supernovallc/Supernova-TinyArc-Spark")
MODEL_DIR = Path(os.getenv("MODEL_DIR", Path(__file__).resolve().parent / "models" / "tinyarc-spark"))
MODEL_FILES = [
    "config.json",
    "model.pt",
    "modeling_tinyarc.py",
    "generate.py",
    "tokenizer.json",
    "training_config.json",
    "requirements.txt",
]

class SparkRuntime:
    def __init__(self) -> None:
        self.spark = None
        self.device = "cuda" if self._cuda_available() else "cpu"
        self.loading = False
        self.available = False
        self.error: str | None = None
        self.generation_lock = threading.Lock()

    @staticmethod
    def _cuda_available() -> bool:
        try:
            import torch
            return torch.cuda.is_available()
        except ImportError:
            return False

    def load(self) -> None:
        self.loading = True
        self.error = None
        try:
            snapshot_download(repo_id=MODEL_ID, local_dir=str(MODEL_DIR), allow_patterns=MODEL_FILES)
            sys.path.insert(0, str(MODEL_DIR))
            from generate import TinyArcSpark
            self.spark = TinyArcSpark(str(MODEL_DIR), device=self.device)
            self.spark.model.eval()
            self.available = True
        except Exception as exc:
            self.available = False
            self.error = f"Model startup failed: {exc.__class__.__name__}. Check backend logs and model hosting access."
            raise
        finally:
            self.loading = False

runtime = SparkRuntime()
