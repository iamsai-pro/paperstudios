import React, { useRef, useState, useEffect } from 'react'
import { FileText, FileUp, X, ArrowUp, Square, Mic, Image as ImageIcon } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

interface AnimatedChatInputProps {
  input: string
  setInput: (value: string) => void
  onSend: () => void
  onStop?: () => void
  isTyping: boolean
  selectedQuickAction: 'draft' | 'upload' | null
  onSelectQuickAction: (action: 'draft' | 'upload' | null) => void
  onDeselectQuickAction: () => void
  onDeselectUpload?: () => void
  onSelectDraft?: () => void
  onSelectUpload?: () => void
  onFilesSelected?: (files: File[]) => void
  placeholder?: string
}

export default function AnimatedChatInput({
  input,
  setInput,
  onSend,
  onStop,
  isTyping,
  selectedQuickAction,
  onSelectQuickAction,
  onDeselectQuickAction,
  onDeselectUpload,
  onSelectDraft,
  onSelectUpload: _onSelectUpload,
  onFilesSelected,
  placeholder = '',
}: AnimatedChatInputProps) {
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const imageInputRef = useRef<HTMLInputElement>(null)
  const [isDragging, setIsDragging] = useState(false)

  const hasContent = input.trim().length > 0

  // Auto-resize textarea: one line when empty, grow with content up to max
  const MIN_TEXTAREA_HEIGHT_PX = 40
  const MAX_TEXTAREA_HEIGHT_PX = 192 // 12rem

  useEffect(() => {
    const ta = inputRef.current
    if (!ta) return
    ta.style.height = 'auto'
    const h = Math.min(Math.max(ta.scrollHeight, MIN_TEXTAREA_HEIGHT_PX), MAX_TEXTAREA_HEIGHT_PX)
    ta.style.height = `${h}px`
  }, [input])

  const handleImageClick = () => {
    imageInputRef.current?.click()
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files
    if (files && files.length > 0) {
      const fileArray = Array.from(files)
      onFilesSelected?.(fileArray)
    }
    // Reset the input so the same file can be selected again
    e.target.value = ''
  }

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDragging(true)
  }

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDragging(false)
  }

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDragging(false)

    const files = e.dataTransfer.files
    if (files && files.length > 0) {
      const fileArray = Array.from(files)
      onFilesSelected?.(fileArray)
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      if (hasContent) {
        onSend()
      }
    }
    // Shift+Enter: allow default (insert new line)
  }

  return (
    <div className="relative flex flex-col items-center justify-center w-full max-w-5xl ml-auto transition-all duration-300">
      {/* Main container that expands vertically */}
      <div className={`w-full transition-all duration-300 ${selectedQuickAction ? 'pb-3' : 'pb-0'}`}>
        {/* Input bar — borderless, solid background, + left, mic + send right (like reference) */}
        <div
          className={`relative flex items-center w-full rounded-2xl bg-muted/90 dark:bg-muted transition-all duration-200 ${
            isDragging ? 'ring-2 ring-primary ring-offset-2 ring-offset-background scale-[1.01]' : ''
          }`}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
        >
          {/* Plus icon — left, aligned with text */}
          <div className="flex-shrink-0 flex items-center justify-center pl-4 min-h-[2.5rem]">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="flex items-center justify-center w-8 h-8 rounded-md text-foreground hover:text-primary hover:bg-muted-foreground/10 transition-colors text-xl font-medium leading-none"
                  aria-label="Add attachment or option"
                >
                  +
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" side="bottom">
                <DropdownMenuItem
                  onClick={() => {
                    onSelectQuickAction('draft')
                    onSelectDraft?.()
                  }}
                >
                  <FileText className="mr-2 h-4 w-4" />
                  <span>Write draft paper</span>
                </DropdownMenuItem>
                <DropdownMenuItem onClick={handleImageClick}>
                  <ImageIcon className="mr-2 h-4 w-4" />
                  <span>Upload images or files</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>

          <input
            ref={imageInputRef}
            type="file"
            accept="image/*,.pdf,.doc,.docx,.txt"
            multiple
            className="hidden"
            onChange={handleFileChange}
          />

          {/* Textarea — one line by default, grows with content */}
          <div className="relative flex-1 flex items-center min-w-0 py-2">
            <textarea
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              disabled={isTyping}
              placeholder={placeholder}
              rows={1}
              style={{ minHeight: MIN_TEXTAREA_HEIGHT_PX, maxHeight: MAX_TEXTAREA_HEIGHT_PX }}
              className="flex-1 w-full resize-none border-none outline-none bg-transparent text-foreground text-sm py-2 pl-1 pr-2 placeholder:text-muted-foreground focus:ring-0 overflow-y-auto"
            />
          </div>

          {/* Mic + Send — right */}
          <div className="flex-shrink-0 flex items-center gap-1 pr-2">
            <button
              type="button"
              className="h-9 w-9 rounded-full flex items-center justify-center text-foreground hover:text-primary hover:bg-muted-foreground/10 transition-colors"
              title="Voice input (coming soon)"
              aria-label="Voice input"
            >
              <Mic className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={isTyping && onStop ? onStop : onSend}
              disabled={!hasContent && !isTyping}
              className={`h-9 w-9 rounded-full flex items-center justify-center transition-all hover:scale-105 active:scale-95 ${
                hasContent || isTyping
                  ? 'bg-primary text-primary-foreground hover:bg-primary/90'
                  : 'bg-muted-foreground/20 text-muted-foreground opacity-50 cursor-not-allowed'
              }`}
              aria-label="Send"
            >
              {isTyping ? (
                <Square className="h-4 w-4" />
              ) : (
                <ArrowUp className="h-4 w-4" />
              )}
            </button>
          </div>

          {isDragging && (
            <div className="absolute inset-0 flex items-center justify-center bg-primary/10 rounded-2xl pointer-events-none z-10">
              <div className="flex flex-col items-center gap-2 text-primary">
                <FileUp className="h-8 w-8" />
                <span className="text-sm font-medium">Drop files here</span>
              </div>
            </div>
          )}
        </div>

        {/* Selected option chip - displayed below the input bar */}
        {selectedQuickAction && (
          <div className="mt-2 flex items-center justify-start transition-all duration-300 animate-in slide-in-from-top-2">
            <div className="flex items-center gap-1.5 text-sm text-foreground bg-muted/80 border border-border/60 rounded-lg px-3 py-1.5 shadow-sm">
              {selectedQuickAction === 'draft' ? (
                <>
                  <FileText className="h-4 w-4 text-foreground" />
                  <span className="text-foreground">Draft paper</span>
                  <button
                    type="button"
                    className="ml-1 text-xs text-muted-foreground hover:text-foreground transition-colors"
                    onClick={(e) => {
                      e.preventDefault()
                      e.stopPropagation()
                      onDeselectQuickAction()
                    }}
                    aria-label="Remove draft paper option"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </>
              ) : (
                <>
                  <FileUp className="h-4 w-4 text-foreground" />
                  <span className="text-foreground">Upload files</span>
                  <button
                    type="button"
                    className="ml-1 text-xs text-muted-foreground hover:text-foreground transition-colors"
                    onClick={(e) => {
                      e.preventDefault()
                      e.stopPropagation()
                      onDeselectUpload?.()
                    }}
                    aria-label="Remove upload option"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

