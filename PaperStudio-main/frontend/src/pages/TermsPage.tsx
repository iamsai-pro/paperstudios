import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ArrowLeft } from 'lucide-react'
import Logo from '@/components/Logo.png'
import Logo2 from '@/components/Logo2.png'
import { useTheme } from '@/components/ThemeProvider'

export default function TermsPage() {
  const { theme } = useTheme()

  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-background to-muted/30 flex flex-col">
      <header className="border-b bg-background/80 backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4">
          <Link to="/" className="flex items-center">
            <img src={theme === 'dark' ? Logo2 : Logo} alt="PaperStudios" className="h-9 w-auto object-contain" />
          </Link>
          <Button variant="ghost" size="sm" asChild>
            <Link to="/signup" className="gap-2">
              <ArrowLeft className="h-4 w-4" />
              Back to Sign up
            </Link>
          </Button>
        </div>
      </header>

      <main className="flex-1 max-w-3xl mx-auto w-full px-4 py-12">
        <Card className="border-2 shadow-lg">
          <CardHeader>
            <CardTitle className="text-2xl">Terms and Conditions</CardTitle>
            <p className="text-sm text-muted-foreground">Last updated: February 2025</p>
          </CardHeader>
          <CardContent className="space-y-4 text-sm text-muted-foreground">
            <p>
              Welcome to PaperStudio. By creating an account and using our service, you agree to these Terms and Conditions.
            </p>
            <section>
              <h3 className="font-semibold text-foreground mb-1">1. Use of Service</h3>
              <p>
                You may use PaperStudio for writing, editing, and managing documents and projects. You are responsible for keeping your account credentials secure and for all activity under your account.
              </p>
            </section>
            <section>
              <h3 className="font-semibold text-foreground mb-1">2. Acceptable Use</h3>
              <p>
                You agree not to use the service for any unlawful purpose or in any way that could harm, disable, or overburden PaperStudio or its users. You must not attempt to gain unauthorized access to any part of the service or other accounts.
              </p>
            </section>
            <section>
              <h3 className="font-semibold text-foreground mb-1">3. Privacy</h3>
              <p>
                Your use of PaperStudio is also governed by our Privacy Policy. We collect and process data as described there, including for account creation, authentication, and service improvement.
              </p>
            </section>
            <section>
              <h3 className="font-semibold text-foreground mb-1">4. Changes</h3>
              <p>
                We may update these Terms from time to time. We will notify you of material changes via email or a notice in the service. Continued use after changes constitutes acceptance.
              </p>
            </section>
            <section>
              <h3 className="font-semibold text-foreground mb-1">5. Contact</h3>
              <p>
                For questions about these Terms and Conditions, please contact us through the support options provided in the application.
              </p>
            </section>
          </CardContent>
        </Card>
      </main>
    </div>
  )
}
