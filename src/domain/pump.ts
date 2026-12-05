import type { BookingStatus, PumpBooking, PumpState, Zone } from '../core/types'

export const zoneLabel = (zone: Zone) => (zone === 'east' ? '东区' : '西区')

export const zoneOptions: { value: Zone; label: string }[] = [
  { value: 'east', label: '东区' },
  { value: 'west', label: '西区' },
]

export const signInOptions: { value: BookingStatus; label: string }[] = [
  { value: 'signed', label: '已签到' },
  { value: 'no-show', label: '未签到' },
  { value: 'pending', label: '未到点' },
]

export const storeOptions: { value: PumpState['store']; label: string; hint: string }[] = [
  { value: 'unknown', label: '待核实', hint: '还没人看过泵架，泵是否归库未知。' },
  { value: 'present', label: '在库里', hint: '泵架上有这台注肥泵，西区可直接开泵，车不用跑东区。' },
  { value: 'absent', label: '不在库里', hint: '泵不在库，多半还在东区，取回才能用。' },
]

export const syncOptions: { value: PumpState['sync']; label: string; hint: string }[] = [
  { value: 'pending', label: '未恢复同步', hint: '东区离线开泵，恢复同步前看不到开泵记录。' },
  { value: 'no-run', label: '已同步·无开泵', hint: '离线日志已回传，东区确实没有开泵。' },
  { value: 'ran', label: '已同步·有开泵', hint: '离线日志已回传，东区开过泵。' },
]

/** 演示用调度假设：08:05 发车，单程 30 分钟，装泵 10 分钟，换区冲洗 10 分钟。 */
export const timing = { flush: 10, departure: 8 * 60 + 5, toZone: 30, load: 10 }
export const carBack = timing.departure + timing.toZone * 2 + timing.load

export const seedPump: PumpState = {
  bookings: [
    {
      id: 'BK-E1', zone: 'east', requested: '08:00', buckets: 6, rate: 6,
      signIn: 'no-show', cancelled: false, seq: 1,
      note: '东区八点预约，到点没签到；泵在东区，离线。',
    },
    {
      id: 'BK-W1', zone: 'west', requested: '08:05', buckets: 4, rate: 4,
      signIn: 'pending', cancelled: false, seq: 2,
      note: '西区八点零五分的车，就是来取这台泵的趟次。',
    },
  ],
  store: 'unknown',
  sync: 'pending',
}

export const minutes = (time: string) => {
  const [h, m] = time.split(':').map(Number)
  return h * 60 + m
}

export const clock = (value: number) => {
  const normal = ((value % 1440) + 1440) % 1440
  return String(Math.floor(normal / 60)).padStart(2, '0') + ':' + String(normal % 60).padStart(2, '0')
}

/** 泵速按桶/小时计，桶量除以泵速得小时，再换成分钟。 */
export function durationMinutes(booking: Pick<PumpBooking, 'buckets' | 'rate'>) {
  if (!Number.isFinite(booking.buckets) || booking.buckets <= 0) return NaN
  if (!Number.isFinite(booking.rate) || booking.rate <= 0) return NaN
  return Math.ceil(booking.buckets / booking.rate * 60)
}

export type Window = { start: number; end: number }
export type PlannedBooking = PumpBooking & { window: Window }

export type PlanRow = {
  booking: PlannedBooking
  duration: number
  flush: number
  moved: boolean
  invalid: boolean
  notes: string[]
}

export type Check = { key: string; label: string; detail: string; done: boolean; tone: 'good' | 'warn' | 'neutral' }
export type Verdict = 'green' | 'later' | 'hold' | 'conflict' | 'none'

export type Decision = {
  status: Verdict
  label: string
  tone: 'good' | 'warn' | 'neutral'
  detail: string
  dispatch: string
  dispatchNote: string
  westStart: string
  earliestStart: string
  checks: Check[]
  releaseRecommended: boolean
  branches: { label: string; detail: string }[]
}

export type Scheduled = {
  rows: PlanRow[]
  axis: { from: number; to: number }
}
export type Plan = Scheduled & { decision: Decision }

