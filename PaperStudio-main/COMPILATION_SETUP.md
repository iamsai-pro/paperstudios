# LaTeX Compilation Setup

PaperStudio needs a LaTeX compiler to generate PDFs from your LaTeX documents.

## Quick Fix

### Option 1: Install MiKTeX (Recommended for Windows)

1. **Download MiKTeX:**
   - Go to https://miktex.org/download
   - Download the Windows installer

2. **Install MiKTeX:**
   - Run the installer
   - Choose "Install for all users" or "Install for current user"
   - Complete the installation

3. **Add to PATH (if not automatic):**
   - MiKTeX usually adds itself to PATH automatically
   - If not, add: `C:\Program Files\MiKTeX\miktex\bin\x64\` to your system PATH

4. **Verify installation:**
   ```powershell
   pdflatex --version
   ```

5. **Restart your backend server:**
   ```bash
   cd backend
   npm run dev
   ```

### Option 2: Use Overleaf CLSI (No Installation Required)

If you don't want to install LaTeX locally, you can use Overleaf's compilation service:

1. **Start Overleaf CLSI:** Clone or set up [Overleaf CLSI](https://github.com/overleaf/clsi) in a directory of your choice, then run:
   ```bash
   cd /path/to/your/clsi
   docker compose up -d clsi
   ```

2. **Update `.env`:**
   ```env
   USE_OVERLEAF_CLSI=true
   OVERLEAF_CLSI_URL=http://localhost:3013
   ```

3. **Restart backend server**

### Option 3: Install TeX Live (Alternative)

1. **Download TeX Live:**
   - Go to https://www.tug.org/texlive/windows.html
   - Download the installer

2. **Install TeX Live:**
   - Run `install-tl-windows.exe`
   - Follow the installation wizard
   - This is a large download (~4GB)

## Troubleshooting

### "pdflatex is not installed or not in PATH"

**Solution:**
1. Install MiKTeX (see Option 1 above)
2. Restart your terminal/IDE
3. Verify: `pdflatex --version`
4. If still not found, manually add to PATH:
   - Windows: Settings → System → About → Advanced system settings → Environment Variables
   - Add MiKTeX bin directory to PATH

### "PDF file was not generated"

**Possible causes:**
- LaTeX compilation errors (check the log output)
- Missing LaTeX packages
- Syntax errors in your LaTeX document

**Solution:**
- Check the compilation log for specific errors
- Install missing packages: `miktex install <package-name>`
- Fix LaTeX syntax errors

### "Compilation failed" with no details

**Solution:**
- Check backend server logs for detailed error messages
- Ensure Supabase Storage is working (files need to be saved first)
- Verify the LaTeX document is valid

### Windows-specific Issues

**PowerShell execution policy:**
```powershell
Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser
```

**Path issues:**
- Use full paths if relative paths don't work
- Ensure no spaces in paths
- Use forward slashes or escaped backslashes

## Testing Compilation

After setup, test with a simple LaTeX document:

```latex
\documentclass{article}
\begin{document}
Hello, World!
\end{document}
```

## Alternative: Use Online Compilation

If local compilation doesn't work, consider:
- Using Overleaf CLSI (Option 2 above)
- Using a cloud-based LaTeX service
- Compiling manually and uploading the PDF

## Optional: pdf2latex (PDF → LaTeX conversion)

For **full** PDF-to-LaTeX conversion (not just heading extraction), you can install [pdf2latex](https://github.com/emsquid/pdf2latex):

1. **Prerequisites:** Rust toolchain, [Poppler](https://poppler.freedesktop.org/), optionally LaTeX (for font files).
2. **Build and install:**
   ```bash
   git clone https://github.com/emsquid/pdf2latex.git
   cd pdf2latex
   cargo install --path .
   ```
3. **Font files:** The tool may require font files in a config directory (see the [pdf2latex README](https://github.com/emsquid/pdf2latex)); you may need to obtain these from the project.
4. In the chat draft flow, enable **"For PDFs: convert to LaTeX (pdf2latex)"** when uploading a PDF to use this conversion. If pdf2latex is not installed, the backend falls back to extracting headings only.

## Next Steps

1. Install MiKTeX or enable Overleaf CLSI
2. Restart your backend server
3. Try compiling a document
4. Check error messages if compilation fails

