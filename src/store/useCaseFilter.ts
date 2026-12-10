import { create } from 'zustand'
import { CASE_OFFICE_MAP, OFFICES, OFFICE_BY_CODE, officeLabel, type Office } from '@/data/offices'

/**
 * 案別篩選 — 共享狀態，讓頂欄的案別下拉與系統總覽／DCU總覽／案別管理保持同步。
 * 支援複數勾選；未選任何區處時視為 ALL（全部）。
 *
 * 2026-12-03 依正式機案別區處下拉更新：預設二、四、五案，每案底下是台電區處。
 * 2026-12-10 擴充「案別管理」頁可動態新增／編輯／刪除案別、指派區處及維護縣市區處對照，並即時連動頂欄。
 *
 * 案別命名格式：<序數案>(<標案編號>-<得標廠商>)，例如 二案(108-FET)。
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
  { id: 'case2', name: '二案', code: '108', vendor: 'FET' },
  { id: 'case4', name: '四案', code: '112', vendor: 'TECO' },
  { id: 'case5', name: '五案', code: '113', vendor: 'FET' },
]

export { CASE_OFFICE_MAP }

/** 完整顯示名，例如 二案(108-FET) */
export const caseFullName = (c: CaseDef) => `${c.name}(${c.code}-${c.vendor})`

/** 各案別底下目前勾選的區處代碼 */
export type SelectedOfficesByCase = Record<string, Set<string>>

function createAllOfficesByCase(
  casesList: CaseDef[] = CASES,
  officeMap: Record<string, string[]> = CASE_OFFICE_MAP,
): SelectedOfficesByCase {
  const map: SelectedOfficesByCase = {}
  for (const c of casesList) map[c.id] = new Set(officeMap[c.id] ?? [])
  return map
}

function createEmptyOfficesByCase(casesList: CaseDef[] = CASES): SelectedOfficesByCase {
  const map: SelectedOfficesByCase = {}
  for (const c of casesList) map[c.id] = new Set<string>()
  return map
}

function deriveSelectedCases(byCase: SelectedOfficesByCase, casesList: CaseDef[] = CASES): Set<string> {
  const next = new Set<string>()
  for (const c of casesList) {
    if ((byCase[c.id]?.size ?? 0) > 0) next.add(c.id)
  }
  return next
}

export function getFilterSnapshot(
  byCase: SelectedOfficesByCase,
  casesList: CaseDef[] = useCaseFilter.getState().cases,
  officeMap: Record<string, string[]> = useCaseFilter.getState().caseOfficeMap,
  officesList: Office[] = useCaseFilter.getState().offices,
) {
  const officeLookup = Object.fromEntries(officesList.map((o) => [o.code, o]))
  const activeOffices = new Set<string>()
  const activeCounties = new Set<string>()
  let totalSelectedSlots = 0
  let totalPossibleSlots = 0
  let selectedCaseCount = 0

  for (const c of casesList) {
    const all = officeMap[c.id] ?? []
    const picked = byCase[c.id]
    totalPossibleSlots += all.length
    if (picked && picked.size > 0) {
      selectedCaseCount += 1
      totalSelectedSlots += picked.size
      picked.forEach((code) => {
        activeOffices.add(code)
        ;(officeLookup[code] ?? OFFICE_BY_CODE[code])?.counties.forEach((cid) => activeCounties.add(cid))
      })
    }
  }

  return {
    activeOffices,
    /** 勾選區處涵蓋的縣市（地圖連動用） */
    activeCounties,
    selectedCaseCount,
    totalSelectedSlots,
    totalPossibleSlots,
    isAllSelected: totalPossibleSlots > 0 && totalSelectedSlots === totalPossibleSlots,
    isEmpty: totalSelectedSlots === 0,
  }
}

interface CaseFilterState {
  /** 動態案別清單（由「案別管理」維護，即時連動 Header） */
  cases: CaseDef[]
  /** 各案別涵蓋的區處代碼清單 */
  caseOfficeMap: Record<string, string[]>
  /** 動態台電區處清單（含各區處對應縣市） */
  offices: Office[]

  /** 至少勾選一個區處的案別集合 */
  selected: Set<string>
  /** 各案別底下目前勾選的區處集合 */
  selectedOfficesByCase: SelectedOfficesByCase
  /** 切換整個案別：若已全選該案區處則清空，否則全選該案所有區處 */
  toggle: (id: string) => void
  /** 切換特定案別底下的單一區處 */
  toggleOffice: (caseId: string, officeCode: string) => void
  /** 設定特定案別底下的區處勾選 */
  setCaseOffices: (caseId: string, officeCodes: Iterable<string>) => void
  setSelected: (selected: Set<string>) => void
  selectAll: () => void
  clearAll: () => void
  clear: () => void

