#!/bin/sh
# Vérification locale uniquement : aucune installation, publication ou action matérielle.
set -eu
cd "$(dirname "$0")/.."
# rustup est installé avec --no-modify-path sur le poste de développement.
command -v cargo >/dev/null 2>&1 || PATH="$HOME/.cargo/bin:$PATH"
skipped=""

cargo fmt --all -- --check
cargo clippy --workspace --all-targets --locked -- -D warnings
cargo test --workspace --locked
cargo build --workspace --locked
python3 -B scripts/test-mcp.py
python3 -B -m unittest discover -s tests -p 'test*.py'

# Application desktop : workspace Cargo séparé, aucune fenêtre ouverte.
(cd apps/desktop/src-tauri && cargo fmt -- --check && cargo clippy --all-targets --locked -- -D warnings && cargo test --locked)

if [ -d apps/desktop/node_modules ]; then
    (cd apps/desktop && npm run check && npm test)
    # Playwright et Chrome déjà présents sur la machine : jamais téléchargés ici.
    playwright="${SYSTEMPULSE_PLAYWRIGHT:-/home/kiunda/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright}"
    chrome="${SYSTEMPULSE_CHROME:-/usr/bin/google-chrome}"
    if [ -d "$playwright" ] && [ -x "$chrome" ]; then
        # Successifs : les deux tests utilisent le port 1420.
        (cd apps/desktop && node tests/widget-browser.mjs && node tests/browser.mjs)
    else
        skipped="$skipped navigateur(Playwright/Chrome absents)"
    fi
else
    skipped="$skipped frontend+navigateur(npm ci requis)"
fi

if [ -n "$skipped" ]; then
    echo "Contrôles réussis, mais NON EXÉCUTÉS :$skipped"
else
    echo "Tous les contrôles locaux ont réussi."
fi
