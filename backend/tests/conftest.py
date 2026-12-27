"""Sign-in tests never touch the AI stack, so stand in for it when it is not installed."""
import importlib.util
import sys
from pathlib import Path
from unittest.mock import MagicMock

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))


def _installed(name: str) -> bool:
    try:
        return importlib.util.find_spec(name) is not None
    except ModuleNotFoundError:
        return False


for name in ("google.genai", "chromadb", "sentence_transformers", "PyPDF2", "docx", "pptx"):
    if not _installed(name):
        module = MagicMock(__path__=[], __spec__=None)
        sys.modules[name] = module
        for child in ("types", "config", "errors"):
            sys.modules[f"{name}.{child}"] = getattr(module, child)
        if name == "google.genai":
            import google

            google.genai = module
