# Supabase Storage Setup

PaperStudio now uses **Supabase Storage** instead of MinIO for file storage. This eliminates the need for Docker and local storage services.

## What Changed

- ✅ Removed MinIO dependency
- ✅ Removed Docker requirement for storage
- ✅ Using Supabase Storage API
- ✅ Automatic bucket creation
- ✅ Public URLs for PDFs

## Setup Instructions

### 1. Ensure Supabase is Configured

Make sure your `backend/.env` has:

```env
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
```

### 2. Create Storage Buckets in Supabase

The code will automatically create buckets, but you can also create them manually:

1. Go to your Supabase Dashboard: https://app.supabase.com
2. Navigate to **Storage** in the sidebar
3. Create two buckets:

   **Bucket 1: `paperstudio-projects`**
   - Public: **No** (private)
   - File size limit: 10 MB (or as needed)
   - Allowed MIME types: `text/plain`, `text/x-tex`, `application/x-tex`

   **Bucket 2: `paperstudio-pdfs`**
   - Public: **Yes** (public read access)
   - File size limit: 50 MB (or as needed)
   - Allowed MIME types: `application/pdf`

### 3. Set Bucket Policies (Optional)

For `paperstudio-projects` (private bucket):
- Service role can read/write (automatic with service role key)
- No public access needed

For `paperstudio-pdfs` (public bucket):
- Public read access is enabled by default
- Service role can write

### 4. Remove MinIO Package (if installed)

```bash
cd backend
npm uninstall minio
```

### 5. Restart Backend Server

```bash
npm run dev
```

## How It Works

### File Storage

- **Project files** (`.tex`, etc.) → Stored in `paperstudio-projects` bucket (private)
- **PDF files** → Stored in `paperstudio-pdfs` bucket (public)

### Storage Paths

Files are stored with the following structure:
```
paperstudio-projects/
  {projectId}/
    main.tex
    figure1.png
    refs.bib

paperstudio-pdfs/
  {projectId}/
    {uuid}.pdf
```

### Public URLs

PDFs are automatically accessible via public URLs:
```
https://{project}.supabase.co/storage/v1/object/public/paperstudio-pdfs/{projectId}/{uuid}.pdf
```

## Benefits

1. **No Docker Required** - Everything runs through Supabase
2. **Automatic Scaling** - Supabase handles storage scaling
3. **CDN Integration** - Fast file delivery via Supabase CDN
4. **Built-in Security** - Supabase handles authentication and policies
5. **Simpler Setup** - One less service to manage

## Troubleshooting

### "Bucket does not exist" error

The code automatically creates buckets, but if it fails:
1. Go to Supabase Dashboard → Storage
2. Create the buckets manually (see step 2 above)
3. Restart your backend server

### "Permission denied" error

- Ensure `SUPABASE_SERVICE_ROLE_KEY` is set correctly
- Check that the service role key has storage permissions
- Verify bucket policies in Supabase Dashboard

### Files not accessible

- For PDFs: Ensure `paperstudio-pdfs` bucket is set to **Public**
- For project files: They are private by design (only accessible via API)

## Migration from MinIO

If you were using MinIO before:

1. **No data migration needed** - New files will use Supabase Storage
2. **Old files** - If you need to migrate existing files, you'll need to:
   - Download from MinIO
   - Upload to Supabase Storage manually
   - Or write a migration script

## API Changes

The storage API remains the same - no changes needed in your code:
- `saveProjectFile()` - Still works the same
- `getProjectFile()` - Still works the same
- `savePDF()` - Returns Supabase public URL instead of MinIO URL
- `listProjectFiles()` - Still works the same

