import { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Sparkles, Shield, BookOpen, Wand2, Mail, ExternalLink, ArrowRight, FileText } from 'lucide-react'
import Logo from '@/components/Logo.png'
import Logo2 from '@/components/Logo2.png'
import { useTheme } from '@/components/ThemeProvider'
import { supabase } from '@/lib/supabase'
import Img1 from '@/components/1.png'
import Img2 from '@/components/2.png'
import Img3 from '@/components/3.png'
import Img4 from '@/components/4.png'
import Img5 from '@/components/5.png'
import Img6 from '@/components/6.png'

const LANDER_IMAGES = [Img1, Img2, Img3, Img4, Img5, Img6]

/** Replace with your own YouTube/Vimeo embed URL after recording a demo of the PaperStudio website. */
const DEMO_VIDEO_EMBED_URL = 'https://www.youtube.com/embed/6BRyynZkvf0?rel=0'

const GEMINI_STEPS = [
  'Go to Google AI Studio (aistudio.google.com) and sign in.',
  'Open "Get API key" or "API keys" in the sidebar.',
  'Click "Create API key" and choose or create a project.',
  'Copy your Gemini API key.',
  'In PaperStudio, open Settings → "API settings", paste your key and save it (or, if you are self‑hosting only the backend, set GEMINI_API_KEY=your_key in the backend .env and restart the server).',
]

const CAROUSEL_INTERVAL_MS = 4000

const TYPING_PHRASES = [
  'Write smarter, not harder',
  'Find relevant papers with ease',
  'Check for AI content',
]

const TYPING_SPEED_MS = 80
const TYPING_PAUSE_MS = 2500

const HOW_IT_WORKS = [
  { icon: FileText, title: 'Pick a template', desc: 'IEEE, ACM, Springer, and more. Start from a blank project or a template.' },
  { icon: Wand2, title: 'Write with AI', desc: 'Generate sections, refine with the assistant, and keep full control of your text.' },
  { icon: Shield, title: 'Check integrity', desc: 'Run AI detection and humanizer. Export LaTeX, PDF, or Word when ready.' },
]

const LANDER_SECTION_IDS = ['hero', 'how-it-works', 'features', 'about', 'demo-video', 'cta']

function useSectionVisible(threshold = 0.12) {
  const [visible, setVisible] = useState<Set<string>>(() => new Set(['hero']))

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        setVisible((prev) => {
          const next = new Set(prev)
          entries.forEach((e) => {
            const id = (e.target as HTMLElement).id
            if (id && e.isIntersecting) next.add(id)
            else if (id) next.delete(id)
          })
          return next
        })
      },
      { threshold, rootMargin: '0px 0px -40px 0px' }
    )
    LANDER_SECTION_IDS.forEach((id) => {
      const el = document.getElementById(id)
      if (el) observer.observe(el)
    })
    return () => observer.disconnect()
  }, [threshold])

  const isVisible = (id: string) => visible.has(id)
  return { isVisible }
}

