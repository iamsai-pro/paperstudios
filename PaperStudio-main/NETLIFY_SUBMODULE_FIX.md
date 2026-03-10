# Fix Netlify build: "No url found for submodule path 'backend/paper-editor'"

Netlify fails during **Preparing repo** because the repository has a git submodule `backend/paper-editor` with no (or invalid) URL in `.gitmodules`. Netlify cannot skip submodule checkout when `.gitmodules` exists with a broken entry, so the submodule must be **removed from the repo**. You don't need it for frontend-only deploy.

---

## Option A: Run the fix script (Windows)

From the **repo root** in PowerShell:

```powershell
.\scripts\fix-netlify-submodule.ps1
git commit -m "chore: remove broken backend/paper-editor submodule for Netlify"
git push origin main
```

Then trigger a new deploy on Netlify.

---

## Option B: Manual steps

Run from the **repo root** (e.g. `d:\PaperStudio`).

### 1. Remove the submodule from Git

```bash
git submodule deinit -f backend/paper-editor
git rm -f backend/paper-editor
```

If `backend/paper-editor` is not on disk, you may only need:

```bash
git rm --cached backend/paper-editor
```

### 2. Clean up Git's submodule cache (optional)

**Windows (PowerShell):**

```powershell
Remove-Item -Recurse -Force .git\modules\backend\paper-editor -ErrorAction SilentlyContinue
```

**Linux/macOS:**

```bash
rm -rf .git/modules/backend/paper-editor
```

### 3. Fix or remove `.gitmodules`

- If `.gitmodules` exists, open it and **delete** the whole block that looks like:

  ```ini
  [submodule "backend/paper-editor"]
      path = backend/paper-editor
      url = ...
  ```

- If that was the only submodule, you can delete the file:  
  `del .gitmodules` (Windows) or `rm .gitmodules` (Linux/macOS).

### 4. Commit and push

```bash
git add .gitmodules backend/paper-editor
git add -A
git commit -m "chore: remove broken backend/paper-editor submodule for Netlify"
git push origin main
```

Then trigger a new deploy on Netlify.

---

## If you don't have `.gitmodules` locally

GitHub might still have it from an earlier commit. Clone fresh and then run Option A or B:

```bash
git clone https://github.com/Sujith8257/PaperStudio.git PaperStudio-fix
cd PaperStudio-fix
# Then run the script or manual steps above
```

After pushing, Netlify’s “Preparing repo” step should succeed and the build can run.
