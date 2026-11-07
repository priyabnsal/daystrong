import { useEffect, useRef, useState } from 'react'
import type { ChangeEvent, FormEvent } from 'react'
import { Activity, ArrowDownToLine, ArrowRight, ArrowUpRight, CalendarDays, Check, CheckCircle2, ChevronLeft, ChevronRight, CircleDashed, Clock3, Dumbbell, Flame, Heart, House, Info, Leaf, Library, LockKeyhole, Moon, MoreHorizontal, RotateCcw, Search, Settings2, ShieldCheck, Sparkles, Sun, Target, TrendingUp, Upload, Utensils, WifiOff, Zap } from 'lucide-react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { DailyForm, ExerciseLog, Modal, VideoCard, VideoPlayer } from './components'
import type { Commit } from './components'
import { useAppStorage, useLocalDate, useOnline, useRestTimer, useSystemDark } from './hooks'
import type { RestTimer } from './hooks'
import { SessionNotes, WorkoutMode } from './WorkoutMode'
import { ProgressInsights } from './ProgressInsights'
import { WeightTracker } from './WeightTracker'
import { CalendarSwap } from './CalendarSwap'
import { HolidayPlanner } from './HolidayPlanner'
import { NotificationCenter, NotificationPreferences } from './NotificationCenter'
import { SavedWorkoutLibrary } from './SavedWorkoutLibrary'
import { RecompositionBlock } from './RecompositionBlock'
import { CalisthenicsBlock } from './CalisthenicsBlock'
import { calisthenicsLibrary, initialCalisthenics } from './calisthenics'
import { initialBlock } from './recomposition'
import type { SavedWorkout } from './savedWorkouts'
import { nutritionSummary } from './nutrition'
import Nutrition from './NutritionDiary'
import { addDays, category, colorFor, dayDifference, formatDate, isISODate, isRequired, plannedSchedule, PLAYLIST_URL, scheduleIndex, sessionKey, shortSession, strengthCard, videoById, videos } from './program'
import type { PlaybackVideo, Video, Workout } from './program'
import { BACKUP_LIMIT, createBackup, downloadText, hasRecordedWorkout, parseBackup, statusLabel, weightAverage, workoutStatus } from './storage'
import type { AppState, WorkoutStatus } from './storage'
import './App.css'

type Tab = 'Today' | 'Plan' | 'Library' | 'Progress' | 'Nutrition'
interface InstallEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}
function isInstallEvent(event: Event): event is InstallEvent {
  return 'prompt' in event && typeof event.prompt === 'function' && 'userChoice' in event
}

