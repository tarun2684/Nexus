import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { apiErrorMessage, applyPenalty, type Quest, type UserState } from '../api'
import { Icon, type Tone } from '../art/Icons'
import Scenery from '../art/Scenery'
import ErrorNote from '../components/ErrorNote'
import QuestCard from '../components/QuestCard'
import type { Notice } from '../components/Toast'
import type { Completions } from '../useCompletions'

const COMBOS: { id: string; title: string; tone: Tone; ids: string[]; reward: string }[] = [
  { id: 'morning_warrior', title: 'Morning Warrior', tone: 'gold', ids: ['workout', 'ml_study'], reward: '+50 XP · +10 coins' },
  { id: 'deep_work_ultra', title: 'Deep Work Ultra', tone: 'violet', ids: ['ml_study', 'dsa_practice', 'open_source_pr'], reward: '+100 XP · +20 coins' },
  { id: 'health_nut', title: 'Health Nut', tone: 'moss', ids: ['workout', 'run', 'meal_prep'], reward: '+60 XP · +10 coins' },
  // One quest from each category.
  { id: 'perfect_day', title: 'Perfect Day', tone: 'teal', ids: [], reward: '+150 XP · +25 coins' },
]

const PIN_KEY = 'nexus-pinned-quests'

function readPins(): string[] {
  try { return JSON.parse(localStorage.getItem(PIN_KEY) || '[]') as string[] } catch { return [] }
}

interface Props {
  user?: UserState
  quests?: Record<string, Quest[]>
  error: Error | null
  onRetry: () => void
  completions: Completions
  notify: (message: string, type?: Notice['type']) => void
}

