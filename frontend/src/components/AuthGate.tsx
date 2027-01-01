import { useState, type FormEvent } from 'react'
import { apiErrorMessage, bootstrapAdmin, loginAccount, registerAccount } from '../api'

type Mode = 'login' | 'signup' | 'setup'

export default function AuthGate() {
  const [mode, setMode] = useState<Mode>('login')
  const [email, setEmail] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [password, setPassword] = useState('')
  const [inviteCode, setInviteCode] = useState(new URLSearchParams(window.location.hash.split('?')[1] || '').get('invite') || '')
  const [bootstrapKey, setBootstrapKey] = useState('')
  const [avatar, setAvatar] = useState('steve')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError('')
    setBusy(true)
    try {
      if (mode === 'login') await loginAccount(email, password)
      else if (mode === 'setup') await bootstrapAdmin({ email, display_name: displayName, password, avatar, bootstrap_key: bootstrapKey })
      else await registerAccount({ email, display_name: displayName, password, avatar, invite_code: inviteCode })
      window.location.hash = '#/'
      window.location.reload()
    } catch (reason) {
      setError(apiErrorMessage(reason, 'Could not sign in. Please try again.'))
    } finally {
      setBusy(false)
    }
  }

  return <main className="auth-screen"><div className="auth-orbit" aria-hidden="true">✦</div><section className="auth-card"><a className="brand-mark" href="#/"><span className="brand-cube">N</span><span>NEXUS<small>PLAYER HUB</small></span></a><p className="pixel-kicker">YOUR NEXT RUN STARTS HERE</p><h1>{mode === 'login' ? 'Welcome back, player.' : mode === 'setup' ? 'Open the world.' : 'Join the party.'}</h1><p className="auth-copy">{mode === 'login' ? 'Sign in to pick up where your adventure left off.' : mode === 'setup' ? 'Create the first admin account with the private setup key.' : 'Use your invite code to create a player account.'}</p><div className="auth-mode-tabs"><button type="button" className={mode === 'login' ? 'active' : ''} onClick={() => setMode('login')}>Sign in</button><button type="button" className={mode === 'signup' ? 'active' : ''} onClick={() => setMode('signup')}>Join with invite</button></div><form className="auth-form" onSubmit={(event) => void submit(event)}>{mode !== 'login' && <label>Display name<input autoComplete="nickname" required minLength={2} maxLength={40} value={displayName} onChange={(event) => setDisplayName(event.target.value)} /></label>}<label>Email<input type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} /></label><label>Password<input type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} required minLength={mode === 'login' ? 1 : 10} value={password} onChange={(event) => setPassword(event.target.value)} />{mode !== 'login' && <small>At least 10 characters</small>}</label>{mode === 'signup' && <label>Invite code<input autoComplete="off" required value={inviteCode} onChange={(event) => setInviteCode(event.target.value)} /></label>}{mode === 'setup' && <label>Private setup key<input type="password" autoComplete="off" required value={bootstrapKey} onChange={(event) => setBootstrapKey(event.target.value)} /></label>}{mode !== 'login' && <fieldset className="avatar-pick"><legend>Choose your starter</legend>{['steve', 'creeper'].map((value) => <button key={value} type="button" className={avatar === value ? 'active' : ''} onClick={() => setAvatar(value)}>{value === 'steve' ? '🧙 Steve' : '🟩 Creeper'}</button>)}</fieldset>}{error && <div className="auth-error" role="alert">{error}</div>}<button className="btn-pixel auth-submit" disabled={busy}>{busy ? 'Opening portal…' : mode === 'login' ? 'Enter Nexus' : mode === 'setup' ? 'Create admin' : 'Create player account'}</button></form><button type="button" className="auth-setup-link" onClick={() => setMode(mode === 'setup' ? 'login' : 'setup')}>{mode === 'setup' ? 'Back to sign in' : 'First time setup?'}</button><p className="auth-footnote">Private party access · Your progress stays yours</p></section></main>
}
