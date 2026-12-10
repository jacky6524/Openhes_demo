import { useEffect, useMemo, useState } from 'react'
import { Check, ClipboardList, Search } from 'lucide-react'
import { PageTitle } from '@/components/shared/PageTitle'
import { appMessage } from '@/components/shared/MessageHost'
import { CheckBox } from '@/components/perm/PermUi'
import { useCaseFilter, caseFullName } from '@/store/useCaseFilter'
import { TAIWAN_COUNTIES, COUNTY_NAME_BY_ID, type CountyDef, type Office } from '@/data/offices'

const AREAS: CountyDef['area'][] = ['北部', '中部', '南部', '東部', '離島']
const AREA_BY_COUNTY: Record<string, CountyDef['area']> = Object.fromEntries(
  TAIWAN_COUNTIES.map((c) => [c.id, c.area]),
)

function areaOfOffice(o: Office): CountyDef['area'] {
  const first = o.counties[0]
  return (first && AREA_BY_COUNTY[first]) || '北部'
}

/**
 * 通訊組態 → 案別管理（版面與樣式 100% 對齊「角色權限管理」）：
 * 左側列出所有案別清單，右側勾選該案別涵蓋的台電區處（依北／中／南／東／離島分組），
 * 儲存後即時同步至頂欄「案別」下拉選單與系統總覽地圖。
 */
