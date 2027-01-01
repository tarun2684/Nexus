import type { UserState } from '../api'
import { Icon } from '../art/Icons'
import { levelProgress, rankTitle } from '../progression'

export default function Hud({ user, online, queued }: { user?: UserState; online: boolean; queued: number }) {
  const progress = user && levelProgress(user.level, user.total_xp)
  return (
    <header className="hud">
      <a className="brand" href="#/" aria-label="Nexus home"><Icon name="gem" size={40} /><span>NEXUS</span></a>
      {user && progress && (
        <>
          <div className="xp">
            <div className="xp-labels">
              <span>Level {user.level} · {rankTitle(user.level)}</span>
              <span>{user.level >= 100 ? 'Max level' : `${progress.toNext.toLocaleString()} XP to level ${user.level + 1}`}</span>
            </div>
            <div className="bar xp-bar" role="progressbar" aria-label="Level progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress.percent)}>
              <span style={{ width: `${progress.percent}%` }} />
            </div>
          </div>
          <div className="chips">
            <span className="chip" title="Coins"><Icon name="coin" size={18} />{user.coins}<span className="sr-only"> coins</span></span>
            <span className="chip" title="Streak"><Icon name="flame" tone="ember" size={18} />{user.streak_count}<span className="sr-only"> day streak</span></span>
            <span className="chip" title="Trophies"><Icon name="crown" size={18} />{user.trophies}<span className="sr-only"> trophies</span></span>
          </div>
        </>
      )}
      <span className={`chip net ${online ? 'on' : 'off'}`} role="status">{online ? 'Online' : 'Offline'}{queued ? ` · ${queued} queued` : ''}</span>
    </header>
  )
}