function Today({ day, state, commit, play, today, previous, next, goToday, timer, openNutrition, openHolidays }: { day: Workout; state: AppState; commit: Commit; play: (video: Video) => void; today: string; previous?: () => void; next?: () => void; goToday: () => void; timer: RestTimer; openNutrition: () => void; openHolidays: () => void }) {
  const key = sessionKey(state.startDate, day.day)
  const session = state.sessions[key] ?? { sets: {} }
  const status = workoutStatus(session)
  const done = status === 'complete'
  const exercises = strengthCard(day)
  const rest = day.ids.length === 0
  const isToday = day.date === today
  const before = dayDifference(today, state.startDate) > 0
  const current = plannedSchedule(state)
  const finished = today > current[current.length - 1].date
  const weekDays = current.filter((entry) => entry.training_week === day.training_week)
  const originalDate = addDays(state.startDate, day.day - 1)
  const moved = originalDate !== day.date
  const completedThisWeek = weekDays.filter((entry) => !entry.optional && entry.ids.length && workoutStatus(state.sessions[sessionKey(state.startDate, entry.day)]) === 'complete').length
  const mainVideo = videoById.get(day.ids.find((id) => id !== 'c0VxUFHdYzs') ?? '')
  function recordStatus(next: WorkoutStatus, recordedAt: string) {
    const updated = { ...session, status: next }
    if (next === 'complete') updated.completedAt = recordedAt
    else delete updated.completedAt
    commit({ ...state, sessions: { ...state.sessions, [key]: updated } })
  }
  return <>
    <div className="page-heading"><div><p className="eyebrow">{isToday ? formatDate(today, { weekday: 'long', month: 'long', day: 'numeric' }) : before ? 'Your programme starts soon' : finished ? 'Your programme, ready to revisit' : 'Workout preview'}</p><h1>{isToday ? 'Make time for you.' : before ? 'Your next chapter.' : shortSession(day)}</h1><p className="subtitle">{isToday ? 'A little stronger. One session at a time.' : before ? `Starts ${formatDate(state.startDate, { weekday: 'long', day: 'numeric', month: 'long' })}. No catching up needed.` : 'Browse freely. Your plan stays in calendar order.'}</p></div><div className="heading-stamp"><Sparkles size={25} /><span>YOUR<br />OWN PACE</span></div></div>
    <WeightTracker state={state} commit={commit} today={today} />
    <div className="nutrition-shortcut"><span><Utensils size={17} /> Food diary for {formatDate(today)}</span><button className="button secondary" onClick={openNutrition}>Track nutrition <ArrowRight size={16} /></button></div>
    {isRequired(day) && !hasRecordedWorkout(state.sessions[key]) && <div className="calendar-quick-action"><button className="button secondary" onClick={openHolidays}><CalendarDays size={17} /> Unavailable for this workout?</button></div>}
    {state.flexible?.[state.startDate] && <p className="callout flexible-workout-note">{state.flexible[state.startDate].unavailable.includes(day.date) ? 'This date is marked unavailable. Its recorded workout history is preserved; no retry or extra workout is required.' : 'Flexible dates are active. Training-week numbers follow the original workouts, not elapsed calendar weeks. After a break, choose weights by readiness, not by the date.'}</p>}
    <section className={`hero-card ${colorFor(day)}`}>
      <div className="hero-top"><span className="hero-tag"><span className="live-dot" /> {day.optional ? 'OPTIONAL SESSION' : rest ? 'RECOVERY COUNTS TOO' : isToday ? "TODAY'S FOCUS" : 'PLANNED SESSION'}</span><span className="hero-day">{moved ? 'SESSION' : 'DAY'} {String(day.day).padStart(2, '0')} / 84</span></div>
      <div className="hero-body"><div><p className="hero-week">Training week {day.training_week} &middot; {day.phase}{moved && <> &middot; moved from {formatDate(originalDate)}</>}</p><h2>{shortSession(day)}</h2><p>{rest ? 'Let recovery do its work. No make-up workouts, core requirement or step quota today.' : day.weekday === 'Monday' ? 'Strong legs, grounded core. This session keeps upper-body work light; preserve recovery around your upper-body day.' : day.weekday === 'Wednesday' ? 'Build your foundation. Controlled hinges, squats and glute work.' : day.weekday === 'Tuesday' ? 'Build strength through your back, shoulders, chest and arms.' : day.weekday === 'Thursday' ? 'Create space to move. Gentle mobility, steady breath and core control.' : day.optional ? 'A gentle invitation, never another obligation. Rest is equally valid.' : 'Find a comfortable rhythm. Low impact, no weights, no punishment.'}</p><div className="hero-metrics">{!rest && <><span><Clock3 size={16} /> {day.minutes.replace(' (optional)', '')} min</span><span><Target size={16} /> RPE {day.rpe}</span></>}<span><CalendarDays size={16} /> {formatDate(day.date)}</span></div></div><div className="hero-symbol" aria-hidden="true">{rest ? <Leaf /> : day.weekday === 'Thursday' || day.optional ? <Heart /> : day.weekday === 'Friday' ? <Activity /> : <Dumbbell />}</div></div>
      <div className="hero-bottom"><span>{done ? <><CheckCircle2 size={17} /> Session completed</> : rest ? <><Leaf size={17} /> No workout required</> : <><CircleDashed size={17} /> {completedThisWeek} of 5 required sessions {state.flexible?.[state.startDate] ? 'in this training block' : 'this week'}</>}</span>{mainVideo && <button className="button lime" onClick={() => play(mainVideo)}><span>Start session</span><ArrowUpRight size={18} /></button>}</div>
    </section>
    <div className="day-navigation"><button className="icon-button" disabled={!previous} onClick={previous} aria-label="Previous workout day"><ChevronLeft size={20} /></button><span><strong>{formatDate(day.date, { weekday: 'long' })}</strong><small>{formatDate(day.date, { day: 'numeric', month: 'long' })}</small></span><button className="text-button" onClick={goToday}>Today</button><button className="icon-button" disabled={!next} onClick={next} aria-label="Next workout day"><ChevronRight size={20} /></button></div>
    {!rest && <WorkoutMode day={day} exercises={exercises} mainVideo={mainVideo} state={state} commit={commit} play={play} timer={timer} />}
    <div className="content-columns"><div>
      <div className="section-heading"><h2>{rest ? 'Permission to pause' : 'Your session, in order'}</h2><span className="muted small">{rest ? 'Rest day' : `${day.ids.length} video${day.ids.length > 1 ? 's' : ''}`}</span></div>
      {rest ? <div className="panel rest-panel"><Leaf size={32} /><h3>Rest is part of the programme.</h3><p>Eat normally, hydrate and get some sleep. You do not need to earn your rest day.</p></div> : <div className="video-stack">{day.ids.map((id, index) => {
        const video = videoById.get(id)
        return video ? <VideoCard key={id} video={video} index={index} play={() => play(video)} /> : <p role="alert" key={id}>A programme video is missing: {id}</p>
      })}</div>}
      <div className="panel session-notes"><div className="section-heading"><h3><Info size={17} /> Your coaching notes</h3></div><p>{day.notes}</p>{exercises.length > 0 && <p className="callout"><strong>Your card takes priority.</strong> Video sets count toward the targets below, not in addition. Pause for rest, skip surplus rounds and fill missing patterns. Stop by 60 minutes.</p>}</div>
      {exercises.length > 0 && <section className="strength-section"><div className="section-heading"><h2>Lift with intention.</h2><span className="small muted">Tap an exercise to log</span></div><p className="section-intro">Track actual weights, reps and effort. RPE 7 = about 3 clean reps left; RPE 8 = about 2.</p>{exercises.map((exercise) => <ExerciseLog key={`${key}-${exercise.id}`} day={day} exercise={exercise} state={state} commit={commit} />)}</section>}
      <SessionNotes day={day} state={state} commit={commit} />
      <section className="panel workout-tracker" aria-label="Workout tracker">
        <div className="section-heading"><h2>How did today go?</h2><span className={`status-tag ${status ?? ''}`} role="status">{statusLabel(status)}</span></div>
        <p>Record this day's outcome. Rest and missed days stay visible without changing your schedule.</p>
        <div className="status-choices">{([{ value: 'complete', label: 'Complete', icon: CheckCircle2 }, { value: 'rest', label: 'Rest day', icon: Leaf }, { value: 'not-done', label: 'Not done', icon: CircleDashed }] as const).map(({ value, label, icon: Icon }) => <button key={value} className={status === value ? `selected ${value}` : ''} onClick={() => recordStatus(value, new Date().toISOString())} aria-pressed={status === value}><Icon size={20} /><span>{label}</span></button>)}</div>
        {status === 'rest' && <p className="fine-print">Rest recorded. It does not count toward completed workout sessions. Resume the next calendar day; no doubling up.</p>}
      </section>
    </div><aside>
      <div className="panel weekly-focus"><span className="eyebrow"><TrendingUp size={14} /> {state.flexible?.[state.startDate] ? "THIS TRAINING BLOCK'S INTENTION" : "THIS WEEK'S INTENTION"}</span><h3>{day.weekly_focus}</h3><p>{day.progression}</p>{[4, 8].includes(day.training_week) && <span className="tag recovery">Deload week: less is the plan</span>}<details><summary>How to progress</summary><p>Build from the bottom of the rep range. When every set reaches the top with at least two clean reps left on two comparable exposures, increase the smallest safe load and return to the bottom. Do not increase load when technique deteriorates or pain occurs.</p><p>The full-body session's light upper sets do not qualify an upper-body strength load increase. Tube labels do not equal actual resistance; use only rated, secure anchors.</p></details></div>
      <div className="panel checkin-card"><div className="section-heading"><h3>Small habits, big picture.</h3><LockKeyhole size={17} /></div><p className="small muted">Private check-in for {formatDate(day.date)}.</p><DailyForm key={`${day.date}-${state.startDate}`} date={day.date} value={state.daily[day.date] ?? {}} mealProtein={state.nutrition?.[day.date]?.length ? nutritionSummary(state, day.date).protein : undefined} save={(value) => commit({ ...state, daily: { ...state.daily, [day.date]: value } })} /></div>
    </aside></div>
  </>
}

