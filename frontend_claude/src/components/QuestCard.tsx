import type { Quest } from '../api'
import { Icon, type IconName, type Tone } from '../art/Icons'

const CATEGORY_ICON: Record<string, IconName> = { main: 'sword', side: 'scroll', health: 'heart', leisure: 'star' }

const categoryIcon = (category: string): IconName => CATEGORY_ICON[category] ?? 'gem'

function rarity(xp: number): { label: string; tone: Tone } {
  if (xp >= 150) return { label: 'Epic', tone: 'violet' }
  if (xp >= 80) return { label: 'Rare', tone: 'teal' }
  return { label: 'Common', tone: 'moss' }
}

interface Props {
  quest: Quest
  category: string
  done: boolean
  saving: boolean
  queued: boolean
  pinned: boolean
  onComplete: () => void
  onTogglePin: () => void
}

export default function QuestCard({ quest, category, done, saving, queued, pinned, onComplete, onTogglePin }: Props) {
  const { label, tone } = rarity(quest.xp)
  return (
    <article id={`quest-${quest.id}`} className={`facet quest ${tone} ${done ? 'done' : ''}`}>
      <div className="facet-body">
        <div className="quest-head">
          <Icon name={categoryIcon(category)} tone={tone} size={44} />
          <div>
            <span className="rarity">{label} · {category}</span>
            <h4>{quest.title}</h4>
          </div>
          {!done && (
            <button type="button" className="pin" aria-pressed={pinned} aria-label={`Pin ${quest.title} for today`} onClick={onTogglePin}>
              {pinned ? '★' : '☆'}
            </button>
          )}
        </div>
        <div className="rewards">
          <span className="xp-reward">+{quest.xp} XP</span>
          <span className="coin-reward">+{quest.coins} coins</span>
          {quest.stat_key && <span className="stat-key">{quest.stat_key.replace(/_/g, ' ')}</span>}
        </div>
        <button type="button" className={`btn ${done ? 'cleared' : 'gold'}`} disabled={done || saving || queued} onClick={onComplete}>
          {done ? '✓ Completed today' : queued ? 'Waiting to sync' : saving ? 'Saving quest…' : 'Complete quest'}
        </button>
      </div>
    </article>
  )
}
