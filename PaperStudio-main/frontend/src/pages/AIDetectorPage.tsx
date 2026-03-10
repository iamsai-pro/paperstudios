import { useState, useEffect } from 'react'
import { useSearchParams } from 'react-router-dom'
import TopNav from '@/components/TopNav'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Progress } from '@/components/ui/progress'
import { Separator } from '@/components/ui/separator'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useToast } from '@/components/ui/use-toast'
import { apiFetch } from '@/lib/api'
import { getActiveGeminiApiKey } from '@/lib/geminiKey'
import { ScanSearch, AlertTriangle, CheckCircle2, XCircle, Info, FileCheck } from 'lucide-react'

type Mode = 'ai' | 'plagiarism'

export default function AIDetectorPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [mode, setMode] = useState<Mode>(() =>
    searchParams.get('mode') === 'plagiarism' ? 'plagiarism' : 'ai'
  )
  const [text, setText] = useState('')
  const [result, setResult] = useState<{ score: number; verdict: string } | null>(null)
  const [analyzing, setAnalyzing] = useState(false)
  const { toast } = useToast()

  // Sync URL with mode so /ai-detector?mode=plagiarism works
  useEffect(() => {
    const param = searchParams.get('mode')
    if (param === 'plagiarism') setMode('plagiarism')
    else if (param !== 'ai') setMode('ai')
  }, [searchParams])

  const handleTabChange = (value: string) => {
    const newMode = value as Mode
    setMode(newMode)
    setResult(null)
    setSearchParams(newMode === 'plagiarism' ? { mode: 'plagiarism' } : {}, { replace: true })
  }

  const handleAnalyze = async () => {
    if (!text.trim()) {
      toast({
        title: "Empty text",
        description: "Please enter some text to analyze.",
        variant: "destructive"
      })
      return
    }

    if (text.length < 50) {
      toast({
        title: "Text too short",
        description: "Please provide at least 50 characters for accurate analysis.",
        variant: "destructive"
      })
      return
    }

    // Require an active Gemini key for AI detector/plagiarism checks
    const userGeminiApiKey = getActiveGeminiApiKey()
    if (!userGeminiApiKey) {
      toast({
        title: 'Add your Gemini API key',
        description: 'Go to Settings → API settings and save a Gemini API key before running the detector.',
        variant: 'destructive',
      })
      return
    }

    setAnalyzing(true)
    setResult(null)
    const endpoint = mode === 'plagiarism' ? '/api/plagiarism/analyze' : '/api/ai-detector/analyze'
    try {
      const response = await apiFetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, userGeminiApiKey }),
      })

      if (!response.ok) throw new Error('Analysis failed')
      const data = await response.json()
      setResult(data)
    } catch (error) {
      toast({
        title: "Analysis failed",
        description: "Could not analyze text. Please try again.",
        variant: "destructive"
      })
    } finally {
      setAnalyzing(false)
    }
  }

  const getScoreColor = (score: number) => {
    if (score >= 70) return 'text-red-600'
    if (score >= 40) return 'text-yellow-600'
    return 'text-green-600'
  }

  const getScoreLabel = (score: number) => {
    if (mode === 'plagiarism') {
      if (score >= 70) return 'High Plagiarism Risk'
      if (score >= 40) return 'Moderate Plagiarism Risk'
      return 'Low Plagiarism Risk'
    }
    if (score >= 70) return 'High AI Probability'
    if (score >= 40) return 'Moderate AI Probability'
    return 'Low AI Probability'
  }

  const getScoreIcon = (score: number) => {
    if (score >= 70) return <XCircle className="h-5 w-5 text-red-600" />
    if (score >= 40) return <AlertTriangle className="h-5 w-5 text-yellow-600" />
    return <CheckCircle2 className="h-5 w-5 text-green-600" />
  }

  const isPlagiarism = mode === 'plagiarism'

  return (
    <div className="min-h-screen bg-gradient-to-br from-background to-muted/20">
      <TopNav />
      <main className="flex-1 overflow-y-auto pt-14">
        <div className="mx-auto max-w-4xl px-8 py-12">
          <div className="mb-8">
            <div className="flex items-center gap-3 mb-2">
              <div className="rounded-lg bg-primary p-2">
                <ScanSearch className="h-6 w-6 text-primary-foreground" />
              </div>
              <div>
                <h2 className="text-3xl font-bold tracking-tight">AI & Plagiarism Detector</h2>
                <p className="text-muted-foreground mt-1">
                  {isPlagiarism
                    ? 'Check text for plagiarism risk (advisory tool)'
                    : 'Analyze text for AI-generated content (advisory tool)'}
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-6">
            <Tabs value={mode} onValueChange={handleTabChange}>
              <TabsList className="grid w-full max-w-md grid-cols-2">
                <TabsTrigger value="ai" className="gap-2">
                  <ScanSearch className="h-4 w-4" />
                  AI Detection
                </TabsTrigger>
                <TabsTrigger value="plagiarism" className="gap-2">
                  <FileCheck className="h-4 w-4" />
                  Plagiarism Check
                </TabsTrigger>
              </TabsList>

              <TabsContent value="ai" className="mt-6 space-y-6">
                <Alert className="border-yellow-300 bg-yellow-50 dark:bg-yellow-950 dark:border-yellow-800">
                  <AlertTriangle className="h-4 w-4 text-yellow-600 dark:text-yellow-500" />
                  <AlertTitle className="text-yellow-900 dark:text-yellow-100">Important Notice</AlertTitle>
                  <AlertDescription className="text-yellow-800 dark:text-yellow-200">
                    AI detectors are imperfect and should not be the sole arbiter of academic integrity.
                    Use this tool as an advisory guide only. Always consult with your instructor regarding
                    AI usage policies and declare AI assistance when required.
                  </AlertDescription>
                </Alert>
              </TabsContent>

              <TabsContent value="plagiarism" className="mt-6 space-y-6">
                <Alert className="border-amber-300 bg-amber-50 dark:bg-amber-950 dark:border-amber-800">
                  <FileCheck className="h-4 w-4 text-amber-600 dark:text-amber-500" />
                  <AlertTitle className="text-amber-900 dark:text-amber-100">Advisory Only</AlertTitle>
                  <AlertDescription className="text-amber-800 dark:text-amber-200">
                    This plagiarism check is an advisory tool. For formal assessment use your institution&apos;s
                    plagiarism checker (e.g. Turnitin). Always cite sources and follow academic integrity policies.
                  </AlertDescription>
                </Alert>
              </TabsContent>
            </Tabs>

            <Card className="border-2 shadow-lg">
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle>Text Analysis</CardTitle>
                    <CardDescription>
                      {isPlagiarism
                        ? 'Paste the text you want to check for plagiarism risk'
                        : 'Paste the text you want to analyze for AI-generated content'}
                    </CardDescription>
                  </div>
                  <Badge variant="secondary" className="gap-1">
                    <Info className="h-3 w-3" />
                    Advisory
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-sm font-medium">Text to Analyze</label>
                    <span className="text-xs text-muted-foreground">
                      {text.length} characters
                    </span>
                  </div>
                  <Textarea
                    placeholder="Paste your text here... (minimum 50 characters)"
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    className="min-h-[300px] resize-none font-mono text-sm"
                  />
                  {text.length > 0 && text.length < 50 && (
                    <p className="text-xs text-yellow-600">
                      {50 - text.length} more characters needed
                    </p>
                  )}
                </div>

                <Separator />

                <Button
                  onClick={handleAnalyze}
                  disabled={analyzing || text.length < 50}
                  className="w-full"
                  size="lg"
                >
                  {analyzing ? (
                    <>
                      <ScanSearch className="mr-2 h-4 w-4 animate-pulse" />
                      Analyzing...
                    </>
                  ) : (
                    <>
                      {isPlagiarism ? (
                        <FileCheck className="mr-2 h-4 w-4" />
                      ) : (
                        <ScanSearch className="mr-2 h-4 w-4" />
                      )}
                      {isPlagiarism ? 'Check for Plagiarism' : 'Analyze Text'}
                    </>
                  )}
                </Button>
              </CardContent>
            </Card>

            {result && (
              <Card className="border-2 shadow-lg">
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <CardTitle>Analysis Result</CardTitle>
                    <Badge variant="outline" className={getScoreColor(result.score)}>
                      {getScoreLabel(result.score)}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-6">
                  <div className="space-y-4">
                    <div>
                      <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center gap-2">
                          {getScoreIcon(result.score)}
                          <span className="text-sm font-medium">
                            {isPlagiarism ? 'Plagiarism Risk Score' : 'AI Probability Score'}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className={`text-3xl font-bold ${getScoreColor(result.score)}`}>
                            {result.score}%
                          </span>
                        </div>
                      </div>
                      <Progress
                        value={result.score}
                        className="h-3"
                      />
                      <div className="flex items-center justify-between mt-2 text-xs text-muted-foreground">
                        <span>{isPlagiarism ? 'Original' : 'Human-written'}</span>
                        <span>{isPlagiarism ? 'Plagiarized' : 'AI-generated'}</span>
                      </div>
                    </div>

                    <Separator />

                    <div>
                      <div className="flex items-center gap-2 mb-2">
                        <Info className="h-4 w-4 text-muted-foreground" />
                        <p className="text-sm font-medium">Verdict</p>
                      </div>
                      <p className="text-sm text-muted-foreground leading-relaxed">
                        {result.verdict}
                      </p>
                    </div>
                  </div>

                  <Alert>
                    <AlertTriangle className="h-4 w-4" />
                    <AlertTitle>Remember</AlertTitle>
                    <AlertDescription>
                      {isPlagiarism
                        ? 'This is an advisory tool. Use your institution\'s plagiarism checker for formal assessment and always cite sources properly.'
                        : 'This is an advisory tool with inherent limitations. AI detection is not 100% accurate. Always review content carefully and follow your institution\'s academic integrity policies.'}
                    </AlertDescription>
                  </Alert>
                </CardContent>
              </Card>
            )}

            {!result && !analyzing && (
              <Card className="border-dashed">
                <CardContent className="flex flex-col items-center justify-center py-12">
                  <div className="rounded-full bg-muted p-4 mb-4">
                    {isPlagiarism ? (
                      <FileCheck className="h-8 w-8 text-muted-foreground" />
                    ) : (
                      <ScanSearch className="h-8 w-8 text-muted-foreground" />
                    )}
                  </div>
                  <h3 className="text-lg font-semibold mb-2">Ready to Analyze</h3>
                  <p className="text-sm text-muted-foreground text-center max-w-md">
                    {isPlagiarism
                      ? 'Paste your text above and click "Check for Plagiarism" to get an advisory plagiarism risk score.'
                      : 'Paste your text above and click "Analyze Text" to get started. The analysis will provide an AI probability score and verdict.'}
                  </p>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      </main>
    </div>
  )
}
