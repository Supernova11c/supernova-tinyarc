import { useAuth, useUser } from '@clerk/react'
import { useEffect, useState } from 'react'
import { ArrowUpRight, ChevronDown, CircleHelp, Feather, Sparkles } from 'lucide-react'
import { motion } from 'framer-motion'
import { getHealth } from './services/api'
import { AccountMenu } from './components/AccountMenu'
import { AdminUpdates } from './components/AdminUpdates'
import { StoryWorkspace } from './pages/StoryWorkspace'

const LOGO = 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/Supernova-OlZx2UsqZoooZUUUnEI0I11NiwiuCs.png'

export default function App() {
  const { isSignedIn } = useAuth()
  const { user } = useUser()
  const [health, setHealth] = useState<{ model_available?: boolean; model_loading?: boolean; device?: string } | null>(null)
  const [section, setSection] = useState<'studio' | 'about' | 'updates'>('studio')

  useEffect(() => {
    let mounted = true
    const refresh = () => getHealth().then((result) => { if (mounted) setHealth(result) }).catch(() => { if (mounted) setHealth(null) })
    refresh()
    const timer = window.setInterval(refresh, 15000)
    return () => { mounted = false; window.clearInterval(timer) }
  }, [])

  const isAdmin = user?.primaryEmailAddress?.emailAddress.toLowerCase() === 'supernova11c.np@gmail.com'
  const modelReady = health?.model_available === true

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="#home" aria-label="Supernova TinyArc Spark home" onClick={() => setSection('studio')}>
          <img src={LOGO} alt="Supernova emblem" className="brand-mark" />
          <span className="brand-copy"><strong>supernova</strong><span>TINYARC SPARK</span></span>
        </a>
        <nav className="main-nav" aria-label="Main navigation">
          <button className={section === 'studio' ? 'nav-link active' : 'nav-link'} onClick={() => setSection('studio')}><Feather size={15} /> Studio</button>
          <button className={section === 'about' ? 'nav-link active' : 'nav-link'} onClick={() => setSection('about')}><CircleHelp size={15} /> About the model</button>
          {isAdmin && <button className={section === 'updates' ? 'nav-link active' : 'nav-link'} onClick={() => setSection('updates')}>Admin updates</button>}
        </nav>
        <div className="header-actions">
          <div className="model-status" title={health?.device ? `Model running on ${health.device}` : 'Waiting for backend'}>
            <span className={`status-dot ${modelReady ? 'ready' : ''}`} />
            <span>{modelReady ? 'Model ready' : health?.model_loading ? 'Warming up' : 'Connecting'}</span>
          </div>
          <AccountMenu />
        </div>
      </header>

      <main id="home">
        {section === 'studio' && <>
          <section className="hero">
            <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.55 }} className="hero-copy">
              <div className="eyebrow"><span className="eyebrow-star"><Sparkles size={13} /></span> A little spark for big imaginations</div>
              <h1>Small model.<br /><span>Creative stories.</span></h1>
              <p>Dream up a character, a place, or a tiny adventure. TinyArc Spark turns your idea into a story made for young readers.</p>
              <button className="text-link" onClick={() => setSection('about')}>Meet the model <ArrowUpRight size={15} /></button>
            </motion.div>
            <motion.div className="hero-art" initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.7, delay: 0.08 }}>
              <div className="art-glow" />
              <img src={LOGO} alt="Supernova AI emblem with a glowing cosmic center" />
              <div className="art-caption"><span><Sparkles size={13} /> Tiny model, boundless wonder</span><ChevronDown size={15} /></div>
            </motion.div>
          </section>
          <StoryWorkspace signedIn={Boolean(isSignedIn)} modelReady={modelReady} />
          <footer className="site-footer"><span>Supernova AI <span className="footer-dot">·</span> Software Foundations</span><span>Made for curious minds and kind hearts</span></footer>
        </>}
        {section === 'about' && <AboutModel onBack={() => setSection('studio')} />}
        {section === 'updates' && isAdmin && <AdminUpdates />}
      </main>
    </div>
  )
}

function AboutModel({ onBack }: { onBack: () => void }) {
  const stats = [['9.5M', 'parameters'], ['16K', 'vocabulary'], ['512', 'token context'], ['6', 'transformer layers']]
  return <section className="about-page"><button className="text-link back-link" onClick={onBack}>← Back to studio</button><div className="about-intro"><span className="section-kicker">SMALL BY DESIGN</span><h1>A storyteller, not a chatbot.</h1><p>TinyArc Spark is an instruction-tuned language model built for short children&apos;s stories and creative storytelling. It is not a general-purpose assistant.</p></div><div className="stats-grid">{stats.map(([value, label]) => <div className="stat-card" key={label}><strong>{value}</strong><span>{label}</span></div>)}</div><div className="model-details"><h2>A tiny architecture with a clear purpose.</h2><p>Built by Supernova AI and Software Foundations, Spark uses a custom decoder-only Transformer with RoPE positional embeddings, RMSNorm, SwiGLU feed-forward layers, and tied embeddings. The original model weights and tokenizer are downloaded from Hugging Face when the backend starts.</p><div className="detail-pills"><span>Temperature sampling</span><span>Top-K sampling</span><span>Natural EOS stopping</span><span>CUDA or CPU inference</span></div></div><div className="about-callout"><Sparkles size={18} /><span>Outputs can be imperfect or repetitive. Grown-ups should review stories before sharing them with children.</span></div></section>
}
