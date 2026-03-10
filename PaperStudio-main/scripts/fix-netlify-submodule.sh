#!/usr/bin/env bash
# Remove broken git submodule backend/paper-editor so Netlify can clone and build.
# Run from repo root:  bash scripts/fix-netlify-submodule.sh

set -e
cd "$(dirname "$0")/.."

echo "Removing broken submodule backend/paper-editor..."

git submodule deinit -f backend/paper-editor 2>/dev/null || true
git rm -f backend/paper-editor 2>/dev/null || true

if [ -d .git/modules/backend/paper-editor ]; then
  rm -rf .git/modules/backend/paper-editor
  echo "Removed .git/modules/backend/paper-editor"
fi

if [ -f .gitmodules ]; then
  # Remove [submodule "backend/paper-editor"] block (portable: write to temp then mv)
  if grep -q 'backend/paper-editor' .gitmodules; then
    awk '/\[submodule "backend\/paper-editor"\]/{skip=1; next} skip && /^\[/{skip=0} !skip' .gitmodules > .gitmodules.new
    mv .gitmodules.new .gitmodules
    if [ ! -s .gitmodules ] || [ -z "$(tr -d ' \n\r' < .gitmodules)" ]; then
      rm .gitmodules
      echo "Removed .gitmodules"
    else
      echo "Updated .gitmodules"
    fi
    git add .gitmodules 2>/dev/null || true
  fi
fi

git add -A

echo ""
echo "Done. Next steps:"
echo "  git status"
echo "  git commit -m \"chore: remove broken backend/paper-editor submodule for Netlify\""
echo "  git push origin main"
echo ""
echo "Then trigger a new deploy on Netlify."
