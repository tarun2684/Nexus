import { useQuery } from '@tanstack/react-query'
import { fetchHistory } from '../api'

interface LogProps {
  days?: number
}

interface HistoryEntry {
  date: string
  xp_earned: number
  quests_done: string[]
  combos: string[]
  achievements?: string[]
}

interface HistoryResponse {
  user_id: string
  days: HistoryEntry[]
  total_xp_in_period: number
}

function Log({ days = 14 }: LogProps) {
  const { data, isLoading } = useQuery<HistoryResponse>({
    queryKey: ['history', days],
    queryFn: () => fetchHistory(days) as Promise<HistoryResponse>,
  })

  if (isLoading) {
    return <div className="loading-spinner" aria-label="Loading log" />
  }

  const entries = data?.days ?? []

  return (
    <section className="character-panel" aria-label="Activity log">
      <h3>Log</h3>
      {entries.length === 0 ? (
        <p className="text-muted">No activity yet. Complete your first quest!</p>
      ) : (
        <ol className="log-list">
          {entries.map((entry) => (
            <li key={entry.date} className="log-entry">
              <span className="log-date">{entry.date}</span>
              <span className="log-xp">+{entry.xp_earned} XP</span>
              {entry.quests_done.length > 0 && (
                <span className="log-quests">{entry.quests_done.join(', ')}</span>
              )}
            </li>
          ))}
        </ol>
      )}
      {data && (
        <p className="log-total">
          Total in period: <strong>{data.total_xp_in_period} XP</strong>
        </p>
      )}
    </section>
  )
}

export default Log
