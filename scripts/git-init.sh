#!/usr/bin/env bash
# Creates the git repository with a clean, topic-by-topic history.
#
#   bash scripts/git-init.sh                 # init + 5 commits + tag v1.1.0
#   bash scripts/git-init.sh <remote-url>    # same, and push to that remote
#
# Needs git user.name / user.email configured (git config --global ...).
# macOS: run it from Terminal. Windows: from "Git Bash" (installed with Git for Windows).
set -euo pipefail
cd "$(dirname "$0")/.."

if [ -d .git ]; then echo "✗ .git already exists – nothing to do."; exit 1; fi
for k in user.name user.email; do
  git config "$k" >/dev/null || { echo "✗ git $k is not set. Run: git config --global $k \"...\""; exit 1; }
done

echo "→ running tests first"
command -v python3 >/dev/null || { echo "✗ python3 not found (macOS: run 'xcode-select --install')"; exit 1; }
python3 scripts/build.py >/dev/null

if ! out=$(python3 -m unittest discover -s tests 2>&1); then
  echo "$out" | tail -20; echo "✗ Python tests failed"; exit 1
fi
echo "✓ Python tests: $(echo "$out" | tail -1)"

if [ "${SKIP_JS_TESTS:-}" = "1" ]; then
  echo "! JS tests skipped (SKIP_JS_TESTS=1)"
elif command -v node >/dev/null; then
  if out=$(node --test tests/*.test.mjs 2>&1); then
    echo "✓ JS tests passed (node $(node -v))"
  else
    echo "$out" | tail -25
    echo "✗ JS tests failed (node $(node -v))."
    echo "  To continue anyway:  SKIP_JS_TESTS=1 bash scripts/git-init.sh <url>"
    exit 1
  fi
else
  echo "! node not installed – skipped the JS tests (optional: install Node 20+)"
fi
find . -name __pycache__ -type d -prune -exec rm -rf {} +

git init -q -b main

git add .gitignore .gitattributes package.json README.md CHANGELOG.md docs/ vendor/ .github/
git commit -q -m "chore: project scaffolding and docs"

git add src/
git commit -q -m "feat: modular app (state, docx builder, ui)"

git add scripts/ tests/
git commit -q -m "feat: build script, template tools and tests"

git add templates/README.md templates/general
git commit -q -m "content: general quote template (2027)"

git add templates/eilat
git commit -q -m "feat: Eilat conference template with borrowed general packages"

if [ -n "$(git status --porcelain)" ]; then
  echo "✗ working tree is not clean – something was not committed:"; git status --short; exit 1
fi
git tag v1.1.0
echo "✓ 5 commits + tag v1.1.0"; git log --oneline

if [ "${1:-}" != "" ]; then
  git remote add origin "$1"
  git push -u origin main --tags
  echo "✓ pushed to $1"
else
  echo; echo "Next:  git remote add origin <URL> && git push -u origin main --tags"
fi
