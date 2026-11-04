import { z } from 'zod'
import type { AppState } from './storage'

const videoIdPattern = /^[A-Za-z0-9_-]{11}$/
export const savedWorkoutSchema = z.object({
  videoId: z.string().regex(videoIdPattern, 'Choose a valid YouTube video link.'),
  title: z.string().trim().min(1, 'Give this workout a name.').max(200, 'Keep the workout name to 200 characters.'),
  notes: z.string().trim().max(2000, 'Keep workout notes to 2,000 characters.').optional(),
}).strict()
export const savedWorkoutsSchema = z.array(savedWorkoutSchema)
  .max(200, 'Your saved library is full (200 workouts). Remove a link before adding another.')
  .refine((items) => new Set(items.map((item) => item.videoId)).size === items.length, 'This YouTube video is already in your saved workouts.')
export type SavedWorkout = z.infer<typeof savedWorkoutSchema>

export function youtubeVideoId(input: string): string {
  const raw = input.trim()
  let url: URL
  try { url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`) }
  catch { throw new Error('Paste a YouTube video link, such as a watch or youtu.be URL.') }
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || url.port) throw new Error('Use a normal YouTube video link without credentials or a custom port.')
  let id: string | undefined
  if (url.hostname === 'youtu.be') id = /^\/([A-Za-z0-9_-]{11})\/?$/.exec(url.pathname)?.[1]
  else if (['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com'].includes(url.hostname)) {
    id = url.pathname === '/watch' && url.searchParams.getAll('v').length === 1
      ? url.searchParams.get('v') ?? undefined
      : /^\/(?:shorts|live|embed)\/([A-Za-z0-9_-]{11})\/?$/.exec(url.pathname)?.[1]
  } else if (['youtube-nocookie.com', 'www.youtube-nocookie.com'].includes(url.hostname)) {
    id = /^\/embed\/([A-Za-z0-9_-]{11})\/?$/.exec(url.pathname)?.[1]
  }
  if (!id || !videoIdPattern.test(id)) throw new Error('Paste an individual YouTube video link, not a playlist, channel or another website.')
  return id
}

export function savedWorkoutUrl(videoId: string): string {
  return `https://www.youtube.com/watch?v=${videoId}`
}

export function saveSavedWorkout(state: AppState, input: unknown, originalId?: string): AppState {
  const result = savedWorkoutSchema.safeParse(input)
  if (!result.success) throw new Error(result.error.issues[0].message)
  const items = [...state.savedWorkouts ?? []]
  const index = originalId === undefined ? -1 : items.findIndex((item) => item.videoId === originalId)
  if (originalId !== undefined && index < 0) throw new Error('This saved workout no longer exists. Reopen the Library before editing.')
  if (index < 0) items.push(result.data)
  else items[index] = result.data
  const checked = savedWorkoutsSchema.safeParse(items)
  if (!checked.success) throw new Error(checked.error.issues[0].message)
  return { ...state, savedWorkouts: checked.data }
}

export function removeSavedWorkout(state: AppState, videoId: string): AppState {
  const items = state.savedWorkouts ?? []
  if (!items.some((item) => item.videoId === videoId)) throw new Error('This saved workout no longer exists.')
  const remaining = items.filter((item) => item.videoId !== videoId)
  return { ...state, savedWorkouts: remaining.length ? remaining : undefined }
}