function Plan({ days, state, choose, today, commit, holidayDate }: { days: Workout[]; state: AppState; choose: (index: number) => void; today: string; commit: Commit; holidayDate?: string }) {
  const [week, setWeek] = useState(days[scheduleIndex(days, today)].training_week)
  const selected = days.filter((day) => day.training_week === week)
  return <>
    <div className="page-heading"><div><p className="eyebrow">{state.flexible?.[state.startDate] ? 'YOUR FLEXIBLE TRAINING ROADMAP' : 'YOUR 12-WEEK ROADMAP'}</p><h1>Consistency, by design.</h1><p className="subtitle">Three phases. Clear recovery. No morning guesswork.</p></div><CalendarDays className="page-icon" /></div>
    <HolidayPlanner key={state.startDate} state={state} commit={commit} today={today} initialDate={holidayDate} />
    <CalendarSwap days={days} state={state} commit={commit} today={today} />
    <div className="phase-strip">{['Foundation', 'Progressive overload', 'Strength & definition'].map((name, index) => <button key={name} onClick={() => setWeek(index * 4 + 1)} className={Math.floor((week - 1) / 4) === index ? 'active' : ''}><small>WEEKS {index * 4 + 1}-{index * 4 + 4}</small><strong>{name}</strong></button>)}</div>
    <div className="week-tabs" aria-label="Training week">{Array.from({ length: 12 }, (_, i) => <button key={i} className={week === i + 1 ? 'active' : ''} aria-pressed={week === i + 1} onClick={() => setWeek(i + 1)}>{i + 1}</button>)}</div>
    <div className="section-heading"><h2>Training week {week} <span className="muted">/ {selected[0].weekly_focus}</span></h2><span className="small muted">{formatDate(selected[0].date)} - {formatDate(selected[selected.length - 1].date)}</span></div>
    <div className="plan-list">{selected.map((day) => {
      const status = workoutStatus(state.sessions[sessionKey(state.startDate, day.day)])
      const done = status === 'complete'
      const moved = day.date !== addDays(state.startDate, day.day - 1)
      return <button className={`plan-day ${day.date === today ? 'is-today' : ''}`} key={day.day} data-session={day.day} onClick={() => choose(days.indexOf(day))}>
        <span className="date-block"><small>{formatDate(day.date, { weekday: 'short' }).toUpperCase()}</small><strong>{formatDate(day.date, { day: 'numeric' })}</strong></span>
        <span className={`day-type ${status ?? colorFor(day)}`}>{done ? <Check size={21} /> : status === 'rest' ? <Leaf size={21} /> : status === 'not-done' ? <CircleDashed size={21} /> : day.ids.length ? day.weekday === 'Friday' ? <Activity size={21} /> : day.weekday === 'Thursday' || day.optional ? <Leaf size={21} /> : <Dumbbell size={21} /> : <Heart size={21} />}</span>
        <span className="plan-info"><span className="eyebrow">{moved ? 'SESSION' : 'DAY'} {day.day}{day.date === today ? ' / TODAY' : ''}</span><strong>{shortSession(day)}</strong><small>{day.ids.length ? `${day.minutes} min` : 'Complete rest'}{day.optional ? ' - not compulsory' : ''}{status ? ` / ${statusLabel(status)}` : ''}{moved ? ` / moved from ${formatDate(addDays(state.startDate, day.day - 1))}` : ''}</small></span><ChevronRight size={18} />
      </button>
    })}</div>
    <div className="panel quiet-note"><ShieldCheck /><p>{state.flexible?.[state.startDate] ? 'Holiday Mode keeps original training blocks and prescriptions. Dates without a scheduled workout are recovery or unavailable days, not missed sessions. Sunday stays rest; Saturday can hold catch-up without a compulsory sixth session.' : state.calendar?.[state.startDate] ? 'Custom dates are active. Session prescriptions and training-week groups stay attached to their original workouts. Preserve recovery between hard sessions; do not double up to catch up.' : "Monday's upper work is light; Tuesday is the hard upper day. Saturday is optional, Sunday is off. Missed a day? Resume the calendar without doubling up."}</p></div>
  </>
}

