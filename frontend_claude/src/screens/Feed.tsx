import { useEffect, useState } from 'react'
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { apiErrorMessage, deletePost, fetchFeed, uploadPost, type Quest, type UserState } from '../api'
import { Icon } from '../art/Icons'
import ErrorNote from '../components/ErrorNote'
import type { Notice } from '../components/Toast'

interface Props {
  user?: UserState
  quests?: Record<string, Quest[]>
  notify: (message: string, type?: Notice['type']) => void
}

export default function Feed({ user, quests, notify }: Props) {
  const queryClient = useQueryClient()
  const [caption, setCaption] = useState('')
  const [questId, setQuestId] = useState('')
  const [preview, setPreview] = useState<string | null>(null)
  const [lightbox, setLightbox] = useState<string | null>(null)
  const allQuests = Object.values(quests ?? {}).flat()

  const feed = useInfiniteQuery({
    queryKey: ['feed'],
    queryFn: ({ pageParam }) => fetchFeed(pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.next_cursor ?? undefined,
  })
  const posts = feed.data?.pages.flatMap((page) => page.items) ?? []
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['feed'] })

  const upload = useMutation({
    mutationFn: (file: File) => uploadPost(file, caption, questId),
    onSuccess: () => { setCaption(''); setQuestId(''); setPreview(null); notify('Moment shared with the party.'); void refresh() },
    onError: (error) => notify(apiErrorMessage(error), 'error'),
  })
  const remove = useMutation({ mutationFn: deletePost, onSuccess: refresh, onError: (error) => notify(apiErrorMessage(error), 'error') })

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview) }, [preview])

  useEffect(() => {
    if (!lightbox) return
    const close = (event: KeyboardEvent) => { if (event.key === 'Escape') setLightbox(null) }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [lightbox])

  return (
    <>
      <div className="title-row"><div><h1>Party feed</h1><p>Share the work behind the progress.</p></div></div>

      <div className="composer">
        <input aria-label="Photo caption" placeholder="What did you conquer today?" maxLength={1000} value={caption} onChange={(event) => setCaption(event.target.value)} />
        <select aria-label="Tag a quest" value={questId} onChange={(event) => setQuestId(event.target.value)}>
          <option value="">Tag a quest (optional)</option>
          {allQuests.map((quest) => <option key={quest.id} value={quest.id}>{quest.title}</option>)}
        </select>
        <label className={`btn gold ${upload.isPending ? 'busy' : ''}`}>
          {upload.isPending ? 'Uploading…' : 'Choose photo'}
          <input className="sr-only" type="file" accept="image/jpeg,image/png,image/webp" disabled={upload.isPending} onChange={(event) => {
            const file = event.target.files?.[0]
            if (file) { setPreview(URL.createObjectURL(file)); upload.mutate(file) }
            event.target.value = ''
          }} />
        </label>
        {preview && <img className="preview" src={preview} alt="Selected photo preview" />}
      </div>

      {feed.error && <ErrorNote message={apiErrorMessage(feed.error, 'Could not load the photo feed.')} onRetry={() => void feed.refetch()} />}
      {feed.isSuccess && posts.length === 0 && (
        <div className="empty"><Icon name="camp" size={72} /><p>The campfire is quiet. Share your first progress photo.</p></div>
      )}

      <div className="feed-grid">
        {posts.map((post) => (
          <article key={post.id} className="post">
            <button type="button" className="photo" aria-label="Open photo" onClick={() => setLightbox(post.photo_url)}>
              <img src={post.thumb_url || post.photo_url} alt={post.caption || 'Shared progress photo'} loading="lazy" />
            </button>
            <div className="post-copy">
              <div className="post-head">
                <strong>{post.display_name}</strong>
                {post.user_id === user?.user_id && (
                  <button type="button" className="link-btn" disabled={remove.isPending} onClick={() => { if (window.confirm('Delete this photo?')) remove.mutate(post.id) }}>Delete</button>
                )}
              </div>
              {post.caption && <p>{post.caption}</p>}
              {post.quest_id && <span className="tag"><Icon name="sword" size={14} />{allQuests.find((quest) => quest.id === post.quest_id)?.title ?? post.quest_id}</span>}
            </div>
          </article>
        ))}
      </div>

      {feed.hasNextPage && <button type="button" className="btn ghost" disabled={feed.isFetchingNextPage} onClick={() => void feed.fetchNextPage()}>{feed.isFetchingNextPage ? 'Loading…' : 'Load more'}</button>}

      {lightbox && (
        <div className="lightbox" role="dialog" aria-modal="true" aria-label="Full size photo" onClick={() => setLightbox(null)}>
          <button type="button" className="btn ghost" autoFocus>Close</button>
          <img src={lightbox} alt="Full size progress photo" />
        </div>
      )}
    </>
  )
}
