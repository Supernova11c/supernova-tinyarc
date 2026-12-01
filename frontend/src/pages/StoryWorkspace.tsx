import { BookOpen } from 'lucide-react'
import { NewsletterToggle } from '../components/NewsletterToggle'
import { StoryStudio } from '../components/StoryStudio'

export function StoryWorkspace({ signedIn, modelReady }: { signedIn: boolean; modelReady: boolean }) {
  return <section className="workspace-section" aria-labelledby="workspace-title">
    <div className="section-heading"><div><span className="section-kicker">YOUR STORY WORKSHOP</span><h2 id="workspace-title">What shall we imagine?</h2></div><div className="workspace-heading-actions"><span className="privacy-note"><BookOpen size={14} /> Stories saved to your account</span><NewsletterToggle signedIn={signedIn} /></div></div>
    <StoryStudio signedIn={signedIn} modelReady={modelReady} />
  </section>
}
