# Installing Pandoc on Windows

Pandoc is required for converting Word documents (.docx, .doc) to LaTeX format.

## Quick Installation Methods

### Method 1: Using winget (Windows Package Manager) - RECOMMENDED

```powershell
winget install --id JohnMacFarlane.Pandoc
```

### Method 2: Using Chocolatey

If you have Chocolatey installed:

```powershell
choco install pandoc
```

### Method 3: Using Scoop

If you have Scoop installed:

```powershell
scoop install pandoc
```

### Method 4: Manual Installation

1. Download the installer from: https://github.com/jgm/pandoc/releases/latest
2. Download the `.msi` file (e.g., `pandoc-3.x.x-windows-x86_64.msi`)
3. Run the installer
4. Follow the installation wizard
5. Restart your terminal/command prompt

## Verify Installation

After installation, verify it works:

```powershell
pandoc --version
```

You should see output like:
```
pandoc 3.x.x
Compiled with pandoc-types 1.x.x, texmath 0.x.x, skylighting 0.x.x
```

## After Installation

1. Restart your backend server:
   ```bash
   cd backend
   npm run dev
   ```

2. Try uploading a Word document (.docx or .doc) - it should now convert to LaTeX successfully.

## Troubleshooting

If `pandoc` command is not found after installation:

1. **Check PATH**: Make sure Pandoc is in your system PATH
   - Pandoc is usually installed to: `C:\Users\<YourUsername>\AppData\Local\Pandoc\`
   - Or: `C:\Program Files\Pandoc\`

2. **Restart Terminal**: Close and reopen your terminal/command prompt

3. **Restart VS Code/Cursor**: If using an IDE, restart it to pick up the new PATH

4. **Manual PATH Addition** (if needed):
   - Open System Properties → Environment Variables
   - Add Pandoc installation directory to PATH
   - Restart your terminal

## Alternative: Use Docker (if Pandoc installation fails)

If you can't install Pandoc directly, you can use a Docker container:

```bash
docker run --rm -v "%cd%":/data pandoc/latex input.docx -o output.tex
```

However, this requires Docker to be installed and running.
