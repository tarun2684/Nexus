import { useState } from 'react'
import { Quest } from '../api'

interface QuestBoardProps {
  quests?: Record<string, Quest[]>
  onComplete: (questId: string) => void
  completedToday: string[]
  pendingQuestIds?: string[]
  onPenalty?: (questId: string) => void
  penaltyReason: string
  onPenaltyReasonChange: (reason: string) => void
  penaltyPending?: boolean
  pinnedQuestIds?: string[]
  onTogglePin?: (questId: string) => void
}

export default function QuestBoard({ quests, onComplete, completedToday, pendingQuestIds = [], onPenalty, penaltyReason, onPenaltyReasonChange, penaltyPending = false, pinnedQuestIds = [], onTogglePin }: QuestBoardProps) {
  const [selectedCategory, setSelectedCategory] = useState('all')
  const [showPenalties, setShowPenalties] = useState(false)
  const [search, setSearch] = useState('')
  if (!quests || Object.keys(quests).length === 0) {
    return (
      <div className="card-pixel text-center">
        <p>No quests available yet.</p>
      </div>
    )
  }

  const categories = Object.keys(quests).filter((category) => category !== 'penalty')
  const visible = selectedCategory === 'all' ? categories : categories.filter((category) => category === selectedCategory)
  const matchingQuest = (quest: Quest) => quest.title.toLowerCase().includes(search.trim().toLowerCase())
  const getCategoryIcon = (category: string): string => ({ main: '⚔️', side: '📜', health: '💚', leisure: '🎮', penalty: '💔' }[category] || '📋')

  return (
    <div>
      <div className="quest-toolbar"><label className="quest-search"><span>⌕</span><input aria-label="Search quests" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search your quest log" /></label><span className="quest-toolbar-count">{completedToday.length}/{categories.reduce((sum, category) => sum + quests[category].length, 0)} complete</span></div>
      <div className="quest-filters" aria-label="Filter quests">
        {['all', ...categories].map((category) => <button type="button" key={category} className={`quest-filter ${selectedCategory === category ? 'active' : ''}`} onClick={() => setSelectedCategory(category)}>{category === 'all' ? 'All' : `${getCategoryIcon(category)} ${category}`}</button>)}
      </div>
      {visible.map((category) => {
        const categoryQuests = (quests[category] || []).filter(matchingQuest).slice().sort((a, b) => Number(pinnedQuestIds.includes(b.id)) - Number(pinnedQuestIds.includes(a.id)))
        if (!categoryQuests.length) return null
        return (
        <div key={category} className="mb-2">
          <h3 
            className="flex items-center gap-1 mb-1"
            style={{ fontFamily: 'var(--font-mono)', fontSize: '1rem' }}
          >
            <span>{getCategoryIcon(category)}</span>
            <span>{category.charAt(0).toUpperCase() + category.slice(1)}</span>
          </h3>
          
          <div className="quest-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 300px), 1fr))', gap: '1rem' }}>
            {categoryQuests.map((quest) => {
              const isCompleted = completedToday.includes(quest.id)
              const isPending = pendingQuestIds.includes(quest.id)
              
              return (
                <div id={`quest-${quest.id}`} key={quest.id} className={`quest-card ${isCompleted ? 'completed' : ''} ${pinnedQuestIds.includes(quest.id) ? 'pinned' : ''}`}>
                  <div className="flex justify-between items-center">
                    <div className="quest-title-line"><span className="quest-card-glyph">{getCategoryIcon(category)}</span><h4 style={{ fontWeight: 'bold' }}>{quest.title}</h4></div>
                    <div className="quest-card-actions">{!isCompleted && <button type="button" className={`pin-button ${pinnedQuestIds.includes(quest.id) ? 'selected' : ''}`} aria-label={pinnedQuestIds.includes(quest.id) ? `Unpin ${quest.title}` : `Pin ${quest.title}`} title="Pin for today" onClick={() => onTogglePin?.(quest.id)}>{pinnedQuestIds.includes(quest.id) ? '★' : '☆'}</button>}{isCompleted && <span style={{ color: 'var(--pixel-success)' }}>✅</span>}</div>
                  </div>
      {!visible.some((category) => (quests[category] || []).some(matchingQuest)) && <p className="empty-state">No quests match that search. Try a shorter title.</p>}
                  
                  <div className="quest-reward">
                    <span>+{quest.xp} XP</span>
                    <span>•</span>
                    <span>+{quest.coins} coins</span>
                    {quest.stat_key && (
                      <>
                        <span>•</span>
                        <span>{quest.stat_key}</span>
                      </>
                    )}
                  </div>
                  
                  {!isCompleted && (
                    <button
                      className="btn-pixel success mt-2"
                      onClick={() => onComplete(quest.id)}
                      style={{ width: '100%' }}
                      disabled={isPending}
                    >
                      {isPending ? 'Saving quest…' : 'Complete Quest'}
                    </button>
                  )}
                  
                  {isCompleted && (
                    <div 
                      className="mt-2 text-muted"
                      style={{ fontSize: '0.75rem', textAlign: 'center' }}
                    >
                      Completed today ✓
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )})}
      {(quests.penalty?.length ?? 0) > 0 && <section className="penalty-section">
        <button type="button" className="penalty-toggle" aria-expanded={showPenalties} onClick={() => setShowPenalties((value) => !value)}>{showPenalties ? '▾' : '▸'} 💔 Log a setback</button>
        {showPenalties && <><label className="reason-field">Optional note<input value={penaltyReason} maxLength={300} onChange={(event) => onPenaltyReasonChange(event.target.value)} placeholder="What got in the way?" /></label><div className="quest-grid">{quests.penalty?.map((quest) => <article className="quest-card penalty-card" key={quest.id}><strong>{quest.title}</strong><div className="quest-reward"><span>{quest.xp} XP</span>{quest.coins !== 0 && <span>• {quest.coins} coins</span>}</div><button type="button" className="btn-pixel penalty-button mt-2" disabled={penaltyPending} onClick={() => { if (window.confirm(`Log “${quest.title}” as a setback?`)) onPenalty?.(quest.id) }}>{penaltyPending ? 'Saving…' : 'Log setback'}</button></article>)}</div></>}
      </section>}
    </div>
  )
}
