import { useAuth } from '@clerk/react'
import { Bell, Check, X } from 'lucide-react'
import { useState } from 'react'
import { requestApi } from '../services/api'

export function NewsletterToggle({ signedIn }: { signedIn: boolean }) {
  const { getToken } = useAuth()
  const [open, setOpen] = useState(false)
  const [subscribed, setSubscribed] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState('')

  async function openPreferences() {
    setNotice('')
    if (!loaded) {
      try {
        const token = await getToken()
        if (!token) throw new Error('Sign in again to manage updates.')
        const status = await requestApi<{ subscribed: boolean }>('/api/newsletter', token)
        setSubscribed(status.subscribed)
        setLoaded(true)
      } catch (error) {
        setNotice(error instanceof Error ? error.message : 'Could not load your email preferences.')
      }
    }
    setOpen(true)
  }

  async function savePreference() {
    setSaving(true); setNotice('')
    try {
      const token = await getToken()
      if (!token) throw new Error('Sign in again to manage updates.')
      const result = await requestApi<{ subscribed: boolean }>('/api/newsletter', token, { method: 'POST', body: JSON.stringify({ subscribed }) })
      setSubscribed(result.subscribed); setLoaded(true); setOpen(false)
      setNotice(result.subscribed ? 'You are subscribed to product updates.' : 'You are unsubscribed from product updates.')
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Your preference could not be saved.') }
    finally { setSaving(false) }
  }

  return <div className="newsletter-control">
    <button className="newsletter-trigger" onClick={openPreferences} disabled={!signedIn} title={signedIn ? 'Manage product update emails' : 'Sign in to manage email updates'}><Bell size={13} /> {subscribed ? 'Updates on' : 'Email updates'}</button>
    {open && signedIn && <div className="newsletter-popover" role="dialog" aria-label="Email update preferences"><button className="newsletter-close" onClick={() => setOpen(false)} aria-label="Close preferences"><X size={14} /></button><strong>Little notes from Supernova</strong><span>Occasional product updates, only if you want them.</span><label className="newsletter-check"><input type="checkbox" checked={subscribed} onChange={(event) => setSubscribed(event.target.checked)} /> Send me TinyArc updates</label><button className="newsletter-save" onClick={savePreference} disabled={saving}>{saving ? 'Saving…' : 'Save preference'} <Check size={13} /></button></div>}
    {notice && <span className="newsletter-notice" role="status">{notice}</span>}
  </div>
}