function VideoLibrary({ state, commit, play }: { state: AppState; commit: Commit; play: (video: PlaybackVideo | SavedWorkout) => void }) {
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('All')
  const [collection, setCollection] = useState<'programme' | 'calisthenics'>('programme')
  const matches = videos.filter((video) => (filter === 'All' || category(video) === filter) && `${video.exact_title} ${video.channel} ${video.target}`.toLowerCase().includes(search.toLowerCase()))
  const skillMatches = calisthenicsLibrary(state.calisthenics?.startDate).filter((profile) => (filter === 'All' || (filter === 'Lessons' ? profile.format === 'tutorial' : profile.format === 'follow-along')) && `${profile.video.exact_title} ${profile.video.channel} ${profile.video.target} ${profile.sessions.join(' ')}`.toLowerCase().includes(search.toLowerCase()))
  function chooseCollection(next: 'programme' | 'calisthenics') { setCollection(next); setSearch(''); setFilter('All') }
  return <>
    <div className="page-heading"><div><p className="eyebrow">{collection === 'calisthenics' ? 'CALISTHENICS / ALL PROGRAMME VIDEO RESOURCES' : '40 VERIFIED WORKOUTS'}</p><h1>Find your next move.</h1><p className="subtitle">Play any workout. Keep today's prescription in mind.</p></div><Library className="page-icon" /></div>
    <div className="filter-tabs" role="group" aria-label="Library collection"><button className={collection === 'programme' ? 'active' : ''} aria-pressed={collection === 'programme'} onClick={() => chooseCollection('programme')}>Programme videos</button><button className={collection === 'calisthenics' ? 'active' : ''} aria-pressed={collection === 'calisthenics'} onClick={() => chooseCollection('calisthenics')}>Calisthenics workouts</button></div>
    <label className="search-field"><Search size={20} /><input type="search" aria-label="Search workouts" placeholder="Search workouts, trainers or muscle groups..." value={search} onChange={(event) => setSearch(event.target.value)} /></label>
    {collection === 'programme' ? <>
    <SavedWorkoutLibrary state={state} commit={commit} search={search} play={play} />
    <div className="filter-tabs" aria-label="Programme video category">{['All', 'Strength', 'Yoga', 'Cardio', 'Core', 'Warm-up'].map((item) => <button key={item} className={filter === item ? 'active' : ''} onClick={() => setFilter(item)} aria-pressed={filter === item}>{item}</button>)}</div>
    <div className="section-heading"><h2>Your workout library</h2><span className="small muted">{matches.length} videos</span></div>
    {matches.length ? <div className="library-grid">{matches.map((video) => <VideoCard key={video.video_id} video={video} play={() => play(video)} />)}</div> : <div className="panel empty-state"><Search size={30} /><h3>No matching workouts.</h3><p>Try a trainer, muscle group or a different filter.</p><button className="button secondary" onClick={() => { setSearch(''); setFilter('All') }}>Clear filters</button></div>}
    <a className="playlist-link" href={PLAYLIST_URL} target="_blank" rel="noopener noreferrer"><span><strong>Your private YouTube playlist</strong><small>120 entries in programme order. Sign in to its owner account on YouTube.</small></span><ArrowUpRight size={22} /></a>
    </> : <section aria-label="Calisthenics video library"><p className="callout">Every unique video assigned to the 60-day programme, including warm-up, strength, skills, walking and optional recovery. This library is for browsing, not an extra workout. Use Calisthenics → Today for your ordered dose; lessons are not full follow-alongs.</p><div className="filter-tabs" role="group" aria-label="Calisthenics video format">{['All', 'Lessons', 'Follow-alongs'].map((item) => <button key={item} className={filter === item ? 'active' : ''} aria-pressed={filter === item} onClick={() => setFilter(item)}>{item}</button>)}</div><div className="section-heading"><h2>All Calisthenics videos</h2><span className="small muted">{skillMatches.length} videos</span></div>
      {skillMatches.length ? <div className="library-grid">{skillMatches.map((profile) => <article key={profile.video.video_id} className="panel calisthenics-library-card"><p className="eyebrow">{profile.format === 'tutorial' ? 'TECHNIQUE LESSON' : 'ADAPTED FOLLOW-ALONG'}</p><VideoCard video={profile.video} play={() => play({ ...profile.video, playbackGuidance: { format: profile.format, title: 'Calisthenics library reference', instructions: [profile.use, 'Browsing a resource does not change your plan or complete any sets. Use Calisthenics → Today for the actual step order, exercise dose and rest.', 'No extra rounds, finishers, forced negatives or painful loading.'], prescription: [] } })} /><p>{profile.use}</p><p className="fine-print">Used in: {profile.sessions.join('; ')}. Source check: {profile.video.verified_date}; not a frame-by-frame review.</p></article>)}</div> : <div className="panel empty-state"><h3>No matching Calisthenics videos.</h3><p>Try a trainer, skill or a different format.</p><button className="button secondary" onClick={() => { setSearch(''); setFilter('All') }}>Clear filters</button></div>}
    </section>}
  </>
}

