import { useQuery } from '@tanstack/react-query'
import { apiErrorMessage, fetchLeaderboard, type UserState } from '../api'
import { Icon } from '../art/Icons'
import ErrorNote from '../components/ErrorNote'

export default function Leaderboard({ user }: { user?: UserState }) {
  const board = useQuery({ queryKey: ['leaderboard'], queryFn: fetchLeaderboard })
  const entries = board.data?.entries ?? []
  // Second, first, third: the champion stands in the middle.
  const podium = [entries[1], entries[0], entries[2]]
  const hours = Math.ceil((board.data?.seconds_until_reset ?? 0) / 3600)

  return (
    <>
      <div className="title-row">
        <div>
          <h1>Weekly party race</h1>
          <p>{board.data ? `${board.data.week_key} · resets in ${hours} hours` : 'This week'}</p>
        </div>
        <button type="button" className="btn ghost" disabled={board.isFetching} onClick={() => void board.refetch()}>{board.isFetching ? 'Refreshing…' : 'Refresh'}</button>
      </div>
      {board.error && <ErrorNote message={apiErrorMessage(board.error, 'Could not load leaderboard.')} onRetry={() => void board.refetch()} />}
      {board.isSuccess && entries.length === 0 && <p className="empty">No scores yet. Clear a quest to claim the first spot.</p>}
      {entries.length > 0 && (
        <>
          <div className="podium">
            {podium.map((entry, slot) => entry ? (
              <div key={entry.user_id} className={`plinth place-${[2, 1, 3][slot]}`}>
                {slot === 1 && <Icon name="crown" size={56} />}
                <strong>{entry.display_name}</strong>
                <span>{entry.weekly_xp} XP</span>
                <div className="block">#{entry.rank}</div>
              </div>
            ) : <div key={slot} />)}
          </div>
          <ol className="ranks">
            {entries.map((entry) => (
              <li key={entry.user_id} className={entry.user_id === user?.user_id ? 'me' : ''}>
                <b>#{entry.rank}</b>
                <strong>{entry.display_name}</strong>
                <span>Lv {entry.level} · streak {entry.streak}</span>
                <span className="xp-reward">{entry.weekly_xp} XP</span>
              </li>
            ))}
          </ol>
        </>
      )}
    </>
  )
}
