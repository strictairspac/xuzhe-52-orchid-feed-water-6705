<script setup lang="ts">
import type { Check, Decision } from '../domain/pump'

defineProps<{ decision: Decision }>()
const toneLabel = (check: Check) => check.done ? '已核' : '待核'
const verdictLabel = (decision: Decision) => decision.status === 'conflict' ? '证据冲突'
  : decision.status === 'hold' ? '待核实'
    : decision.status === 'none' ? '无需派车'
      : decision.dispatch === '不发车' ? '无需派车'
        : decision.status === 'later' ? '顺延发车' : '可以发车'
</script>

<template>
  <section class="panel pump-verdict" :data-verdict="decision.status" data-testid="pump-verdict">
    <div class="verdict-head">
      <h2>{{ decision.label }}</h2>
      <StatusPill :tone="decision.tone">{{ verdictLabel(decision) }}</StatusPill>
    </div>
    <p>{{ decision.detail }}</p>
    <dl class="metrics">
      <div class="metric"><dt>发车时刻</dt><dd><strong>{{ decision.dispatch }}</strong><small>{{ decision.dispatchNote }}</small></dd></div>
      <div class="metric"><dt>西区最早开泵</dt><dd><strong>{{ decision.earliestStart }}</strong><small>按当前证据判定的最早可行时刻</small></dd></div>
      <div class="metric"><dt>西区开泵落点</dt><dd><strong>{{ decision.westStart }}</strong><small>按排期与取泵车程落定</small></dd></div>
    </dl>
    <h3 class="subhead">还要核实</h3>
    <ul class="checks" data-testid="pump-checks">
      <li v-for="check in decision.checks" :key="check.key" :data-tone="check.tone" :data-done="check.done">
        <StatusPill :tone="check.done ? 'good' : check.tone">{{ toneLabel(check) }}</StatusPill>
        <div><strong>{{ check.label }}</strong><p>{{ check.detail }}</p></div>
      </li>
    </ul>
    <div v-if="decision.branches.length" class="branches">
      <h3 class="subhead">核实后两种走法</h3>
      <ol>
        <li v-for="branch in decision.branches" :key="branch.label"><strong>{{ branch.label }}</strong><p>{{ branch.detail }}</p></li>
      </ol>
    </div>
  </section>
</template>
