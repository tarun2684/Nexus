import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { apiErrorMessage, fetchHistory } from '../api'
import ErrorNote from '../components/ErrorNote'

export default function History() {
  const [range, setRange] = useState(7)
  const history = useQuery({ queryKey: ['history', range], queryFn: () => fetchHistory(range) })
  const days = history.data?.days ?? []
  const best = Math.max(0, ...days.map((day) => day.xp_earned))
  const ordered = [...days].sort((a, b) => a.date.localeCompare(b.date))
  const width = 700 / Math.max(1, ordered.length)

  return (
    <>
      <div className="title-row">
        <div><h1>Adventure log</h1><p>Your momentum, one day at a time.</p></div>
        <div className="filters" role="group" aria-label="Period">
          {[7, 30, 90].map((value) => <button key={value} type="button" className="filter" aria-pressed={range === value} onClick={() => setRange(value)}>{value} days</button>)}
        </div>
      </div>
      {history.error && <ErrorNote message={apiErrorMessage(history.error, 'Could not load history.')} onRetry={() => void history.refetch()} />}
      {history.isLoading && <p className="empty">Opening the log…</p>}
      {history.data && (
        <>
          <section className="tiles">
            <div className="tile gold"><small>XP earned</small><strong>{history.data.total_xp_in_period}</strong></div>
            <div className="tile teal"><small>Active days</small><strong>{days.filter((day) => day.xp_earned > 0).length}</strong></div>
            <div className="tile violet"><small>Best day</small><strong>{best} XP</strong></div>
            <div className="tile ember"><small>Quests done</small><strong>{days.reduce((sum, day) => sum + day.quests_completed, 0)}</strong></div>
          </section>
          {ordered.length === 0 ? <p className="empty">No days logged yet. Your first quest starts the range.</p> : (
            <figure className="range">
              <svg viewBox="0 0 700 220" preserveAspectRatio="none" role="img" aria-label={`Daily XP over ${range} days, best ${best}`}>
                {ordered.map((day, index) => {
                  const left = index * width
                  const top = 214 - (Math.max(0, day.xp_earned) / Math.max(1, best)) * 200
                  const peak = day.xp_earned === best && best > 0
                  return (
                    <g key={day.date}>
                      <title>{`${day.date}: ${day.xp_earned} XP`}</title>
                      <polygon points={`${left},220 ${left + width / 2},${top} ${left + width},220`} fill={peak ? '#f4b942' : '#4fd1c0'} />
                      <polygon points={`${left + width / 2},${top} ${left + width},220 ${left + width / 2},220`} fill={peak ? '#b97a22' : '#2a8d84'} />
                    </g>
                  )
                })}
              </svg>
              <figcaption><span>{ordered[0].date}</span><span>Each peak is one day · gold is your best</span><span>{ordered[ordered.length - 1].date}</span></figcaption>
            </figure>
          )}
          <ul className="ranks log">
            {[...ordered].reverse().map((day) => (
              <li key={day.date}>
                <strong>{day.date}</strong>
                <span>{day.quests_completed} quests · {day.combos_fired} combos · {day.achievements_unlocked} badges</span>
                <span className="xp-reward">{day.xp_earned} XP</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  )
}
