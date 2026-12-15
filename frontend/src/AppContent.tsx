import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  fetchQuests,
  fetchUserState,
  completeQuest,
  type UserState,
} from './api'
import HUD from './components/HUD'
import CharacterPanel from './components/CharacterPanel'
import QuestBoard from './components/QuestBoard'
import Combos from './components/Combos'
import Log from './components/Log'
import Modal, { type ModalContent } from './components/Modal'
import Toast from './components/Toast'

function AppContent() {
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null)
  const [modal, setModal] = useState<ModalContent | null>(null)
  const queryClient = useQueryClient()

  const { data: userState, isLoading: loadingUser } = useQuery({
    queryKey: ['userState'],
    queryFn: fetchUserState,
  })

  const { data: quests, isLoading: loadingQuests } = useQuery({
    queryKey: ['quests'],
    queryFn: fetchQuests,
  })

  const completeMutation = useMutation({
    mutationFn: (questId: string) => completeQuest(questId),
    // Optimistic UI: mark the quest done (and bump today's XP) immediately.
    onMutate: async (questId) => {
      await queryClient.cancelQueries({ queryKey: ['userState'] })
      const previous = queryClient.getQueryData<UserState>(['userState'])
      if (previous) {
        queryClient.setQueryData<UserState>(['userState'], {
          ...previous,
          quests_done_today: [...new Set([...previous.quests_done_today, questId])],
        })
      }
      return { previous }
    },
    // Rollback on error is handled in onError via the snapshot below.
    onSuccess: (data, _questId, context) => {
      queryClient.invalidateQueries({ queryKey: ['userState'] })
      queryClient.invalidateQueries({ queryKey: ['quests'] })
      queryClient.invalidateQueries({ queryKey: ['history'] })
      setToast({ message: data.message, type: 'success' })
      setTimeout(() => setToast(null), 3000)
      if (data.leveled_up) {
        setModal({
          title: `LEVEL UP! Now Level ${data.new_level}`,
          emoji: '⭐',
          body: `${data.xp_earned} XP earned. Keep grinding!`,
        })
      } else if (data.combo_multiplier > 1) {
        setModal({
          title: 'COMBO!',
          emoji: '🔥',
          body: `Combo multiplier x${data.combo_multiplier} applied.`,
        })
      }
      if (data.achievements_unlocked.length > 0) {
        setModal({
          title: 'ACHIEVEMENT UNLOCKED',
          emoji: '🏆',
          body: data.achievements_unlocked.join(', '),
        })
      }
      void context // snapshot kept for rollback symmetry
    },
    onError: (error: Error, _questId, context) => {
      if (context?.previous) {
        queryClient.setQueryData(['userState'], context.previous)
      }
      queryClient.invalidateQueries({ queryKey: ['userState'] })
      setToast({ message: error.message, type: 'error' })
      setTimeout(() => setToast(null), 3000)
    },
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

        <div style={{ marginTop: '2rem', display: 'grid', gap: '2rem' }}>
          <Combos userState={userState} />
          <Log />
        </div>
      </main>

      {toast && <Toast message={toast.message} type={toast.type} />}
      <Modal modal={modal} onClose={() => setModal(null)} />
    </div>
  )
}

export default AppContent
