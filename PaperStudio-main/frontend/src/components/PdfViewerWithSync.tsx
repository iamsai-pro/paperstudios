import { useEffect, useRef, useState } from 'react'
import * as pdfjsLib from 'pdfjs-dist'
// Worker for Vite: ?url resolves to the built worker path
import pdfjsWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

// Set worker once; avoid assigning to GlobalWorkerOptions (read-only), only set workerSrc
try {
  const gwo = (pdfjsLib as any).GlobalWorkerOptions
  if (gwo && typeof gwo.workerSrc !== 'undefined') gwo.workerSrc = pdfjsWorkerUrl
} catch {
  // ignore if module is frozen
}

function getDocumentOptions(url: string) {
  return { url }
}

interface PdfViewerWithSyncProps {
  pdfUrl: string
  onSelectText?: (selectedText: string) => void
  className?: string
}

export function PdfViewerWithSync({ pdfUrl, onSelectText, className = '' }: PdfViewerWithSyncProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [numPages, setNumPages] = useState<number>(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!pdfUrl) {
      setLoading(false)
      setNumPages(0)
      return
    }
    setLoading(true)
    setError(null)
    const loadingTask = (pdfjsLib as any).getDocument(getDocumentOptions(pdfUrl))
    loadingTask.promise
      .then((pdf: { numPages: number }) => {
        setNumPages(pdf.numPages)
        setLoading(false)
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : 'Failed to load PDF')
        setLoading(false)
        setNumPages(0)
      })
  }, [pdfUrl])

  useEffect(() => {
    if (!containerRef.current || numPages === 0 || !pdfUrl) return

    const container = containerRef.current
    let cancelled = false

    const run = async () => {
      await new Promise((r) => requestAnimationFrame(r))
      if (cancelled) return
      const containerWidth = Math.max(200, (container.clientWidth || 400) - 32)
      if (container !== containerRef.current) return
      container.innerHTML = ''

      try {
        const pdf = await (pdfjsLib as any).getDocument(getDocumentOptions(pdfUrl)).promise
        if (cancelled) return
        const firstPage = await pdf.getPage(1)
        if (cancelled) return
        const baseViewport = firstPage.getViewport({ scale: 1 })
        const scale = containerWidth / baseViewport.width

        for (let i = 1; i <= pdf.numPages; i++) {
          if (cancelled) return
          const page = await pdf.getPage(i)
          const viewport = page.getViewport({ scale })

          const pageWrap = document.createElement('div')
          pageWrap.className = 'pdf-page-wrap'
          pageWrap.style.position = 'relative'
          pageWrap.style.marginBottom = '16px'
          pageWrap.style.maxWidth = '100%'
          pageWrap.style.userSelect = 'text'
          ;(pageWrap.style as any).webkitUserSelect = 'text'

          const canvas = document.createElement('canvas')
          const context = canvas.getContext('2d')
          if (!context) continue
        canvas.height = viewport.height
        canvas.width = viewport.width
        canvas.style.display = 'block'
        canvas.style.maxWidth = '100%'
        canvas.style.pointerEvents = 'none'
        pageWrap.appendChild(canvas)
          await page.render({
            canvasContext: context,
            viewport,
          }).promise
          if (cancelled) return

          const textContent = await page.getTextContent()
          const textLayerDiv = document.createElement('div')
          textLayerDiv.className = 'pdf-text-layer'
          textLayerDiv.style.position = 'absolute'
          textLayerDiv.style.left = '0'
          textLayerDiv.style.top = '0'
          textLayerDiv.style.width = `${viewport.width}px`
          textLayerDiv.style.height = `${viewport.height}px`
          textLayerDiv.style.overflow = 'hidden'
          textLayerDiv.style.pointerEvents = 'auto'
          textLayerDiv.style.userSelect = 'text'
          textLayerDiv.style.cursor = 'text'
          ;(textLayerDiv.style as any).webkitUserSelect = 'text'
          textLayerDiv.setAttribute('aria-hidden', 'true')
          pageWrap.appendChild(textLayerDiv)
          const TextLayerClass = (pdfjsLib as any).TextLayer
          if (TextLayerClass) {
            const textLayer = new TextLayerClass({
              textContentSource: textContent,
              container: textLayerDiv,
              viewport,
            })
            await textLayer.render()
          }
          if (cancelled) return
          container.appendChild(pageWrap)
        }
      } catch (e) {
        if (!cancelled && containerRef.current) {
          containerRef.current.innerHTML = ''
          const msg = document.createElement('div')
          msg.className = 'p-4 text-destructive text-sm'
          msg.textContent = e instanceof Error ? e.message : 'Failed to render PDF'
          containerRef.current.appendChild(msg)
        }
      }
    }
    run()
    return () => {
      cancelled = true
    }
  }, [pdfUrl, numPages])

  const handleMouseUp = () => {
    if (!onSelectText) return
    const selection = window.getSelection()
    if (!selection || selection.isCollapsed) return
    const text = selection.toString().trim()
    if (!text) return
    const anchor = selection.anchorNode
    if (containerRef.current && anchor && containerRef.current.contains(anchor)) {
      onSelectText(text)
    }
  }

  if (loading) {
    return (
      <div className={`flex items-center justify-center h-full text-muted-foreground ${className}`}>
        <span className="text-sm">Loading PDF…</span>
      </div>
    )
  }
  if (error) {
    return (
      <div className={`flex items-center justify-center h-full text-destructive text-sm p-4 ${className}`}>
        {error}
      </div>
    )
  }
  if (numPages === 0) {
    return null
  }

  return (
    <div
      ref={containerRef}
      className={`pdf-viewer-container overflow-auto p-4 select-text ${className}`}
      onMouseUp={handleMouseUp}
      style={{ userSelect: 'text', WebkitUserSelect: 'text' }}
    />
  )
}