function Progress({ state, days, today, commit }: { state: AppState; days: Workout[]; today: string; commit: Commit }) {
  const required = days.filter((day) => !day.optional && day.ids.length)
  const completed = required.filter((day) => workoutStatus(state.sessions[sessionKey(state.startDate, day.day)]) === 'complete').length
  const restCount = days.filter((day) => workoutStatus(state.sessions[sessionKey(state.startDate, day.day)]) === 'rest').length
  const missedCount = days.filter((day) => workoutStatus(state.sessions[sessionKey(state.startDate, day.day)]) === 'not-done').length
  const dates = Array.from({ length: 7 }, (_, index) => addDays(today, index - 6))
  const average = weightAverage(state.daily, dates)
  const records = days.filter((day) => workoutStatus(state.sessions[sessionKey(state.startDate, day.day)]) || Object.keys(state.sessions[sessionKey(state.startDate, day.day)]?.sets ?? {}).length || state.sessions[sessionKey(state.startDate, day.day)]?.notes)
  return <>
    <div className="page-heading"><div><p className="eyebrow">YOUR PACE. YOUR PROGRESS.</p><h1>Stronger than a number.</h1><p className="subtitle">Notice performance, consistency, energy and recovery.</p></div><TrendingUp className="page-icon" /></div>
    <div className="stats-grid"><div className="stat-card"><CheckCircle2 /><span>Required sessions</span><strong>{completed}<small> / 60</small></strong><div className="mini-track"><i style={{ width: `${completed / 60 * 100}%` }} /></div></div><div className="stat-card"><Activity /><span>7-day weight average</span><strong>{average === null ? '--' : average.toFixed(1)}<small> kg</small></strong><small>{dates.filter((date) => state.daily[date]?.weight !== undefined).length} recorded days; blanks excluded</small></div><div className="stat-card"><Dumbbell /><span>Sessions with set logs</span><strong>{records.filter((day) => Object.keys(state.sessions[sessionKey(state.startDate, day.day)]?.sets ?? {}).length > 0).length}</strong><small>Technique and effort count too.</small></div></div>
    <div className="tracker-summary"><span><i className="legend-dot complete" /> {completed} required complete</span><span><i className="legend-dot rest" /> {restCount} rest recorded</span><span><i className="legend-dot not-done" /> {missedCount} not done</span></div>
    <WeightTracker state={state} commit={commit} today={today} graph />
    <ProgressInsights key={state.startDate} state={state} days={days} today={today} />
    <div className="content-columns"><div>
      <section className="panel"><h2>Twelve weeks of showing up.</h2><div className="progress-weeks">{Array.from({ length: 12 }, (_, index) => {
        const block = required.filter((day) => day.training_week === index + 1)
        const count = block.filter((day) => workoutStatus(state.sessions[sessionKey(state.startDate, day.day)]) === 'complete').length
        return <div key={index}><span>W{index + 1}</span><div className="week-dots" aria-label={`Week ${index + 1}: ${count} of 5 completed`}>{block.map((day) => <i key={day.day} title={`${formatDate(day.date, { weekday: 'short', day: 'numeric', month: 'short' })}: ${statusLabel(workoutStatus(state.sessions[sessionKey(state.startDate, day.day)]))}`} className={workoutStatus(state.sessions[sessionKey(state.startDate, day.day)]) ?? ''} />)}</div><small>{count}/5</small></div>
      })}</div></section>
      <section className="panel"><h2>Your training journal</h2>{records.length ? <div className="journal-list">{[...records].reverse().map((day) => {
        const entry = state.sessions[sessionKey(state.startDate, day.day)]
        const sets = Object.entries(entry.sets).filter(([, value]) => Object.values(value).some((number) => number !== undefined))
        const status = workoutStatus(entry)
        return <details key={day.day}><summary><span><strong>{shortSession(day)}</strong><small>{formatDate(day.date)} &middot; {statusLabel(status)} &middot; {sets.length} set/side entries</small></span>{status === 'complete' ? <CheckCircle2 size={19} /> : status === 'rest' ? <Leaf size={19} /> : <MoreHorizontal size={19} />}</summary>{sets.length ? sets.map(([key, set]) => <p className="record-line" key={key}><span>{key.replaceAll('-', ' ')}</span><strong>{set.kg !== undefined ? `${set.kg} kg / ` : ''}{set.reps !== undefined ? `${set.reps} reps` : set.seconds !== undefined ? `${set.seconds} sec` : 'No reps entered'}{set.rpe !== undefined ? ` / RPE ${set.rpe}` : ''}</strong></p>) : <p className="small muted">No sets entered; outcome: {statusLabel(status)}.</p>}{entry.notes && <p className="journal-note">{entry.notes}</p>}</details>
      })}</div> : <p className="section-intro">Completed workouts and saved sets will appear here. Compare the same exercise, load and range of motion over time.</p>}</section>
    </div><aside><div className="panel"><span className="eyebrow"><Target size={14} /> YOUR FOUR ANCHORS</span><h3>Progress beyond the scale.</h3><ul className="habit-list"><li><Dumbbell /><span><strong>Build strength</strong>More controlled reps or load at comparable effort.</span></li><li><Heart /><span><strong>Recover well</strong>7-9 hours sleep and no training through pain.</span></li><li><Flame /><span><strong>Fuel consistently</strong>105-110 g protein; no crash dieting or compensatory fasting.</span></li><li><Leaf /><span><strong>Keep perspective</strong>Consistent waist/hip measurements. Optional photos on days 1, 29, 57 and 84.</span></li></ul></div><div className="panel quiet-note"><LockKeyhole /><p>Logs stay in this browser on this device. They do not sync between phones. Export a backup before clearing site data or changing your hosting address.</p></div></aside></div>
  </>
}

