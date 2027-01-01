import axios from 'axios'

const API_BASE = import.meta.env.VITE_API_URL || '/api'

export function apiErrorMessage(error: unknown, fallback = 'The request failed. Please try again.'): string {
  if (!axios.isAxiosError(error)) return error instanceof Error ? error.message : fallback
  const detail = error.response?.data?.detail
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) return detail.map((item: { msg?: string }) => item.msg).filter(Boolean).join('; ') || fallback
  if (!error.response) return `Cannot reach the Nexus API at ${API_BASE}. Check that the backend is running.`
  if (error.response.status >= 500) return `The API returned ${error.response.status}. Check the backend terminal for the error details.`
  return error.message || fallback
}

export interface Quest {
  id: string
  title: string
  xp: number
  coins: number
  stat_key: string | null
}

export interface UserState {
  user_id: string
  email: string
  role: string
  display_name: string
  avatar: string
  level: number
  total_xp: number
  coins: number
  trophies: number
  streak_count: number
  streak_longest: number
  last_active: string | null
  rank: number | null
  today_xp: number
  quests_done_today: string[]
  combos_fired_today: string[]
}
export function isUnauthorized(error: unknown): boolean {
  return axios.isAxiosError(error) && error.response?.status === 401
}

export interface CompleteQuestResponse {
  success: boolean
  xp_earned: number
  coins_earned: number
  new_total_xp: number
  old_level: number
  new_level: number
  leveled_up: boolean
  streak_count: number
  combo_multiplier: number
  achievements_unlocked: string[]
  message: string
}

export interface LeaderboardResponse {
  week_key: string
  entries: { rank: number; user_id: string; display_name: string; avatar: string; weekly_xp: number; streak: number; level: number }[]
  seconds_until_reset: number
}

export async function fetchLeaderboard(): Promise<LeaderboardResponse> {
  const response = await api.get<LeaderboardResponse>('/leaderboard/week')
  return response.data
}

export interface FeedPost { id: string; user_id: string; display_name: string; avatar: string; photo_url: string; thumb_url: string | null; caption: string; quest_id: string | null; created_at: string }
export interface FeedPage { items: FeedPost[]; next_cursor: string | null }
export async function fetchFeed(cursor?: string | null): Promise<FeedPage> {
  const response = await api.get<FeedPage>('/feed', { params: cursor ? { cursor } : undefined })
  return response.data
}
async function resizedImage(file: File, maxEdge: number, targetBytes = 300_000): Promise<File> {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale); canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  let quality = 0.8
  let blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((value) => value ? resolve(value) : reject(new Error('Image compression failed')), 'image/jpeg', quality))
  while (blob.size > targetBytes && quality > 0.5) {
    quality = Math.max(0.5, quality - 0.1)
    blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((value) => value ? resolve(value) : reject(new Error('Image compression failed')), 'image/jpeg', quality))
  }
  if (blob.size > targetBytes && maxEdge > 800) return resizedImage(file, 800, targetBytes)
  return new File([blob], file.name.replace(/\.[^.]+$/, '.jpg'), { type: 'image/jpeg' })
}
async function putPhoto(file: File): Promise<string> {
  const signed = await api.post<{ upload_url: string; photo_path: string }>('/posts/upload-url', { content_type: file.type, size_bytes: file.size })
  await axios.put(signed.data.upload_url, file, { headers: { 'Content-Type': file.type } })
  return signed.data.photo_path
}
export async function uploadPost(original: File, caption: string, questId?: string): Promise<void> {
  const file = await resizedImage(original, 1600)
  const thumb = await resizedImage(original, 400)
  const [photo_path, thumb_path] = await Promise.all([putPhoto(file), putPhoto(thumb)])
  await api.post('/posts', { photo_path, thumb_path, caption, quest_id: questId || null })
}

export async function deletePost(postId: string): Promise<void> {
  await api.delete(`/posts/${postId}`)
}

export interface HistoryEntry { date: string; xp_earned: number; quests_completed: number; combos_fired: number; achievements_unlocked: number }
export interface HistoryResponse { user_id: string; days: HistoryEntry[]; total_xp_in_period: number }

const api = axios.create({
  baseURL: API_BASE,
  timeout: 12000,
  headers: {
    'Content-Type': 'application/json',
  },
})

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('nexus-access-token')
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

api.interceptors.response.use((response) => response, (error: unknown) => {
  if (axios.isAxiosError(error) && error.response?.status === 401 && localStorage.getItem('nexus-access-token')) {
    localStorage.removeItem('nexus-access-token')
    window.dispatchEvent(new Event('nexus-auth-required'))
  }
  return Promise.reject(error)
})

interface AuthResponse { access_token: string; token_type: 'bearer'; user: { id: string; email: string; display_name: string; avatar: string; role: string } }
export async function loginAccount(email: string, password: string): Promise<void> {
  const response = await api.post<AuthResponse>('/auth/login', { email, password })
  localStorage.setItem('nexus-access-token', response.data.access_token)
}
export async function registerAccount(input: { email: string; display_name: string; password: string; avatar: string; invite_code: string }): Promise<void> {
  const response = await api.post<AuthResponse>('/auth/register', input)
  localStorage.setItem('nexus-access-token', response.data.access_token)
}
export async function bootstrapAdmin(input: { email: string; display_name: string; password: string; avatar: string; bootstrap_key: string }): Promise<void> {
  const response = await api.post<AuthResponse>('/auth/bootstrap', input)
  localStorage.setItem('nexus-access-token', response.data.access_token)
}
export async function createInvite(): Promise<{ code: string; expires_at: string }> {
  const response = await api.post<{ code: string; expires_at: string }>('/invites', { expires_in_days: 14 })
  return response.data
}
export interface AIQuestProposal { proposal_id: string; quest: Quest; rationale: string; difficulty: string }
export interface AILogMatch { quest_id: string; title: string; confidence: number; evidence: string }
export async function rollSidekickQuest(): Promise<AIQuestProposal> {
  const response = await api.post<AIQuestProposal>('/ai/quest')
  return response.data
}
export async function acceptSidekickQuest(proposalId: string): Promise<void> {
  await api.post(`/ai/quest/${proposalId}/accept`)
}
export async function proposeActivityLog(text: string): Promise<{ matches: AILogMatch[]; awarded: false; message: string }> {
  const response = await api.post('/ai/log', { text })
  return response.data
}
export async function fetchWeeklyReview(): Promise<{ message: string; suggestion: string }> {
  const response = await api.get('/ai/weekly-review')
  return response.data
}
export async function updateProfile(input: { display_name: string; avatar: string }): Promise<void> {
  await api.patch('/me/profile', input)
}

export async function fetchQuests(): Promise<Record<string, Quest[]>> {
  const response = await api.get<Record<string, Quest[]>>('/quests')
  return response.data
}

export async function fetchUserState(): Promise<UserState> {
  const response = await api.get<UserState>('/me/state')
  return response.data
}

export async function completeQuest(questId: string, clientRequestId?: string): Promise<CompleteQuestResponse> {
  const response = await api.post<CompleteQuestResponse>(`/quests/${questId}/complete`, { client_request_id: clientRequestId })
  return response.data
}

export async function fetchHistory(days: number = 30) {
  const response = await api.get<HistoryResponse>('/me/history', { params: { days } })
  return response.data
}

export async function applyPenalty(questId: string, reason?: string) {
  const response = await api.post(`/penalties/${questId}`, { reason: reason || null })
  return response.data
}
