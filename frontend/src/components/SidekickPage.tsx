import { useState } from 'react'
import type { AILogMatch, AIQuestProposal } from '../api'

interface SidekickPageProps {
  proposal?: AIQuestProposal
  busy: boolean
  error?: string
  review?: { message: string; suggestion: string }
  reviewError?: string
  logBusy: boolean
  matches: AILogMatch[]
  logMessage: string
  onRoll: () => void
  onAccept: (proposalId: string) => void
  onReviewRetry: () => void
  onLog: (text: string) => void
  onConfirm: (questIds: string[]) => void
}

export default function SidekickPage(props: SidekickPageProps) {
  const [activity, setActivity] = useState('')
  const [selected, setSelected] = useState<string[]>([])

  return <div className="sidekick-page">
    <section className="sidekick-hero"><div className="sidekick-avatar">🧝</div><div><p className="pixel-kicker">YOUR PIXEL NPC COMPANION</p><h2>Sidekick’s camp</h2><p>Get a fresh challenge, or turn a quick note into suggestions you review yourself.</p></div><span className="camp-sparkle">✧</span></section>
    <div className="sidekick-grid">
      <section className="content-panel sidekick-card"><div className="section-heading"><div><p className="pixel-kicker">FRESH ADVENTURE</p><h2>Roll a side quest</h2></div><span>🎲</span></div><p className="panel-hint">The server sets rewards. You choose whether it joins your board.</p>{props.proposal ? <article className="generated-quest"><div className="generated-quest-top"><span className="quest-card-glyph">✨</span><span className="difficulty-chip">{props.proposal.difficulty}</span></div><h3>{props.proposal.quest.title}</h3><p>{props.proposal.rationale}</p><div className="quest-reward"><span>+{props.proposal.quest.xp} XP</span><span>•</span><span>+{props.proposal.quest.coins} coins</span></div><div className="generated-actions"><button type="button" className="btn-pixel success" disabled={props.busy} onClick={() => props.onAccept(props.proposal!.proposal_id)}>Add to quest board</button><button type="button" className="btn-pixel" disabled={props.busy} onClick={props.onRoll}>Reroll</button></div></article> : <button type="button" className="btn-pixel success sidekick-primary" disabled={props.busy} onClick={props.onRoll}>{props.busy ? 'Listening to the stars…' : '🎲 Roll a quest'}</button>}{props.error && <p className="sidekick-error" role="status">{props.error}</p>}</section>
      <section className="content-panel sidekick-card"><div className="section-heading"><div><p className="pixel-kicker">WEEKLY CAMPFIRE</p><h2>NPC review</h2></div><span>🔥</span></div>{props.review ? <div className="review-note"><p>“{props.review.message}”</p><strong>One thing to try</strong><span>{props.review.suggestion}</span></div> : <div className="review-note"><p>{props.reviewError || 'Your weekly reflection will appear here when the sidekick is available.'}</p>{props.reviewError && <button type="button" className="tiny-action" onClick={props.onReviewRetry}>Try again</button>}</div>}</section>
      <section className="content-panel sidekick-card sidekick-log-card"><div className="section-heading"><div><p className="pixel-kicker">NATURAL LANGUAGE LOGGER</p><h2>What did you get done?</h2></div><span>📜</span></div><p className="panel-hint">Example: “Studied ML for two hours and went for a run.” Suggestions never award XP automatically.</p><textarea aria-label="Describe completed activities" maxLength={1000} value={activity} onChange={(event) => setActivity(event.target.value)} placeholder="Write a quick recap of your day…" /><button type="button" className="btn-pixel" disabled={props.logBusy || activity.trim().length < 4} onClick={() => { setSelected([]); props.onLog(activity.trim()) }}>{props.logBusy ? 'Sorting the log…' : 'Find matching quests'}</button>{props.logMessage && <p className="panel-hint">{props.logMessage}</p>}{props.matches.length > 0 && <><div className="match-list">{props.matches.map((match) => <label key={match.quest_id}><input type="checkbox" checked={selected.includes(match.quest_id)} onChange={(event) => setSelected((current) => event.target.checked ? [...current, match.quest_id] : current.filter((id) => id !== match.quest_id))} /><span><strong>{match.title}</strong><small>“{match.evidence}” · {Math.round(match.confidence * 100)}% match</small></span></label>)}</div><button type="button" className="btn-pixel success" disabled={selected.length === 0} onClick={() => props.onConfirm(selected)}>Confirm {selected.length} selected quest{selected.length === 1 ? '' : 's'}</button></>}</section>
    </div>
  </div>
}
