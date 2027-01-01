import { useCallback, useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { apiErrorMessage, completeQuest, type UserState } from './api'
import { flushCompletions, queueCompletion, queuedCompletions } from './offlineQueue'
import type { Notice } from './components/Toast'

export interface Completions {
  online: boolean
  queuedIds: string[]
  savingIds: string[]
  complete: (questId: string) => Promise<void>
}

/** Quest completion with optimistic "saving" state, idempotent retries and the offline queue. */
export function useCompletions(notify: (message: string, type?: Notice['type']) => void): Completions {
  const queryClient = useQueryClient()
  const [online, setOnline] = useState(navigator.onLine)
  const [queuedIds, setQueuedIds] = useState<string[]>([])
  const [savingIds, setSavingIds] = useState<string[]>([])
  const inFlight = useRef(new Set<string>())
  // Kept after a failed request so a retry reuses the same idempotency key.
  const requestIds = useRef(new Map<string, string>())

  const refreshQueue = useCallback(async () => {
    const items = await queuedCompletions()
    setQueuedIds(items.map((item) => item.questId))
  }, [])

  useEffect(() => {
    const sync = async () => {
      setOnline(navigator.onLine)
      if (navigator.onLine) {
        await flushCompletions()
        void queryClient.invalidateQueries({ queryKey: ['userState'] })
      }
      await refreshQueue()
    }
    const changed = () => void refreshQueue()
    void sync()
    window.addEventListener('online', sync)
    window.addEventListener('offline', sync)
    window.addEventListener('nexus-queue-changed', changed)
    return () => {
      window.removeEventListener('online', sync)
      window.removeEventListener('offline', sync)
      window.removeEventListener('nexus-queue-changed', changed)
    }
  }, [queryClient, refreshQueue])

  const complete = useCallback(async (questId: string) => {
    if (!navigator.onLine) {
      try {
        await queueCompletion(questId)
        notify('Quest saved. It will sync when you are online.')
      } catch {
        notify('Could not save this quest on this device.', 'error')
      }
      return
    }
    if (inFlight.current.has(questId)) return
    inFlight.current.add(questId)
    setSavingIds([...inFlight.current])
    const requestId = requestIds.current.get(questId) ?? crypto.randomUUID()
    requestIds.current.set(questId, requestId)
    try {
      const data = await completeQuest(questId, requestId)
      requestIds.current.delete(questId)
      queryClient.setQueryData<UserState>(['userState'], (current) => current && {
        ...current,
        total_xp: current.total_xp + data.xp_earned + data.achievements_unlocked.length * 100,
        today_xp: current.today_xp + data.xp_earned,
        coins: current.coins + data.coins_earned + data.achievements_unlocked.length * 50,
        level: Math.max(current.level, data.new_level),
        streak_count: Math.max(current.streak_count, data.streak_count),
        quests_done_today: [...new Set([...current.quests_done_today, questId])],
      })
      notify(data.message)
      void queryClient.invalidateQueries({ queryKey: ['leaderboard'] })
      void queryClient.invalidateQueries({ queryKey: ['history'] })
    } catch (error) {
      notify(apiErrorMessage(error), 'error')
    } finally {
      inFlight.current.delete(questId)
      setSavingIds([...inFlight.current])
      void queryClient.invalidateQueries({ queryKey: ['userState'] })
    }
  }, [notify, queryClient])

  return { online, queuedIds, savingIds, complete }
}
