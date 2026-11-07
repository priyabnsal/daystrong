import { addDays, dayDifference, formatDate, localDate, plannedSchedule, sessionKey, setRows, strengthCard, videoById } from './program'
import type { Exercise, Video } from './program'
import { hasRecordedWorkout, weightAverage } from './storage'
import type { AppState } from './storage'
import type { BlockSet, RecompositionState } from './recompositionSchema'
import { proteinForDate } from './nutrition'

export const BLOCK_START = '2026-11-06'
export function initialBlock(): RecompositionState {
  return { startDate: BLOCK_START, medicalReady: false, symptomFree: false, sessions: {} }
}
export type BlockKind = 'lower-a' | 'upper-a' | 'conditioning' | 'lower-b' | 'upper-b' | 'recovery' | 'rest' | 'performance' | 'assessment'
export type Muscle = 'Glute max' | 'Glute medius' | 'Quadriceps' | 'Hamstrings' | 'Calves' | 'Back' | 'Chest' | 'Shoulders' | 'Biceps' | 'Triceps' | 'Core'
export const muscleGroups: Muscle[] = ['Glute max', 'Glute medius', 'Quadriceps', 'Hamstrings', 'Calves', 'Back', 'Chest', 'Shoulders', 'Biceps', 'Triceps', 'Core']
export interface BlockDay { day: number; date: string; week: number; kind: BlockKind; name: string }
const split: BlockKind[] = ['rest', 'lower-a', 'upper-a', 'conditioning', 'lower-b', 'upper-b', 'recovery']
const names: Record<BlockKind, string> = {
  'lower-a': 'Lower Body A - Glutes + Quadriceps', 'upper-a': 'Upper Body A - Back + Shoulders + Biceps',
  conditioning: 'Conditioning + Core', 'lower-b': 'Lower Body B - Glutes + Hamstrings',
  'upper-b': 'Upper Body B - Chest + Back + Shoulders + Triceps', recovery: 'Optional gentle recovery',
  rest: 'Complete rest', performance: 'Controlled performance assessment', assessment: 'Measurements + recovery review',
}
export function blockCalendar(start: string): BlockDay[] {
  return Array.from({ length: 30 }, (_, index) => {
    const date = addDays(start, index)
    const weekdayKind = split[new Date(`${date}T12:00:00Z`).getUTCDay()]
    const kind = index === 28 ? (['lower-a', 'lower-b', 'upper-a', 'upper-b'].includes(weekdayKind) ? 'performance' : 'assessment') : index === 29 ? 'assessment' : weekdayKind
    return { day: index + 1, date, week: Math.min(4, Math.floor(index / 7) + 1), kind, name: names[kind] }
  })
}
export interface BlockExercise extends Exercise {
  targets: Muscle[]
  min: number
  max: number
  tempo: string
  substitution: string
  rir: string
}
type Definition = Omit<BlockExercise, 'sets' | 'rpe' | 'rir'>
function lift(id: string, name: string, targets: Muscle[], min: number, max: number, rest: string, tempo: string, substitution: string, unit: Exercise['unit'] = 'kg / hand', side = false, seconds = false): Definition {
  return { id, name, targets, muscles: targets.join(', '), min, max, reps: `${min}-${max}${seconds ? ' sec' : ''}${side ? ' / side' : ''}`, rest, tempo, substitution, unit, side, seconds, load: unit === 'bodyweight' ? 'Bodyweight; shorten range or lever before adding effort.' : 'No starting kg assumed. Rehearse unloaded, then use a manageable load for controlled reps at the stated effort. Include both dumbbells for total-kg entries.' }
}
export const blockExercises: Record<string, Definition> = {
  squat: lift('squat', 'Dumbbell goblet squat', ['Quadriceps', 'Glute max'], 8, 12, '120 sec', '3 sec down; controlled rise', 'Unloaded squat to a comfortable depth.', 'total kg'),
  rdl: lift('rdl', 'Dumbbell Romanian deadlift', ['Hamstrings', 'Glute max'], 8, 12, '120 sec', '3 sec down; hips back; controlled rise', 'Unloaded hip hinge or lighter, shorter-range RDL.', 'total kg'),
  bridge: lift('bridge', 'Dumbbell floor glute bridge', ['Glute max'], 10, 15, '90-120 sec', 'Controlled lower; 2 sec glute squeeze at top', 'Bodyweight floor bridge. No bench required.', 'total kg'),
  split: lift('split', 'Floor-level split squat', ['Quadriceps', 'Glute max'], 8, 12, '90 sec after both sides; longer if needed', '2-3 sec down; controlled rise', 'Unloaded shallow split squat, or goblet squat if balance is unreliable.', 'total kg', true),
  lunge: lift('lunge', 'Dumbbell reverse lunge', ['Quadriceps', 'Glute max'], 8, 12, '90 sec after both sides; longer if needed', 'Slow step back; controlled return', 'Static, unloaded floor split squat.', 'total kg', true),
  walkout: lift('walkout', 'Bridge heel walkout', ['Hamstrings'], 4, 8, '90 sec', 'Small heel steps out and back = 1 rep; breathe', 'Shorter heel walkout or a pain-free heel-dig bridge hold.', 'bodyweight'),
  calf: lift('calf', 'Standing dumbbell calf raise', ['Calves'], 12, 20, '60-90 sec', '2 sec down; brief pause at top; no bouncing', 'Unloaded two-leg calf raise on level ground.', 'total kg'),
  abduct: lift('abduct', 'Side-lying hip abduction', ['Glute medius'], 12, 20, '60 sec after both sides', 'Slow lift and lower; pelvis stays still', 'Smaller-range side-lying abduction.', 'bodyweight', true),
  row: lift('row', 'One-arm dumbbell row', ['Back'], 8, 12, '90-120 sec after both sides', '2 sec lower; brief squeeze; no twisting', 'Lighter row with free hand on your own thigh.', 'kg / hand', true),
  press: lift('press', 'Dumbbell floor chest press', ['Chest'], 8, 12, '120 sec', '2 sec lower; upper arms touch floor gently', 'Lighter neutral-grip floor press or wall push-up. Track a substitute separately.'),
  ohp: lift('ohp', 'Pain-free neutral-grip shoulder press', ['Shoulders'], 8, 12, '90-120 sec', 'Controlled lower and rise; no leg drive', 'If overhead work hurts, omit it; a pain-free low-range lateral raise is an alternative, not extra work.'),
  lateral: lift('lateral', 'Dumbbell lateral raise', ['Shoulders'], 12, 20, '60-90 sec', '2 sec lower; no swinging', 'Unloaded or lighter, shorter-range lateral raise.'),
  reardelt: lift('reardelt', 'Dumbbell reverse fly', ['Shoulders'], 12, 20, '60-90 sec', 'Slow lower; soft elbows; no shrugging', 'Lighter, smaller-range reverse fly.'),
  curl: lift('curl', 'Dumbbell biceps curl', ['Biceps'], 10, 15, '60-90 sec', '2 sec lower; elbows quiet', 'Lighter curl, or a manufacturer-approved tube curl. Record tube/stance as a different variation; leave kg blank.'),
  hammer: lift('hammer', 'Dumbbell hammer curl', ['Biceps'], 10, 15, '60-90 sec', 'Neutral grip; 2 sec lower', 'Lighter neutral-grip curl.'),
  kickback: lift('kickback', 'Pain-free dumbbell triceps kickback', ['Triceps'], 10, 15, '60-90 sec', 'Upper arm near torso; controlled elbow motion', 'Light close-grip floor press instead; never an overhead triceps extension.'),
  triceps: lift('triceps', 'Close-grip dumbbell floor press', ['Triceps'], 10, 15, '90 sec', 'Controlled reps; comfortable elbow path', 'Lighter close-grip floor press or a pain-free wall push-up.'),
  deadbug: lift('deadbug', 'Dead bug', ['Core'], 6, 10, '45-60 sec', 'Slow reach; exhale; no back arch', 'Bent-knee heel taps.', 'bodyweight', true),
  bird: lift('bird', 'Bird dog', ['Core'], 6, 10, '45-60 sec', '2 sec reach; pelvis quiet; breathe', 'Move one limb at a time.', 'bodyweight', true),
  sideplank: lift('sideplank', 'Side plank', ['Core'], 15, 30, '45-60 sec after both sides', 'Steady breathing; stop before position fails', 'Bent-knee side plank; stop if shoulder hurts.', 'bodyweight', true, true),
  crunch: lift('crunch', 'Reverse crunch', ['Core'], 8, 12, '45-60 sec', 'Small pelvic curl; no swinging legs', 'Bent-knee dead bug.', 'bodyweight'),
}
const cards: Partial<Record<BlockKind, string[]>> = {
  'lower-a': ['squat', 'rdl', 'bridge', 'split', 'calf', 'crunch'],
  'upper-a': ['row', 'press', 'ohp', 'lateral', 'curl', 'kickback'],
  conditioning: ['deadbug', 'bird', 'sideplank'],
  'lower-b': ['rdl', 'bridge', 'lunge', 'walkout', 'abduct', 'calf'],
  'upper-b': ['press', 'row', 'reardelt', 'lateral', 'hammer', 'triceps', 'sideplank'],
}
export function recoveryAllows(state: AppState, date: string): boolean {
  const log = state.daily[date]
  return !log?.unusualSymptoms && !(log?.pain && log.pain > 0) && !(log?.soreness !== undefined && log.soreness >= 7) && !(log?.energy !== undefined && log.energy <= 2)
}
export function blockStage(state: AppState, day: BlockDay): 'controlled' | 'progressive' {
  const block = state.recomposition ?? initialBlock()
  const recorded = block.sessions[sessionKey(block.startDate, day.day)]?.stage
  if (recorded) return recorded
  if (day.week === 1 || day.day > 28 || !block.medicalReady || !block.symptomFree || !recoveryAllows(state, day.date)) return 'controlled'
  const prior = blockCalendar(block.startDate).some((entry) => {
    const log = block.sessions[sessionKey(block.startDate, entry.day)]
    const sets = Object.values(log?.sets ?? {})
    return entry.date < day.date && entry.date <= localDate() && entry.kind === day.kind && log?.status === 'complete' && log.technique && sets.length > 0 && sets.every((set) => (set.reps ?? set.seconds ?? 0) > 0 && set.rpe !== undefined && set.rpe <= 8 && set.rir !== undefined && set.rir >= 2) && recoveryAllows(state, entry.date)
  })
  return prior ? 'progressive' : 'controlled'
}
export function blockCard(day: BlockDay, stage: 'controlled' | 'progressive'): BlockExercise[] {
  const kind = day.kind === 'performance' ? split[new Date(`${day.date}T12:00:00Z`).getUTCDay()] : day.kind
  return (cards[kind] ?? []).map((id) => {
    const extra = stage === 'progressive' && day.day <= 28 && ((day.week >= 2 && ['bridge', 'row'].includes(id)) || (day.week === 4 && ((kind === 'lower-a' && id === 'squat') || (kind === 'lower-b' && id === 'rdl'))))
    const core = blockExercises[id].targets.includes('Core')
    return { ...blockExercises[id], sets: extra ? 3 : 2, rpe: core ? '5-6' : stage === 'progressive' ? (day.week === 2 ? '7' : '7-8') : '6-7', rir: core ? 'Stop well before form or breathing fails' : stage === 'progressive' ? '2-3' : '3-4' }
  })
}
export function weeklyVolume(week: number, start: string, stage: 'controlled' | 'progressive') {
  const totals = Object.fromEntries(muscleGroups.map((muscle) => [muscle, 0]))
  for (const day of blockCalendar(start).filter((day) => day.day <= 28 && day.week === week)) {
    for (const exercise of blockCard(day, stage)) for (const muscle of exercise.targets) totals[muscle] += exercise.sets
  }
  return totals
}
export function overloadTable(start: string) {
  const days = blockCalendar(start)
  return ['squat', 'rdl', 'bridge', 'split', 'row', 'press', 'ohp', 'lunge'].map((id) => ({
    id,
    exercise: blockExercises[id],
    weeks: [1, 2, 3, 4].map((week) => days.filter((day) => day.day <= 28 && day.week === week).flatMap((day) => {
      const exercise = blockCard(day, week === 1 ? 'controlled' : 'progressive').find((item) => item.id === id)
      return exercise ? [`${day.name.split(' - ')[0]}: ${exercise.sets}`] : []
    }).join('; ')),
  }))
}
export function blockPerformance(state: AppState, today = localDate()) {
  const block = state.recomposition ?? initialBlock()
  const days = blockCalendar(block.startDate)
  return ['squat', 'rdl', 'bridge', 'row', 'press', 'ohp'].map((id) => {
    const entries = days.filter((day) => day.date <= today).flatMap((day) => {
      const session = block.sessions[sessionKey(block.startDate, day.day)]
      if (session?.variations?.[id] !== blockExercises[id].name) return []
      return Object.entries(session.sets).filter(([key, set]) => key.startsWith(`${id}-`) && set.kg !== undefined && (set.reps ?? 0) > 0).map(([row, set]) => ({ day, set, row }))
    })
    const first = entries[0]
    const last = first && [...entries].reverse().find((entry) => entry.day.day !== first.day.day && entry.row === first.row && entry.set.kg === first.set.kg)
    return { id, first, last }
  })
}
export function sourceReferences(day: BlockDay) {
  const kind = day.kind === 'performance' ? split[new Date(`${day.date}T12:00:00Z`).getUTCDay()] : day.kind
  const ids = kind === 'recovery' ? ['KrUnq66qn_k'] : kind === 'rest' || kind === 'assessment' ? [] :
    kind === 'conditioning' ? ['50kH47ZztHs', 'BLKZwvObX_U'] :
    kind === 'lower-a' ? ['c0VxUFHdYzs', 'SCxNnWW2zB8'] :
    kind === 'lower-b' ? ['c0VxUFHdYzs', 'K-tLY96Jq6o'] : ['c0VxUFHdYzs', 'tczVC2rRO7U']
  return ids.map((id) => {
    const video = videoById.get(id)
    if (!video) throw new Error(`An original programme reference is missing: ${id}`)
    return video
  })
}
export const followAlongRules = [
  'Use this video during the workout, not as a second workout. Your card takes priority over the trainer and countdown.',
  'Use the card\'s exercise order. Pause/seek or perform the next prescribed lift off-video when the video order differs; do not rearrange or repeat sets to keep up.',
  'Stop each set at your prescribed reps/hold or effort cap, whichever comes first. Pause for the full prescribed rest; do not copy the trainer\'s load or fill every work interval.',
  'Count left and right separately as prescribed. Skip surplus rounds, pulses, finishers and add-ons; complete only missing card sets, not the whole card again.',
  'No overhead triceps extensions, HIIT or training through symptoms. Medical/readiness gates remain unchanged; stop for pain, unusual breathlessness or leg fatigue.',
] as const
type FollowAlongKind = 'lower-a' | 'upper-a' | 'conditioning' | 'lower-b' | 'upper-b' | 'recovery'
const followAlongProfiles: Record<FollowAlongKind, { id: string; runtime: string; portion: string; coverage: string; instructions: string[] }> = {
  'lower-a': {
    id: 'SCxNnWW2zB8', runtime: '41:48', portion: 'Adapted lower-body session',
    coverage: 'The official description lists squats, static lunges, RDLs and other lunge variations.',
    instructions: ['Use goblet squats for the squat slots and floor-level split squats for static lunges. All repeated squat/lunge variations draw from the same card quotas; skip rear-step/lateral lunges and the squat finisher once those quotas are met.', 'Use bilateral dumbbell RDLs. Complete only the missing floor bridges, calf raises and reverse crunches from your card; these are not claimed to appear in the video.'],
  },
  'upper-a': {
    id: 'tczVC2rRO7U', runtime: '35:59', portion: 'Adapted upper-body session / Tuesday',
    coverage: 'The official description lists chest press, renegade rows, shoulder press, rear-delt flyes, lateral raises, flyes and pullovers.',
    instructions: ['Replace renegade rows with your one-arm row, free hand on your own thigh if needed. No bench required. Use only a pain-free neutral-grip shoulder press; omit overhead pressing if uncomfortable.', 'Skip flyes, pullovers, rear-delt flyes and the front-raise finisher on Upper A. Complete only missing biceps curls and pain-free triceps kickbacks from the card. Do not follow a separate arm add-on.'],
  },
  'lower-b': {
    id: 'CFF4vI0oGPg', runtime: '35:57', portion: 'Adapted glutes + hamstrings session',
    coverage: 'The official description lists RDLs, hip thrusts, hamstring thrusts, staggered RDLs, a lunge/hinge combination and single-leg hamstring lifts.',
    instructions: ['Use bilateral RDLs instead of staggered variations. Replace hip-thrust/banded-thrust blocks with your floor glute bridge: no sofa, bench, barbell or mini-band needed. Skip remaining thrust variations once the single bridge quota is met.', 'Separate the lunge/hinge combination: perform only the prescribed reverse-lunge sets, without extra RDL repetitions. Pause rather than switching sides without rest. Omit the finisher.', 'Complete only missing bridge heel walkouts, side-lying abduction and calf raises from the card. A single-leg hamstring lift is not the prescribed heel walkout.'],
  },
  'upper-b': {
    id: 'tczVC2rRO7U', runtime: '35:59', portion: 'Adapted upper-body session / Friday',
    coverage: 'The official description confirms presses, renegade rows, reverse flyes and lateral raises, alongside movements not prescribed for Friday.',
    instructions: ['Replace renegade rows with your one-arm row. Use the card\'s floor chest press, reverse fly and lateral raise quotas; skip excess rounds.', 'Skip shoulder presses, chest flyes, pullovers and the front-raise finisher on Upper B. Complete only missing hammer curls, close-grip floor presses and side planks from the card. Never replace these with overhead triceps extensions.'],
  },
  conditioning: {
    id: 'yV4jyj8Hr1g', runtime: '32:05', portion: 'Walking portion only / not the core card',
    coverage: 'The official description identifies steady, simple low-impact walking without jumping; the complete movement sequence is not published.',
    instructions: ['The video lasts 32:05, but your initial total walking target is only 10-15 minutes including an easy start and cool-down. Finish sooner when needed; the full video is not compulsory.', 'Stay conversational at RPE 3-4, regardless of the music or trainer. Use comfortable marching instead of any unfamiliar or uncomfortable movement. Do not add weights or intervals.', 'Then complete only the prescribed dead bugs, bird dogs and side planks. The walking video does not contain or replace this core card; do not add another abs circuit.'],
  },
  recovery: {
    id: 'KrUnq66qn_k', runtime: '12:25', portion: 'Optional gentle recovery',
    coverage: 'The official description identifies gentle recovery stretches; the exact pose sequence is not published.',
    instructions: ['Optional only: gentle RPE 2-3 or complete rest instead. Stay in comfortable ranges, omit demanding holds and replace painful wrist/shoulder-bearing positions with comfortable seated or lying rest.'],
  },
}
export function followAlongFor(day: BlockDay) {
  const kind = day.kind === 'performance' ? split[new Date(`${day.date}T12:00:00Z`).getUTCDay()] : day.kind
  if (kind === 'rest' || kind === 'assessment' || kind === 'performance') return null
  const profile = followAlongProfiles[kind]
  const source = videoById.get(profile.id)
  if (!source) throw new Error(`A follow-along video is missing from the original catalogue: ${profile.id}`)
  const video: Video = { ...source, video_runtime_mm_ss: profile.runtime, verified_date: '2026-11-06', confirmed_exercises_and_limits: `${profile.coverage} Description checked, not a frame-by-frame movement audit.`, required_adaptations: [...followAlongRules, ...profile.instructions].join(' ') }
  return { ...profile, video }
}
export function recordedReference(state: AppState, day: BlockDay, exercise: BlockExercise) {
  const block = state.recomposition ?? initialBlock()
  const prior = blockCalendar(block.startDate).filter((entry) => entry.date < day.date && entry.date <= localDate()).reverse()
  for (const entry of prior) {
    const log = block.sessions[sessionKey(block.startDate, entry.day)]
    const set = Object.entries(log?.sets ?? {}).find(([key, value]) => key.startsWith(`${exercise.id}-`) && (value.kg !== undefined || value.reps !== undefined || value.seconds !== undefined))
    if (set) return { date: entry.date, value: set[1], source: `30-day recorded reference: ${log.variations?.[exercise.id] ?? 'variation not recorded'}` }
  }
  for (const entry of [...plannedSchedule(state)].filter((entry) => entry.date < day.date && entry.date <= localDate()).reverse()) {
    if (!strengthCard(entry).some((item) => item.id === exercise.id && item.unit === exercise.unit)) continue
    const set = Object.entries(state.sessions[sessionKey(state.startDate, entry.day)]?.sets ?? {}).find(([key, value]) => key.startsWith(`${exercise.id}-`) && (value.kg !== undefined || value.reps !== undefined || value.seconds !== undefined))
    if (set) return { date: entry.date, value: set[1], source: 'Similar movement in the 84-day history; not a current working weight' }
  }
  return null
}
export function loadProgression(state: AppState, day: BlockDay, exercise: BlockExercise) {
  if (exercise.unit === 'bodyweight') return 'First improve control/range within the rep or hold cap, not load or failure.'
  const block = state.recomposition ?? initialBlock()
  const exposures = blockCalendar(block.startDate).filter((entry) => entry.date < day.date && entry.date <= localDate() && (cards[entry.kind] ?? []).includes(exercise.id)).reverse().slice(0, 2)
  const qualify = (entry: BlockDay) => {
    const log = block.sessions[sessionKey(block.startDate, entry.day)]
    const prescribed = blockCard(entry, log?.stage ?? 'controlled').find((item) => item.id === exercise.id)
    if (!log?.technique || !prescribed || prescribed.sets !== exercise.sets || log.variations?.[exercise.id] !== exercise.name || !recoveryAllows(state, entry.date)) return null
    const sets: BlockSet[] = Array.from({ length: prescribed.sets }, (_, index) => exercise.side ? ['L', 'R'].map((side) => log.sets[`${exercise.id}-${index + 1}${side}`]) : [log.sets[`${exercise.id}-${index + 1}`]]).flat()
    if (sets.some((set) => !set || set.kg === undefined || (set.reps ?? 0) < exercise.max || set.rpe === undefined || set.rpe > 8 || set.rir === undefined || set.rir < 2)) return null
    return sets.every((set) => set.kg === sets[0].kg) ? sets[0].kg : null
  }
  const first = exposures[0] && qualify(exposures[0])
  const second = exposures[1] && qualify(exposures[1])
  if (block.medicalReady && block.symptomFree && recoveryAllows(state, day.date) && blockStage(state, day) === 'progressive' && first !== null && first !== undefined && first === second) return `Two comparable clean exposures at ${first} ${exercise.unit} meet the rep/RPE/RIR criteria. A small available increase may be considered; return to the bottom of the rep range. Never double the load because of a large dumbbell jump.`
  return 'Add reps first within the range. Consider a small load increase only after all sets reach the top on two comparable clean exposures at the same load, with at least 2 RIR, and medical/recovery gates satisfied. Do not add sets and load together.'
}
export const modifications = [
  'Preserved the complete 84-day source, all 40 source videos, existing dates, holidays and session logs. The new block has a separate log namespace.',
  'Replaced three strength days plus a compulsory mobility day with four balanced strength days and one conditioning/core day: lower Monday/Thursday, upper Tuesday/Friday.',
  'The requested Friday start rotates the calendar, not the weekday split. Four seven-day blocks run 6 Nov-3 Dec; assessment is 4-5 Dec.',
  'Dumbbells and a resistance tube supersede the earlier barbell/pull-up-bar equipment list. Floor bridges replace bench hip thrusts; floor split squats replace elevated Bulgarians. Step-ups are a future substitution only with a load-rated stable platform.',
  'Kept squats, RDLs, rows, presses, bridges, abduction and core patterns. Added reverse lunges, heel walkouts, calf raises, hammer curls and a second hard upper-body exposure.',
  'No overhead triceps extensions, HIIT, compulsory supersets, burnouts, max tests or forced weekly load jumps. Overhead shoulder pressing remains optional and pain-free only.',
  'Replaced automatic week-4 deload with readiness-based progression/holding; repeat the controlled dose or reduce sets by 30-50% when recovery is poor. Unusual symptoms mean stop and seek assessment, not merely deload.',
  'Recorded history is a reference, never an assumed current working weight. Starting loads are deliberately blank because no actual history or dumbbell range was supplied.',
  'Kept source links only for matching movements or recovery functions. Source descriptions are not transcripts; nothing was reverified for current availability.',
]
export const proteinGuide = [
  ['Breakfast', '200 g high-protein curd (8 g/100 g) + 250 ml milk (3.2 g/100 ml)', 24],
  ['Lunch', '150 g tofu (10 g/100 g) + 150 g cooked dal (7 g/100 g)', 25.5],
  ['Snack', 'One isolate serving providing 22 g protein + 40 g roasted chana (20 g/100 g)', 30],
  ['Dinner', '150 g paneer (18 g/100 g)', 27],
] as const
export function assessmentWeights(state: AppState, start: string) {
  return [0, 29].map((offset) => {
    const date = addDays(start, offset)
    const dates = Array.from({ length: 7 }, (_, index) => addDays(date, index - 6))
    return { date, log: state.daily[date], average: weightAverage(state.daily, dates), count: dates.filter((entry) => state.daily[entry]?.weight !== undefined).length }
  })
}
function csvCell(value: unknown): string {
  const text = value === undefined || value === null ? '' : String(value)
  const safe = typeof value === 'string' && /^[\s\uFEFF]*[=+\-@]/.test(text) ? `'${text}` : text
  return `"${safe.replaceAll('"', '""')}"`
}
export function csv(rows: unknown[][]): string { return rows.map((row) => row.map(csvCell).join(',')).join('\r\n') }
export function blockExports(state: AppState) {
  const block = state.recomposition ?? initialBlock()
  const days = blockCalendar(block.startDate)
  const calendar = csv([['Day', 'Date', 'Weekday', 'Week', 'Session', 'Prescription', 'Measures/photos', 'Adapted follow-along video'], ...days.map((day) => [day.day, day.date, formatDate(day.date, { weekday: 'long' }), day.day > 28 ? 'Assessment' : day.week, day.name, blockStage(state, day), [1, 15, 30].includes(day.day) ? `Waist/hips${[1, 30].includes(day.day) ? '; photo' : ''}` : '', followAlongFor(day)?.video.url])])
  const prescriptions = csv([['Day', 'Date', 'Exercise', 'Sets', 'Reps/time', 'Rest', 'RPE', 'RIR', 'Tempo', 'Load rule', 'Easier substitution'], ...days.flatMap((day) => blockCard(day, blockStage(state, day)).map((exercise) => [day.day, day.date, exercise.name, exercise.sets, exercise.reps, exercise.rest, exercise.rpe, exercise.rir, exercise.tempo, loadProgression(state, day, exercise), exercise.substitution]))])
  const daily = csv([['Day', 'Date', 'Morning weight kg', 'Trailing 7-calendar-day average kg', 'Workout outcome', 'Steps', 'Protein g', 'Sleep h', 'Energy 1-5', 'Soreness 0-10', 'Pain 0-10', 'Unusual symptoms', 'Waist in', 'Hips in', 'Photo taken', 'Notes'], ...days.map((day) => {
    const log = state.daily[day.date] ?? {}
    const average = weightAverage(state.daily, Array.from({ length: 7 }, (_, index) => addDays(day.date, index - 6)))
    return [day.day, day.date, log.weight, average, block.sessions[sessionKey(block.startDate, day.day)]?.status, log.steps, proteinForDate(state, day.date), log.sleep, log.energy, log.soreness, log.pain, log.unusualSymptoms, log.waist, log.hips, log.photoTaken, log.notes]
  })])
  const sets = csv([['Day', 'Date', 'Exercise', 'Set/side', 'Actual variation or substitution notes', 'Load unit', 'Kg', 'Reps', 'Seconds', 'RPE', 'RIR'], ...days.flatMap((day) => blockCard(day, blockStage(state, day)).flatMap((exercise) => setRows(exercise).map((row) => {
    const value = block.sessions[sessionKey(block.startDate, day.day)]?.sets[row.key] ?? {}
    return [day.day, day.date, exercise.name, row.label, block.sessions[sessionKey(block.startDate, day.day)]?.variations?.[exercise.id], exercise.unit, value.kg, value.reps, value.seconds, value.rpe, value.rir]
  })))])
  const videos = csv([['Day', 'Date', 'Session', 'Video', 'Channel', 'URL', 'Total video runtime (not a duration target)', 'Use', 'Verified date', 'Verification scope', 'Required adaptations'], ...days.flatMap((day) => {
    const follow = followAlongFor(day)
    return follow ? [[day.day, day.date, day.name, follow.video.exact_title, follow.video.channel, follow.video.url, follow.runtime, follow.portion, follow.video.verified_date, 'Public availability, title, channel, runtime, embed flag and official description checked via YouTube API; not a frame-by-frame audit. Availability may change.', [...followAlongRules, ...follow.instructions].join(' ')]] : []
  })])
  return { calendar, prescriptions, daily, sets, videos }
}
export function blockTodayIndex(start: string, today: string): number { return Math.max(0, Math.min(29, dayDifference(start, today))) }
export function blockRecorded(state: AppState, day: BlockDay): boolean {
  const block = state.recomposition ?? initialBlock()
  return hasRecordedWorkout(block.sessions[sessionKey(block.startDate, day.day)])
}

