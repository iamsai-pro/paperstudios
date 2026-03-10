import { useState, useEffect, useRef } from 'react'
import { useParams, useLocation, useNavigate } from 'react-router-dom'
import TopNav from '@/components/TopNav'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import { useToast } from '@/components/ui/use-toast'
import { apiFetch } from '@/lib/api'
import { Save, Play, Clock, Loader2, FileText, Download, ArrowLeft, ExternalLink, Upload, Image as ImageIcon, X, ChevronRight, ChevronDown, Plus, File } from 'lucide-react'
import Editor from '@monaco-editor/react'

export default function OverleafPage() {
  const { projectId } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const [content, setContent] = useState('')
  const [loading, setLoading] = useState(true)
  const [compiling, setCompiling] = useState(false)
  const [saving, setSaving] = useState(false)
  const [pdfUrl, setPdfUrl] = useState<string | null>(null)
  const [lastSaved, setLastSaved] = useState<Date | null>(null)
  const [files, setFiles] = useState<Array<{ name: string; type: string; url?: string }>>([])
  const [filesLoading, setFilesLoading] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [fileBrowserOpen, setFileBrowserOpen] = useState(true)
  const [dragOver, setDragOver] = useState(false)
  const [uploadProgress, setUploadProgress] = useState<Record<string, number>>({})
  const fileInputRef = useRef<HTMLInputElement>(null)
  const dropZoneRef = useRef<HTMLDivElement>(null)
  const { toast } = useToast()
  
  // Get format and sectionData from location state (passed from ChatPage)
  const formatData = location.state as { format?: string; sectionData?: Record<string, string>; formatLabel?: string } | null

  useEffect(() => {
    if (projectId) {
      loadProject()
      loadFiles()
    }
  }, [projectId])

  // Auto-save indicator
  useEffect(() => {
    if (content && !loading) {
      const timer = setTimeout(() => {
        handleAutoSave()
      }, 2000)
      return () => clearTimeout(timer)
    }
  }, [content])

  const loadProject = async () => {
    try {
      const response = await apiFetch(`/api/projects/${projectId}/files/main.tex`)
      if (!response.ok) throw new Error('Failed to load')
      const data = await response.json()
      setContent(data.content || '')
    } catch (error) {
      toast({
        title: "Error",
        description: "Could not load project",
        variant: "destructive"
      })
    } finally {
      setLoading(false)
    }
  }

  const loadFiles = async () => {
    if (!projectId) return
    setFilesLoading(true)
    try {
      const response = await apiFetch(`/api/projects/${projectId}`)
      if (!response.ok) throw new Error('Failed to load files')
      const data = await response.json()
      const fileList = (data.files || []).filter((f: string) => f !== 'main.tex')
      
      // Load URLs for image files
      const filesWithUrls = await Promise.all(
        fileList.map(async (fileName: string) => {
          const isImage = /\.(jpg|jpeg|png|gif|svg)$/i.test(fileName)
          let url = undefined
          if (isImage) {
            try {
              const urlResponse = await apiFetch(`/api/projects/${projectId}/files/${fileName}/url`)
              if (urlResponse.ok) {
                const urlData = await urlResponse.json()
                url = urlData.url
              }
            } catch (e) {
              // Silent fail for URL loading
            }
          }
          return {
            name: fileName,
            type: isImage ? 'image' : 'file',
            url,
          }
        })
      )
      setFiles(filesWithUrls)
    } catch (error) {
      console.error('Failed to load files:', error)
    } finally {
      setFilesLoading(false)
    }
  }

  const validateFile = (file: File): string | null => {
    const isImage = /\.(jpg|jpeg|png|gif|svg)$/i.test(file.name)
    const isLaTeXFile = /\.(tex|cls|sty|bib)$/i.test(file.name)
    
    if (!isImage && !isLaTeXFile) {
      return "Only images (JPG, PNG, GIF, SVG) and LaTeX files (TEX, CLS, STY, BIB) are allowed"
    }
    
    if (file.size > 10 * 1024 * 1024) {
      return "Maximum file size is 10MB"
    }
    
    return null
  }

  const uploadFile = async (file: File) => {
    if (!projectId) return

    const error = validateFile(file)
    if (error) {
      toast({
        title: "Invalid file",
        description: error,
        variant: "destructive"
      })
      return
    }

    const isImage = /\.(jpg|jpeg|png|gif|svg)$/i.test(file.name)
    setUploading(true)
    setUploadProgress(prev => ({ ...prev, [file.name]: 0 }))

    try {
      const formData = new FormData()
      formData.append('file', file)

      const response = await apiFetch(`/api/projects/${projectId}/upload-file`, {
        method: 'POST',
        body: formData,
      })

      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(errorData.error || 'Upload failed')
      }

      setUploadProgress(prev => ({ ...prev, [file.name]: 100 }))
      
      toast({
        title: "Upload successful",
        description: `${file.name} uploaded successfully`
      })

      // Reload files
      await loadFiles()

      // If it's an image, offer to insert it into LaTeX
      if (isImage) {
        const insertCode = String.raw`\begin{figure}[h]
\centering
\includegraphics[width=0.8\textwidth]{${file.name}}
\caption{Your caption here}
\label{fig:${file.name.replace(/\.[^/.]+$/, '')}}}
\end{figure}`
        
        // Insert at cursor position or at end
        setContent(prev => {
          const lines = prev.split('\n')
          // Find a good insertion point (after \begin{document} or at end)
          const docStart = lines.findIndex(line => line.includes(String.raw`\begin{document}`))
          if (docStart >= 0) {
            lines.splice(docStart + 1, 0, '', insertCode)
            return lines.join('\n')
          }
          return prev + '\n\n' + insertCode
        })
      }
    } catch (error: any) {
      toast({
        title: "Upload failed",
        description: error.message || "Could not upload file",
        variant: "destructive"
      })
    } finally {
      setUploading(false)
      setTimeout(() => {
        setUploadProgress(prev => {
          const newProgress = { ...prev }
          delete newProgress[file.name]
          return newProgress
        })
      }, 1000)
    }
  }

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return
    await uploadFile(file)
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setDragOver(true)
  }

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setDragOver(false)
  }

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setDragOver(false)

    const droppedFiles = Array.from(e.dataTransfer.files)
    for (const file of droppedFiles) {
      await uploadFile(file)
    }
  }

  const handleDeleteFile = async (fileName: string) => {
    if (!projectId) return
    if (!confirm(`Are you sure you want to delete ${fileName}?`)) return

    try {
      const response = await apiFetch(`/api/projects/${projectId}/files/${fileName}`, {
        method: 'DELETE',
      })

      if (!response.ok) throw new Error('Delete failed')

      toast({
        title: "File deleted",
        description: `${fileName} deleted successfully`
      })

      await loadFiles()
    } catch (error: any) {
      toast({
        title: "Delete failed",
        description: error.message || "Could not delete file",
        variant: "destructive"
      })
    }
  }

  const insertImageCode = (fileName: string) => {
    const imageCode = String.raw`\includegraphics[width=0.8\textwidth]{${fileName}}`
    setContent(prev => prev + '\n' + imageCode)
    toast({
      title: "Image code inserted",
      description: "Image reference added to LaTeX code"
    })
  }

  const handleSave = async () => {
    setSaving(true)
    try {
      const response = await apiFetch(`/api/projects/${projectId}/files/main.tex`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content }),
      })
      if (!response.ok) throw new Error('Save failed')
      setLastSaved(new Date())
      toast({
        title: "Saved",
        description: "Changes saved successfully"
      })
    } catch (error) {
      toast({
        title: "Error",
        description: "Could not save changes",
        variant: "destructive"
      })
    } finally {
      setSaving(false)
    }
  }

  const handleAutoSave = async () => {
    try {
      await apiFetch(`/api/projects/${projectId}/files/main.tex`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content }),
      })
      setLastSaved(new Date())
    } catch (error) {
      // Silent fail for auto-save
    }
  }

  const handleCompile = async () => {
    setCompiling(true)
    try {
      const response = await apiFetch(`/api/projects/${projectId}/compile`, {
        method: 'POST',
      })
      
      // Read response body once
      const responseText = await response.text()
      
      if (!response.ok) {
        let errorData: any = {}
        try {
          errorData = JSON.parse(responseText)
        } catch (parseError) {
          errorData = { message: responseText || `Server error: ${response.status}` }
        }
        throw new Error(errorData.message || errorData.log || `Compilation failed: ${response.status}`)
      }
      
      // Parse successful response
      let data: any
      try {
        data = JSON.parse(responseText)
      } catch (parseError) {
        throw new Error(`Invalid response format: ${responseText.substring(0, 100)}`)
      }
      
      if (data.success && data.pdfUrl) {
        setPdfUrl(data.pdfUrl)
        toast({
          title: "Compilation successful",
          description: "PDF generated successfully"
        })
      } else {
        // Show compilation log if available
        const errorMessage = data.log || data.message || 'Compilation failed'
        throw new Error(errorMessage)
      }
    } catch (error: any) {
      console.error('Compilation error:', error)
      toast({
        title: "Compilation failed",
        description: error.message || "Could not compile LaTeX. Make sure pdflatex is installed.",
        variant: "destructive"
      })
    } finally {
      setCompiling(false)
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-background">
        <TopNav />
        <div className="flex flex-1 items-center justify-center pt-14">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      </div>
    )
  }

  return (
    <div className="flex h-screen flex-col bg-background">
      <TopNav />
      <div className="flex flex-1 flex-col pt-14">
        {/* Header */}
        <div className="h-16 border-b bg-card/50 backdrop-blur flex items-center justify-between px-6">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => navigate('/paper-studios')}
              className="gap-2"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to Projects
            </Button>
            <Separator orientation="vertical" className="h-6" />
            <div className="h-8 w-8 rounded-full bg-gradient-to-br from-primary to-primary/60 flex items-center justify-center">
              <FileText className="h-4 w-4 text-primary-foreground" />
            </div>
            <div>
              <h1 className="text-lg font-semibold">Overleaf Editor</h1>
              <p className="text-xs text-muted-foreground">
                {formatData?.formatLabel || 'LaTeX Editor'} • {projectId?.substring(0, 8)}...
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {lastSaved && (
              <div className="text-xs text-muted-foreground flex items-center gap-1">
                <Clock className="h-3 w-3" />
                Saved {lastSaved.toLocaleTimeString()}
              </div>
            )}
            <Button
              variant="outline"
              size="sm"
              onClick={handleSave}
              disabled={saving}
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Save
            </Button>
            <Button
              size="sm"
              onClick={handleCompile}
              disabled={compiling}
              className="bg-[#E07A5F] hover:bg-[#c96a4f] text-white"
            >
              {compiling ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Play className="h-4 w-4" />
              )}
              Compile
            </Button>
            {pdfUrl && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => window.open(pdfUrl, '_blank')}
              >
                <Download className="h-4 w-4" />
                PDF
              </Button>
            )}
          </div>
        </div>

        {/* Editor Area */}
        <div className="flex-1 flex overflow-hidden">
          {/* File Browser - Overleaf Style */}
          {fileBrowserOpen && (
            <div 
              ref={dropZoneRef}
              className={`w-64 border-r bg-muted/30 flex flex-col transition-colors ${
                dragOver ? 'bg-primary/10 border-primary' : ''
              }`}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              role="region"
              aria-label="File browser with drag and drop"
            >
              {/* Header */}
              <div className="h-10 border-b bg-muted/50 flex items-center justify-between px-3">
                <span className="text-sm font-medium">Files</span>
                <div className="flex items-center gap-1">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 text-xs"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploading}
                    title="Upload files"
                  >
                    <Plus className="h-3 w-3 mr-1" />
                    Upload
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-6 w-6 p-0"
                    onClick={() => setFileBrowserOpen(false)}
                  >
                    <ChevronRight className="h-3 w-3" />
                  </Button>
                </div>
              </div>

              {/* Drag and Drop Zone */}
              {dragOver && (
                <div className="absolute inset-0 bg-primary/5 border-2 border-dashed border-primary z-50 flex items-center justify-center">
                  <div className="text-center">
                    <Upload className="h-8 w-8 mx-auto mb-2 text-primary" />
                    <p className="text-sm font-medium">Drop files here to upload</p>
                  </div>
                </div>
              )}

              {/* File Tree */}
              <div className="flex-1 overflow-auto p-2 relative">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*,.tex,.cls,.sty,.bib"
                  onChange={handleFileUpload}
                  multiple
                  className="hidden"
                />
                
                {/* Main LaTeX file */}
                <div className="mb-2">
                  <div className="flex items-center gap-2 px-2 py-1.5 rounded hover:bg-muted/50 cursor-pointer group">
                    <FileText className="h-4 w-4 text-blue-500 flex-shrink-0" />
                    <span className="text-sm font-medium">main.tex</span>
                  </div>
                </div>

                {/* Upload Button (when no files) */}
                {files.length === 0 && !filesLoading && (
                  <div className="mt-4 p-4 border-2 border-dashed border-muted-foreground/20 rounded-lg text-center">
                    <Upload className="h-8 w-8 mx-auto mb-2 text-muted-foreground" />
                    <p className="text-xs text-muted-foreground mb-2">No files uploaded</p>
                    <Button
                      variant="outline"
                      size="sm"
                      className="text-xs"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={uploading}
                    >
                      <Plus className="h-3 w-3 mr-1" />
                      Upload Files
                    </Button>
                    <p className="text-xs text-muted-foreground mt-2">or drag and drop</p>
                  </div>
                )}

                {filesLoading ? (
                  <div className="flex items-center justify-center py-4">
                    <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                  </div>
                ) : files.length > 0 ? (
                  <div className="space-y-1">
                    {/* Images Section */}
                    {files.some(f => f.type === 'image') && (
                      <div className="mb-2">
                        <div className="flex items-center gap-1 px-2 py-1 text-xs font-medium text-muted-foreground uppercase">
                          <ImageIcon className="h-3 w-3" />
                          Images
                        </div>
                        {files
                          .filter(f => f.type === 'image')
                          .map((file) => (
                            <div
                              key={file.name}
                              className="group flex items-center justify-between px-2 py-1.5 rounded hover:bg-muted/50"
                            >
                              <div className="flex items-center gap-2 flex-1 min-w-0">
                                {file.url ? (
                                  <img
                                    src={file.url}
                                    alt={file.name}
                                    className="h-6 w-6 object-cover rounded flex-shrink-0"
                                    onError={(e) => {
                                      e.currentTarget.style.display = 'none'
                                    }}
                                  />
                                ) : (
                                  <ImageIcon className="h-4 w-4 text-green-500 flex-shrink-0" />
                                )}
                                <button
                                  type="button"
                                  className="text-sm truncate cursor-pointer flex-1 text-left hover:underline bg-transparent border-0 p-0"
                                  onClick={() => insertImageCode(file.name)}
                                  title="Click to insert image code"
                                >
                                  {file.name}
                                </button>
                              </div>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-6 w-6 p-0 opacity-0 group-hover:opacity-100"
                                onClick={() => handleDeleteFile(file.name)}
                              >
                                <X className="h-3 w-3" />
                              </Button>
                            </div>
                          ))}
                      </div>
                    )}

                    {/* Other Files Section */}
                    {files.some(f => f.type !== 'image') && (
                      <div>
                        <div className="flex items-center gap-1 px-2 py-1 text-xs font-medium text-muted-foreground uppercase">
                          <File className="h-3 w-3" />
                          Files
                        </div>
                        {files
                          .filter(f => f.type !== 'image')
                          .map((file) => (
                            <div
                              key={file.name}
                              className="group flex items-center justify-between px-2 py-1.5 rounded hover:bg-muted/50"
                            >
                              <div className="flex items-center gap-2 flex-1 min-w-0">
                                <FileText className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                                <span className="text-sm truncate" title={file.name}>
                                  {file.name}
                                </span>
                              </div>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-6 w-6 p-0 opacity-0 group-hover:opacity-100"
                                onClick={() => handleDeleteFile(file.name)}
                              >
                                <X className="h-3 w-3" />
                              </Button>
                            </div>
                          ))}
                      </div>
                    )}
                  </div>
                ) : null}
              </div>

              {/* Upload Progress */}
              {Object.keys(uploadProgress).length > 0 && (
                <div className="border-t p-2 space-y-1">
                  {Object.entries(uploadProgress).map(([fileName, progress]) => (
                    <div key={fileName} className="text-xs">
                      <div className="flex items-center justify-between mb-1">
                        <span className="truncate flex-1">{fileName}</span>
                        <span className="text-muted-foreground">{progress}%</span>
                      </div>
                      <div className="h-1 bg-muted rounded-full overflow-hidden">
                        <div
                          className="h-full bg-primary transition-all duration-300"
                          style={{ width: `${progress}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {!fileBrowserOpen && (
            <Button
              variant="ghost"
              size="sm"
              className="absolute left-0 top-20 z-10 rounded-r-none"
              onClick={() => setFileBrowserOpen(true)}
            >
              <ChevronDown className="h-4 w-4 rotate-[-90deg]" />
            </Button>
          )}

          {/* LaTeX Editor */}
          <div className="flex-1 flex flex-col border-r">
            <div className="h-10 border-b bg-muted/50 flex items-center px-4">
              <Badge variant="secondary" className="gap-1">
                <FileText className="h-3 w-3" />
                main.tex
              </Badge>
            </div>
            <div className="flex-1">
              <Editor
                height="100%"
                defaultLanguage="latex"
                value={content}
                onChange={(value) => setContent(value || '')}
                theme="vs-dark"
                options={{
                  minimap: { enabled: true },
                  fontSize: 14,
                  wordWrap: 'on',
                  automaticLayout: true,
                }}
              />
            </div>
          </div>

          {/* PDF Preview */}
          {pdfUrl && (
            <div className="w-1/2 flex flex-col border-l bg-muted/20">
              <div className="h-10 border-b bg-muted/50 flex items-center justify-between px-4">
                <Badge variant="secondary">PDF Preview</Badge>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => window.open(pdfUrl, '_blank')}
                  className="gap-1"
                >
                  <ExternalLink className="h-3 w-3" />
                  Open in New Tab
                </Button>
              </div>
              <div className="flex-1 overflow-auto p-4">
                <iframe
                  src={pdfUrl}
                  className="w-full h-full border rounded"
                  title="PDF Preview"
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

