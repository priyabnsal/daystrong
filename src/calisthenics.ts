import { addDays, dayDifference, localDate, sessionKey, setRows, videoById } from './program'
import type { PlaybackVideo } from './program'
import { blockExercises, muscleGroups, recoveryAllows } from './recomposition'
import type { BlockExercise, Muscle } from './recomposition'
import type { CalisthenicsState } from './calisthenicsSchema'
import type { AppState } from './storage'
import { hasRecordedWorkout } from './storage'

export type CalisthenicsKind = 'lower-a' | 'upper-a' | 'conditioning' | 'lower-b' | 'upper-b' | 'recovery' | 'rest' | 'assessment'
export interface CalisthenicsDay {
  day: number
  date: string
  week: number
  kind: CalisthenicsKind
  name: string
  reduced: boolean
  assessment: boolean
}
export interface CalisthenicsExercise extends BlockExercise {
  role: 'strength' | 'skill' | 'core' | 'mobility'
  setupRequired: boolean
}
export const calisthenicsGoals = [
  'Build fuller, stronger glutes.',
  'Develop balanced quadriceps and hamstrings.',
  'Improve shoulder definition and develop arms.',
  'Build a stronger, more defined back.',
  'Strengthen and develop core muscles.',
  'Reduce waist circumference through sustainable fat loss.',
  'Improve conditioning without compromising strength training.',
] as const
export function initialCalisthenics(today = localDate()): CalisthenicsState {
  const weekday = new Date(`${today}T12:00:00Z`).getUTCDay()
  return { startDate: addDays(today, (8 - weekday) % 7), symptomFree: false, sessions: {} }
}
const split: CalisthenicsKind[] = ['lower-a', 'upper-a', 'conditioning', 'lower-b', 'upper-b', 'recovery', 'rest']
const names: Record<CalisthenicsKind, string> = {
  'lower-a': 'Lower A - Glutes + Quadriceps',
  'upper-a': 'Upper A - Pulling + Push-ups + Crow',
  conditioning: 'Steady conditioning + Core + Mobility',
  'lower-b': 'Lower B - Glutes + Hamstrings',
  'upper-b': 'Upper B - Back + Shoulders + Arms + Skills',
  recovery: 'Optional gentle recovery', rest: 'Complete rest', assessment: 'Assessment + Recovery Review',
}
export function calisthenicsCalendar(start: string): CalisthenicsDay[] {
  if (new Date(`${start}T12:00:00Z`).getUTCDay() !== 1) throw new Error('Calisthenics starts on Monday to preserve the training split.')
  return Array.from({ length: 60 }, (_, index) => {
    const week = Math.floor(index / 7) + 1
    const kind = index === 59 ? 'assessment' : split[index % 7]
    return { day: index + 1, date: addDays(start, index), week, kind, name: names[kind], reduced: week === 4 || week === 8 || index >= 56, assessment: [1, 2, 3, 29, 30, 57, 58, 59, 60].includes(index + 1) }
  })
}
export function calisthenicsTodayIndex(start: string, today: string): number {
  return Math.max(0, Math.min(59, dayDifference(start, today)))
}
function support(id: string, sets: number, role: CalisthenicsExercise['role'] = 'strength'): CalisthenicsExercise {
  const exercise = blockExercises[id]
  if (!exercise) throw new Error(`Missing support exercise: ${id}`)
  return { ...exercise, sets, role, setupRequired: false, rpe: role === 'core' ? '5-6' : '6-7 initially; 7-8 only when earned', rir: role === 'core' ? 'Stop before form fails' : '3-4 initially; at least 2 later' }
}
function skill(id: string, name: string, targets: Muscle[], sets: number, min: number, max: number, seconds: boolean, side: boolean, role: CalisthenicsExercise['role'], load: string, substitution: string): CalisthenicsExercise {
  return { id, name, targets, sets, min, max, seconds, side, role, setupRequired: true, unit: 'bodyweight', muscles: targets.join(', '), reps: `${min}-${max}${seconds ? ' sec' : ''}${side ? ' / side' : ''}`, rest: seconds ? '45-60 sec' : '90 sec', tempo: 'Controlled entry, movement and exit; no momentum', rpe: role === 'strength' ? '6-7 initially; 7-8 only when earned' : 'Comfortable technique practice; no straining', rir: seconds ? 'Stop well before control/grip fails' : 'At least 2; easier variation if a rep is near-maximal', load, substitution }
}
const fullPush = skill('fullpush', 'Clean full push-up practice', ['Chest', 'Triceps'], 2, 1, 2, false, false, 'skill', 'Start with single clean reps, not doubles. No repeated max tests. Controlled 2-second lowering, stable trunk and consistent depth.', 'One clean knee or wall push-up if a floor single is near-maximal or painful.')
const crow = skill('crow', 'Crow foundation / controlled hover', ['Core'], 3, 3, 8, true, false, 'skill', 'Three attempts only, including guided-video attempts. Start with grounded toes, then an earned one-foot/two-foot hover. Breathe and keep an easy exit.', 'Grounded-toe lean; omit shoulder loading if it hurts. No advanced crow variation in this block.')
const ringRow = skill('ringrow', 'Ring row', ['Back'], 3, 6, 10, false, false, 'strength', 'Choose a sufficiently upright angle for clean reps. Record ring height, foot mark and knee position. Lower for 2 seconds; no swinging.', 'More upright row, feet nearer the anchor. Only use a rated anchor suitable for the direction of loading.')
const assisted = skill('assisted', 'Foot-assisted vertical ring pull', ['Back'], 2, 4, 6, false, false, 'strength', 'Set rings so feet remain safely on the floor for the entire rep. Use enough leg drive for smooth range; no jumping, kipping or failed pull-ups. Assistance is qualitative, not kg.', 'If overhead loading or floor assistance is unsuitable, replace with two easy upright row sets, not extra sets.')
const hang = skill('hang', 'Optional comfortable hang', ['Back'], 1, 8, 12, true, false, 'skill', 'Only if the overhead position is pain-free; stop well before grip failure. This is not a maximal dead-hang test.', 'Safe feet-supported hold if available; otherwise omit. No stool or improvised support.')
const pushVolume = skill('pushvolume', 'Knee / supported incline push-up', ['Chest'], 2, 6, 10, false, false, 'strength', 'Pick the variation that supplies controlled volume with reps in reserve. Use knees if no fixed safe incline support is available. Consistent depth and 2-second lowering.', 'Wall push-up or a higher fixed support. Do not use an unstable stool or perform ring push-ups as the default.')
const compression = skill('compression', 'Seated heel-lift compression', ['Core'], 2, 5, 8, false, true, 'core', 'Sit tall, begin with bent knees, lift one heel briefly without leaning farther back. Hands balance lightly; no forced shoulder-loaded floor support. This is L-sit preparation, not a full L-sit.', 'More knee bend and a smaller lift; hands-free practice if wrist loading is uncomfortable.')
const standingSplit = skill('standsplit', 'Supported standing-split control', ['Core'], 2, 10, 15, true, true, 'mobility', 'Light wall contact, shallow comfortable hinge, level pelvis and a small active back-leg lift. No bouncing, forced hamstring stretch or low-back pinch.', 'Shallower hinge, lower leg height and more wall contact.')
const cards: Record<CalisthenicsKind, CalisthenicsExercise[]> = {
  'lower-a': [support('squat', 3), support('bridge', 3), support('split', 2), support('rdl', 2), support('calf', 2), compression],
  'upper-a': [fullPush, crow, hang, assisted, ringRow, pushVolume, support('lateral', 2), support('curl', 2), support('triceps', 1)],
  conditioning: [support('deadbug', 2, 'core'), support('crunch', 2, 'core'), compression, standingSplit],
  'lower-b': [support('rdl', 3), support('bridge', 3), support('lunge', 2), support('walkout', 2), support('abduct', 2), standingSplit],
  'upper-b': [fullPush, crow, hang, assisted, ringRow, pushVolume, support('reardelt', 2), support('lateral', 1), support('hammer', 1), support('triceps', 2)],
  recovery: [], rest: [], assessment: [],
}
export function calisthenicsCard(day: CalisthenicsDay): CalisthenicsExercise[] {
  return cards[day.kind].map((exercise) => {
    const result = { ...exercise, sets: day.reduced ? Math.max(1, exercise.sets - 1) : exercise.sets }
    if ([2, 30, 58].includes(day.day)) {
      if (exercise.id === 'fullpush') { result.sets = 1; result.reps = 'Up to 10 clean comparison reps; stop at 2 RIR or earlier'; result.max = 10 }
      if (exercise.id === 'crow') { result.sets = 3; result.reps = 'Up to 20 sec per controlled attempt; never forced'; result.max = 20 }
    }
    return result
  })
}
export function calisthenicsVolume(week: number, start: string): Record<Muscle, number> {
  const totals: Record<Muscle, number> = { 'Glute max': 0, 'Glute medius': 0, Quadriceps: 0, Hamstrings: 0, Calves: 0, Back: 0, Chest: 0, Shoulders: 0, Biceps: 0, Triceps: 0, Core: 0 }
  for (const day of calisthenicsCalendar(start).filter((day) => day.week === week)) {
    for (const exercise of calisthenicsCard(day)) {
      if (exercise.role === 'skill' || exercise.role === 'mobility') continue
      for (const muscle of exercise.targets) totals[muscle] += exercise.sets
    }
  }
  return totals
}
export function calisthenicsRecorded(state: AppState, day: CalisthenicsDay): boolean {
  const programme = state.calisthenics
  if (!programme) return false
  const session = programme.sessions[sessionKey(programme.startDate, day.day)]
  return hasRecordedWorkout(session) || Boolean(session?.technique || Object.keys(session?.variations ?? {}).length)
}
export function calisthenicsAdvice(state: AppState, day: CalisthenicsDay, exercise: CalisthenicsExercise, today = localDate()): string {
  if (day.reduced || day.assessment || day.week === 1) return 'Controlled practice or comparison today. Establish the actual setup and dose; do not increase difficulty to chase a calendar milestone.'
  const programme = state.calisthenics
  if (!programme?.symptomFree || !recoveryAllows(state, day.date) || !recoveryAllows(state, addDays(day.date, -1))) return 'Progression on hold: confirm pain-free readiness and recovery. Keep or reduce difficulty; stop painful or unusual-symptom activity.'
  if (exercise.seconds || exercise.role === 'mobility') return 'Build repeatable controlled entries/exits first. After two comfortable exposures and a normal next-day response, add 1-2 seconds, not attempts. No harder inversion or forced end range.'
  const current = programme.sessions[sessionKey(programme.startDate, day.day)]
  const variation = current?.variations?.[exercise.id] ?? exercise.name
  const setup = current?.setups?.[exercise.id]
  if (exercise.setupRequired && !setup) return 'Record the actual variation and repeatable setup first. Ring height, foot position and assistance changes are not comparable load records.'
  const exposures = calisthenicsCalendar(programme.startDate).filter((entry) => entry.date < day.date && entry.date <= today && calisthenicsCard(entry).some((item) => item.id === exercise.id)).flatMap((entry) => {
    const session = programme.sessions[sessionKey(programme.startDate, entry.day)]
    if (session?.status !== 'complete' || !session.technique || session.variations?.[exercise.id] !== variation || (exercise.setupRequired && session.setups?.[exercise.id] !== setup) || !recoveryAllows(state, entry.date) || !recoveryAllows(state, addDays(entry.date, 1))) return []
    const rows = Object.entries(session.sets).filter(([key]) => key.startsWith(`${exercise.id}-`)).sort(([a], [b]) => a.localeCompare(b))
    if (rows.length !== setRows(exercise).length || rows.some(([, value]) => value.reps === undefined || value.reps < exercise.max || value.rpe === undefined || value.rpe > 8 || value.rir === undefined || value.rir < 2)) return []
    return [rows]
  })
  const last = exposures.slice(-2)
  if (last.length !== 2 || last[0].some(([key, value], index) => key !== last[1][index][0] || value.kg !== last[1][index][1].kg) || (exercise.unit !== 'bodyweight' && last.some((rows) => rows.some(([, value]) => value.kg === undefined)))) return 'Reps first. Two complete, clean, same-variation/setup exposures at the top range with comparable set count/load, RPE no more than 8 and 2+ RIR are needed before a difficulty change. Missing records are not evidence of readiness.'
  return exercise.unit === 'bodyweight' ? 'Two comparable top-range exposures recorded. Consider one small change: slightly harder row angle or less support, then return to the lower rep range. Keep effort at RPE 7-8 and 2+ RIR; assistance is not a measured force.' : 'Two comparable top-range exposures recorded. Consider the smallest safe load increase, then return to the lower rep range. Do not increase sets and load together; weights support muscle-building, not your main achievement scoreboard.'
}
type VideoProfile = { video: PlaybackVideo; format: 'tutorial' | 'follow-along'; use: string }
function originalVideo(id: string, runtime: string, use: string): VideoProfile {
  const video = videoById.get(id)
  if (!video) throw new Error(`Missing preserved video reference: ${id}`)
  return { video: { ...video, video_runtime_mm_ss: runtime, verified_date: '2026-11-06', required_adaptations: use }, format: 'follow-along', use }
}
function tutorial(id: string, title: string, channel: string, runtime: string, target: string, use: string, follow = false): VideoProfile {
  return { video: {
    video_id: id, url: `https://www.youtube.com/watch?v=${id}`, exact_title: title, channel,
    video_runtime_mm_ss: runtime, verified_date: '2026-11-06',
    video_runtime_seconds: Number(runtime.split(':')[0]) * 60 + Number(runtime.split(':')[1]),
    programmed_intensity: 'Your card overrides trainer intensity.',
    progressive_overload: 'Conditional skill-specific progression; no automatic difficulty increase.',
    verification: 'Public watch-page player metadata and creator description; no frame-by-frame audit.',
    equipment: 'Use only the equipment and safe variations in your card.',
    target, confirmed_exercises_and_limits: 'Public title, channel, runtime and playable status checked. Not a frame-by-frame movement audit.',
    required_adaptations: use,
  }, format: follow ? 'follow-along' : 'tutorial', use }
}
const resources = {
  warmup: {
    video: (() => {
      const video = videoById.get('c0VxUFHdYzs')
      if (!video) throw new Error('Missing preserved warm-up reference.')
      return video
    })(),
    format: 'follow-along' as const,
    use: 'Five-minute easy warm-up, not a workout. Keep movements comfortable; skip overhead or wrist-bearing movements that hurt. Then do 1-2 light rehearsal sets of the first strength exercise. On upper days add gentle wrist preparation before crow, without forcing range.',
  },
  lowerA: originalVideo('SCxNnWW2zB8', '41:48', 'Adapted strengthening follow-along. Use goblet squats, floor-level split squats and bilateral RDLs only within their quotas. Skip extra squat/lunge variants and the finisher. Perform missing floor bridges, calves and compression off-video; these are not claimed to appear.'),
  lowerB: originalVideo('CFF4vI0oGPg', '35:57', 'Adapted strengthening follow-along. Floor glute bridges replace sofa hip thrusts. Use bilateral RDLs and controlled reverse lunges. Skip surplus rounds, pulses and lunge-to-RDL combos; add only missing heel walkouts and abduction from your card.'),
  walk: originalVideo('yV4jyj8Hr1g', '32:05', 'Use only 15-20 minutes of easy conversational walking/marching initially, not the entire 32-minute video. After comfortable recovery, add a few minutes toward 20-25; no HIIT, jumping or compulsory completion.'),
  push: tutorial('0GsVJsS6474', 'You CAN do pushups, my friend!', 'Hybrid Calisthenics', '3:09', 'Push-up technique', 'Technique tutorial, not a whole workout. Learn once; use singles and your supported-volume quota. No failed attempts.'),
  pull: tutorial('fO3dKSQayfg', 'You CAN do pullups, my friend!', 'Hybrid Calisthenics', '6:23', 'Pulling foundations', 'Progression tutorial. Use safe floor-assisted pulling only; no jumping negatives or requirement for an unassisted pull-up.'),
  rows: tutorial('z4RJcgEKRSQ', 'Top 3 Rows EVERYONE NEEDS (Beginner to Advanced)', 'FitnessFAQs', '12:45', 'Ring-row technique', 'Learn the accessible upright ring-row variation. Watch once; replay only a needed demonstration inside the session, not all progressions.'),
  crow: tutorial('DgvjvwPGLPY', 'Crow Pose | How To Do Crow Pose', 'Yoga With Adriene', '10:51', 'Crow foundations', 'Guided pose lesson, not advanced crow clearance. Count video attempts toward your three-attempt cap, pause for rest and retain grounded toes if needed.'),
  compression: tutorial('G1_EoDs-G7E', 'Core Compression (L-Sit, V-Sit) | Do It Right!', 'Tom Merrick', '8:49', 'L-sit preparation', 'Technique reference for floor compression only. Bent-knee heel lifts are appropriate; advanced V-sit/floor-support variations are not assigned.'),
  hips: tutorial('5OAsrNU_ZTE', 'Quick Hip Mobility Routine! (FOLLOW ALONG)', 'Tom Merrick', '10:59', 'Hip mobility', 'Optional Saturday recovery only. Use easy comfortable range; adapt/omit shoulder-loaded positions and do not force stretching. This is not extra weekday training.', true),
}
export interface CalisthenicsStep {
  id: string
  title: string
  time: string
  instructions: string
  exerciseIds: string[]
  video?: VideoProfile
}
export function calisthenicsSequence(day: CalisthenicsDay): CalisthenicsStep[] {
  const warmup: CalisthenicsStep = { id: 'warmup', title: 'Warm up and prepare', time: '5-7 minutes', instructions: resources.warmup.use, exerciseIds: [], video: resources.warmup }
  const finish: CalisthenicsStep = { id: 'finish', title: 'Cool down and record your session', time: '2-3 minutes', instructions: 'Easy walking, relaxed breathing and comfortable unloaded movement. Save actual sets, outcome and recovery below. No extra finisher, skill attempts or workout. Stop sooner for pain or unusual symptoms.', exerciseIds: [] }
  const compression: CalisthenicsStep = { id: 'compression', title: 'L-sit preparation: heel-lift compression', time: '4-6 minutes', instructions: 'Use the seated heel-lift variation below. Learn the cue once, then do your prescribed sets; do not watch and perform every advanced variation in the lesson.', exerciseIds: ['compression'], video: resources.compression }
  const standing: CalisthenicsStep = { id: 'standing', title: 'Standing-split control', time: '3-5 minutes', instructions: 'Light wall contact, shallow comfortable hinge and small active back-leg lift. Keep the pelvis level; no bouncing or forced height. Follow the prescribed holds on each side. This is a coach-guided exercise step, not a video claim.', exerciseIds: ['standsplit'] }
  if (day.kind === 'rest') return [{ id: 'rest', title: 'Rest today', time: 'No workout', instructions: 'No warm-up, video, core requirement or catch-up session. Ordinary comfortable daily movement is fine.', exerciseIds: [] }]
  if (day.kind === 'assessment') return [{ id: 'review', title: 'Review your progress', time: 'No workout required', instructions: 'Record consistent waist/hip measurements and optional private photos. Open Progress to review actual clean skill records, recovery and your next prerequisite. No max tests or new difficult pose.', exerciseIds: [] }]
  if (day.kind === 'recovery') return [{ id: 'recovery', title: 'Optional gentle mobility', time: 'Up to 11 comfortable minutes, or rest', instructions: resources.hips.use, exerciseIds: [], video: resources.hips }]
  if (day.kind === 'lower-a') return [
    warmup,
    { id: 'lower', title: 'Glutes and quadriceps strength', time: '30-40 minutes including rest', instructions: 'Use the adapted lower-body video as a guide, not a second workout. Perform the exercises below in this exact order: squat, floor bridge, floor-level split squat, RDL. Pause/seek when the video differs; bridges are performed off-video. Count all video work toward these sets. Skip extra lunge/squat variations, pulses and the finisher.', exerciseIds: ['squat', 'bridge', 'split', 'rdl'], video: resources.lowerA },
    { id: 'calves', title: 'Calf raises', time: '3-5 minutes', instructions: 'On level ground, rise onto your toes with control, pause briefly, then lower slowly. Use bodyweight or a manageable load. No bouncing. These prescribed sets are not claimed to appear in the strength video.', exerciseIds: ['calf'] },
    compression, finish,
  ]
  if (day.kind === 'lower-b') return [
    warmup,
    { id: 'lower', title: 'Glutes and hamstrings strength', time: '25-35 minutes including rest', instructions: 'Follow your RDL, floor-bridge and reverse-lunge doses below, in that order. Replace sofa thrusts with floor bridges. Do reverse lunges off-video if a suitable segment is absent. Skip pulses, extra rounds and lunge-to-RDL combinations; this video is a guide, not an exact recording of your session.', exerciseIds: ['rdl', 'bridge', 'lunge'], video: resources.lowerB },
    { id: 'support', title: 'Hamstrings and side glutes', time: '6-8 minutes', instructions: 'Heel walkout: from a modest bridge, take small heel steps out and back; one out-and-back is one rep. Shorten the distance if needed. Then side-lying abduction: pelvis stacked, slow small lift/lower without rolling back. Stop cramping or painful movements. These are prescribed off-video exercises, not extra rounds.', exerciseIds: ['walkout', 'abduct'] },
    standing, finish,
  ]
  if (day.kind === 'conditioning') return [
    warmup,
    { id: 'walk', title: 'Steady walking / marching', time: '15-20 comfortable minutes initially', instructions: resources.walk.use, exerciseIds: [], video: resources.walk },
    { id: 'core', title: 'Controlled core strength', time: '6-8 minutes', instructions: 'Dead bug: move one heel/arm slowly while exhaling; keep your back from arching. Reverse crunch: small controlled pelvic curl, no swinging. Perform only the sets below, resting between them. These are coach-guided exercises, not an extra core video.', exerciseIds: ['deadbug', 'crunch'] },
    compression, standing, finish,
  ]
  return [
    warmup,
    { id: 'push', title: 'Clean push-up practice', time: '2-3 minutes of practice', instructions: 'Learn the technique cue, then do the prescribed clean singles below. Use a knee/wall rep if a full single is near-maximal. On comparison days, the displayed controlled comparison set replaces singles. Do not repeat the whole lesson as a workout.', exerciseIds: ['fullpush'], video: resources.push },
    { id: 'crow', title: 'Crow foundations', time: '3-5 minutes including rests', instructions: 'Use grounded toes or an earned comfortable hover. Count lesson attempts toward the displayed cap; pause for 45-60 seconds between attempts. No advanced variation or extra attempts to match the video. Stop shoulder/wrist loading that hurts.', exerciseIds: ['crow'], video: resources.crow },
    { id: 'pull', title: 'Comfortable hang and assisted pulling', time: '5-7 minutes including rests', instructions: 'Learn the floor-assisted pulling cue; do not watch or try every progression. Your hang is optional and must be pain-free. Keep both feet safely on the floor for assisted ring pulling; enough leg help for smooth reps. If unsuitable, omit the hang and use two easy upright row sets instead of the assisted pull. No jumping negatives.', exerciseIds: ['hang', 'assisted'], video: resources.pull },
    { id: 'rows', title: 'Ring-row strength', time: '5-7 minutes including rests', instructions: 'Watch only the demonstration of the upright row you need, then perform the sets below. Mark ring height and foot position, keep the body aligned and lower for about 2 seconds. Stand more upright if you cannot retain two clean reps in reserve. No harder progressions just because they appear in the lesson.', exerciseIds: ['ringrow'], video: resources.rows },
    { id: 'pushvolume', title: 'Push-up strength sets', time: '4-5 minutes including rests', instructions: 'Use the knee or fixed-incline technique learnt in the push-up lesson. Do only the volume sets below, with consistent depth and full rest. This is the second dose of the same movement family, not another full video. Use a wall variation if needed.', exerciseIds: ['pushvolume'] },
    { id: 'accessories', title: 'Shoulder and arm development', time: '10-15 minutes including rests', instructions: 'Perform the exercises below one at a time, completing their sets before moving on. Raises: light, controlled range, no swinging/shrugging. Curls: elbows quiet and slow lowering. Close-grip floor press: comfortable elbow path; never overhead triceps extensions. These targeted sets replace the generic upper-body video, so no duplicate pressing/rowing workout is added.', exerciseIds: day.kind === 'upper-a' ? ['lateral', 'curl', 'triceps'] : ['reardelt', 'lateral', 'hammer', 'triceps'] },
    finish,
  ]
}
export function calisthenicsVideos(day: CalisthenicsDay): VideoProfile[] {
  return calisthenicsSequence(day).flatMap((step) => step.video ? [step.video] : [])
}
export function calisthenicsLibrary(start = initialCalisthenics().startDate): (VideoProfile & { sessions: string[] })[] {
  const entries = new Map<string, VideoProfile & { sessions: string[] }>()
  for (const day of calisthenicsCalendar(start).slice(0, 7)) {
    for (const profile of calisthenicsVideos(day)) {
      const entry = entries.get(profile.video.video_id)
      if (entry) entry.sessions.push(day.name)
      else entries.set(profile.video.video_id, { ...profile, sessions: [day.name] })
    }
  }
  return [...entries.values()]
}
export function calisthenicsPlayback(day: CalisthenicsDay, profile: VideoProfile, step?: CalisthenicsStep): PlaybackVideo {
  return { ...profile.video, playbackGuidance: {
    format: profile.format,
    title: `Calisthenics / Day ${day.day}: ${step?.title ?? day.name}`,
    instructions: [step?.instructions ?? profile.use, 'One programme at a time. Skills complement your physique-first strength work; do not stack the 30-day or 84-day workouts on top.', 'Your displayed sets, order, effort and rest override the trainer. Pause/seek; video work counts toward these quotas, not in addition. Learn tutorial cues once, then replay only what is needed. Keep training about 45-60 minutes; do not watch every lesson in full each time.', 'Stop for pain or unusual symptoms. No overhead triceps extensions, ring dips, HIIT, forced negatives or advanced inversions.'],
    prescription: calisthenicsCard(day).filter((exercise) => !step || step.exerciseIds.includes(exercise.id)).map((exercise) => `${exercise.name}: ${exercise.sets} x ${exercise.reps}; rest ${exercise.rest}; ${exercise.rpe}.`),
  } }
}
export function calisthenicsObservations(state: AppState, id: 'fullpush' | 'crow' | 'ringrow' | 'compression', today = localDate()) {
  const programme = state.calisthenics
  if (!programme) return []
  return calisthenicsCalendar(programme.startDate).filter((day) => day.date <= today).flatMap((day) => {
    const session = programme.sessions[sessionKey(programme.startDate, day.day)]
    if (!session?.technique) return []
    const definition = cards[day.kind].find((exercise) => exercise.id === id)
    if (!definition || session.variations?.[id] !== definition.name) return []
    const values = Object.entries(session.sets).filter(([key]) => key.startsWith(`${id}-`)).flatMap(([, value]) => {
      const amount = id === 'crow' ? value.seconds : value.reps
      return amount === undefined ? [] : [amount]
    }).sort((a, b) => a - b)
    if (!values.length) return []
    const middle = Math.floor(values.length / 2)
    const value = id === 'crow' ? values.length % 2 ? values[middle] : (values[middle - 1] + values[middle]) / 2 : Math.max(...values)
    return [{ day: day.day, date: day.date, value, setup: session.setups?.[id] ?? 'Setup not recorded' }]
  })
}
function csv(rows: (string | number | undefined)[][]): string {
  return rows.map((row) => row.map((entry) => {
    const value = String(entry ?? '')
    return `"${(/^[=+\-@\t\r]/.test(value) ? "'" + value : value).replace(/"/g, '""')}"`
  }).join(',')).join('\r\n')
}
export function calisthenicsExports(state: AppState) {
  const programme = state.calisthenics ?? initialCalisthenics()
  const days = calisthenicsCalendar(programme.startDate)
  return {
    calendar: csv([['Day', 'Date', 'Session', 'Dose', 'Video links'], ...days.map((day) => [day.day, day.date, day.name, day.reduced ? 'Reduced' : 'Controlled / earned progression', calisthenicsVideos(day).map((profile) => profile.video.url).join(' | ')])]),
    sequence: csv([['Day', 'Date', 'Step', 'Action', 'Time', 'Video', 'Instructions', 'Exercise doses'], ...days.flatMap((day) => calisthenicsSequence(day).map((step, index) => [day.day, day.date, index + 1, step.title, step.time, step.video?.video.url, step.instructions, calisthenicsCard(day).filter((exercise) => step.exerciseIds.includes(exercise.id)).map((exercise) => `${exercise.name}: ${exercise.sets} x ${exercise.reps}; rest ${exercise.rest}`).join(' | ')]))]),
    prescriptions: csv([['Day', 'Date', 'Exercise', 'Role', 'Sets', 'Reps/time', 'Rest', 'Effort', 'Tempo', 'Easier option'], ...days.flatMap((day) => calisthenicsCard(day).map((exercise) => [day.day, day.date, exercise.name, exercise.role, exercise.sets, exercise.reps, exercise.rest, exercise.rpe, exercise.tempo, exercise.substitution]))]),
    sets: csv([['Day', 'Date', 'Exercise', 'Actual variation', 'Actual setup', 'Set', 'kg', 'Reps', 'Seconds', 'RPE', 'RIR'], ...days.flatMap((day) => calisthenicsCard(day).flatMap((exercise) => setRows(exercise).map((row) => {
      const session = programme.sessions[sessionKey(programme.startDate, day.day)]
      const value = session?.sets[row.key]
      return [day.day, day.date, exercise.name, session?.variations?.[exercise.id], session?.setups?.[exercise.id], row.label, value?.kg, value?.reps, value?.seconds, value?.rpe, value?.rir]
    })))]),
  }
}
export { muscleGroups }
