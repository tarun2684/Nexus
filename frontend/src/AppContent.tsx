import { useEffect, useMemo, useState } from 'react'
import { useQuery, useMutation, useQueryClient, useInfiniteQuery } from '@tanstack/react-query'
import { apiErrorMessage, isUnauthorized, fetchQuests, fetchUserState, fetchLeaderboard, fetchFeed, uploadPost, completeQuest, applyPenalty, deletePost, fetchHistory, updateProfile, createInvite, rollSidekickQuest, acceptSidekickQuest, proposeActivityLog, fetchWeeklyReview, type AIQuestProposal, type AILogMatch, type HistoryResponse } from './api'
import HUD from './components/HUD'
import CharacterPanel from './components/CharacterPanel'
import QuestBoard from './components/QuestBoard'
import Toast from './components/Toast'
import AuthGate from './components/AuthGate'
import SidekickPage from './components/SidekickPage'
import { flushCompletions, queueCompletion, queuedCompletions } from './offlineQueue'

type Screen = 'quests' | 'leaderboard' | 'feed' | 'history' | 'profile' | 'sidekick'

function screenFromHash(): Screen {
  const value = window.location.hash.replace(/^#\/?/, '')
  return value === 'leaderboard' || value === 'feed' || value === 'history' || value === 'profile' || value === 'sidekick' ? value : 'quests'
}

function AppContent() {
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null)
  const [online, setOnline] = useState(navigator.onLine)
  const [pendingCount, setPendingCount] = useState(0)
  const [activeQuestIds, setActiveQuestIds] = useState<string[]>([])
  const [optimisticQuestIds, setOptimisticQuestIds] = useState<string[]>([])
  const [queuedQuestIds, setQueuedQuestIds] = useState<string[]>([])
  const [screen, setScreen] = useState<Screen>('quests')
  const [requestIds, setRequestIds] = useState<Record<string, string>>({})
  const [caption, setCaption] = useState('')
  const [taggedQuestId, setTaggedQuestId] = useState('')
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null)
  const [historyDays, setHistoryDays] = useState(30)
  const [penaltyReason, setPenaltyReason] = useState('')
  const [pinnedQuestIds, setPinnedQuestIds] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem('nexus-pinned-quests') || '[]') as string[] } catch { return [] }
  })
  const [newInviteCode, setNewInviteCode] = useState('')
  const [profileName, setProfileName] = useState('')
  const [profileAvatar, setProfileAvatar] = useState('steve')
  const [aiProposal, setAiProposal] = useState<AIQuestProposal | undefined>()
  const [aiMatches, setAiMatches] = useState<AILogMatch[]>([])
  const [aiLogMessage, setAiLogMessage] = useState('')
  const queryClient = useQueryClient()

  const { data: userState, isLoading: loadingUser, error: userError, refetch: retryUser } = useQuery({
    queryKey: ['userState'],
    queryFn: fetchUserState,
  })

  const { data: quests, isLoading: loadingQuests, error: questsError, refetch: retryQuests } = useQuery({
    queryKey: ['quests'],
    queryFn: fetchQuests,
  })
  const { data: leaderboard, error: leaderboardError, refetch: retryLeaderboard } = useQuery({ queryKey: ['leaderboard'], queryFn: fetchLeaderboard })
  const { data: feedData, error: feedError, refetch: retryFeed, fetchNextPage, hasNextPage, isFetchingNextPage } = useInfiniteQuery({
    queryKey: ['feed'], queryFn: ({ pageParam }) => fetchFeed(pageParam), initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.next_cursor ?? undefined,
  })
  const feed = feedData?.pages.flatMap((page) => page.items) ?? []
  const { data: history, error: historyError, refetch: retryHistory } = useQuery({ queryKey: ['history', historyDays], queryFn: () => fetchHistory(historyDays) as Promise<HistoryResponse>, enabled: screen === 'history' })
  const { data: weeklyReview, error: weeklyReviewError, refetch: retryWeeklyReview } = useQuery({ queryKey: ['weekly-review'], queryFn: fetchWeeklyReview, enabled: screen === 'sidekick', retry: false })
  const allQuests = useMemo(() => Object.values(quests ?? {}).flat(), [quests])

  const completeMutation = useMutation({
    mutationFn: ({ questId, requestId }: { questId: string; requestId: string }) => completeQuest(questId, requestId),
    onSuccess: (data, variables) => {
      setOptimisticQuestIds((current) => current.filter((id) => id !== variables.questId))
      setRequestIds((current) => { const next = { ...current }; delete next[variables.questId]; return next })
      queryClient.setQueryData<import('./api').UserState>(['userState'], (current) => {
        if (!current) return current
        const achievementXp = data.achievements_unlocked.length * 100
        const achievementCoins = data.achievements_unlocked.length * 50
        return {
          ...current,
          total_xp: current.total_xp + data.xp_earned + achievementXp,
          today_xp: current.today_xp + data.xp_earned,
          coins: current.coins + data.coins_earned + achievementCoins,
          level: Math.max(current.level, data.new_level),
          streak_count: Math.max(current.streak_count, data.streak_count),
          quests_done_today: current.quests_done_today.includes(variables.questId)
            ? current.quests_done_today
            : [...current.quests_done_today, variables.questId],
        }
      })
      queryClient.invalidateQueries({ queryKey: ['userState'] })
      queryClient.invalidateQueries({ queryKey: ['leaderboard'] })
      setToast({ message: data.message, type: 'success' })
      setTimeout(() => setToast(null), 3000)
    },
    onError: (error: Error) => {
      setToast({ message: apiErrorMessage(error), type: 'error' })
      queryClient.invalidateQueries({ queryKey: ['userState'] })
      setTimeout(() => setToast(null), 3000)
    },
    onSettled: (_data, _error, variables) => {
      setActiveQuestIds((current) => current.filter((id) => id !== variables.questId))
      setOptimisticQuestIds((current) => current.filter((id) => id !== variables.questId))
    },
  })
  const postMutation = useMutation({
    mutationFn: ({ file, note, questId }: { file: File; note: string; questId: string }) => uploadPost(file, note, questId),
    onSuccess: () => { setCaption(''); setTaggedQuestId(''); setPreviewUrl(null); queryClient.invalidateQueries({ queryKey: ['feed'] }) },
    onError: (error: Error) => setToast({ message: apiErrorMessage(error), type: 'error' }),
  })
  const penaltyMutation = useMutation({ mutationFn: (questId: string) => applyPenalty(questId, penaltyReason), onSuccess: (data) => { setPenaltyReason(''); setToast({ message: `Setback logged · ${data.xp_lost} XP lost`, type: 'success' }); queryClient.invalidateQueries({ queryKey: ['userState'] }); queryClient.invalidateQueries({ queryKey: ['leaderboard'] }) }, onError: (error: Error) => setToast({ message: apiErrorMessage(error), type: 'error' }) })
  const deleteMutation = useMutation({ mutationFn: deletePost, onSuccess: () => queryClient.invalidateQueries({ queryKey: ['feed'] }), onError: (error: Error) => setToast({ message: apiErrorMessage(error), type: 'error' }) })
  const profileMutation = useMutation({ mutationFn: updateProfile, onSuccess: () => { setToast({ message: 'Profile updated.', type: 'success' }); queryClient.invalidateQueries({ queryKey: ['userState'] }) }, onError: (error: Error) => setToast({ message: apiErrorMessage(error), type: 'error' }) })
  const inviteMutation = useMutation({ mutationFn: createInvite, onSuccess: (invite) => setNewInviteCode(invite.code), onError: (error: Error) => setToast({ message: apiErrorMessage(error), type: 'error' }) })
  const rollAIQuestMutation = useMutation({ mutationFn: rollSidekickQuest, onSuccess: setAiProposal })
  const acceptAIQuestMutation = useMutation({ mutationFn: acceptSidekickQuest, onSuccess: () => { setAiProposal(undefined); queryClient.invalidateQueries({ queryKey: ['quests'] }); setToast({ message: 'Side quest added to your board.', type: 'success' }) }, onError: (error: Error) => setToast({ message: apiErrorMessage(error), type: 'error' }) })
  const aiLogMutation = useMutation({ mutationFn: proposeActivityLog, onSuccess: (result) => { setAiMatches(result.matches); setAiLogMessage(result.message) } })

  useEffect(() => {
    const syncHash = () => setScreen(screenFromHash())
    syncHash()
    window.addEventListener('hashchange', syncHash)
    return () => window.removeEventListener('hashchange', syncHash)
  }, [])
  useEffect(() => {
    if (userState) {
      setProfileName(userState.display_name)
      setProfileAvatar(userState.avatar)
    }
  }, [userState])
  const navigate = (target: Screen) => { window.location.hash = target === 'quests' ? '/' : `/${target}`; setScreen(target) }
  const togglePinnedQuest = (questId: string) => setPinnedQuestIds((current) => {
    const next = current.includes(questId) ? current.filter((id) => id !== questId) : current.length < 3 ? [...current, questId] : [...current.slice(1), questId]
    localStorage.setItem('nexus-pinned-quests', JSON.stringify(next))
    return next
  })

  useEffect(() => {
    let active = true
    const refreshQueue = async () => {
      const items = await queuedCompletions()
      if (active) {
        setPendingCount(items.length)
        setQueuedQuestIds(items.map((item) => item.questId))
      }
    }
    const syncOnline = async () => {
      setOnline(navigator.onLine)
      if (navigator.onLine) {
        const remaining = await flushCompletions()
        if (active) {
          setPendingCount(remaining)
          await refreshQueue()
          queryClient.invalidateQueries({ queryKey: ['userState'] })
        }
      } else await refreshQueue()
    }
    void refreshQueue()
    window.addEventListener('online', syncOnline)
    window.addEventListener('offline', syncOnline)
    window.addEventListener('nexus-queue-changed', refreshQueue)
    return () => { active = false; window.removeEventListener('online', syncOnline); window.removeEventListener('offline', syncOnline); window.removeEventListener('nexus-queue-changed', refreshQueue) }
  }, [queryClient])

  const handleComplete = async (questId: string) => {
    if (!navigator.onLine) {
      try {
        await queueCompletion(questId)
        const items = await queuedCompletions()
        setPendingCount(items.length)
        setQueuedQuestIds(items.map((item) => item.questId))
        setToast({ message: 'Quest saved. It will sync when you are online.', type: 'success' })
      } catch { setToast({ message: 'Could not save this quest on this device.', type: 'error' }) }
      return
    }
    if (activeQuestIds.includes(questId)) return
    setActiveQuestIds((current) => [...current, questId])
    setOptimisticQuestIds((current) => [...current, questId])
    const requestId = requestIds[questId] ?? crypto.randomUUID()
    setRequestIds((current) => ({ ...current, [questId]: requestId }))
    completeMutation.mutate({ questId, requestId })
  }

  if (loadingUser || loadingQuests) {
    return <div className="startup-screen"><div className="loading-spinner" /><p>Loading your world…</p></div>
  }

  const sections: { key: Screen; label: string }[] = [
    { key: 'quests', label: 'Quests' },
    { key: 'feed', label: 'Party feed' },
    { key: 'leaderboard', label: 'Leaderboard' },
    { key: 'history', label: 'Stats & history' },
    { key: 'profile', label: 'Profile' },
    { key: 'sidekick', label: 'Sidekick' },
  ]
  const screenMeta: Record<Screen, { eyebrow: string; title: string; description: string; icon: string }> = {
    quests: { eyebrow: 'YOUR DAILY RUN', title: 'Adventure board', description: 'Small wins stack up. Pick a quest and keep moving.', icon: '⚔️' },
    leaderboard: { eyebrow: 'WEEKLY PARTY RACE', title: 'Leaderboard', description: 'A little friendly competition for the week ahead.', icon: '🏆' },
    feed: { eyebrow: 'PARTY ACTIVITY', title: 'Moments & proof', description: 'Share the work behind the progress.', icon: '📸' },
    history: { eyebrow: 'PLAYER ANALYTICS', title: 'Your journey', description: 'Review your momentum, one day at a time.', icon: '📊' },
    profile: { eyebrow: 'PLAYER IDENTITY', title: 'Your profile', description: 'Your character, account, and party access.', icon: '🧙' },
    sidekick: { eyebrow: 'COMPANION SERVICES', title: 'Sidekick’s camp', description: 'Optional ideas and coaching, with you in control.', icon: '🧝' },
  }

  if (userError && isUnauthorized(userError)) return <AuthGate />

  return (
    <div className="nexus-app">
      <HUD userState={userState} online={online} pendingCount={pendingCount} />
      <div className="workspace-layout">
        <aside className="workspace-rail"><div className="rail-caption">YOUR WORLD</div><nav className="screen-tabs" aria-label="Nexus sections">{sections.map(({ key, label }) => <button key={key} type="button" className={`screen-tab ${screen === key ? 'active' : ''}`} aria-current={screen === key ? 'page' : undefined} onClick={() => navigate(key)}><span className="nav-icon">{screenMeta[key].icon}</span><span>{label}</span>{key === 'quests' && pendingCount > 0 && <small>{pendingCount}</small>}</button>)}</nav><div className="rail-quest-tip"><span>🌱</span><strong>Keep your streak alive</strong><p>One good choice is enough to get started.</p></div></aside>
      <main className="app-main">
        <div className="page-heading"><div><p className="pixel-kicker">{screenMeta[screen].eyebrow}</p><h1><span>{screenMeta[screen].icon}</span> {screenMeta[screen].title}</h1><p>{screenMeta[screen].description}</p></div><div className="today-pill"><span className="today-dot" />{new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' }).format(new Date())}</div></div>

        {userError && <div className="api-error" role="alert"><span>{apiErrorMessage(userError, 'Could not load player state.')}</span><button className="btn-pixel" onClick={() => void retryUser()}>Retry player</button></div>}
        {screen === 'quests' && <>
          <CharacterPanel userState={userState} />
          <section className="combo-strip"><div className="combo-strip-heading"><div><p className="pixel-kicker">BONUS CHALLENGES</p><h2>Daily combos</h2></div><span>Complete the set to earn extra rewards</span></div><div className="combo-grid">{[
            { id: 'morning_warrior', title: 'Morning Warrior', icon: '🌅', ids: ['workout', 'ml_study'], reward: '+50 XP · +10 coins' },
            { id: 'deep_work_ultra', title: 'Deep Work Ultra', icon: '💎', ids: ['ml_study', 'dsa_practice', 'open_source_pr'], reward: '+100 XP · +20 coins' },
            { id: 'health_nut', title: 'Health Nut', icon: '🍀', ids: ['workout', 'run', 'meal_prep'], reward: '+60 XP · +10 coins' },
            { id: 'perfect_day', title: 'Perfect Day', icon: '🌈', ids: [], reward: '+150 XP · +25 coins' },
          ].map((combo) => { const done = combo.id === 'perfect_day' ? ['main', 'side', 'health', 'leisure'].filter((category) => (quests?.[category] || []).some((quest) => userState?.quests_done_today.includes(quest.id))).length : combo.ids.filter((id) => userState?.quests_done_today.includes(id)).length; const total = combo.id === 'perfect_day' ? 4 : combo.ids.length; const fired = userState?.combos_fired_today.includes(combo.id) ?? false; return <article className={`combo-card ${fired ? 'combo-fired' : ''}`} key={combo.id}><div className="combo-icon">{combo.icon}</div><div className="combo-info"><strong>{combo.title}</strong><small>{fired ? 'Completed today' : `${done}/${total} quests complete`}</small><div className="combo-progress"><span style={{ width: `${fired ? 100 : done / total * 100}%` }} /></div><em>{combo.reward}</em></div><span className="combo-check">{fired ? '✓' : '✧'}</span></article> })}</div></section>
          {pinnedQuestIds.length > 0 && <section className="pinned-strip"><div><span>📌</span><strong>Today’s focus</strong><small>Up to three quests, saved on this device</small></div><div>{pinnedQuestIds.map((id) => <button key={id} type="button" onClick={() => document.getElementById(`quest-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })}>{allQuests.find((quest) => quest.id === id)?.title ?? id} <span>↗</span></button>)}</div></section>}
          <section className="daily-overview"><div><span className="overview-icon">☀️</span><small>Today’s XP</small><strong>{userState?.today_xp ?? 0}</strong><span>earned today</span></div><div><span className="overview-icon">⚔️</span><small>Quests cleared</small><strong>{userState?.quests_done_today.length ?? 0}<i>/{allQuests.length}</i></strong><span>keep the momentum</span></div><div><span className="overview-icon">🔥</span><small>Current streak</small><strong>{userState?.streak_count ?? 0}<i> days</i></strong><span>best: {userState?.streak_longest ?? 0} days</span></div></section>
          <section className="content-panel">
            <div className="section-heading"><div><p className="pixel-kicker">TODAY'S OBJECTIVES</p><h2>Quest board</h2></div><span className="section-count">{userState?.quests_done_today.length ?? 0} cleared</span></div>
            {questsError && <div className="api-error" role="alert"><span>{apiErrorMessage(questsError, 'Could not load quests.')}</span><button className="btn-pixel" onClick={() => void retryQuests()}>Retry</button></div>}
            {loadingQuests ? <p className="empty-state">Loading quests…</p> : <QuestBoard quests={quests} onComplete={(questId) => void handleComplete(questId)} onPenalty={(questId) => penaltyMutation.mutate(questId)} penaltyReason={penaltyReason} onPenaltyReasonChange={setPenaltyReason} penaltyPending={penaltyMutation.isPending} completedToday={[...new Set([...(userState?.quests_done_today || []), ...optimisticQuestIds])]} pendingQuestIds={[...new Set([...activeQuestIds, ...queuedQuestIds])]} pinnedQuestIds={pinnedQuestIds} onTogglePin={togglePinnedQuest} />}
          </section>
        </>}

        {screen === 'leaderboard' && <section className="content-panel">
          <div className="section-heading"><div><p className="pixel-kicker">WEEKLY RACE</p><h2>Leaderboard</h2></div><div className="leaderboard-heading-actions"><span className="section-count">{leaderboard?.week_key ?? 'This week'}</span><button type="button" className="tiny-action" onClick={() => void retryLeaderboard()}>↻ Refresh</button></div></div>
          {leaderboardError && <div className="api-error" role="alert"><span>{apiErrorMessage(leaderboardError, 'Could not load leaderboard.')}</span><button className="btn-pixel" onClick={() => void retryLeaderboard()}>Retry</button></div>}
          <p className="panel-hint">Weekly XP · resets in {Math.ceil((leaderboard?.seconds_until_reset ?? 0) / 3600)} hours</p>
          {(leaderboard?.entries.length ?? 0) === 0 && !leaderboardError && <p className="empty-state">No scores yet. Clear a quest to claim the first spot.</p>}
          {(leaderboard?.entries.length ?? 0) > 0 && <div className="leaderboard-podium">{[leaderboard?.entries[1], leaderboard?.entries[0], leaderboard?.entries[2]].filter(Boolean).map((entry, index) => <div className={`podium-slot ${index === 1 ? 'first' : index === 0 ? 'second' : 'third'}`} key={entry!.user_id}><b>{index === 1 ? '👑' : index === 0 ? '🥈' : '🥉'}</b><strong>{entry!.display_name}</strong><small>{entry!.weekly_xp} weekly XP</small><span>#{entry!.rank}</span></div>)}</div>}
          <ol className="leaderboard-list">{leaderboard?.entries.map((entry) => <li className={entry.user_id === userState?.user_id ? 'current-player' : ''} key={entry.user_id}><span className="rank-number">#{entry.rank}</span><strong>{entry.display_name}</strong><span>{entry.weekly_xp} XP</span><span>Lv {entry.level} · streak {entry.streak}</span></li>)}</ol>
        </section>}

        {screen === 'feed' && <section className="content-panel">
          <div className="section-heading"><div><p className="pixel-kicker">MOMENTS FROM THE PARTY</p><h2>Photo feed</h2></div><span className="section-count">{feed.length} posts</span></div>
          {feedError && <div className="api-error" role="alert"><span>{apiErrorMessage(feedError, 'Could not load the photo feed.')}</span><button className="btn-pixel" onClick={() => void retryFeed()}>Retry</button></div>}
          <div className="feed-compose composer-card"><input aria-label="Photo caption" value={caption} maxLength={1000} onChange={(event) => setCaption(event.target.value)} placeholder="Write a caption for your moment…" /><select aria-label="Tag a quest" value={taggedQuestId} onChange={(event) => setTaggedQuestId(event.target.value)}><option value="">Tag a quest (optional)</option>{allQuests.map((quest) => <option key={quest.id} value={quest.id}>{quest.title}</option>)}</select><label className={`btn-pixel primary ${postMutation.isPending ? 'is-disabled' : ''}`}>{postMutation.isPending ? 'Uploading…' : 'Choose photo'}<input hidden type="file" accept="image/jpeg,image/png,image/webp" disabled={postMutation.isPending} onChange={(event) => { const file = event.target.files?.[0]; if (file) { setPreviewUrl(URL.createObjectURL(file)); postMutation.mutate({ file, note: caption, questId: taggedQuestId }) } event.currentTarget.value = '' }} /></label>{previewUrl && <img className="upload-preview" src={previewUrl} alt="Selected photo preview" />}</div>
          {feed.length === 0 && !feedError && <p className="empty-state">The feed is quiet. Share your first progress photo.</p>}
          <div className="feed-grid">{feed.map((post) => <article className="feed-card" key={post.id}><button type="button" className="photo-button" onClick={() => setLightboxUrl(post.photo_url)}><img src={post.thumb_url || post.photo_url} alt={post.caption || 'Shared progress photo'} loading="lazy" /></button><div className="feed-card-copy"><div className="feed-author"><strong>{post.display_name}</strong>{post.user_id === userState?.user_id && <button className="tiny-action" type="button" disabled={deleteMutation.isPending} onClick={() => { if (window.confirm('Delete this photo?')) deleteMutation.mutate(post.id) }}>Delete</button>}</div><p>{post.caption}</p>{post.quest_id && <span className="quest-tag">⚔️ {allQuests.find((quest) => quest.id === post.quest_id)?.title ?? post.quest_id}</span>}</div></article>)}</div>
          {hasNextPage && <button type="button" className="btn-pixel load-more" disabled={isFetchingNextPage} onClick={() => void fetchNextPage()}>{isFetchingNextPage ? 'Loading…' : 'Load more'}</button>}
        </section>}
        {screen === 'history' && <section className="content-panel"><div className="section-heading"><div><p className="pixel-kicker">YOUR ADVENTURE LOG</p><h2>History &amp; stats</h2></div><span className="section-count">{history?.total_xp_in_period ?? 0} XP</span></div><div className="period-switch">{[7, 30, 90].map((days) => <button type="button" key={days} className={`quest-filter ${historyDays === days ? 'active' : ''}`} onClick={() => setHistoryDays(days)}>{days} days</button>)}</div>{historyError && <div className="api-error"><span>{apiErrorMessage(historyError, 'Could not load history.')}</span><button className="btn-pixel" onClick={() => void retryHistory()}>Retry</button></div>}{history && <><div className="history-kpis"><div><small>XP earned</small><strong>{history.total_xp_in_period}</strong></div><div><small>Active days</small><strong>{history.days.filter((day) => day.xp_earned > 0).length}</strong></div><div><small>Best day</small><strong>{Math.max(0, ...history.days.map((day) => day.xp_earned))} XP</strong></div><div><small>Quests done</small><strong>{history.days.reduce((sum, day) => sum + day.quests_completed, 0)}</strong></div></div><div className="history-chart" aria-label="Daily XP bar chart">{history.days.slice().reverse().map((day) => <div className="history-bar-wrap" key={day.date} title={`${day.date}: ${day.xp_earned} XP`}><div className="history-bar" style={{ height: `${Math.max(3, day.xp_earned / Math.max(1, ...history.days.map((entry) => entry.xp_earned)) * 100)}%` }} /><small>{day.date.slice(5)}</small></div>)}</div><div className="history-log">{history.days.map((day) => <div key={day.date}><strong>{day.date}</strong><span>{day.xp_earned} XP</span><span>{day.quests_completed} quests</span><span>{day.combos_fired} combos</span><span>{day.achievements_unlocked} badges</span></div>)}</div></>}</section>}
        {screen === 'profile' && <section className="content-panel profile-page"><div className="section-heading"><div><p className="pixel-kicker">PLAYER SETTINGS</p><h2>Character &amp; account</h2></div><span className="section-count">{userState?.role === 'admin' ? 'ADMIN' : 'PLAYER'}</span></div><div className="profile-summary"><div className={`avatar-placeholder ${profileAvatar === 'creeper' ? 'creeper-avatar' : ''}`}>{profileAvatar === 'creeper' ? '🟩' : '🧙'}</div><div><h3>{userState?.display_name}</h3><p>{userState?.email}</p><span>Level {userState?.level} · {userState?.total_xp.toLocaleString()} lifetime XP</span></div></div><form className="profile-form" onSubmit={(event) => { event.preventDefault(); profileMutation.mutate({ display_name: profileName, avatar: profileAvatar }) }}><label>Display name<input value={profileName} minLength={2} maxLength={40} onChange={(event) => setProfileName(event.target.value)} /></label><fieldset className="avatar-pick"><legend>Avatar</legend>{['steve', 'creeper'].map((avatar) => <button type="button" className={profileAvatar === avatar ? 'active' : ''} key={avatar} onClick={() => setProfileAvatar(avatar)}>{avatar === 'steve' ? '🧙 Steve' : '🟩 Creeper'}</button>)}</fieldset><button className="btn-pixel success" disabled={profileMutation.isPending}>{profileMutation.isPending ? 'Saving…' : 'Save profile'}</button></form>{userState?.role === 'admin' && <section className="invite-panel"><div><p className="pixel-kicker">GROW YOUR PARTY</p><h3>Invite a friend</h3><p>Create a single-use code that expires in 14 days.</p></div><button className="btn-pixel" type="button" disabled={inviteMutation.isPending} onClick={() => inviteMutation.mutate()}>{inviteMutation.isPending ? 'Creating…' : 'Generate invite'}</button>{newInviteCode && <div className="invite-code"><code>{newInviteCode}</code><button type="button" className="tiny-action" onClick={() => void navigator.clipboard.writeText(newInviteCode)}>Copy code</button></div>}</section>}<button className="sign-out-button" type="button" onClick={() => { localStorage.removeItem('nexus-access-token'); queryClient.clear(); window.location.reload() }}>Sign out</button></section>}
        {screen === 'sidekick' && <SidekickPage proposal={aiProposal} busy={rollAIQuestMutation.isPending || acceptAIQuestMutation.isPending} error={rollAIQuestMutation.error ? apiErrorMessage(rollAIQuestMutation.error, 'Sidekick is resting.') : undefined} review={weeklyReview} reviewError={weeklyReviewError ? apiErrorMessage(weeklyReviewError, 'Sidekick review is unavailable.') : undefined} logBusy={aiLogMutation.isPending} matches={aiMatches} logMessage={aiLogMessage} onRoll={() => rollAIQuestMutation.mutate()} onAccept={(proposalId) => acceptAIQuestMutation.mutate(proposalId)} onReviewRetry={() => void retryWeeklyReview()} onLog={(text) => aiLogMutation.mutate(text)} onConfirm={(questIds) => { for (const id of questIds) void handleComplete(id) }} />}
      </main></div>
      {lightboxUrl && <div className="lightbox" role="dialog" aria-modal="true" onClick={() => setLightboxUrl(null)}><button type="button" aria-label="Close photo" onClick={() => setLightboxUrl(null)}>×</button><img src={lightboxUrl} alt="Full size progress photo" /></div>}
      {toast && <Toast message={toast.message} type={toast.type} />}
    </div>
  )
}

export default AppContent