/** 共用一台泵：按预约时刻排队，先到先排；同一时刻按提交顺序。跨区相邻单之间留冲洗。 */
export function schedule(bookings: PumpBooking[]): Scheduled {
  const active = bookings
    .filter(booking => !booking.cancelled)
    .slice()
    .sort((a, b) => minutes(a.requested) - minutes(b.requested) || a.seq - b.seq)

  const rows: PlanRow[] = []
  let previous: PlanRow | undefined
  for (const booking of active) {
    const duration = durationMinutes(booking)
    const desired = minutes(booking.requested)
    const notes: string[] = []
    let invalid = false
    let start = desired
    let flush = 0

    if (!Number.isFinite(duration)) {
      invalid = true
      notes.push('桶量或泵速无效，排不出可靠时段。')
    } else if (previous && previous.booking.zone !== booking.zone) {
      flush = timing.flush
      start = Math.max(start, previous.booking.window.end + flush)
    } else if (previous) {
      start = Math.max(start, previous.booking.window.end)
    }

    const window = { start, end: start + (invalid ? 0 : duration) }
    if (start > desired && !invalid) notes.unshift(`预约 ${booking.requested}，排到 ${clock(start)}。`)
    if (previous && previous.booking.zone !== booking.zone) {
      notes.push(`与${zoneLabel(previous.booking.zone)}相邻，留 ${timing.flush} 分钟换区冲洗。`)
    } else if (previous && start === previous.booking.window.end) {
      notes.push('同区相邻单首尾相接，无需冲洗。')
    }
    const row: PlanRow = {
      booking: { ...booking, window }, duration, flush,
      moved: !invalid && start > desired, invalid, notes,
    }
    rows.push(row)
    previous = row
  }

  const west = rows.find(row => row.booking.zone === 'west')
  const axisFrom = Math.min(7 * 60 + 45, ...rows.map(row => row.booking.window.start))
  const axisTo = Math.max(11 * 60, ...rows.map(row => row.booking.window.end))
  return {
    rows,
    axis: { from: axisFrom, to: axisTo },
  }
}

/** 看板总入口：先排出不重叠的时段，再按现状给出取泵结论。 */
export function planPump(state: PumpState): Plan {
  const scheduled = schedule(state.bookings)
  const east = scheduled.rows.find(row => row.booking.zone === 'east')
  const west = scheduled.rows.find(row => row.booking.zone === 'west')
  const released = Boolean(west && west.moved && west.flush && east && east.booking.signIn === 'no-show')
  const rows = released
    ? scheduled.rows.map(row => row.booking.zone === 'west'
      ? { ...row, notes: [...row.notes, '若释放东区未签到预约，西区可提前开泵，空泵不闲过早班。'] } : row)
    : scheduled.rows
  return { ...scheduled, rows, decision: decide(state, rows) }
}

function westWindowWithoutEast(state: PumpState) {
  const plan = schedule(state.bookings.map(booking => booking.zone === 'east' ? { ...booking, cancelled: true } : booking))
  return plan.rows.find(row => row.booking.zone === 'west')
}

function checksFor(state: PumpState, east: PlanRow | undefined, releaseRecommended: boolean): Check[] {
  const checks: Check[] = []
  checks.push({
    key: 'rack',
    label: '泵架实物',
    done: state.store !== 'unknown',
    detail: state.store === 'unknown' ? '发车前先去泵架看一眼：在库就让车别跑，不在库才派车去东区。'
      : state.store === 'present' ? '泵在架上，西区可直接用，车不必跑东区。'
        : '泵不在架上，泵在东区，取回才能用。',
    tone: state.store === 'unknown' ? 'warn' : state.store === 'present' ? 'good' : 'warn',
  })
  checks.push({
    key: 'sync',
    label: '东区离线开泵记录',
    done: state.sync !== 'pending' || state.store === 'present',
    detail: state.store === 'present' ? '泵架已确认在库，东区离线记录不影响这次取泵。'
      : state.sync === 'pending' ? '恢复同步前看不到东区开泵记录，不能假定泵没用。'
        : state.sync === 'no-run' ? '日志已回传且无开泵，东区确实没用这台泵。'
          : '日志已回传且开过泵，泵随东区占用，用完才能取。',
    tone: state.sync === 'pending' && state.store !== 'present' ? 'warn' : 'good',
  })
  if (east && !east.booking.cancelled) {
    checks.push({
      key: 'signin',
      label: '东区八点签到',
      done: east.booking.signIn === 'signed',
      detail: east.booking.signIn === 'signed' ? '已签到，东区今天要用泵。'
        : east.booking.signIn === 'no-show' ? '到点未签到，先电话确认东区今天还来不来取泵。'
          : '还没到点，等签到结果再定。',
      tone: east.booking.signIn === 'signed' ? 'good' : 'warn',
    })
  }
  if (releaseRecommended) {
    checks.push({
      key: 'release',
      label: '东区未签到预约',
      done: false,
      detail: '释放八点未签到的预约后，西区才能提前开泵；不释放，空泵要闲到东区时段加冲洗结束。',
      tone: 'warn',
    })
  }
  return checks
}

