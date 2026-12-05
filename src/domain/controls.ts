import type { Field, Scenario } from '../core/types'

export const controls: Field[] = [
  { key: 'litres', label: '成液总体积', type: 'number', min: 1, max: 2000, unit: 'L', step: 0.1 },
  { key: 'ratio', label: '当前泵倍率 1:x', type: 'number', min: 2, max: 2000, step: 1 },
  { key: 'pumpMin', label: '泵档最小倍率', type: 'number', min: 2, max: 2000 },
  { key: 'pumpMax', label: '泵档最大倍率', type: 'number', min: 2, max: 2000 },
]

export const scenarios: Scenario[] = [
  { name: '标准展台 40 L', description: '使用经过标定的 1:100 档。', values: { litres: 40, ratio: 100, pumpMin: 50, pumpMax: 180 } },
  { name: '泵档偏浓试配', description: '换泵后倍率缩至 1:65，复核离子超界情况。', values: { litres: 40, ratio: 65, pumpMin: 50, pumpMax: 180 } },
  { name: '低流量 16 L', description: '台车改用 1:135 档，保留相同配液工单。', values: { litres: 16, ratio: 135, pumpMin: 110, pumpMax: 180 } },
]
