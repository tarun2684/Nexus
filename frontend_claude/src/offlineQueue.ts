import { completeQuest } from './api'

export interface QueuedQuest { id: string; questId: string; createdAt: number }
const DB_NAME = 'nexus-offline'
const STORE = 'quest-completions'

function openQueue(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'id' })
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

async function transaction<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openQueue()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode)
    const request = work(tx.objectStore(STORE))
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
    tx.oncomplete = () => db.close()
    tx.onerror = () => { db.close(); reject(tx.error) }
  })
}

export const queuedCompletions = () => transaction<QueuedQuest[]>('readonly', (store) => store.getAll())
export const queueCompletion = async (questId: string) => {
  await transaction<IDBValidKey>('readwrite', (store) => store.add({ id: crypto.randomUUID(), questId, createdAt: Date.now() }))
  window.dispatchEvent(new Event('nexus-queue-changed'))
}
const removeQueued = (id: string) => transaction<undefined>('readwrite', (store) => store.delete(id))

export async function flushCompletions(): Promise<number> {
  if (!navigator.onLine) return (await queuedCompletions()).length
  const pending = await queuedCompletions()
  for (const item of pending.sort((a, b) => a.createdAt - b.createdAt)) {
    try {
      await completeQuest(item.questId, item.id)
      await removeQueued(item.id)
    } catch (error: unknown) {
      const status = (error as { response?: { status?: number } }).response?.status
      if (status === 400 || status === 404 || status === 409 || status === 422) await removeQueued(item.id)
      else break
    }
  }
  const remaining = (await queuedCompletions()).length
  window.dispatchEvent(new Event('nexus-queue-changed'))
  return remaining
}
