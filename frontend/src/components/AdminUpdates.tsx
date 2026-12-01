import { useAuth } from '@clerk/react'
import { Send, ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import { requestApi } from '../services/api'

export function AdminUpdates() {
  const { getToken } = useAuth()
  const [subject, setSubject] = useState('')
  const [message, setMessage] = useState('')
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  async function sendUpdate(event: React.FormEvent) {
    event.preventDefault(); setStatus(''); setBusy(true)
    try {
      const token = await getToken()
      if (!token) throw new Error('Please sign in again.')
      const result = await requestApi<{ sent: number }>('/api/admin/updates', token, { method: 'POST', body: JSON.stringify({ subject, message }) })
      setStatus(`Update sent to ${result.sent} opted-in subscriber${result.sent === 1 ? '' : 's'}.`); setSubject(''); setMessage('')
    } catch (error) { setStatus(error instanceof Error ? error.message : 'The update could not be sent.') }
    finally { setBusy(false) }
  }
  return <section className="admin-page"><span className="section-kicker">SUPERnova ADMIN</span><h1>Product updates</h1><p className="admin-description">Send a branded note to people who have chosen to receive TinyArc updates.</p><form className="admin-form glass-panel" onSubmit={sendUpdate}><div className="admin-protect"><ShieldCheck size={17} /> Restricted to Supernova11c.np@gmail.com</div><label>Subject<input required maxLength={120} value={subject} onChange={(event) => setSubject(event.target.value)} placeholder="A new story feature is here" /></label><label>Message<textarea required maxLength={6000} rows={7} value={message} onChange={(event) => setMessage(event.target.value)} placeholder="Share what is new with the TinyArc community..." /></label><div className="admin-foot"><span>{status}</span><button className="generate-button" disabled={busy}>{busy ? 'Sending…' : 'Send update'} <Send size={15} /></button></div><p className="email-domain-note">Sent from Supernova TinyArc &lt;updates@supernova11c.int.yt&gt;</p></form></section>
}
