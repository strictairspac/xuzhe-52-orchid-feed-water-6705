<script setup lang="ts">
import { computed, ref } from 'vue'
import type { BookingStatus, PumpBooking, PumpState, Zone } from '../core/types'
import { clock, planPump, previewBooking, signInOptions, storeOptions, syncOptions, zoneLabel, zoneOptions } from '../domain/pump'
import { useWorkspace, workspace } from '../store'
import FieldInput from './FieldInput.vue'
import PumpTimeline from './PumpTimeline.vue'
import PumpVerdict from './PumpVerdict.vue'

const app = useWorkspace()
const plan = computed(() => planPump(app.state.pump))
const role = computed(() => app.state.role)
const error = ref('')
const draft = ref({ zone: 'west' as Zone, requested: '09:00', buckets: 4, rate: 2 })
const draftFields = [
  { key: 'requested', label: '预约时刻', type: 'text' as const, placeholder: 'HH:MM' },
  { key: 'buckets', label: '桶量', type: 'number' as const, min: 1, step: 1, unit: '桶' },
  { key: 'rate', label: '泵速', type: 'number' as const, min: .1, step: .1, unit: '桶/小时' },
]

const preview = computed(() => {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(draft.value.requested)) return undefined
  if (!Number.isFinite(draft.value.buckets) || draft.value.buckets <= 0) return undefined
  if (!Number.isFinite(draft.value.rate) || draft.value.rate <= 0) return undefined
  const seq = Math.max(0, ...app.state.pump.bookings.map(item => item.seq)) + 1
  const candidate = {
    zone: draft.value.zone, requested: draft.value.requested, buckets: draft.value.buckets,
    rate: draft.value.rate, signIn: 'pending' as BookingStatus,
    cancelled: false, note: '',
  }
  return previewBooking(app.state.pump, candidate, seq)
})

function setDraft(key: 'requested' | 'buckets' | 'rate', value: string | number) {
  if (key === 'requested') draft.value.requested = String(value)
  else draft.value[key] = Number(value)
}

function submit() {
  const candidate: Omit<PumpBooking, 'id' | 'seq'> = {
    zone: draft.value.zone, requested: draft.value.requested, buckets: draft.value.buckets,
    rate: draft.value.rate, signIn: 'pending', cancelled: false, note: '',
  }
  error.value = workspace.book(candidate)
}

function signIn(id: string, value: string) {
  error.value = workspace.updateSignIn(id, value as BookingStatus)
}
function evidence(key: 'store' | 'sync', value: string) {
  error.value = workspace.setEvidence(key, value as PumpState['store'])
}
</script>

<template>
  <section class="pump-board panel" data-testid="pump-board">
    <div class="board-head">
      <h2>共用注肥泵 · 今日</h2>
      <StatusPill :tone="app.state.pump.store === 'present' ? 'good' : 'warn'">泵架 · {{ storeOptions.find(item => item.value === app.state.pump.store)?.label }}</StatusPill>
      <StatusPill :tone="app.state.pump.sync === 'pending' ? 'warn' : 'good'">东区同步 · {{ syncOptions.find(item => item.value === app.state.pump.sync)?.label }}</StatusPill>
    </div>
    <PumpTimeline :plan="plan" />

    <div class="pump-grid">
      <PumpVerdict :decision="plan.decision" />

      <div class="pump-side">
        <section class="panel inset">
          <h2>预约与签到</h2>
          <ul class="booking-list" data-testid="pump-bookings">
            <li v-for="row in plan.rows" :key="row.booking.id" :data-zone="row.booking.zone">
              <div class="booking-title">
                <strong>{{ zoneLabel(row.booking.zone) }} · {{ row.booking.requested }}</strong>
                <small>{{ row.booking.buckets }} 桶 / {{ row.booking.rate }} 桶/小时</small>
              </div>
              <div class="actions">
                <select :value="row.booking.signIn" :aria-label="zoneLabel(row.booking.zone) + ' 签到'" :disabled="role === 'reader'"
                  @change="signIn(row.booking.id, ($event.target as HTMLSelectElement).value)">
                  <option v-for="option in signInOptions" :key="option.value" :value="option.value">{{ option.label }}</option>
                </select>
                <AppButton class="small-button" :disabled="role === 'reader'" @click="error = workspace.cancelBooking(row.booking.id)">{{ row.booking.signIn === 'no-show' ? '释放未签到预约' : '取消预约' }}</AppButton>
              </div>
              <small v-if="row.booking.note">{{ row.booking.note }}</small>
            </li>
          </ul>
          <p v-if="!plan.rows.length" class="muted">今天还没有有效预约。</p>
        </section>

        <section class="panel inset">
          <h2>核实结果</h2>
          <div class="evidence">
            <label class="field"><span>泵架实物</span><select :value="app.state.pump.store" :disabled="role !== 'reviewer'"
              @change="evidence('store', ($event.target as HTMLSelectElement).value)">
              <option v-for="option in storeOptions" :key="option.value" :value="option.value">{{ option.label }}</option></select>
              <small>{{ storeOptions.find(item => item.value === app.state.pump.store)?.hint }}</small></label>
            <label class="field"><span>东区离线日志</span><select :value="app.state.pump.sync" :disabled="role !== 'reviewer'"
              @change="evidence('sync', ($event.target as HTMLSelectElement).value)">
              <option v-for="option in syncOptions" :key="option.value" :value="option.value">{{ option.label }}</option></select>
              <small>{{ syncOptions.find(item => item.value === app.state.pump.sync)?.hint }}</small></label>
          </div>
          <p v-if="role !== 'reviewer'" class="muted">核实结果由复核员确认；其他身份可查看看板。</p>
        </section>

        <section class="panel inset">
          <h2>提交新预约</h2>
          <div class="form-grid compact">
            <label class="field"><span>区</span><select v-model="draft.zone">
              <option v-for="option in zoneOptions" :key="option.value" :value="option.value">{{ option.label }}</option></select></label>
            <FieldInput v-for="field in draftFields" :key="field.key" :field="field" :value="draft[field.key as 'requested' | 'buckets' | 'rate']"
              @change="setDraft(field.key as 'requested' | 'buckets' | 'rate', $event)" />
          </div>
          <div v-if="preview" class="preview">
            <p v-if="preview.row.invalid" class="feedback">桶量或泵速无效，排不出时段。</p>
            <p v-else>将排到 <strong>{{ clock(preview.row.booking.window.start) }}–{{ clock(preview.row.booking.window.end) }}</strong>
              <span v-if="preview.row.moved">（预约 {{ preview.row.booking.requested }}，因共用泵顺延）</span>
              <span v-if="preview.shifted.length">，并顺延 {{ preview.shifted.length }} 条已有预约</span>。</p>
            <p v-if="preview.shifted.length" class="muted">已有预约先到先得；后提交的会排在后面，两区同时提交不会拿到重叠时段。</p>
          </div>
          <p v-else class="muted">填写有效的时刻、桶量和泵速后可预览落点。</p>
          <div class="actions action-row">
            <AppButton primary :disabled="role === 'reader'" @click="submit">提交预约</AppButton>
          </div>
          <p v-if="error" class="feedback" role="alert">{{ error }}</p>
        </section>
      </div>
    </div>
  </section>
</template>