  /* ── 案別管理操作（即時連動 Header 與總覽） ── */
  addCase: (c: CaseDef, officeCodes: string[]) => void
  updateCase: (caseId: string, patch: Omit<CaseDef, 'id'>, officeCodes: string[]) => void
  removeCase: (caseId: string) => void
  setCountyOffices: (countyId: string, officeCodes: string[]) => void
  upsertOffice: (prevCode: string | null, next: { code: string; name: string }) => void
  removeOffice: (code: string) => void
}

const withByCase = (nextByCase: SelectedOfficesByCase, casesList: CaseDef[]) => ({
  selectedOfficesByCase: nextByCase,
  selected: deriveSelectedCases(nextByCase, casesList),
})

export const useCaseFilter = create<CaseFilterState>((set) => ({
  cases: CASES.map((c) => ({ ...c })),
  caseOfficeMap: Object.fromEntries(Object.entries(CASE_OFFICE_MAP).map(([k, v]) => [k, [...v]])),
  offices: OFFICES.map((o) => ({ ...o, counties: [...o.counties] })),

  selected: new Set<string>(CASES.map((c) => c.id)),
  selectedOfficesByCase: createAllOfficesByCase(),

  toggle: (id) =>
    set((s) => {
      const all = s.caseOfficeMap[id] ?? []
      const cur = s.selectedOfficesByCase[id] ?? new Set<string>()
      return withByCase(
        {
          ...s.selectedOfficesByCase,
          [id]: cur.size === all.length ? new Set<string>() : new Set<string>(all),
        },
        s.cases,
      )
    }),
  toggleOffice: (caseId, officeCode) =>
    set((s) => {
      const cur = new Set(s.selectedOfficesByCase[caseId] ?? [])
      if (cur.has(officeCode)) cur.delete(officeCode)
      else cur.add(officeCode)
      return withByCase({ ...s.selectedOfficesByCase, [caseId]: cur }, s.cases)
    }),
  setCaseOffices: (caseId, officeCodes) =>
    set((s) => withByCase({ ...s.selectedOfficesByCase, [caseId]: new Set<string>(officeCodes) }, s.cases)),
  setSelected: (selected) =>
    set((s) => {
      const nextByCase: SelectedOfficesByCase = {}
      for (const c of s.cases) {
        nextByCase[c.id] = selected.has(c.id) ? new Set(s.caseOfficeMap[c.id] ?? []) : new Set<string>()
      }
      return withByCase(nextByCase, s.cases)
    }),
  selectAll: () => set((s) => withByCase(createAllOfficesByCase(s.cases, s.caseOfficeMap), s.cases)),
  clearAll: () => set((s) => withByCase(createEmptyOfficesByCase(s.cases), s.cases)),
  clear: () => set((s) => withByCase(createAllOfficesByCase(s.cases, s.caseOfficeMap), s.cases)),

  addCase: (c, officeCodes) =>
    set((s) => {
      const nextCases = [...s.cases, c]
      const nextMap = { ...s.caseOfficeMap, [c.id]: [...officeCodes] }
      const nextByCase = { ...s.selectedOfficesByCase, [c.id]: new Set(officeCodes) }
      return {
        cases: nextCases,
        caseOfficeMap: nextMap,
        ...withByCase(nextByCase, nextCases),
      }
    }),
  updateCase: (caseId, patch, officeCodes) =>
    set((s) => {
      const nextCases = s.cases.map((c) => (c.id === caseId ? { ...c, ...patch } : c))
      const nextMap = { ...s.caseOfficeMap, [caseId]: [...officeCodes] }
      const prevPicked = s.selectedOfficesByCase[caseId] ?? new Set<string>()
      const prevAll = s.caseOfficeMap[caseId] ?? []
      const wasAll = prevAll.length > 0 && prevPicked.size === prevAll.length
      // 若原本該案全選，新增的區處也自動保持勾選；否則只保留仍存在於新清單中的區處
      const nextPicked = wasAll
        ? new Set(officeCodes)
        : new Set(officeCodes.filter((code) => prevPicked.has(code)))
      const nextByCase = { ...s.selectedOfficesByCase, [caseId]: nextPicked }
      return {
        cases: nextCases,
        caseOfficeMap: nextMap,
        ...withByCase(nextByCase, nextCases),
      }
    }),
  removeCase: (caseId) =>
    set((s) => {
      const nextCases = s.cases.filter((c) => c.id !== caseId)
      const nextMap = { ...s.caseOfficeMap }
      delete nextMap[caseId]
      const nextByCase = { ...s.selectedOfficesByCase }
      delete nextByCase[caseId]
      return {
        cases: nextCases,
        caseOfficeMap: nextMap,
        ...withByCase(nextByCase, nextCases),
      }
    }),
  setCountyOffices: (countyId, officeCodes) =>
    set((s) => {
      const target = new Set(officeCodes)
      const nextOffices = s.offices.map((o) => {
        const has = o.counties.includes(countyId)
        const shouldHave = target.has(o.code)
        if (has === shouldHave) return o
        return {
          ...o,
          counties: shouldHave ? [...o.counties, countyId] : o.counties.filter((cid) => cid !== countyId),
        }
      })
      return { offices: nextOffices }
    }),
  upsertOffice: (prevCode, next) =>
    set((s) => {
      const code = next.code.trim()
      const name = next.name.trim()
      if (prevCode === null) {
        const nextOffices = [...s.offices, { code, name, counties: [] }].sort((a, b) => a.code.localeCompare(b.code))
        return { offices: nextOffices }
      }
      const nextOffices = s.offices
        .map((o) => (o.code === prevCode ? { ...o, code, name } : o))
        .sort((a, b) => a.code.localeCompare(b.code))
      if (prevCode === code) return { offices: nextOffices }
      // 若變更了區處代碼，同步更新所有案別底下的區處代碼引用
      const nextMap: Record<string, string[]> = {}
      for (const [cid, list] of Object.entries(s.caseOfficeMap)) {
        nextMap[cid] = list.map((x) => (x === prevCode ? code : x))
      }
      const nextByCase: SelectedOfficesByCase = {}
      for (const [cid, setVal] of Object.entries(s.selectedOfficesByCase)) {
        nextByCase[cid] = new Set([...setVal].map((x) => (x === prevCode ? code : x)))
      }
      return {
        offices: nextOffices,
        caseOfficeMap: nextMap,
        ...withByCase(nextByCase, s.cases),
      }
    }),
  removeOffice: (code) =>
    set((s) => {
      const nextOffices = s.offices.filter((o) => o.code !== code)
      const nextMap: Record<string, string[]> = {}
      for (const [cid, list] of Object.entries(s.caseOfficeMap)) {
        nextMap[cid] = list.filter((x) => x !== code)
      }
      const nextByCase: SelectedOfficesByCase = {}
      for (const [cid, setVal] of Object.entries(s.selectedOfficesByCase)) {
        nextByCase[cid] = new Set([...setVal].filter((x) => x !== code))
      }
      return {
        offices: nextOffices,
        caseOfficeMap: nextMap,
        ...withByCase(nextByCase, s.cases),
      }
    }),
}))