function FlexibleDay({ state, commit, today, days, choose, openNutrition, openHolidays }: { state: AppState; commit: Commit; today: string; days: Workout[]; choose: (index: number) => void; openNutrition: () => void; openHolidays: () => void }) {
  const unavailable = state.flexible?.[state.startDate]?.unavailable.includes(today)
  const next = days.find((day) => day.date > today && isRequired(day))
  return <>
    <div className="page-heading"><div><p className="eyebrow">{formatDate(today, { weekday: 'long', month: 'long', day: 'numeric' })}</p><h1>{unavailable ? 'Life has a place in your plan.' : 'Room to recover.'}</h1><p className="subtitle">{unavailable ? 'Unavailable today. Your pending workouts have their own dates.' : 'No workout is scheduled today. Nothing needs making up today.'}</p></div><Leaf className="page-icon" /></div>
    <section className="panel rest-panel" aria-label="Flexible rest day"><Leaf size={32} /><h2>{unavailable ? 'Unavailable day' : 'Recovery day'}</h2><p>No extra workout, punishment or food compensation required.</p>{next ? <><p className="callout">Next planned workout: <strong>{shortSession(next)}</strong> on {formatDate(next.date, { weekday: 'long', day: 'numeric', month: 'short' })}.</p><button className="button secondary" onClick={() => choose(days.indexOf(next))}>View next workout</button></> : <p>No future required workout is scheduled. Review your programme and recorded progress.</p>}<button className="text-button" onClick={openHolidays}>Manage holidays and plan</button></section>
    <WeightTracker state={state} commit={commit} today={today} />
    <button className="button secondary" onClick={openNutrition}><Utensils size={17} /> Track nutrition</button>
    <section className="panel checkin-card"><h2>Your private check-in</h2><DailyForm key={today} date={today} value={state.daily[today] ?? {}} mealProtein={state.nutrition?.[today]?.length ? nutritionSummary(state, today).protein : undefined} save={(value) => commit({ ...state, daily: { ...state.daily, [today]: value } })} /></section>
  </>
}

