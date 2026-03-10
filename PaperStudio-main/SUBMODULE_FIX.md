# Fix Git submodule error (backend/paper-editor)

Netlify fails with:

```text
fatal: No url found for submodule path 'backend/paper-editor' in .gitmodules
```

**You do not use `backend/paper-editor` in this repo.** It only appears in `COMPILATION_SETUP.md` as an optional path for Overleaf CLSI. The backend code and frontend do not depend on it. **Removing the submodule is safe.**

---

## Remove the broken submodule (run from repo root)

### 1. Deinit and remove the submodule

```bash
git submodule deinit -f backend/paper-editor
git rm -f backend/paper-editor
```

### 2. Remove Git’s internal submodule cache (if it exists)

```bash
rm -rf .git/modules/backend/paper-editor
```

On Windows (PowerShell):

```powershell
Remove-Item -Recurse -Force .git\modules\backend\paper-editor -ErrorAction SilentlyContinue
```

### 3. Fix `.gitmodules`

- **If `.gitmodules` exists:** Open it and delete the whole block:

  ```ini
  [submodule "backend/paper-editor"]
      path = backend/paper-editor
      url = ...
  ```

  If that was the only submodule, you can delete the file:

  ```bash
  git rm .gitmodules
  ```

- **If `.gitmodules` does not exist:** Skip this step.

### 4. Commit and push

```bash
git add .
git status
git commit -m "Remove broken backend/paper-editor submodule"
git push origin main
```

Then trigger a new deploy on Netlify.

---

## Verify

After pushing, clone the repo in a new folder and confirm there are no submodule errors:

```bash
git clone https://github.com/Sujith8257/PaperStudio test-clone
cd test-clone
```

If the clone finishes without errors, Netlify will be able to clone and build as well.

---

## Optional: update COMPILATION_SETUP.md

The doc currently says `cd backend/paper-editor` for Overleaf CLSI. If you remove the submodule, you can change that to: clone or set up Overleaf CLSI in any directory and run `docker compose up -d clsi` from there, or remove that option if you don’t use it.
