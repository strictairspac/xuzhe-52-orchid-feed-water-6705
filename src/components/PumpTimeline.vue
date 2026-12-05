<script setup lang="ts">
import { computed } from 'vue'
import type { Plan, PlanRow } from '../domain/pump'
import { clock, timing, zoneLabel } from '../domain/pump'

const props = defineProps<{ plan: Plan }>()
const span = computed(() => Math.max(1, props.plan.axis.to - props.plan.axis.from))

const pct = (value: number) => Math.max(0, Math.min(100, (value - props.plan.axis.from) / span.value * 100))
const width = (from: number, to: number) => Math.max(1.5, pct(to) - pct(from))

const ticks = computed(() => {
  const marks: { value: number; label: string }[] = []
  const from = Math.ceil(props.plan.axis.from / 30) * 30
  for (let value = from; value <= props.plan.axis.to; value += 30) {
    marks.push({ value: pct(value), label: clock(value) })
  }
  return marks
})

function bar(row: PlanRow) {
  return { left: pct(row.booking.window.start) + '%', width: width(row.booking.window.start, row.booking.window.end) + '%' }
}

function flushBar(row: PlanRow) {
  if (!row.flush) return undefined
  const from = row.booking.window.start - row.flush
  return { left: pct(from) + '%', width: width(from, row.booking.window.start) + '%' }
}
</script>

<template>
  <figure class="pump-timeline">
    <figcaption>泵时段<small>同一时刻只排一单，跨区相邻单留 {{ timing.flush }} 分钟冲洗</small></figcaption>
    <div class="axis" aria-hidden="true">
      <span v-for="tick in ticks" :key="tick.label" class="tick" :style="{ left: tick.value + '%' }"><i />{{ tick.label }}</span>
    </div>
    <div v-if="!plan.rows.length" class="empty">今天还没有有效预约。</div>
    <ol v-else class="pump-rows">
      <li v-for="row in plan.rows" :key="row.booking.id" class="pump-row" :data-zone="row.booking.zone">
        <div class="pump-row-head">
          <strong>{{ zoneLabel(row.booking.zone) }} {{ row.booking.requested }}</strong>
          <small v-if="row.invalid">桶量或泵速无效</small>
          <small v-else>{{ clock(row.booking.window.start) }}–{{ clock(row.booking.window.end) }}<template v-if="row.moved"> · 顺延</template></small>
        </div>
        <div class="track pump-track">
          <span v-if="!row.invalid" class="pump-block" :style="bar(row)">
            <b>{{ row.booking.buckets }} 桶</b>
          </span>
          <span v-if="flushBar(row)" class="flush-block" :style="flushBar(row)" :title="'换区冲洗 ' + row.flush + ' 分钟'" />
          <span v-for="tick in ticks" :key="'t-' + tick.label" class="tick-line" :style="{ left: tick.value + '%' }" />
        </div>
        <small v-if="row.notes.length" class="pump-note">{{ row.notes.join(' ') }}</small>
      </li>
    </ol>
  </figure>
</template>
