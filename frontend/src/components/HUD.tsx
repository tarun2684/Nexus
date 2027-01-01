import { UserState } from '../api'

interface HUDProps {
  userState?: UserState
  online?: boolean
  pendingCount?: number
}

export default function HUD({ userState, online = true, pendingCount = 0 }: HUDProps) {
  if (!userState) return null

  const xpThreshold = (level: number) => {
    let total = 0
    for (let current = 1; current <= Math.min(level, 100); current += 1) total += Math.floor(100 * (1.5 ** (current - 1)))
    return total
  }
  const previousThreshold = userState.level <= 1 ? 0 : xpThreshold(userState.level)
  const nextThreshold = userState.level >= 100 ? previousThreshold : xpThreshold(userState.level + 1)
  const progressPercent = userState.level >= 100 ? 100 : Math.min(100, Math.max(0, (userState.total_xp - previousThreshold) / Math.max(1, nextThreshold - previousThreshold) * 100))
  const xpToNext = Math.max(0, nextThreshold - userState.total_xp)

  return (
    <header className="hud-bar">
      <a className="brand-mark" href="#/" aria-label="Nexus home"><span className="brand-cube">N</span><span>NEXUS<small>PLAYER HUB</small></span></a>

      <div className="flex items-center gap-2" style={{ marginLeft: 'auto' }}>
        <div className={`stat-pill ${online ? 'online-pill' : 'offline-pill'}`} role="status">
          {online ? 'Online' : 'Offline'}{pendingCount ? ` · ${pendingCount} queued` : ''}
        </div>
        <div className="stat-pill">
          <span>⭐</span>
          <span>Lv.{userState.level}</span>
        </div>
        
        <div className="stat-pill">
          <span>💰</span>
          <span>{userState.coins}</span>
        </div>
        
        <div className="stat-pill">
          <span>🔥</span>
          <span>{userState.streak_count}</span>
        </div>
        
        <div className="stat-pill">
          <span>🏆</span>
          <span>{userState.trophies}</span>
        </div>
      </div>

      <div className="hud-progress">
        <div className="progress-bar">
          <div 
            className="progress-fill" 
            style={{ width: `${progressPercent}%` }}
          />
        </div>
        <div style={{ fontSize: '0.625rem', textAlign: 'center', marginTop: '2px' }}>
          {userState.level >= 100 ? 'MAX LEVEL' : `${xpToNext.toLocaleString()} XP TO LEVEL ${userState.level + 1}`}
        </div>
      </div>
    </header>
  )
}
