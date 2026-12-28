import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { fetchQuests, fetchUserState, fetchLeaderboard, fetchFeed, uploadPost, completeQuest } from './api'
import HUD from './components/HUD'
import CharacterPanel from './components/CharacterPanel'
import QuestBoard from './components/QuestBoard'
import Toast from './components/Toast'

function AppContent() {
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null)
  const [caption, setCaption] = useState('')
  const queryClient = useQueryClient()

  const { data: userState, isLoading: loadingUser } = useQuery({
    queryKey: ['userState'],
    queryFn: fetchUserState,
  })

  const { data: quests, isLoading: loadingQuests } = useQuery({
    queryKey: ['quests'],
    queryFn: fetchQuests,
  })
  const { data: leaderboard } = useQuery({ queryKey: ['leaderboard'], queryFn: fetchLeaderboard })
  const { data: feed = [] } = useQuery({ queryKey: ['feed'], queryFn: fetchFeed })

  const completeMutation = useMutation({
    mutationFn: (questId: string) => completeQuest(questId),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['userState'] })
      queryClient.invalidateQueries({ queryKey: ['quests'] })
      setToast({ message: data.message, type: 'success' })
      setTimeout(() => setToast(null), 3000)
    },
    onError: (error: Error) => {
      setToast({ message: error.message, type: 'error' })
      setTimeout(() => setToast(null), 3000)
    },
  })
  const postMutation = useMutation({
    mutationFn: (file: File) => uploadPost(file, caption),
    onSuccess: () => { setCaption(''); queryClient.invalidateQueries({ queryKey: ['feed'] }) },
    onError: (error: Error) => setToast({ message: error.message, type: 'error' }),
  })

  if (loadingUser || loadingQuests) {
    return (
      <div className="flex items-center justify-center" style={{ minHeight: '100vh' }}>
        <div className="loading-spinner"></div>
      </div>
    )
  }

  return (
    <div>
      <HUD userState={userState} />
      
      <main style={{ padding: '2rem', maxWidth: '1200px', margin: '0 auto' }}>
        <CharacterPanel userState={userState} />
        
        <section style={{ marginTop: '2rem' }}>
          <h2 style={{ marginBottom: '1rem' }}>Quest Board</h2>
          <QuestBoard 
            quests={quests} 
            onComplete={(questId) => completeMutation.mutate(questId)}
            completedToday={userState?.quests_done_today || []}
          />
        </section>
        <section style={{ marginTop: '2rem' }} className="card-pixel">
          <h2>Photo feed</h2>
          <p className="text-muted">JPEG, PNG, or WebP · up to 5 MB</p>
          <div className="feed-compose">
            <input aria-label="Photo caption" value={caption} maxLength={1000} onChange={(event) => setCaption(event.target.value)} placeholder="Add a caption…" />
            <label className="btn-pixel primary">Choose photo<input hidden type="file" accept="image/jpeg,image/png,image/webp" disabled={postMutation.isPending} onChange={(event) => { const file = event.target.files?.[0]; if (file) postMutation.mutate(file); event.currentTarget.value = '' }} /></label>
          </div>
          <div className="feed-grid">{feed.map((post) => <article className="card-pixel" key={post.id}><img src={post.thumb_url || post.photo_url} alt={post.caption || 'Shared progress photo'} loading="lazy" /><strong>{post.display_name}</strong><p>{post.caption}</p></article>)}</div>
        </section>
        <section style={{ marginTop: '2rem' }} className="card-pixel">
          <h2>Weekly leaderboard · {leaderboard?.week_key}</h2>
          <p className="text-muted">Week resets in {Math.ceil((leaderboard?.seconds_until_reset ?? 0) / 3600)} hours</p>
          <ol className="leaderboard-list">
            {leaderboard?.entries.map((entry) => (
              <li key={entry.user_id}>
                <strong>#{entry.rank} {entry.display_name}</strong>
                <span>{entry.weekly_xp} XP · Lv {entry.level} · 🔥 {entry.streak}</span>
              </li>
            ))}
          </ol>
        </section>
      </main>

      {toast && <Toast message={toast.message} type={toast.type} />}
    </div>
  )
}

export default AppContent
