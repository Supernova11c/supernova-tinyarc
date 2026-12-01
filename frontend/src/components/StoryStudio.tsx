import { SignInButton, useAuth } from '@clerk/react'
import { AnimatePresence, motion } from 'framer-motion'
import { BookOpen, Check, ChevronDown, Copy, Feather, LoaderCircle, RotateCcw, Sparkles, WandSparkles } from 'lucide-react'
import { useState } from 'react'
import { requestApi, type GenerationResult } from '../services/api'

const presets = [
  { name: 'Brave Rabbit', prompt: 'Write a short story about a brave rabbit who helps a friend cross a forest stream.' },
  { name: 'Lonely Robot', prompt: 'Write a gentle story about a lonely little robot who discovers the joy of friendship.' },
  { name: 'Friendship', prompt: 'Write a short story about two very different friends who learn to work together.' },
  { name: 'Golden Key', prompt: 'Write a magical story about a child who finds a tiny golden key in the garden.' },
  { name: 'Kindness', prompt: 'Write a heartwarming story about a small act of kindness that brightens someone’s day.' },
  { name: 'Sharing', prompt: 'Write a playful story about learning to share a favorite toy with a new friend.' },
  { name: 'Little Bird', prompt: 'Write a short story about a little bird learning to fly, with a hopeful ending.' },
  { name: 'Moral Story', prompt: 'Write a short fable about honesty and end with a clear, kind moral.' },
]

export function StoryStudio({ signedIn, modelReady }: { signedIn: boolean; modelReady: boolean }) {
  const { getToken } = useAuth()
  const [prompt, setPrompt] = useState('')
  const [temperature, setTemperature] = useState(0.7)
  const [topK, setTopK] = useState(30)
  const [result, setResult] = useState<GenerationResult | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)

  async function generateStory() {
    if (!signedIn) return
    if (!prompt.trim()) { setError('Add a little story idea to get started.'); return }
    setLoading(true); setError(''); setResult(null)
    try {
      const token = await getToken()
      if (!token) throw new Error('Your session could not be verified. Please sign in again.')
      const generated = await requestApi<GenerationResult>('/api/generate', token, { method: 'POST', body: JSON.stringify({ prompt: prompt.trim(), temperature, top_k: topK }) })
      setResult(generated)
    } catch (err) { setError(err instanceof Error ? err.message : 'The story could not be generated. Please try again.') }
    finally { setLoading(false) }
  }

  async function copyStory() {
    if (!result?.story) return
    await navigator.clipboard.writeText(result.story)
    setCopied(true); window.setTimeout(() => setCopied(false), 1800)
  }

  return <div className="studio-layout">
    <div className="composer-card glass-panel">
      <div className="composer-top"><div className="composer-title"><div className="icon-bubble"><Feather size={17} /></div><div><strong>Story prompt</strong><span>Give Spark a little direction</span></div></div><label className="preset-select"><span className="sr-only">Choose a story starter</span><select value="" onChange={(event) => { const selected = presets.find((item) => item.name === event.target.value); if (selected) { setPrompt(selected.prompt); setError('') } }}><option value="" disabled>Try a starter</option>{presets.map(({ name }) => <option key={name} value={name}>{name}</option>)}</select><ChevronDown size={14} /></label></div>
      <label className="sr-only" htmlFor="story-prompt">Your story idea</label><textarea id="story-prompt" value={prompt} onChange={(event) => setPrompt(event.target.value)} maxLength={1200} placeholder="A tiny fox finds a map tucked beneath an old oak tree..." rows={5} />
      <div className="prompt-meta"><span>Stories begin with a spark.</span><span>{prompt.length}/1,200</span></div>
      <div className="controls-row"><label className="range-control"><span>Temperature <strong>{temperature.toFixed(1)}</strong></span><input type="range" min="0.2" max="1.2" step="0.1" value={temperature} onChange={(event) => setTemperature(Number(event.target.value))} /></label><label className="range-control"><span>Top-K <strong>{topK}</strong></span><input type="range" min="1" max="80" step="1" value={topK} onChange={(event) => setTopK(Number(event.target.value))} /></label></div>
      {error && <p className="error-message" role="alert">{error}</p>}
      <div className="composer-bottom"><span className="model-footnote"><span className={`mini-dot ${modelReady ? 'ready' : ''}`} /> {modelReady ? 'Spark is ready to imagine' : 'Model is starting up'}</span>{signedIn ? <button className="generate-button" onClick={generateStory} disabled={loading || !modelReady}><span>{loading ? 'Dreaming up your story' : 'Generate story'}</span>{loading ? <LoaderCircle className="spin" size={16} /> : <WandSparkles size={16} />}</button> : <SignInButton mode="modal"><button className="generate-button">Sign in to write <WandSparkles size={16} /></button></SignInButton>}</div>
    </div>
    <div className="result-column"><AnimatePresence mode="wait">{loading ? <motion.div key="loading" className="loading-card glass-panel" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}><div className="loading-orbit"><span /><Sparkles size={19} /></div><strong>Gathering a little story magic...</strong><span>Spark is finding the next right word.</span><div className="loading-bar"><i /></div></motion.div> : result ? <motion.article key="story" className="story-card glass-panel" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}><div className="story-card-head"><span className="story-label"><BookOpen size={14} /> YOUR NEW STORY</span><div className="story-actions"><button onClick={copyStory} aria-label={copied ? 'Story copied' : 'Copy story'} title={copied ? 'Copied' : 'Copy story'}>{copied ? <Check size={15} /> : <Copy size={15} />}</button><button onClick={() => { setResult(null); setPrompt('') }} aria-label="Clear story" title="Clear story"><RotateCcw size={15} /></button></div></div><div className="story-text">{result.story}</div><div className="story-stats"><span>{result.generated_tokens} tokens</span><span>{result.generation_time.toFixed(2)} sec</span><span className="eos-status"><span className="mini-dot ready" />{result.stop_reason}</span></div></motion.article> : <motion.div key="empty" className="empty-card" initial={{ opacity: 0 }} animate={{ opacity: 1 }}><div className="empty-icon"><BookOpen size={19} /></div><strong>Your story will appear here</strong><span>Start with a character, a place, or a little what-if.</span><div className="empty-sparkle"><Sparkles size={14} /></div></motion.div>}</AnimatePresence></div>
  </div>
}
