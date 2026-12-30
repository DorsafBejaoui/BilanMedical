#!/bin/bash
# Prépare une session CLOUD : dépendances et contrôle avant commit.
# Ne fait RIEN sur un PC, où ces commandes casseraient la version Electron.
set -euo pipefail
[ "${CLAUDE_CODE_REMOTE:-}" = "true" ] || exit 0
cd "$CLAUDE_PROJECT_DIR"
{
  git config core.hooksPath .githooks

  # Déjà installé et à jour (reprise de session) : rien à refaire.
  ready=node_modules/.pret
  if [ ! "$ready" -nt package-lock.json ] || [ ! "$ready" -nt client/package-lock.json ]; then
    # --ignore-scripts : sinon better-sqlite3 est compilé pour Electron et le
    # serveur ne démarre pas avec Node.
    npm ci --ignore-scripts
    npm rebuild better-sqlite3
    npm --prefix client ci
    touch "$ready"
  fi
} >&2