export function blockReport(state: AppState): string {
  const block = state.recomposition ?? initialBlock()
  const days = blockCalendar(block.startDate)
  const escape = (value: unknown) => String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
  const cell = (value: unknown) => typeof value === 'string' && /^https:\/\/www\.youtube\.com\/watch\?v=[A-Za-z0-9_-]{11}$/.test(value) ? `<a href="${escape(value)}">${escape(value)}</a>` : escape(value)
  const table = (headers: string[], rows: unknown[][]) => `<table><thead><tr>${headers.map((header) => `<th>${escape(header)}</th>`).join('')}</tr></thead><tbody>${rows.map((row) => `<tr>${row.map((value) => `<td>${cell(value)}</td>`).join('')}</tr>`).join('')}</tbody></table>`
  const safety = 'Medical assessment has not been assumed. Keep the controlled dose until appropriate assessment/advice, symptom-free status, clean prior training and recovery permit progression. Do not train through pain or unusual breathlessness/leg fatigue. Chest pain, fainting or severe breathlessness at rest need urgent care. No max tests, HIIT or failure training.'
  const calendar = table(['Day', 'Date', 'Session', 'Stage'], days.map((day) => [day.day, day.date, day.name, blockStage(state, day)])) + '<h3>Adapted full-session follow-alongs</h3><p>Use during the prescribed workout, not in addition. Public metadata/description checked 6 November 2026; no frame-by-frame audit. Video duration is not your training target. Rest and measurement-only days have no compulsory video.</p>' + table(['Day', 'Session', 'Video / channel', 'URL', 'Full runtime', 'Required adaptations'], days.flatMap((day) => {
    const follow = followAlongFor(day)
    return follow ? [[day.day, follow.portion, `${follow.video.exact_title} / ${follow.video.channel}`, follow.video.url, follow.runtime, [...followAlongRules, ...follow.instructions].join(' ')]] : []
  }))
  const prescriptions = days.map((day) => `<section><h3>Day ${day.day}: ${escape(day.date)} - ${escape(day.name)}</h3>${table(['Exercise', 'Sets', 'Reps/time', 'Rest', 'RPE / RIR', 'Tempo', 'Progression', 'Easier option'], blockCard(day, blockStage(state, day)).map((exercise) => [exercise.name, exercise.sets, exercise.reps, exercise.rest, `${exercise.rpe} / ${exercise.rir}`, exercise.tempo, loadProgression(state, day, exercise), exercise.substitution]))}<p>${day.kind === 'conditioning' ? '10-15 minutes comfortable walking/marching at conversational RPE 3-4, plus the core card. After assessment and good recovery, 15-25 minutes may be considered. Do not add intervals or sacrifice strength recovery.' : day.kind === 'recovery' ? 'Optional gentle yoga/mobility or comfortable walking at RPE 2-3. Rest is equally valid.' : day.kind === 'rest' ? 'Complete rest: no step quota or make-up session.' : day.kind === 'assessment' ? 'Morning measurements/photo and recovery/nutrition review. No fatigue test.' : '5-8 minute easy warm-up and 1-2 light rehearsal sets. Work sets count once; no video rounds in addition. Cap at about 45-60 minutes; stop sooner if needed.'}</p>${sourceReferences(day).map((video) => `<p><a href="${escape(video.url)}">${escape(video.exact_title)}</a> - original catalogue record checked ${escape(video.verified_date)}; see the follow-along table for any newer checks and required adaptations. ${escape(video.confirmed_exercises_and_limits)}</p>`).join('')}</section>`).join('')
  const volume = table(['Muscle', 'Controlled weekly baseline', 'Conditional week 2', 'Conditional week 3', 'Conditional week 4'], muscleGroups.map((muscle) => [muscle, weeklyVolume(1, block.startDate, 'controlled')[muscle], ...[2, 3, 4].map((week) => weeklyVolume(week, block.startDate, 'progressive')[muscle])]))
  const progression = table(['Major lift', 'Reps', 'Load unit', 'W1 sets', 'W2 conditional sets', 'W3 conditional sets', 'W4 conditional sets'], overloadTable(block.startDate).map((row) => [row.exercise.name, row.exercise.reps, row.exercise.unit, ...row.weeks]))
  const performance = table(['Lift', 'First recorded set', 'Last equal-load/same-side set'], blockPerformance(state).map(({ id, first, last }) => [blockExercises[id].name, ...[first, last].map((entry) => entry ? `Day ${entry.day.day}, ${entry.row}: ${entry.set.kg} ${blockExercises[id].unit}, ${entry.set.reps} reps, RPE ${entry.set.rpe ?? 'unknown'}, RIR ${entry.set.rir ?? 'unknown'}` : 'No comparable record')]))
  const tracker = table(['Day', 'Date', 'Weight kg', 'Steps', 'Protein g', 'Sleep h', 'Energy', 'Soreness', 'Pain', 'Symptoms', 'Outcome'], days.map((day) => {
    const log = state.daily[day.date] ?? {}
    return [day.day, day.date, log.weight, log.steps, proteinForDate(state, day.date), log.sleep, log.energy, log.soreness, log.pain, log.unusualSymptoms, block.sessions[sessionKey(block.startDate, day.day)]?.status]
  }))
  const measures = assessmentWeights(state, block.startDate)
  const assessment = table(['Metric', 'Day 1', 'Day 30'], [
    ['Morning weight kg', measures[0].log?.weight, measures[1].log?.weight],
    ['Trailing 7-calendar-day average kg', measures[0].average, measures[1].average],
    ['Waist inches', measures[0].log?.waist, measures[1].log?.waist],
    ['Hips inches', measures[0].log?.hips, measures[1].log?.hips],
    ['Photo recorded (stored separately)', measures[0].log?.photoTaken, measures[1].log?.photoTaken],
    ['Sleep hours', measures[0].log?.sleep, measures[1].log?.sleep],
    ['Energy 1-5', measures[0].log?.energy, measures[1].log?.energy],
    ['Soreness 0-10', measures[0].log?.soreness, measures[1].log?.soreness],
    ['Pain 0-10', measures[0].log?.pain, measures[1].log?.pain],
    ['Unusual symptoms', measures[0].log?.unusualSymptoms, measures[1].log?.unusualSymptoms],
  ]) + performance
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>DayStrong 30-day block</title><style>body{font:15px/1.5 system-ui;margin:30px;color:#172d29}table{border-collapse:collapse;width:100%;font-size:12px;margin:15px 0}th,td{border:1px solid #ccc;padding:7px;text-align:left}section{break-inside:avoid}h1,h2,h3{line-height:1.2}@media print{body{margin:12mm}a{color:inherit}table{font-size:10px}}</style><body><h1>30-Day Progressive Recomposition Block</h1><p>${escape(block.startDate)} to ${escape(days[29].date)}. Dumbbells and resistance tube only. The 84-day programme is preserved separately; do not stack both programmes.</p><h2>Safety and load selection</h2><p>${safety}</p><p>No actual history was supplied during design. Recorded references, if present on this device, are not assumed current weights. Warm up and find an appropriately light working load; do not perform a strength test. RPE 6-7 is approximately 3-4 RIR; later RPE 7-8 is approximately 2-3 RIR. Core stops before form or breathing fails.</p><h2>1. Complete calendar</h2>${calendar}<h2>2. Every training-day prescription</h2>${prescriptions}<h2>3. Progressive overload</h2>${progression}<p>Double progression: all prescribed sets reach the top of the range at the same load on two comparable clean exposures, at least 2 RIR, before a small available increase. Never increase sets and load together. Tube colours are not kilograms; inspect tubes and use only manufacturer-rated attachments, never improvised door anchors.</p><h2>4. Weekly muscle-group volume</h2>${volume}<p>Working sets, not warm-ups; one unilateral set per side counts as one set per muscle, not two. Compound sets appear under each intended primary target; totals cannot be summed into unique session sets or assumed equal stimulus. Pressing also contributes indirect triceps/front-delt work; rows contribute indirect biceps/rear-delt work. These are planned counts, not evidence of recovery. Hold the baseline if gates are not met.</p><h2>5. Vegetarian protein guide</h2>${table(['Meal', 'Example with explicit protein assumptions', 'Protein g'], proteinGuide.map((row) => [...row]))}<p>Example total 106.5 g/day, not a measured diet. Use actual labels/USDA diary values; paneer, tofu and curd vary. Include appropriate vegetables (no onion/cabbage), grains, fruit and fats. No eggs, fasting or aggressive calorie restriction. Waist change comes from sustainable overall energy balance, not spot reduction; 30 days cannot guarantee visible hypertrophy or a particular weight/waist change.</p><p>Walking: reported baseline 5,000-6,000/day. Start near your actual comfortable baseline, split into short walks. After assessment and a well-recovered week, consider only 250-500 extra daily steps, or hold. No Sunday quota. Sleep 7-9 hours. Soreness 7+/10, pain, unusual symptoms or very low energy mean hold/reduce training and seek advice where needed.</p><h2>6. Daily tracker</h2>${tracker}<p>The separate set-log CSV records every set, actual variation, kg/unit, reps/time, RPE and RIR. Missing values remain missing, not zero.</p><h2>7. Day 1 vs Day 30 assessment</h2>${assessment}<p>Waist/hips: Days 1, 15 and 30 at the same landmark, normal exhale and consistent conditions. Photos: Days 1 and 30, consistent lighting/pose/distance, stored only in your own photo library. Day 29 repeats the starting weekday session at controlled dose: compare clean equal-load reps/RPE, not a max or AMRAP. Other lifts compare their first and final actually logged comparable exposures; do not invent Day 1 lower-body records.</p><h2>8. Changes from the original</h2><ul>${modifications.map((item) => `<li>${escape(item)}</li>`).join('')}</ul></body></html>`
}