export function CaseManage() {
  const cases = useCaseFilter((s) => s.cases)
  const caseOfficeMap = useCaseFilter((s) => s.caseOfficeMap)
  const offices = useCaseFilter((s) => s.offices)
  const updateCase = useCaseFilter((s) => s.updateCase)

  const [selectedId, setSelectedId] = useState<string>(() => cases[0]?.id ?? '')
  const [q, setQ] = useState('')

  const selectedCase = cases.find((c) => c.id === selectedId) ?? cases[0] ?? null
  const activeId = selectedCase?.id ?? ''

  const [draftOffices, setDraftOffices] = useState<string[]>([])

  useEffect(() => {
    if (!selectedCase) return
    setDraftOffices([...(caseOfficeMap[selectedCase.id] ?? [])])
  }, [activeId, caseOfficeMap])

  const shownCases = useMemo(() => {
    const needle = q.trim().toLowerCase()
    if (!needle) return cases
    return cases.filter(
      (c) =>
        c.name.toLowerCase().includes(needle) ||
        c.code.toLowerCase().includes(needle) ||
        c.vendor.toLowerCase().includes(needle),
    )
  }, [cases, q])

  const officeGroups = useMemo(
    () =>
      AREAS.map((area) => ({
        area,
        items: offices.filter((o) => areaOfOffice(o) === area),
      })).filter((g) => g.items.length > 0),
    [offices],
  )

  const savedOffices = activeId ? (caseOfficeMap[activeId] ?? []) : []
  const dirty = useMemo(() => {
    if (!selectedCase) return false
    if (draftOffices.length !== savedOffices.length) return true
    const s = new Set(savedOffices)
    return draftOffices.some((code) => !s.has(code))
  }, [selectedCase, draftOffices, savedOffices])

  const pickCase = (id: string) => {
    if (id === activeId) return
    if (dirty && !window.confirm('這個案別的區處尚未儲存，要放棄變更嗎？')) return
    setSelectedId(id)
  }

  const toggleOffice = (code: string) => {
    setDraftOffices((cur) =>
      cur.includes(code)
        ? cur.filter((x) => x !== code)
        : offices.map((o) => o.code).filter((x) => x === code || cur.includes(x)),
    )
  }

  const toggleGroup = (codes: string[], allSelected: boolean) => {
    const codeSet = new Set(codes)
    setDraftOffices((cur) => {
      if (allSelected) return cur.filter((x) => !codeSet.has(x))
      const merged = new Set([...cur, ...codes])
      return offices.map((o) => o.code).filter((x) => merged.has(x))
    })
  }

  const allOfficesOn = offices.length > 0 && draftOffices.length === offices.length
  const toggleAllOffices = () => setDraftOffices(allOfficesOn ? [] : offices.map((o) => o.code))

  const revert = () => {
    if (!selectedCase) return
    setDraftOffices([...(caseOfficeMap[selectedCase.id] ?? [])])
  }

  const save = () => {
    if (!selectedCase || !dirty) return
    updateCase(
      selectedCase.id,
      { name: selectedCase.name, code: selectedCase.code, vendor: selectedCase.vendor },
      draftOffices,
    )
    appMessage.success(`已更新「${caseFullName(selectedCase)}」的區處設定`)
  }

  return (
    <div className="flex h-full min-w-[1180px] flex-col">
      {/* 頁面標題列（同角色權限管理） */}
      <div className="flex h-14 shrink-0 items-center gap-2 px-6">
        <PageTitle title="案別管理" icon={<ClipboardList size={20} className="text-brand" />} />
      </div>

      <div className="flex min-h-0 flex-1 gap-4 px-6 pb-6 pt-3">
        {/* 左：案別列表（同角色列表） */}
        <div className="flex w-[320px] shrink-0 flex-col overflow-hidden rounded-2xl bg-surface shadow-card">
          <div className="flex h-14 shrink-0 items-center gap-2 border-b border-divider px-4">
            <h2 className="flex-1 text-[16px] font-semibold text-ink">案別列表</h2>
            <span className="text-[12.5px] tabular-nums text-ink-mut">共 {cases.length} 案</span>
          </div>

          <div className="flex min-h-0 flex-1 flex-col gap-3 p-4">
            <div className="flex shrink-0 items-center gap-1 rounded-md bg-bg py-2.5 pl-3 pr-2">
              <Search size={16} className="shrink-0 text-ink-mut" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="搜尋"
                className="w-full bg-transparent text-[14px] text-ink outline-none placeholder:text-ink-mut"
              />
            </div>

            <div className="flex min-h-0 flex-1 flex-col gap-1 overflow-auto">
              {shownCases.map((c) => {
                const active = c.id === activeId
                const cnt = caseOfficeMap[c.id]?.length ?? 0
                return (
                  <div
                    key={c.id}
                    onClick={() => pickCase(c.id)}
                    className={[
                      'flex h-10 shrink-0 cursor-pointer items-center justify-between gap-2 rounded-md px-3 text-[14px] font-medium text-ink',
                      active ? 'bg-brand-soft' : 'hover:bg-inset',
                    ].join(' ')}
                  >
                    <span className="min-w-0 flex-1 truncate" title={caseFullName(c)}>
                      {c.name}
                      <span className="ml-1.5 font-mono text-[12px] font-normal text-ink-mut">
                        {c.code}-{c.vendor}
                      </span>
                    </span>
                    <span className="shrink-0 text-[12px] tabular-nums text-ink-mut">{cnt} 區處</span>
                  </div>
                )
              })}
              {shownCases.length === 0 && (
                <p className="px-3 py-8 text-center text-[13px] text-ink-mut">查無案別</p>
              )}
            </div>
          </div>
        </div>

        {/* 右：案別區處設定（同角色權限卡片） */}
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-2xl bg-surface shadow-card">
          <div className="flex h-14 shrink-0 items-center gap-3 border-b border-divider px-4">
            <h2 className="min-w-0 flex-1 truncate text-[16px] font-semibold text-ink">
              {selectedCase ? caseFullName(selectedCase) : '未選取案別'}
            </h2>
            <button
              type="button"
              onClick={revert}
              disabled={!dirty}
              className="rounded-lg border-[0.5px] border-border-strong px-3 py-1.5 text-[14px] font-semibold text-ink-sub hover:bg-inset disabled:opacity-40 disabled:hover:bg-transparent"
            >
              取消
            </button>
            <button
              type="button"
              onClick={save}
              disabled={!dirty}
              className="rounded-lg bg-[#E7000B] px-3 py-1.5 text-[14px] font-semibold text-white hover:opacity-90 disabled:opacity-40 disabled:hover:opacity-40"
            >
              儲存變更
            </button>
          </div>

          {selectedCase ? (
            <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-auto p-4">
              {/* 涵蓋區處（樣式比照角色權限管理的功能權限區） */}
              <div className="flex shrink-0 flex-col rounded-xl bg-bg">
                <div className="flex items-center gap-2 px-4 pt-4 pb-2">
                  <CheckBox
                    checked={allOfficesOn}
                    indeterminate={draftOffices.length > 0 && !allOfficesOn}
                    onChange={toggleAllOffices}
                  />
                  <h3 className="text-[16px] font-semibold text-ink">涵蓋區處</h3>
                  <span className="text-[12.5px] tabular-nums text-ink-mut">
                    已勾選 {draftOffices.length} / {offices.length} 區處・勾選內容將同步至頂欄案別下拉選單
                  </span>
                </div>

                {officeGroups.map(({ area, items }) => {
                  const codes = items.map((o) => o.code)
                  const onCount = codes.filter((code) => draftOffices.includes(code)).length
                  const groupAllOn = codes.length > 0 && onCount === codes.length
                  return (
                    <div
                      key={area}
                      className="grid grid-cols-[220px_minmax(0,1fr)] items-start gap-4 border-t border-divider px-4 py-3"
                    >
                      <div className="flex flex-col gap-1">
                        <div className="flex items-center gap-1">
                          <CheckBox
                            checked={groupAllOn}
                            indeterminate={onCount > 0 && !groupAllOn}
                            onChange={() => toggleGroup(codes, groupAllOn)}
                          />
                          <h4 className="text-[15px] font-semibold text-ink">{area}</h4>
                        </div>
                        <span className="pl-7 text-[12px] tabular-nums text-ink-mut">
                          已勾選 {onCount} / {codes.length} 項
                        </span>
                      </div>

                      <div className="grid grid-cols-[repeat(auto-fill,minmax(168px,1fr))] gap-2">
                        {items.map((o) => {
                          const on = draftOffices.includes(o.code)
                          const countyNames = o.counties.map((cid) => COUNTY_NAME_BY_ID[cid] ?? cid).join('、')
                          return (
                            <Chip
                              key={o.code}
                              on={on}
                              onClick={() => toggleOffice(o.code)}
                              label={`${o.code} ${o.name}`}
                              hint={countyNames ? `涵蓋縣市：${countyNames}` : undefined}
                            />
                          )
                        })}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          ) : (
            <div className="grid flex-1 place-items-center text-[13.5px] text-ink-mut">請從左側選擇案別</div>
          )}
        </div>
      </div>
    </div>
  )
}

/** 可選項目格（完全比照 RolePermission 的 Chip） */
function Chip({
  on,
  onClick,
  label,
  hint,
}: {
  on: boolean
  onClick: () => void
  label: string
  hint?: string
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={on}
      onClick={onClick}
      title={hint}
      className={[
        'flex items-center gap-2 rounded-lg border px-3 py-2 text-left text-[13.5px] transition-colors',
        on ? 'border-brand/40 bg-brand-soft text-ink' : 'border-border bg-surface text-ink-sub hover:border-brand',
      ].join(' ')}
    >
      <span
        className={[
          'grid h-3.5 w-3.5 shrink-0 place-items-center rounded-[2px] border',
          on ? 'border-brand bg-brand text-white' : 'border-border-strong bg-surface',
        ].join(' ')}
      >
        {on && <Check size={11} strokeWidth={3} />}
      </span>
      <span className="min-w-0 truncate">{label}</span>
    </button>
  )
}
