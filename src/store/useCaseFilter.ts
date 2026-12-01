import { create } from 'zustand'

/**
 * 案別篩選 — 共享狀態，讓 logo 右側的案別徽章與右上角的案別下拉保持同步。
 * 支援複數勾選；未選任何案別時視為 ALL（全部）。
 *
 * 案別命名格式：<序數案>(<標案編號>-<得標廠商>)，例如 二案(108-FET)。
 * TODO: 案別清單與多選後的資料篩選需接 API；目前為前端 demo。
 */
export interface CaseDef {
  id: string
  /** 序數名，例如 二案 */
  name: string
  /** 標案編號，例如 108 */
  code: string
  /** 得標廠商，例如 FET */
  vendor: string
}

export const CASES: CaseDef[] = [
  { id: 'case1', name: '一案', code: '106', vendor: 'FET' },
  { id: 'case2', name: '二案', code: '108', vendor: 'FET' },
  { id: 'case3', name: '三案', code: '110', vendor: 'CHT' },
  { id: 'case4', name: '四案', code: '112', vendor: 'TECO' },
  { id: 'case5', name: '五案', code: '113', vendor: 'FET' },
]

/**
 * 各案別涵蓋的縣市代碼清單 (Demo 規格：各案別涵蓋之縣市不同)
 * - 一案 (106-FET)：北部都會區（北北基桃宜）
 * - 二案 (108-FET)：桃竹苗中彰投（中北部）
 * - 三案 (110-CHT)：雲嘉南高屏與西南離島（南部區處）
 * - 四案 (112-TECO)：東部及偏鄉山區（宜蘭、花蓮、台東、南投、屏東、連江）
 * - 五案 (113-FET)：六都重點都會擴充案（台北、新北、桃園、台中、台南、高雄）
 */
export const CASE_COUNTY_MAP: Record<string, string[]> = {
  case1: ['TPE', 'NTPC', 'KEE', 'TYC', 'ILA'],
  case2: ['TYC', 'HSC', 'HSCC', 'MIA', 'TCH', 'CHA', 'NTO'],
  case3: ['YUN', 'CYI', 'CYC', 'TNN', 'KHH', 'PIF', 'PEH', 'KMN'],
  case4: ['ILA', 'HUA', 'TTT', 'NTO', 'PIF', 'LJU'],
  case5: ['TPE', 'NTPC', 'TYC', 'TCH', 'TNN', 'KHH'],
}

/** 縣市代碼 → 顯示名稱對照表 */
export const COUNTY_NAME_MAP: Record<string, string> = {
  TPE: '台北市',
  NTPC: '新北市',
  KEE: '基隆市',
  TYC: '桃園市',
  HSC: '新竹市',
  HSCC: '新竹縣',
  MIA: '苗栗縣',
  TCH: '台中市',
  CHA: '彰化縣',
  NTO: '南投縣',
  YUN: '雲林縣',
  CYI: '嘉義市',
  CYC: '嘉義縣',
  TNN: '台南市',
  KHH: '高雄市',
  PIF: '屏東縣',
  ILA: '宜蘭縣',
  HUA: '花蓮縣',
  TTT: '台東縣',
  PEH: '澎湖縣',
  KMN: '金門縣',
  LJU: '連江縣',
}

/** 完整顯示名，例如 二案(108-FET) */
export const caseFullName = (c: CaseDef) => `${c.name}(${c.code}-${c.vendor})`

export type SelectedCountiesByCase = Record<string, Set<string>>

function createAllCountiesByCase(): SelectedCountiesByCase {
  const map: SelectedCountiesByCase = {}
  for (const c of CASES) {
    map[c.id] = new Set(CASE_COUNTY_MAP[c.id] ?? [])
  }
  return map
}

function createEmptyCountiesByCase(): SelectedCountiesByCase {
  const map: SelectedCountiesByCase = {}
  for (const c of CASES) {
    map[c.id] = new Set<string>()
  }
  return map
}

function deriveSelectedCases(byCase: SelectedCountiesByCase): Set<string> {
  const next = new Set<string>()
  for (const c of CASES) {
    if ((byCase[c.id]?.size ?? 0) > 0) next.add(c.id)
  }
  return next
}

export function getFilterSnapshot(byCase: SelectedCountiesByCase) {
  const activeCounties = new Set<string>()
  let totalSelectedSlots = 0
  let totalPossibleSlots = 0
  let selectedCaseCount = 0

  for (const c of CASES) {
    const all = CASE_COUNTY_MAP[c.id] ?? []
    const picked = byCase[c.id]
    totalPossibleSlots += all.length
    if (picked && picked.size > 0) {
      selectedCaseCount += 1
      totalSelectedSlots += picked.size
      picked.forEach((cid) => activeCounties.add(cid))
    }
  }

  return {
    activeCounties,
    selectedCaseCount,
    totalSelectedSlots,
    totalPossibleSlots,
    isAllSelected: totalSelectedSlots === totalPossibleSlots,
    isEmpty: totalSelectedSlots === 0,
  }
}

interface CaseFilterState {
  /** 至少勾選一個縣市的案別集合 */
  selected: Set<string>
  /** 各案別底下目前勾選的縣市集合（每個案別涵蓋的縣市不同） */
  selectedCountiesByCase: SelectedCountiesByCase
  /** 切換整個案別：若已全選該案縣市則清空，否則全選該案所有縣市 */
  toggle: (id: string) => void
  /** 切換特定案別底下的單一縣市 */
  toggleCounty: (caseId: string, countyId: string) => void
  /** 設定特定案別底下的縣市勾選 */
  setCaseCounties: (caseId: string, countyIds: Iterable<string>) => void
  setSelected: (selected: Set<string>) => void
  selectAll: () => void
  clearAll: () => void
  clear: () => void
}

