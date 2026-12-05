import type { Item, Parameters, Result } from '../core/types'

function rounded(value: number) {
  return Number(value.toFixed(2))
}

export function evaluate(items: Item[], parameters: Parameters): Result {
  const litres = Number(parameters.litres)
  const ratio = Number(parameters.ratio)
  const pumpMin = Number(parameters.pumpMin)
  const pumpMax = Number(parameters.pumpMax)
  const validPump = [litres, ratio, pumpMin, pumpMax].every(Number.isFinite) && litres > 0
    && ratio >= 2 && pumpMin >= 2 && pumpMax >= pumpMin
  let lower = validPump ? 1 / pumpMax : 0
  let upper = validPump ? 1 / pumpMin : 0
  const stockLitres = validPump ? litres / ratio : 0
  const findings: Result['findings'] = []
  const marks: Result['plot']['marks'] = []
  let outside = 0
  let invalid = 0
  let impossible = false
  for (const item of items) {
    const [water, stock, low, high] = ['water', 'stock', 'low', 'high'].map(key => Number(item.values[key]))
    if (![water, stock, low, high].every(value => Number.isFinite(value) && value >= 0) || low > high) {
      invalid++
      findings.push({ id: item.id, title: item.name, detail: '原水和母液须为非负浓度，工单下限不得高于上限。', value: '核对检测值', tone: 'warn' })
      continue
    }
    if (!validPump) continue
    const change = stock - water
    if (change === 0) {
      if (water < low || water > high) impossible = true
    } else {
      const a = (low - water) / change
      const b = (high - water) / change
      lower = Math.max(lower, Math.min(a, b))
      upper = Math.min(upper, Math.max(a, b))
    }

    const final = water + change / ratio
    const under = final < low - 1e-9
    const over = final > high + 1e-9
    if (under || over) outside++
    const result = under ? '低于工单' : over ? '超过工单' : '范围内'
    findings.push({
      id: item.id, title: item.name,
      detail: `${result} · 目标 ${low}–${high} mg/L · 本桶负荷 ${rounded(final * litres)} mg`,
      value: `${rounded(final)} mg/L`, tone: under || over ? 'warn' : 'good',
    })
    marks.push({ label: item.name, value: rounded(final), limit: high, group: item.group })
  }
  const usable = validPump && items.length > 0 && !invalid && !impossible && upper > 0 && lower <= upper
  const ratioRange = usable ? `1:${rounded(1 / upper)} – 1:${rounded(1 / lower)}` : '—'
  const headline = !items.length ? '待录入离子检测' : !validPump ? '请检查体积与泵档' : invalid ? `${invalid} 项检测需核对` :
    outside ? `${outside} 项离子偏离工单` : ratio < pumpMin || ratio > pumpMax ? '当前倍率超出泵档' : '成液各项均在工单内'
  return {
    headline,
    summary: validPump ? `以 1:${ratio} 配成 ${litres} L，原水补足至成液体积。` : '使用正数成液体积，并检查泵档倍率上限和下限。',
    metrics: [
      { label: '母液用量', value: validPump ? `${rounded(stockLitres * 1000)} mL` : '—', detail: '成液体积 ÷ 当前泵倍率' },
      { label: '补原水', value: validPump ? `${rounded(litres - stockLitres)} L` : '—', detail: '按成液总量减去母液' },
      { label: '可用倍率区间', value: ratioRange, detail: usable ? '泵档与所有离子目标区间的交集' : '暂无可确认的共同倍率' },
    ],
    findings,
    plot: { title: '成液离子浓度与工单上限', unit: 'mg/L', variant: 'bars', marks },
  }
}
