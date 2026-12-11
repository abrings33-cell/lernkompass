#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
PORT=4173
URL="http://localhost:${PORT}"
echo "LernKompass wird gestartet unter ${URL}"
if command -v open >/dev/null 2>&1; then
  (sleep 1; open "$URL") &
fi
python3 -m http.server "$PORT"