export const useCaseFilter = create<CaseFilterState>((set) => ({
  selected: new Set<string>(CASES.map((c) => c.id)), // 預設全部案別皆勾選（全部）
  selectedCountiesByCase: createAllCountiesByCase(),
  toggle: (id) =>
    set((s) => {
      const all = CASE_COUNTY_MAP[id] ?? []
      const cur = s.selectedCountiesByCase[id] ?? new Set<string>()
      const nextByCase: SelectedCountiesByCase = {
        ...s.selectedCountiesByCase,
        [id]: cur.size === all.length ? new Set<string>() : new Set<string>(all),
      }
      return {
        selectedCountiesByCase: nextByCase,
        selected: deriveSelectedCases(nextByCase),
      }
    }),
  toggleCounty: (caseId, countyId) =>
    set((s) => {
      const cur = new Set(s.selectedCountiesByCase[caseId] ?? [])
      if (cur.has(countyId)) cur.delete(countyId)
      else cur.add(countyId)
      const nextByCase: SelectedCountiesByCase = {
        ...s.selectedCountiesByCase,
        [caseId]: cur,
      }
      return {
        selectedCountiesByCase: nextByCase,
        selected: deriveSelectedCases(nextByCase),
      }
    }),
  setCaseCounties: (caseId, countyIds) =>
    set((s) => {
      const nextByCase: SelectedCountiesByCase = {
        ...s.selectedCountiesByCase,
        [caseId]: new Set<string>(countyIds),
      }
      return {
        selectedCountiesByCase: nextByCase,
        selected: deriveSelectedCases(nextByCase),
      }
    }),
  setSelected: (selected) => {
    const nextByCase: SelectedCountiesByCase = {}
    for (const c of CASES) {
      nextByCase[c.id] = selected.has(c.id) ? new Set(CASE_COUNTY_MAP[c.id] ?? []) : new Set<string>()
    }
    set({
      selectedCountiesByCase: nextByCase,
      selected: deriveSelectedCases(nextByCase),
    })
  },
  selectAll: () =>
    set({
      selected: new Set<string>(CASES.map((c) => c.id)),
      selectedCountiesByCase: createAllCountiesByCase(),
    }),
  clearAll: () =>
    set({
      selected: new Set<string>(),
      selectedCountiesByCase: createEmptyCountiesByCase(),
    }),
  clear: () =>
    set({
      selected: new Set<string>(CASES.map((c) => c.id)),
      selectedCountiesByCase: createAllCountiesByCase(),
    }),
}))

/**
 * 目前案別顯示文字；無篩選或全選 → '全部'。
 * 單選 / 複選皆顯示含編碼的完整名（二案(108-FET)、三案(110-CHT)），
 * 讓左上角徽章一眼看得出標案編號與得標廠商。
 */
export function caseLabel(selected: Set<string>): string {
  if (selected.size === 0 || selected.size === CASES.length) return '全部'
  return CASES.filter((c) => selected.has(c.id)).map(caseFullName).join('、')
}

/**
 * 含縣市明細的頂欄案別精簡顯示文字（避免多案別撐爆 Header）：
 * - 全部案別與縣市皆勾選（或全部清空）→ '全部'
 * - 單一案別全縣市 → '一案(106-FET)'
 * - 單一案別部分縣市（1～2 縣市）→ '一案(106-FET) · 台北市、新北市'
 * - 單一案別部分縣市（3+ 縣市）→ '一案(106-FET) · 3/5 縣市'
 * - 複選 2 案以上 → '已選 X 案 · Y 縣市'（不論幾案都不會超長）
 */
export function caseFilterLabel(byCase: SelectedCountiesByCase): string {
  const { isAllSelected, isEmpty, activeCounties } = getFilterSnapshot(byCase)
  if (isAllSelected || isEmpty) return '全部'

  const activeCases = CASES.filter((c) => (byCase[c.id]?.size ?? 0) > 0)
  if (activeCases.length === 1) {
    const c = activeCases[0]
    const all = CASE_COUNTY_MAP[c.id] ?? []
    const picked = byCase[c.id] ?? new Set<string>()
    const base = caseFullName(c)
    if (picked.size === all.length) return base
    if (picked.size <= 2) {
      const names = all
        .filter((cid) => picked.has(cid))
        .map((cid) => COUNTY_NAME_MAP[cid] ?? cid)
        .join('、')
      return `${base} · ${names}`
    }
    return `${base} · ${picked.size}/${all.length} 縣市`
  }

  return `已選 ${activeCases.length} 案 · ${activeCounties.size} 縣市`
}

export interface CaseFilterSummaryRow {
  id: string
  caseText: string
  countyText: string
  isFull: boolean
}

/** 供 Header 滑過提示卡片使用的逐案明細 */
export function caseFilterSummary(byCase: SelectedCountiesByCase): CaseFilterSummaryRow[] {
  return CASES.filter((c) => (byCase[c.id]?.size ?? 0) > 0).map((c) => {
    const all = CASE_COUNTY_MAP[c.id] ?? []
    const picked = byCase[c.id] ?? new Set<string>()
    const isFull = picked.size === all.length
    const countyText = isFull
      ? `全縣市 (${all.length})`
      : all
          .filter((cid) => picked.has(cid))
          .map((cid) => COUNTY_NAME_MAP[cid] ?? cid)
          .join('、')
    return {
      id: c.id,
      caseText: caseFullName(c),
      countyText,
      isFull,
    }
  })
}