function App() {
  const { state, error, blocked, raw, commit, reset } = useAppStorage()
  const today = useLocalDate()
  const online = useOnline()
  const timer = useRestTimer()
  const systemDark = useSystemDark()
  const dark = state.theme === 'dark' || (state.theme !== 'light' && systemDark)
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  }, [dark])
  const days = plannedSchedule(state)
  const [tab, setTab] = useState<Tab>('Today')
  const [selected, setSelected] = useState<number | null>(null)
  const [holidayDate, setHolidayDate] = useState<string | undefined>()
  const [video, setVideo] = useState<PlaybackVideo | SavedWorkout | null>(null)
  const [settings, setSettings] = useState(false)
  const [settingsMessage, setSettingsMessage] = useState('')
  const [dataRevision, setDataRevision] = useState(0)
  const activeProgramme = state.activeProgramme ?? '84'
  const [install, setInstall] = useState<InstallEvent | null>(null)
  const [swError, setSwError] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  const { needRefresh: [needRefresh], offlineReady: [offlineReady, setOfflineReady], updateServiceWorker } = useRegisterSW({
    onRegisterError: (reason) => setSwError(`Offline installation could not be prepared: ${String(reason)}. The online app still works.`),
  })
  useEffect(() => {
    const listener = (event: Event) => { if (isInstallEvent(event)) { event.preventDefault(); setInstall(event) } }
    window.addEventListener('beforeinstallprompt', listener)
    return () => window.removeEventListener('beforeinstallprompt', listener)
  }, [])
  const index = selected === null ? scheduleIndex(days, today) : Math.min(selected, days.length - 1)
  const day = days[index]
  const flexibleRest = Boolean(state.flexible?.[state.startDate] && selected === null && day.date !== today)
  function chooseDay(next: number) { setSelected(next); setTab('Today'); window.scrollTo({ top: 0, behavior: 'instant' }) }
  function navigate(next: Tab) { setTab(next); setHolidayDate(undefined); if (next === 'Today') setSelected(null); window.scrollTo({ top: 0, behavior: 'instant' }) }
  function openHolidays(date: string) { navigate('Plan'); setHolidayDate(date) }
  function chooseProgramme(next: '84' | '30' | 'calisthenics') {
    if (next === activeProgramme) return
    if (commit({ ...state, activeProgramme: next, ...(next === '30' ? { recomposition: state.recomposition ?? initialBlock() } : {}), ...(next === 'calisthenics' ? { calisthenics: state.calisthenics ?? initialCalisthenics(today) } : {}) })) {
      timer.reset(); setSelected(null); setDataRevision((value) => value + 1)
    }
  }
  function changeStart(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const value = new FormData(event.currentTarget).get('startDate')
    if (typeof value !== 'string' || !isISODate(value)) { setSettingsMessage('Choose a valid date.'); return }
    if (value !== state.startDate && !window.confirm('Start a new dated schedule? Existing workout logs remain in backups under the old start date; daily check-ins are kept.')) return
    if (commit({ ...state, startDate: value })) { setSelected(null); setSettingsMessage('Start date saved. Weekday training split preserved.') }
  }
  async function importFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return
    try {
      if (file.size > BACKUP_LIMIT) throw new Error('Choose a DayStrong JSON backup smaller than 5 MB.')
      const next = parseBackup(await file.text())
      if (!window.confirm('Replace this device’s saved app data with the selected backup? Export your current data first if you need it.')) return
      if (commit(next, true)) { setSelected(null); setDataRevision((value) => value + 1); setSettingsMessage('Backup imported. Data is saved on this device.') }
    } catch (reason) {
      setSettingsMessage(reason instanceof Error ? reason.message : 'Could not read the backup. Existing data was not changed.')
    } finally { event.target.value = '' }
  }
  const tabs = [{ name: 'Today' as const, icon: House }, { name: 'Plan' as const, icon: CalendarDays }, { name: 'Library' as const, icon: Library }, { name: 'Progress' as const, icon: TrendingUp }, { name: 'Nutrition' as const, icon: Utensils }]
  return <div className="app-shell">
    <a className="skip-link" href="#main">Skip to content</a>
    <header className="app-header"><button className="brand" onClick={() => navigate('Today')} aria-label="DayStrong home"><span className="brand-mark"><Zap size={24} fill="currentColor" /></span><span>day<strong>strong</strong><small>YOUR PERSONAL WORKOUT SPACE</small></span></button><div className="header-right"><span className="privacy-badge"><LockKeyhole size={13} /> Just for you</span><NotificationCenter key={dataRevision} state={state} commit={commit} blocked={blocked} openToday={() => navigate('Today')} openPlan={() => navigate('Plan')} openSettings={() => { setSettings(true); setSettingsMessage('') }} /><button className="icon-button" aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'} onClick={() => commit({ ...state, theme: dark ? 'light' : 'dark' })}>{dark ? <Sun size={20} /> : <Moon size={20} />}</button><button className="icon-button settings-button" onClick={() => { setSettings(true); setSettingsMessage('') }} aria-label="Settings and backup"><Settings2 size={20} /></button></div></header>
    <nav className="desktop-nav" aria-label="Main navigation">{tabs.map(({ name, icon: Icon }) => <button key={name} onClick={() => navigate(name)} className={tab === name ? 'active' : ''} aria-current={tab === name ? 'page' : undefined}><Icon size={18} />{name}</button>)}<span>{activeProgramme === 'calisthenics' ? 'SKILLS + STRENGTH' : activeProgramme === '30' ? '30 DAYS' : state.flexible?.[state.startDate] ? 'YOUR PACE' : '84 DAYS'} &middot; ONE STRONGER YOU</span></nav>
    <main id="main">
      {!online && <div className="status-banner"><WifiOff size={17} /><span>Offline: plan and logs available. YouTube playback needs internet.</span></div>}
      {error && <div role="alert" className="status-banner error"><Info size={19} /><span>{error} <button className="text-button" onClick={() => setSettings(true)}>Open Settings</button></span></div>}
      <div className="programme-tabs" role="group" aria-label="Workout programme"><button className={activeProgramme === 'calisthenics' ? 'active' : ''} aria-pressed={activeProgramme === 'calisthenics'} onClick={() => chooseProgramme('calisthenics')}>Calisthenics</button><button className={activeProgramme === '30' ? 'active' : ''} aria-pressed={activeProgramme === '30'} onClick={() => chooseProgramme('30')}>30-day block</button><button className={activeProgramme === '84' ? 'active' : ''} aria-pressed={activeProgramme === '84'} onClick={() => chooseProgramme('84')}>Workout 84 days</button></div>
      {swError && <div role="alert" className="status-banner error"><Info size={19} /><span>{swError}</span></div>}
      {needRefresh && <div className="status-banner"><Sparkles size={18} /><span>A new app version is ready. Save open forms before updating.</span><button className="text-button" onClick={() => { void updateServiceWorker(true) }}>Update</button></div>}
      {offlineReady && <div className="status-banner good offline-ready-notice" role="status"><ShieldCheck size={18} /><span>Your app shell is ready offline. Videos still need internet.</span><button className="icon-button" aria-label="Dismiss offline notice" onClick={() => setOfflineReady(false)}><Check size={17} /></button></div>}
      {(tab !== 'Today' || !day.ids.length || flexibleRest) && timer.phase !== 'idle' && <div className="status-banner" role={timer.phase === 'finished' ? 'status' : undefined}><Clock3 size={18} /><span>{timer.phase === 'finished' ? 'Rest complete. Continue only when ready.' : `Rest timer: ${timer.display}${timer.phase === 'paused' ? ' (paused)' : ''}`}</span><button className="text-button" onClick={() => { timer.reset() }}>Reset timer</button></div>}
      {activeProgramme === '30' && (tab === 'Today' || tab === 'Plan' || tab === 'Progress') && <RecompositionBlock key={`${tab}/${dataRevision}`} view={tab} state={state} commit={commit} today={today} play={setVideo} />}
      {activeProgramme === 'calisthenics' && (tab === 'Today' || tab === 'Plan' || tab === 'Progress') && <CalisthenicsBlock key={`${tab}/${dataRevision}`} view={tab} state={state} commit={commit} today={today} play={setVideo} />}
      {activeProgramme === '84' && tab === 'Today' && (flexibleRest ? <FlexibleDay key={`${state.startDate}/${today}/${dataRevision}`} state={state} commit={commit} today={today} days={days} choose={chooseDay} openNutrition={() => navigate('Nutrition')} openHolidays={() => openHolidays(today)} /> : <Today key={`${state.startDate}/${day.day}/${dataRevision}`} day={day} state={state} commit={commit} play={setVideo} today={today} previous={index > 0 ? () => chooseDay(index - 1) : undefined} next={index < days.length - 1 ? () => chooseDay(index + 1) : undefined} goToday={() => setSelected(null)} timer={timer} openNutrition={() => navigate('Nutrition')} openHolidays={() => openHolidays(day.date)} />)}
      {activeProgramme === '84' && tab === 'Plan' && <Plan key={`${state.startDate}/${dataRevision}`} days={days} state={state} choose={chooseDay} today={today} commit={commit} holidayDate={holidayDate} />}
      {tab === 'Library' && <VideoLibrary key={dataRevision} state={state} commit={commit} play={setVideo} />}
      {activeProgramme === '84' && tab === 'Progress' && <Progress key={`${state.startDate}/${dataRevision}`} state={state} days={days} today={today} commit={commit} />}
      {tab === 'Nutrition' && <Nutrition key={dataRevision} state={state} commit={commit} today={today} />}
      <footer className="page-footer"><span><Leaf size={15} /> Progress, not punishment.</span><span>Local data. Real rest. Your own pace.</span></footer>
    </main>
    <nav className="mobile-nav" aria-label="Mobile navigation">{tabs.map(({ name, icon: Icon }) => <button key={name} className={tab === name ? 'active' : ''} aria-current={tab === name ? 'page' : undefined} onClick={() => navigate(name)}><Icon size={21} /><span>{name}</span></button>)}</nav>
    {video && <VideoPlayer key={'videoId' in video ? video.videoId : video.video_id} video={video} online={online} close={() => setVideo(null)} />}
    {settings && <Modal title="Your space, your settings" close={() => setSettings(false)}>
      <div className="settings-content"><div className="privacy-note"><ShieldCheck size={24} /><div><strong>Private by design, local by choice.</strong><p>No account or cloud database. Logs stay in this browser; clearing site data removes them. Hosting the app later does not automatically sync your data.</p></div></div>
        <section><h3>Appearance</h3><label><span>Colour theme</span><select value={state.theme ?? 'system'} onChange={(event) => {
          const theme = event.target.value
          if (theme === 'system' || theme === 'light' || theme === 'dark') {
            if (!commit({ ...state, theme })) setSettingsMessage('Theme not saved. See the storage message at the top.')
          }
        }}><option value="system">Follow phone or computer</option><option value="light">Light</option><option value="dark">Dark</option></select></label><p className="fine-print">The sun or moon in the header switches instantly. Your preference stays on this device and is included in backups.</p></section>
        <NotificationPreferences key={dataRevision} state={state} commit={commit} />
        <section><h3>Install on your phone</h3><p><strong>iPhone:</strong> open the eventual HTTPS app address in Safari, use Share (or More) &rarr; Add to Home Screen, then Open as Web App if offered.</p><p><strong>Android:</strong> open the HTTPS address in Chrome and choose Install app / Add to Home screen.</p>{install && <button className="button primary full" onClick={async () => { await install.prompt(); const choice = await install.userChoice; setSettingsMessage(choice.outcome === 'accepted' ? 'Installation accepted. Follow your browser’s instructions.' : 'Installation dismissed. You can try again from your browser menu.'); setInstall(null) }}><ArrowDownToLine size={17} /> Install DayStrong</button>}<p className="callout small"><strong>Local preview is on this computer.</strong> A phone cannot use this computer's localhost address. Phone installation needs a reachable HTTPS host, such as a later Azure deployment. LAN HTTP is not enough for full PWA installation/offline support.</p></section>
        <section><h3>84-day programme start date</h3><form className="start-form" onSubmit={changeStart}><label><span>Start date</span><input name="startDate" type="date" defaultValue={state.startDate} required /></label><button className="button secondary" type="submit">Save date <ArrowRight size={16} /></button></form><p className="fine-print">This changes only the 84-day schedule. Set the separate 30-day start in its Plan tab. The Monday-Sunday split is preserved for any start date. Previous logs remain in exports; daily health check-ins stay on their actual dates.</p></section>
        <section><h3>Backup &amp; move devices</h3><p>Export from one phone and import on the other. There is no automatic sync. Backups contain your personal fitness logs; keep them somewhere private.</p><div className="backup-buttons"><button className="button secondary" disabled={blocked} onClick={() => downloadText(createBackup(state), `daystrong-backup-${today}.json`)}><ArrowDownToLine size={17} /> Export backup</button><button className="button secondary" onClick={() => inputRef.current?.click()}><Upload size={17} /> Import backup</button></div><input hidden ref={inputRef} type="file" accept=".json,application/json" onChange={(event) => { void importFile(event) }} />{blocked && raw !== null && <button className="button secondary full" onClick={() => downloadText(raw, `daystrong-recovery-${today}.txt`, 'text/plain')}>Export unreadable recovery file</button>}</section>
        <section><h3>Safety, fuel &amp; recovery</h3><p>No spot-fat-loss claims and no compulsory HIIT. Aim for 105-110 g protein from foods you eat: paneer, soy, moong, rajma, curd, milk or protein powder. Eggs, onion and cabbage are not required. Eat sustainably and sleep 7-9 hours.</p><p>Stop for pain or unusual symptoms. Persistent disproportionate breathlessness or early leg fatigue needs medical assessment before increasing intensity; chest pain, fainting or severe breathlessness at rest needs urgent care. Replace overhead triceps work with close-grip floor presses.</p></section>
        <a className="button secondary full" href={PLAYLIST_URL} target="_blank" rel="noopener noreferrer">Open your private playlist <ArrowUpRight size={17} /></a>
        <button className="button danger full" onClick={() => { if (window.confirm('Delete only DayStrong progress from this browser? This cannot be undone. Export a backup first.')) { if (reset()) { setSelected(null); setDataRevision((value) => value + 1); setSettingsMessage('DayStrong data cleared from this browser.') } } }}><RotateCcw size={16} /> Reset this device's app data</button>
        {settingsMessage && <p className="form-message" role="status">{settingsMessage}</p>}
        <p className="fine-print">DayStrong v1 &middot; YouTube playback connects to Google after you load a video. No YouTube credentials are stored in the app.</p>
      </div>
    </Modal>}
  </div>
}

export default App
