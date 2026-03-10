import { Routes, Route } from 'react-router-dom'
import { Toaster } from '@/components/ui/toaster'
import { TooltipProvider } from '@/components/ui/tooltip'
import LanderPage from '@/pages/LanderPage'
import LoginPage from '@/pages/LoginPage'
import SignupPage from '@/pages/SignupPage'
import HomePage from '@/pages/HomePage'
import ProjectsPage from '@/pages/ProjectsPage'
import EditorPage from '@/pages/EditorPage'
import OverleafPage from '@/pages/OverleafPage'
import AIDetectorPage from '@/pages/AIDetectorPage'
import ChatPage from '@/pages/ChatPage'
import FindPapersPage from '@/pages/FindPapersPage'
import PaperSearchResultsPage from '@/pages/PaperSearchResultsPage'
import PaperDetailsPage from '@/pages/PaperDetailsPage'
import TermsPage from '@/pages/TermsPage'
import SettingsPage from '@/pages/SettingsPage'

function App() {
  return (
    <TooltipProvider>
      <Routes>
        <Route path="/" element={<LanderPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/signup" element={<SignupPage />} />
        <Route path="/terms" element={<TermsPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="/home" element={<HomePage />} />
        <Route path="/paper-studios" element={<ProjectsPage />} />
        <Route path="/paper-editor/:projectId" element={<EditorPage />} />
        <Route path="/overleaf/:projectId" element={<OverleafPage />} />
        <Route path="/ai-detector" element={<AIDetectorPage />} />
        <Route path="/chat" element={<ChatPage />} />
        <Route path="/find-papers" element={<FindPapersPage />} />
        <Route path="/paper-search" element={<PaperSearchResultsPage />} />
        <Route path="/paper/:id" element={<PaperDetailsPage />} />
      </Routes>
      <Toaster />
    </TooltipProvider>
  )
}

export default App