export default function Quests({ user, quests, error, onRetry, completions, notify }: Props) {
  const queryClient = useQueryClient()
  const [category, setCategory] = useState('all')
  const [search, setSearch] = useState('')
  const [reason, setReason] = useState('')
  const [pins, setPins] = useState<string[]>(readPins)

  const penalty = useMutation({
    mutationFn: (questId: string) => applyPenalty(questId, reason),
    onSuccess: (data) => {
      setReason('')
      notify(`Setback logged · ${data.xp_lost} XP lost`)
      void queryClient.invalidateQueries({ queryKey: ['userState'] })
      void queryClient.invalidateQueries({ queryKey: ['leaderboard'] })
    },
    onError: (failure) => notify(apiErrorMessage(failure), 'error'),
  })

  const order = ['main', 'side', 'health', 'leisure']
  const categories = Object.keys(quests ?? {}).filter((key) => key !== 'penalty').sort((a, b) => order.indexOf(a) - order.indexOf(b))
  const all = categories.flatMap((key) => quests?.[key] ?? [])
  const done = user?.quests_done_today ?? []
  const cleared = all.filter((quest) => done.includes(quest.id)).length
  const term = search.trim().toLowerCase()
  const matches = (quest: Quest) => quest.title.toLowerCase().includes(term)
  const visible = categories.filter((key) => (category === 'all' || key === category) && quests?.[key].some(matches))
  const pinned = pins.filter((id) => all.some((quest) => quest.id === id))

  const togglePin = (id: string) => setPins((current) => {
    const next = current.includes(id) ? current.filter((pin) => pin !== id) : [...current, id].slice(-3)
    try { localStorage.setItem(PIN_KEY, JSON.stringify(next)) } catch { /* pins are a convenience */ }
    return next
  })

  return (
    <>
      <section className="facet-clip hero">
        <Scenery />
        <div className="hero-copy">
          <h1>Welcome back{user ? `, ${user.display_name}` : ''}</h1>
          <p>{cleared === 0 ? 'The valley is quiet. Pick your first quest of the day.' : `${cleared} of ${all.length} quests cleared today. Keep the fire burning.`}</p>
        </div>
      </section>

      <section className="tiles" aria-label="Today">
        <div className="tile gold"><small>Today’s XP</small><strong>{user?.today_xp ?? 0}</strong></div>
        <div className="tile teal"><small>Quests cleared</small><strong>{cleared} / {all.length}</strong></div>
        <div className="tile ember"><small>Streak</small><strong>{user?.streak_count ?? 0} {user?.streak_count === 1 ? 'day' : 'days'}</strong><span>best {user?.streak_longest ?? 0}</span></div>
      </section>

      <section>
        <h2>Daily combos</h2>
        <div className="combos">
          {COMBOS.map((combo) => {
            const total = combo.id === 'perfect_day' ? 4 : combo.ids.length
            const count = combo.id === 'perfect_day'
              ? ['main', 'side', 'health', 'leisure'].filter((key) => quests?.[key]?.some((quest) => done.includes(quest.id))).length
              : combo.ids.filter((id) => done.includes(id)).length
            const fired = user?.combos_fired_today.includes(combo.id) ?? false
            return (
              <article key={combo.id} className={`combo ${combo.tone} ${fired ? 'fired' : ''}`}>
                <div className="combo-title"><Icon name="gem" tone={combo.tone} size={26} /><strong>{combo.title}</strong></div>
                <div className="bar"><span style={{ width: `${fired ? 100 : (count / total) * 100}%` }} /></div>
                <small>{fired ? 'Completed today' : `${count}/${total}`} · {combo.reward}</small>
              </article>
            )
          })}
        </div>
      </section>

      {pinned.length > 0 && (
        <section className="focus">
          <strong>Today’s focus</strong>
          {pinned.map((id) => (
            <button key={id} type="button" className="btn ghost" onClick={() => {
              setCategory('all')
              setSearch('')
              requestAnimationFrame(() => document.getElementById(`quest-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }))
            }}>
              {all.find((quest) => quest.id === id)?.title}
            </button>
          ))}
        </section>
      )}

      <section>
        <h2>Quest board</h2>
        {error && <ErrorNote message={apiErrorMessage(error, 'Could not load quests.')} onRetry={onRetry} />}
        <div className="toolbar">
          <input type="search" aria-label="Search quests" placeholder="Search your quests" value={search} onChange={(event) => setSearch(event.target.value)} />
          <div className="filters" role="group" aria-label="Filter quests">
            {['all', ...categories].map((key) => (
              <button key={key} type="button" className="filter" aria-pressed={category === key} onClick={() => setCategory(key)}>{key}</button>
            ))}
          </div>
        </div>
        {!error && visible.length === 0 && <p className="empty">{term ? 'No quests match that search.' : 'No quests available yet.'}</p>}
        {visible.map((key) => (
          <div key={key} className="quest-group">
            <h3>{key} quests</h3>
            <div className="quest-grid">
              {quests![key].filter(matches)
                .sort((a, b) => Number(pins.includes(b.id)) - Number(pins.includes(a.id)))
                .map((quest) => (
                  <QuestCard
                    key={quest.id}
                    quest={quest}
                    category={key}
                    done={done.includes(quest.id)}
                    saving={completions.savingIds.includes(quest.id)}
                    queued={completions.queuedIds.includes(quest.id)}
                    pinned={pins.includes(quest.id)}
                    onComplete={() => void completions.complete(quest.id)}
                    onTogglePin={() => togglePin(quest.id)}
                  />
                ))}
            </div>
          </div>
        ))}
      </section>

      {(quests?.penalty?.length ?? 0) > 0 && (
        <details className="setbacks">
          <summary><Icon name="crack" tone="ember" />Log a setback</summary>
          <label>Optional note
            <input value={reason} maxLength={300} placeholder="What got in the way?" onChange={(event) => setReason(event.target.value)} />
          </label>
          <div className="quest-grid">
            {quests!.penalty.map((quest) => (
              <article key={quest.id} className="setback">
                <strong>{quest.title}</strong>
                <span>{quest.xp} XP{quest.coins !== 0 && ` · ${quest.coins} coins`}</span>
                <button type="button" className="btn danger" disabled={penalty.isPending} onClick={() => { if (window.confirm(`Log “${quest.title}” as a setback?`)) penalty.mutate(quest.id) }}>
                  Log setback
                </button>
              </article>
            ))}
          </div>
        </details>
      )}
    </>
  )
}