/**
 * 目前案別顯示文字；無篩選或全選 → '全部'。
 * 單選 / 複選皆顯示含編碼的完整名（二案(108-FET)、四案(112-TECO)）。
 */
export function caseLabel(selected: Set<string>, casesList: CaseDef[] = useCaseFilter.getState().cases): string {
  if (selected.size === 0 || selected.size === casesList.length) return '全部'
  return casesList.filter((c) => selected.has(c.id)).map(caseFullName).join('、')
}

/**
 * 含區處明細的頂欄案別精簡顯示文字（避免多案別撐爆 Header）：
 * - 全部案別與區處皆勾選（或全部清空）→ '全部'
 * - 單一案別全區處 → '二案(108-FET)'
 * - 單一案別部分區處（1～2 個）→ '二案(108-FET) · 北南(01)、台中(07)'
 * - 單一案別部分區處（3+ 個）→ '二案(108-FET) · 3/6 區處'
 * - 複選 2 案以上 → '已選 X 案 · Y 區處'
 */
export function caseFilterLabel(
  byCase: SelectedOfficesByCase,
  casesList: CaseDef[] = useCaseFilter.getState().cases,
  officeMap: Record<string, string[]> = useCaseFilter.getState().caseOfficeMap,
  officesList: Office[] = useCaseFilter.getState().offices,
): string {
  const { isAllSelected, isEmpty, activeOffices } = getFilterSnapshot(byCase, casesList, officeMap, officesList)
  if (isAllSelected || isEmpty) return '全部'

  const officeLookup = Object.fromEntries(officesList.map((o) => [o.code, o]))
  const fmtOffice = (code: string) => {
    const o = officeLookup[code]
    return o ? `${o.name}(${o.code})` : officeLabel(code)
  }

  const activeCases = casesList.filter((c) => (byCase[c.id]?.size ?? 0) > 0)
  if (activeCases.length === 1) {
    const c = activeCases[0]
    const all = officeMap[c.id] ?? []
    const picked = byCase[c.id] ?? new Set<string>()
    const base = caseFullName(c)
    if (picked.size === all.length) return base
    if (picked.size <= 2) return `${base} · ${all.filter((code) => picked.has(code)).map(fmtOffice).join('、')}`
    return `${base} · ${picked.size}/${all.length} 區處`
  }

  return `已選 ${activeCases.length} 案 · ${activeOffices.size} 區處`
}