function decide(state: PumpState, rows: PlanRow[]): Decision {
  const west = rows.find(row => row.booking.zone === 'west')
  const east = rows.find(row => row.booking.zone === 'east')
  const base: Decision = {
    status: 'none', label: '无需取泵', tone: 'neutral',
    detail: '西区今天没有预约，车不必为泵出发。',
    dispatch: '不发车', dispatchNote: '西区没有预约', westStart: '—', earliestStart: '—',
    checks: [], releaseRecommended: false, branches: [],
  }
  if (!west) return base
  if (west.invalid) {
    return {
      ...base, status: 'hold', tone: 'warn', label: '先补全预约',
      detail: '西区桶量或泵速无效，排不出时段。', dispatch: '暂不发车', dispatchNote: '先补全预约',
      checks: checksFor(state, east, false),
    }
  }

  const eastActive = Boolean(east && !east.booking.cancelled)
  const eastSigned = eastActive && east!.booking.signIn === 'signed'
  const eastNoShow = eastActive && east!.booking.signIn === 'no-show'
  const eastPending = eastActive && east!.booking.signIn === 'pending'
  const syncRan = state.sync === 'ran'
  const eastUsing = eastSigned || syncRan
  const pumpPresent = state.store === 'present'
  const pumpAbsent = state.store === 'absent'
  const releaseRecommended = Boolean(eastNoShow && !pumpAbsent)
  const baseWestStart = west.booking.window.start
  const releasedWest = westWindowWithoutEast(state)

  if (eastUsing && !east) {
    return {
      ...base, status: 'hold', tone: 'warn', label: '东区开过泵，腾出时间未知',
      detail: '离线日志显示东区开过泵，但东区没有有效预约，说不准泵什么时候腾出来。先让东区确认，再定发车时刻。',
      dispatch: '暂不发车', dispatchNote: '东区占用时间未知', westStart: clock(baseWestStart), earliestStart: '—',
      checks: checksFor(state, east, false),
    }
  }

  if (eastUsing && pumpPresent) {
    return {
      ...base, status: 'conflict', tone: 'warn', label: '证据矛盾，先复核',
      detail: '泵架显示泵在库，东区却已签到或离线日志显示开过泵。两处证据对不上，先别发车，复核泵架和东区记录。',
      dispatch: '暂不发车', dispatchNote: '两处证据对不上', westStart: clock(baseWestStart), earliestStart: '—',
      checks: checksFor(state, east, false),
    }
  }

  if (eastUsing) {
    const eastFree = east!.booking.window.end + timing.flush
    const departAt = Math.max(timing.departure, eastFree - timing.toZone)
    const backAt = eastFree + timing.load + timing.toZone
    const start = Math.max(baseWestStart, backAt)
    const whiteTrip = backAt > baseWestStart
    return {
      ...base, status: 'later', tone: whiteTrip ? 'good' : 'warn', label: whiteTrip ? '可取泵，但要等东区用完' : '泵在东区使用中',
      detail: whiteTrip
        ? `东区 ${clock(east!.booking.window.end)} 用完、冲洗到 ${clock(eastFree)}，${clock(departAt)} 发车、${clock(backAt)} 回，西区 ${clock(start)} 开泵。这趟车不会空跑。`
        : `东区 ${clock(east!.booking.window.end)} 用完、冲洗到 ${clock(eastFree)}，${clock(departAt)} 发车、${clock(backAt)} 回，西区 ${clock(start)} 开泵。`,
      dispatch: clock(departAt), dispatchNote: `东区 ${clock(eastFree)} 腾出泵`, westStart: clock(start), earliestStart: clock(start),
      checks: checksFor(state, east, false),
    }
  }

  if (eastPending && !pumpPresent) {
    return {
      ...base, status: 'hold', tone: 'warn', label: '先等东区签到',
      detail: '东区预约还没到点，签到结果出来前不能把泵判给西区。08:05 的车先等这一项。',
      dispatch: '暂不发车', dispatchNote: '等东区签到结果', westStart: clock(baseWestStart), earliestStart: '—',
      checks: checksFor(state, east, false),
    }
  }

  if (pumpPresent) {
    if (eastNoShow) {
      const earlyStart = releasedWest ? releasedWest.booking.window.start : timing.departure
      return {
        ...base, status: 'green', tone: 'good', label: '不用取泵，泵已在库',
        detail: `泵在库里，08:05 的车不必发东区。东区八点没签到，建议释放它的预约：释放后西区 ${clock(earlyStart)} 直接开泵；不释放则排到 ${clock(baseWestStart)}，空泵会闲过早班。`,
        dispatch: '不发车', dispatchNote: '泵已在库，车不用跑', westStart: clock(baseWestStart), earliestStart: clock(earlyStart),
        checks: checksFor(state, east, true), releaseRecommended: true,
      }
    }
    return {
      ...base, status: 'green', tone: 'good', label: '不用取泵，泵已在库',
      detail: `泵在库里，08:05 的车不必发。西区 ${clock(baseWestStart)} 直接开泵，不误早班。`,
      dispatch: '不发车', dispatchNote: '泵已在库，车不用跑', westStart: clock(baseWestStart), earliestStart: clock(baseWestStart),
      checks: checksFor(state, east, false),
    }
  }

  if (pumpAbsent && eastNoShow && state.sync === 'pending') {
    return {
      ...base, status: 'hold', tone: 'warn', label: '泵不在库，先别发车',
      detail: '泵不在库里，应在东区；但东区离线且没签到，无法确认泵没被离线开走。先打电话或等同步，再决定 08:05 的车走不走。',
      dispatch: '暂不发车', dispatchNote: '东区离线、无法确认', westStart: clock(baseWestStart), earliestStart: '—',
      checks: checksFor(state, east, false),
    }
  }

  if (pumpAbsent) {
    const start = Math.max(baseWestStart, carBack)
    const late = start > baseWestStart
    return {
      ...base, status: late ? 'later' : 'green', tone: late ? 'warn' : 'good', label: late ? '可取泵，但要顺延西区' : '可取泵，08:05 发车',
      detail: `泵在东区且没有人在用，08:05 发车、${clock(carBack)} 回西区，西区 ${clock(start)} 开泵${late ? `（晚于排期 ${clock(baseWestStart)}，需通知浇灌班顺延）` : ''}。`,
      dispatch: clock(timing.departure), dispatchNote: '08:05 取泵趟次', westStart: clock(start), earliestStart: clock(start),
      checks: checksFor(state, east, false),
    }
  }

  // pumpUnknown：泵架还没人确认
  const ifPresent = releasedWest ? releasedWest.booking.window.start : timing.departure
  const ifAbsent = Math.max(baseWestStart, carBack)
  return {
    ...base, status: 'hold', tone: 'warn', label: '先核实泵在哪',
    detail: '东区八点没签到，泵可能还在东区，也可能已经归库。08:05 的车先等一等：让人看一眼泵架，再决定发不发车。',
    dispatch: '暂不发车', dispatchNote: '08:05 这趟先等核实', westStart: clock(baseWestStart), earliestStart: '08:05（若在库）',
    checks: checksFor(state, east, false),
    branches: [
      { label: '若泵在库', detail: `车不用发；释放东区未签到预约后，西区 ${clock(ifPresent)} 开泵，空泵不闲过早班。` },
      { label: '若泵不在库', detail: `08:05 发车去东区，${clock(carBack)} 回，西区 ${clock(ifAbsent)} 开泵。` },
      { label: '若东区离线开了泵', detail: '泵被占用，西区要等东区用完并冲洗后再取，这趟车会白跑；先让东区确认，别盲目发车。' },
    ],
  }
}

/** 预约前预览：候选预约排进现有时段后的落点，以及会不会顺延别人的时段。 */
export function previewBooking(state: PumpState, booking: Omit<PumpBooking, 'id' | 'seq'>, seq: number) {
  const before = planPump(state)
  const candidate: PumpBooking = { ...booking, id: 'preview', seq }
  const plan = planPump({ ...state, bookings: [...state.bookings, candidate] })
  const row = plan.rows.find(item => item.booking.id === 'preview')
  if (!row) return undefined
  const shifted = plan.rows.filter(item => {
    if (item.booking.id === 'preview') return false
    const old = before.rows.find(previous => previous.booking.id === item.booking.id)
    return Boolean(old && old.booking.window.start !== item.booking.window.start)
  })
  return { row, plan, shifted }
}
