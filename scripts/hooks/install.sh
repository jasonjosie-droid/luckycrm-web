#!/usr/bin/env sh
# One-shot pre-commit hook installer for Dashboard V1 sanity gate.
# Usage: bash scripts/hooks/install.sh
# Runs per clone (idempotent — safe to re-run).

set -e

REPO_ROOT=$(git rev-parse --show-toplevel 2>/dev/null || true)
if [ -z "$REPO_ROOT" ]; then
  echo "✗ Not inside a git repository. Run from lucky-crm/ (repo root)."
  exit 1
fi

HOOK_TARGET="$REPO_ROOT/.git/hooks/pre-commit"
HOOK_SOURCE="$REPO_ROOT/scripts/hooks/pre-commit"

if [ ! -f "$HOOK_SOURCE" ]; then
  echo "✗ Hook source not found: $HOOK_SOURCE"
  exit 1
fi

# Backup existing hook (only if it's a real file, not our copy)
if [ -f "$HOOK_TARGET" ] && ! cmp -s "$HOOK_TARGET" "$HOOK_SOURCE"; then
  BACKUP="$HOOK_TARGET.bak.$(date +%s)"
  mv "$HOOK_TARGET" "$BACKUP"
  echo "→ Backed up existing hook: $BACKUP"
fi

cp "$HOOK_SOURCE" "$HOOK_TARGET"
chmod +x "$HOOK_TARGET"

echo "✓ Pre-commit hook installed → $HOOK_TARGET"
echo ""
echo "Test:"
echo "  echo 'const x = fmtMoney(1)' > src/lib/dashboard/test.ts"
echo "  git add src/lib/dashboard/test.ts"
echo "  git commit -m 'test' # Should FAIL with Rule C"
echo "  rm src/lib/dashboard/test.ts"
echo ""
echo "Override (not recommended):"
echo "  git commit --no-verify"
