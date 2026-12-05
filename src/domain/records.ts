import type { Field, Item } from '../core/types'

export const fields: Field[] = [
  { key: 'water', label: '原水检测值', type: 'number', min: 0, max: 1000, unit: 'mg/L', step: 0.1 },
  { key: 'stock', label: '母液检测值', type: 'number', min: 0, max: 100000, unit: 'mg/L', step: 1 },
  { key: 'low', label: '工单下限', type: 'number', min: 0, max: 1000, unit: 'mg/L', step: 0.1 },
  { key: 'high', label: '工单上限', type: 'number', min: 0, max: 1000, unit: 'mg/L', step: 0.1 },
]

export const seedRecords: Item[] = [
  { id: 'OR-N', name: '硝态氮（按 N 计）', group: '养分', values: { water: 3, stock: 6800, low: 48, high: 83 }, note: '母液标签与原水均按氮质量折算。' },
  { id: 'OR-P', name: '磷（按 P 计）', group: '养分', values: { water: 1, stock: 1250, low: 9, high: 17 }, note: '比色读数已换算为元素磷。' },
  { id: 'OR-K', name: '钾', group: '养分', values: { water: 4, stock: 6500, low: 45, high: 90 }, note: '用原水检测单的本周钾读数。' },
  { id: 'OR-CA', name: '钙', group: '基质调节', values: { water: 27, stock: 1800, low: 30, high: 66 }, note: '不额外加入独立钙质母液。' },
  { id: 'OR-MG', name: '镁', group: '基质调节', values: { water: 9, stock: 420, low: 10, high: 19 }, note: '原水已有部分贡献。' },
  { id: 'OR-NA', name: '钠', group: '原水背景', values: { water: 22, stock: 14, low: 0, high: 25 }, note: '母液背景钠低于原水，小幅稀释原水钠。' },
]
