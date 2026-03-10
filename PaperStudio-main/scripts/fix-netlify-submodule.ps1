# Remove broken git submodule backend/paper-editor so Netlify can clone and build.
# Run from repo root:  .\scripts\fix-netlify-submodule.ps1

$ErrorActionPreference = "Continue"
$repoRoot = (Get-Item $PSScriptRoot).Parent.FullName
Set-Location $repoRoot

Write-Host "Removing broken submodule backend/paper-editor..." -ForegroundColor Cyan

# 1. Deinit and remove from index
git submodule deinit -f backend/paper-editor 2>$null
git rm -f backend/paper-editor 2>$null
if ($LASTEXITCODE -ne 0) { git rm --cached backend/paper-editor 2>$null }

# 2. Remove .git/modules/backend/paper-editor
$modPath = Join-Path $repoRoot ".git\modules\backend\paper-editor"
if (Test-Path $modPath) {
    Remove-Item -Recurse -Force $modPath
    Write-Host "Removed .git/modules/backend/paper-editor"
}

# 3. Fix or remove .gitmodules
$gitmodules = Join-Path $repoRoot ".gitmodules"
if (Test-Path $gitmodules) {
    $content = Get-Content $gitmodules -Raw
    $newContent = $content -replace '(?ms)\[submodule\s+"backend/paper-editor"\][^\[]*', ''
    $newContent = $newContent.Trim()
    if ([string]::IsNullOrWhiteSpace($newContent)) {
        Remove-Item $gitmodules -Force
        git add .gitmodules 2>$null
        Write-Host "Removed .gitmodules (was only backend/paper-editor)"
    } else {
        Set-Content $gitmodules -Value $newContent -NoNewline
        git add .gitmodules
        Write-Host "Updated .gitmodules"
    }
}

# 4. Stage all changes
git add -A

Write-Host ""
Write-Host "Done. Next steps:" -ForegroundColor Green
Write-Host "  git status"
Write-Host "  git commit -m \"chore: remove broken backend/paper-editor submodule for Netlify\""
Write-Host "  git push origin main"
Write-Host ""
Write-Host "Then trigger a new deploy on Netlify."
