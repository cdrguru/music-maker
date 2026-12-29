#!/bin/zsh
# Run once. Installs local speech into this folder (.venv) and downloads two speech models to this Mac.
cd "${0:A:h}" || exit 1
export PATH="/opt/homebrew/bin:$HOME/.local/bin:$PATH"
command -v uv >/dev/null || { echo "This needs uv: https://docs.astral.sh/uv/"; read -k1 "?Press any key to close."; exit 1; }
set -e
[[ -x .venv/bin/python ]] || uv venv --python 3.12 .venv
uv pip install --python .venv/bin/python -r requirements.lock
.venv/bin/python - <<'PY'
from faster_whisper import download_model
from huggingface_hub import snapshot_download
download_model("medium.en"); snapshot_download("mlx-community/ZONOS3-Mini")
print("Speech is ready. Start MusicMaker again.")
PY
