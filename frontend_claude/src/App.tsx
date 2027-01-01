import { useCallback, useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { apiErrorMessage, fetchQuests, fetchUserState } from './api'
import { Icon, type IconName } from './art/Icons'
import ErrorNote from './components/ErrorNote'
import Hud from './components/Hud'
import Toast, { type Notice } from './components/Toast'
import Feed from './screens/Feed'
import History from './screens/History'
import Leaderboard from './screens/Leaderboard'
import Quests from './screens/Quests'
import { useCompletions } from './useCompletions'

type Screen = 'quests' | 'feed' | 'leaderboard' | 'history'

const SCREENS: { key: Screen; label: string; icon: IconName }[] = [
  { key: 'quests', label: 'Quests', icon: 'sword' },
  { key: 'feed', label: 'Party feed', icon: 'camp' },
  { key: 'leaderboard', label: 'Ranks', icon: 'crown' },
  { key: 'history', label: 'Log', icon: 'scroll' },
]

function screenFromHash(): Screen {
  const value = window.location.hash.replace(/^#\/?/, '')
  return SCREENS.find((screen) => screen.key === value)?.key ?? 'quests'
}

export default function App() {
  const [screen, setScreen] = useState<Screen>(screenFromHash)
  const [notice, setNotice] = useState<Notice | null>(null)
  const notify = useCallback((message: string, type: Notice['type'] = 'success') => setNotice({ message, type }), [])
  const user = useQuery({ queryKey: ['userState'], queryFn: fetchUserState })
  const quests = useQuery({ queryKey: ['quests'], queryFn: fetchQuests })
  const completions = useCompletions(notify)

  useEffect(() => {
    const sync = () => { setScreen(screenFromHash()); window.scrollTo(0, 0) }
    window.addEventListener('hashchange', sync)
    return () => window.removeEventListener('hashchange', sync)
  }, [])

  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(null), 4000)
    return () => window.clearTimeout(timer)
  }, [notice])

  if (user.isLoading || quests.isLoading) {
    return <div className="startup"><div className="gem-spinner" /><p>Loading your world…</p></div>
  }

  return (
    <div className="app">
      <Hud user={user.data} online={completions.online} queued={completions.queuedIds.length} />
      <div className="layout">
        <nav className="rail" aria-label="Nexus sections">
          {SCREENS.map((item) => (
            <a key={item.key} href={item.key === 'quests' ? '#/' : `#/${item.key}`} className="rail-link" aria-current={screen === item.key ? 'page' : undefined}>
              <Icon name={item.icon} />
              <span>{item.label}</span>
            </a>
          ))}
        </nav>
        <main className="content">
          {user.error && <ErrorNote message={apiErrorMessage(user.error, 'Could not load player state.')} onRetry={() => void user.refetch()} />}
          {screen === 'quests' && (
            <Quests
              user={user.data}
              quests={quests.data}
              error={quests.error}
              onRetry={() => void quests.refetch()}
              completions={completions}
              notify={notify}
            />
          )}
          {screen === 'feed' && <Feed user={user.data} quests={quests.data} notify={notify} />}
          {screen === 'leaderboard' && <Leaderboard user={user.data} />}
          {screen === 'history' && <History />}
        </main>
      </div>
      {notice && <Toast {...notice} />}
    </div>
  )
}