export default function LanderPage() {
  const { theme } = useTheme()
  const [carouselIndex, setCarouselIndex] = useState(0)
  const [typingIndex, setTypingIndex] = useState(0)
  const [typingLength, setTypingLength] = useState(0)
  const { isVisible } = useSectionVisible()
  const navigate = useNavigate()

  // Image carousel
  useEffect(() => {
    const id = setInterval(() => {
      setCarouselIndex((i) => (i + 1) % LANDER_IMAGES.length)
    }, CAROUSEL_INTERVAL_MS)
    return () => clearInterval(id)
  }, [])

  // Typing: add one character at a time
  useEffect(() => {
    const phrase = TYPING_PHRASES[typingIndex]
    if (typingLength < phrase.length) {
      const id = setTimeout(() => setTypingLength((n) => n + 1), TYPING_SPEED_MS)
      return () => clearTimeout(id)
    }
  }, [typingIndex, typingLength])

  // When phrase is full, pause then switch to next
  useEffect(() => {
    const phrase = TYPING_PHRASES[typingIndex]
    if (phrase.length > 0 && typingLength === phrase.length) {
      const id = setTimeout(() => {
        setTypingIndex((i) => (i + 1) % TYPING_PHRASES.length)
        setTypingLength(0)
      }, TYPING_PAUSE_MS)
      return () => clearTimeout(id)
    }
  }, [typingIndex, typingLength])

  const sectionClass = (id: string) =>
    `transition-all duration-700 ease-out ${isVisible(id) ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-8'}`

  const handleGetStarted = async () => {
    try {
      if (!supabase) {
        navigate('/login')
        return
      }
      const {
        data: { session },
      } = await supabase.auth.getSession()
      if (session?.user) {
        navigate('/home')
      } else {
        navigate('/login')
      }
    } catch {
      navigate('/login')
    }
  }

  return (
    <div className="min-h-screen bg-background antialiased">
      {/* Header */}
      <header className="sticky top-0 z-50 border-b border-border/50 bg-background/95 backdrop-blur-md [box-shadow:0_1px_0_0_hsl(var(--border)_/_0.5)]">
        <div className="mx-auto flex h-16 w-full max-w-screen-2xl items-center justify-between px-4 sm:px-6 lg:px-12 xl:px-16">
          <Link to="/" className="flex items-center transition-opacity hover:opacity-90">
            <img src={theme === 'dark' ? Logo2 : Logo} alt="PaperStudio — Write Smarter, Not Harder" className="h-9 w-auto object-contain sm:h-10" />
          </Link>
          <nav className="flex items-center gap-2 sm:gap-3">
            <Button variant="ghost" size="sm" className="hidden sm:inline-flex transition-all hover:scale-105" asChild>
              <Link to="/login">Log in</Link>
            </Button>
            <Button size="sm" className="transition-all hover:scale-105 active:scale-100" asChild>
              <Link to="/signup">Sign up</Link>
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5 transition-all hover:scale-105 active:scale-100"
              onClick={handleGetStarted}
            >
              Get Started
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </nav>
        </div>
      </header>

      <main>
        {/* Hero */}
        <section
          id="hero"
          className={`relative overflow-hidden px-4 pt-14 pb-20 sm:px-6 sm:pt-20 sm:pb-28 lg:px-12 lg:pt-24 lg:pb-32 xl:px-16 ${sectionClass('hero')}`}
        >
          <div className="absolute inset-0 -z-10 lander-gradient-mesh" />
          <div className="absolute inset-0 -z-10 bg-gradient-to-b from-muted/30 via-transparent to-transparent" />
          <div className="mx-auto w-full max-w-screen-2xl">
            <div className="grid gap-12 lg:grid-cols-2 lg:gap-20 xl:gap-24 lg:items-center">
              <div className="text-center lg:text-left">
                <Badge variant="secondary" className="mb-5 gap-1.5 text-xs sm:text-sm shadow-sm lander-fade-in-up">
                  <Sparkles className="h-3.5 w-3.5 text-primary" />
                  AI-Powered Research Platform
                </Badge>
                <h1 className="min-h-[1.2em] text-3xl font-bold tracking-tight sm:text-4xl md:text-5xl lg:text-5xl xl:text-6xl leading-[1.1]">
                  <span className="bg-gradient-to-r from-primary via-primary to-primary/80 bg-clip-text text-transparent">
                    {TYPING_PHRASES[typingIndex].slice(0, typingLength)}
                    <span className="lander-cursor ml-0.5 inline-block w-0.5 align-middle text-primary" aria-hidden>|</span>
                  </span>
                </h1>
                <p className="mt-5 max-w-xl text-base text-muted-foreground sm:text-lg leading-relaxed lg:mx-0 mx-auto">
                  Generate, edit, and collaborate on academic papers with AI. IEEE, ACM, and Springer templates,
                  real-time LaTeX editing, and built-in integrity tools.
                </p>
                {/* Stats / trust line */}
                <p className="mt-6 text-xs sm:text-sm text-muted-foreground flex flex-wrap items-center justify-center lg:justify-start gap-x-4 gap-y-1">
                  <span className="flex items-center gap-1.5">
                    <FileText className="h-3.5 w-3.5" />
                    6+ templates
                  </span>
                  <span className="flex items-center gap-1.5">
                    <Wand2 className="h-3.5 w-3.5" />
                    AI generation
                  </span>
                  <span className="flex items-center gap-1.5">
                    <Shield className="h-3.5 w-3.5" />
                    Integrity tools
                  </span>
                </p>
                <div className="mt-10 flex flex-wrap items-center justify-center gap-4 lg:justify-start">
                  <Button size="lg" className="gap-2 shadow-lg transition-all hover:scale-105 hover:shadow-xl active:scale-100" asChild>
                    <Link to="/signup">
                      Create free account
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  </Button>
                  <Button size="lg" variant="outline" className="transition-all hover:scale-105 active:scale-100" asChild>
                    <Link to="/home">Try without account</Link>
                  </Button>
                </div>
              </div>
              {/* Demo mockup */}
              <div className="relative flex justify-center lg:justify-end">
                <div className="w-full max-w-md xl:max-w-lg 2xl:max-w-xl transition-transform duration-300 hover:scale-[1.02]">
                  <div className="overflow-hidden rounded-2xl shadow-2xl ring-1 ring-black/10 dark:ring-white/10 sm:rounded-3xl">
                    <div className="flex items-center gap-2 border-b border-[#2a2a2a] bg-[#1f1f1f] px-4 py-3">
                      <div className="flex gap-1.5">
                        <div className="h-2.5 w-2.5 rounded-full bg-[#6b6b6b]" />
                        <div className="h-2.5 w-2.5 rounded-full bg-[#6b6b6b]" />
                        <div className="h-2.5 w-2.5 rounded-full bg-[#6b6b6b]" />
                      </div>
                      <div className="flex-1 rounded-md bg-[#2d2d2d] py-2 text-center text-xs font-medium text-[#60a5fa]">
                        app.paperstudio.com
                      </div>
                    </div>
                    <div className="aspect-[4/3] flex flex-col bg-[#252525] p-3 sm:p-4">
                      <div className="relative flex-1 min-h-0 rounded-lg overflow-hidden bg-[#1a1a1a]/50 border border-[#6b6b6b]/40">
                        {LANDER_IMAGES.map((src, i) => (
                          <div
                            key={String(src)}
                            className="absolute inset-0 transition-opacity duration-500 ease-in-out"
                            style={{ opacity: carouselIndex === i ? 1 : 0 }}
                            aria-hidden={carouselIndex !== i}
                          >
                            <img
                              src={src}
                              alt={`PaperStudio feature ${i + 1}`}
                              className="h-full w-full object-contain object-center"
                            />
                          </div>
                        ))}
                      </div>
                      <div className="flex justify-center gap-1.5 py-2 sm:py-2.5">
                        {LANDER_IMAGES.map((src, i) => (
                          <button
                            key={String(src)}
                            type="button"
                            onClick={() => setCarouselIndex(i)}
                            className="h-1.5 w-1.5 rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-[#60a5fa] focus:ring-offset-1 focus:ring-offset-[#252525]"
                            style={{ backgroundColor: carouselIndex === i ? '#60a5fa' : '#6b6b6b' }}
                            aria-label={`Go to slide ${i + 1}`}
                          />
                        ))}
                      </div>
                      <p className="text-center text-xs font-semibold text-[#9ca3af]">PaperStudio Editor • LaTeX • PDF preview • AI tools</p>
                    </div>
                  </div>
                  <p className="mt-4 text-center text-sm text-muted-foreground">
                    <Link to="/home" className="font-medium text-primary underline-offset-4 hover:underline transition-colors">
                      Try the app →
                    </Link>
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* How it works */}
        <section
          id="how-it-works"
          className={`border-t border-border/50 bg-muted/30 px-4 py-16 sm:px-6 sm:py-20 lg:px-12 xl:px-16 ${sectionClass('how-it-works')}`}
        >
          <div className="mx-auto w-full max-w-screen-2xl">
            <p className="text-center text-xs font-medium uppercase tracking-widest text-muted-foreground">How it works</p>
            <h2 className="mt-3 text-center text-2xl font-bold tracking-tight sm:text-3xl">
              From idea to submission in three steps
            </h2>
            <div className="mt-12 grid gap-8 sm:grid-cols-3">
              {HOW_IT_WORKS.map(({ icon: Icon, title, desc }, i) => (
                <div key={title} className="relative flex flex-col items-center text-center">
                  <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary shadow-sm">
                    <Icon className="h-7 w-7" />
                  </div>
                  <span className="mt-4 text-lg font-semibold text-foreground">{title}</span>
                  <p className="mt-2 max-w-xs text-sm text-muted-foreground">{desc}</p>
                  {i < HOW_IT_WORKS.length - 1 && (
                    <div className="absolute -right-4 top-7 hidden text-muted-foreground/40 sm:block" aria-hidden>
                      <ArrowRight className="h-5 w-5" />
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Features */}
        <section
          id="features"
          className={`border-t border-border/50 bg-muted/40 px-4 py-20 sm:px-6 sm:py-24 lg:px-12 xl:px-16 ${sectionClass('features')}`}
        >
          <div className="mx-auto w-full max-w-screen-2xl">
            <p className="text-center text-xs font-medium uppercase tracking-widest text-muted-foreground">Features</p>
            <h2 className="mt-3 text-center text-2xl font-bold tracking-tight sm:text-3xl md:text-4xl">
              Everything you need to write papers
            </h2>
            <p className="mx-auto mt-4 max-w-2xl text-center text-muted-foreground">
              Templates, AI generation, and integrity tools in one place.
            </p>
            <div className="mt-14 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {[
                { icon: BookOpen, title: 'Templates', desc: 'IEEE, ACM, Springer, APA, MLA, Elsevier' },
                { icon: Wand2, title: 'AI generation', desc: 'Structured LaTeX from your outline and sources' },
                { icon: Shield, title: 'Integrity', desc: 'AI detector, plagiarism check, humanizer' },
              ].map(({ icon: Icon, title, desc }) => (
                <Card
                  key={title}
                  className="group border-2 bg-card/90 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-lg hover:shadow-primary/5"
                >
                  <CardHeader className="space-y-4">
                    <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary transition-colors group-hover:bg-primary/15">
                      <Icon className="h-6 w-6" />
                    </div>
                    <CardTitle className="text-lg">{title}</CardTitle>
                    <CardDescription className="text-sm leading-relaxed">{desc}</CardDescription>
                  </CardHeader>
                </Card>
              ))}
            </div>
          </div>
        </section>

        {/* About */}
        <section
          id="about"
          className={`border-t border-border/50 px-4 py-20 sm:px-6 sm:py-24 lg:px-12 xl:px-16 ${sectionClass('about')}`}
        >
          <div className="mx-auto w-full max-w-4xl xl:max-w-5xl">
            <p className="text-center text-xs font-medium uppercase tracking-widest text-muted-foreground">About</p>
            <h2 className="mt-3 text-center text-2xl font-bold tracking-tight sm:text-3xl md:text-4xl">
              About PaperStudio
            </h2>
            <div className="mt-8 rounded-2xl border-2 border-border/80 bg-card/50 p-8 shadow-sm sm:p-10">
              <p className="text-center text-muted-foreground leading-relaxed">
                PaperStudio is a full-stack platform for students and researchers who want to draft, format,
                and refine academic papers with AI assistance. You get an Overleaf-like editor with file tree,
                Monaco editor, and live PDF preview; AI-powered generation (Google Gemini), humanizer, template
                conversion (Word/PDF to LaTeX), paper search, AI and plagiarism checks—all with a focus on
                academic integrity and provenance.
              </p>
            </div>
          </div>
        </section>

        {/* Setup (left) + Watch / demo video (right) */}
        <section
          id="demo-video"
          className={`border-t border-border/50 bg-muted/40 px-4 py-20 sm:px-6 sm:py-24 lg:px-12 xl:px-16 ${sectionClass('demo-video')}`}
        >
          <div className="mx-auto w-full max-w-screen-2xl">
            <div className="grid gap-12 lg:grid-cols-2 lg:gap-16 xl:gap-20 lg:items-start">
              <div>
                <p className="text-xs font-medium uppercase tracking-widest text-muted-foreground">Setup</p>
                <h2 className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">
                  How to get a free Gemini API key
                </h2>
                <p className="mt-4 text-muted-foreground">
                  PaperStudio uses Google&apos;s Gemini API for AI features. Free tier, no credit card.
                </p>
                <Card className="mt-8 border-2 bg-card shadow-md transition-shadow hover:shadow-lg">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <ExternalLink className="h-5 w-5 text-primary" />
                      Steps (free tier)
                    </CardTitle>
                    <CardDescription>
                      Takes a few minutes. Get a Gemini key, then either add it in the PaperStudio{' '}
                      <code className="rounded bg-muted px-1.5 py-0.5 text-xs">Settings → API settings</code> page or, if you
                      only run the backend yourself, put it in your backend{' '}
                      <code className="rounded bg-muted px-1.5 py-0.5 text-xs">.env</code>.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <ol className="space-y-3">
                      {GEMINI_STEPS.map((step) => (
                        <li key={step} className="flex gap-3">
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                            {GEMINI_STEPS.indexOf(step) + 1}
                          </span>
                          <span className="text-sm text-muted-foreground">{step}</span>
                        </li>
                      ))}
                    </ol>
                    <a
                      href="https://aistudio.google.com"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-sm font-medium text-primary underline-offset-4 transition-colors hover:no-underline hover:opacity-80"
                    >
                      Open Google AI Studio
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </CardContent>
                </Card>
              </div>
              <div>
                <p className="text-xs font-medium uppercase tracking-widest text-muted-foreground">Watch</p>
                <h2 className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">
                  PaperStudio website demo
                </h2>
                <p className="mt-4 text-muted-foreground">
                  A short video of the PaperStudio web app — editor, chat, and features in action.
                </p>
                <div className="mt-8 w-full overflow-hidden rounded-2xl border-2 border-border bg-muted shadow-lg transition-transform duration-300 hover:shadow-xl">
                  <iframe
                    title="PaperStudio website demo video"
                    src={DEMO_VIDEO_EMBED_URL}
                    className="aspect-video w-full"
                    allowFullScreen
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  />
                </div>
                <p className="mt-4 text-sm text-muted-foreground">
                  Record your own demo (e.g. Loom, OBS, or screen record), upload to YouTube/Vimeo, then set <code className="rounded bg-muted px-1 py-0.5 text-xs">DEMO_VIDEO_EMBED_URL</code> in <code className="rounded bg-muted px-1 py-0.5 text-xs">LanderPage.tsx</code> to your embed URL.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Final CTA */}
        <section
          id="cta"
          className={`relative border-t border-border/50 bg-primary px-4 py-20 sm:px-6 sm:py-24 lg:px-12 xl:px-16 ${sectionClass('cta')}`}
        >
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_80%_50%_at_50%_100%,hsl(var(--primary-foreground)_/_0.06),transparent)]" />
          <div className="relative mx-auto w-full max-w-4xl text-center">
            <h2 className="text-2xl font-bold tracking-tight text-primary-foreground sm:text-3xl md:text-4xl">
              Ready to start writing?
            </h2>
            <p className="mt-5 text-primary-foreground/90">
              Create an account or try the app without signing in.
            </p>
            <div className="mt-10 flex flex-wrap items-center justify-center gap-4">
              <Button size="lg" variant="secondary" className="gap-2 shadow-lg transition-all hover:scale-105 hover:shadow-xl active:scale-100" asChild>
                <Link to="/signup">
                  Sign up free
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
              <Button
                size="lg"
                variant="outline"
                className="border-primary-foreground/30 bg-transparent text-primary-foreground transition-all hover:scale-105 hover:bg-primary-foreground/10 active:scale-100"
                asChild
              >
                <Link to="/login">Log in</Link>
              </Button>
              <Button
                size="lg"
                variant="ghost"
                className="text-primary-foreground transition-all hover:scale-105 hover:bg-primary-foreground/10 active:scale-100"
                asChild
              >
                <Link to="/home">Continue to app</Link>
              </Button>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-border/50 bg-muted/60 px-4 py-10 sm:px-6 lg:px-12 xl:px-16">
        <div className="mx-auto flex w-full max-w-screen-2xl flex-col items-center justify-between gap-6 sm:flex-row">
          <div className="flex items-center gap-3 text-sm text-muted-foreground">
            <img src={theme === 'dark' ? Logo2 : Logo} alt="" className="h-5 w-auto object-contain opacity-80" />
            <span>PaperStudio — AI-powered research papers</span>
          </div>
          <div className="flex flex-col items-center gap-1 text-sm sm:items-end">
            <span className="font-semibold text-foreground">Developer</span>
            <span className="text-muted-foreground">Tanguturi Venkata Sujith Gopi</span>
            <a
              href="mailto:sujithgopi740@gmail.com"
              className="flex items-center gap-1.5 text-primary transition-colors hover:underline"
            >
              <Mail className="h-4 w-4" />
              sujithgopi740@gmail.com
            </a>
          </div>
        </div>
      </footer>
    </div>
  )
}
