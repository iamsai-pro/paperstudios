# Quick Fix: Enable Compilation

## Problem
`pdflatex` is not installed, so compilation fails with error:
```
pdflatex is not installed or not in PATH
```

## Solution 1: Install MiKTeX (Easiest - ~5 minutes)

1. **Download:** https://miktex.org/download
2. **Install:** Run the installer (choose "Install for all users")
3. **Restart:** Close and reopen your terminal/IDE
4. **Verify:**
   ```powershell
   pdflatex --version
   ```
5. **Restart backend:**
   ```powershell
   cd backend
   npm run dev
   ```

## Solution 2: Use Overleaf CLSI (No Installation - Requires Docker)

If you have Docker installed:

1. **Start CLSI:**
   ```powershell
   cd backend\overleaf
   docker compose up -d clsi
   ```

2. **Update `.env` file:**
   Add these lines to `backend/.env`:
   ```env
   USE_OVERLEAF_CLSI=true
   OVERLEAF_CLSI_URL=http://localhost:3013
   ```

3. **Restart backend server**

## Which Solution to Choose?

- **Choose Solution 1** if: You want the fastest setup, don't mind installing software
- **Choose Solution 2** if: You already have Docker, don't want to install MiKTeX

## After Setup

Try compiling again - it should work! The enhanced logging will show you exactly what's happening.

