import { useEffect, useRef, useState } from 'react'
import { ChevronDown, ChevronRight, UserCircle2, Settings, LogOut, PanelLeft, Check, Minus } from 'lucide-react'
import {
  useCaseFilter,
  caseFilterLabel,
  caseFilterSummary,
  getFilterSnapshot,
  CASES,
  CASE_COUNTY_MAP,
  COUNTY_NAME_MAP,
} from '@/store/useCaseFilter'
import { useNav } from '@/store/useNav'
import { ProfileModal } from '@/components/layout/ProfileModal'

/*
 * 2026-11-06 業主設計稿：拿掉「設定」、logo 前的 FET 方塊與案別徽章；案別下拉移到 logo 右側
 * （直接顯示已選案別全名）；「帳號」點開個人資料維護。
 * 2026-11-17 同步正式機系統總覽截圖：加回「設定」（demo 無功能）；案別未選時顯示「全部」，
 * 按鈕改為品牌淡粉底、無框，已選文字用品牌紅。
 * 2026-12-01 調整：案別與縣市篩選僅控制「系統總覽」與「DCU總覽」，只在該兩頁顯示下拉。
 */

export function Topbar({ onToggleSidebar }: { onToggleSidebar: () => void }) {
  const [profile, setProfile] = useState(false)
  const view = useNav((s) => s.view)
  const showCaseFilter = view === 'overview' || view === 'warroom'
  return (
    <header className="h-14 shrink-0 bg-chrome shadow-[0_1px_4px_rgba(120,60,70,0.12)] relative z-10 flex items-center px-4 gap-3">
      {/* sidebar collapse toggle */}
      <button
        onClick={onToggleSidebar}
        className="grid place-items-center h-9 w-9 rounded-lg text-ink-sub hover:bg-inset hover:text-ink"
        title="收合 / 展開側欄"
        aria-label="收合 / 展開側欄"
      >
        <PanelLeft size={18} />
      </button>

      <span className="text-[17px] font-bold text-ink">OpenHES</span>

      {/* 案別下拉 — 僅於系統總覽、DCU總覽顯示 */}
      {showCaseFilter && <CaseDropdown />}

      <div className="flex-1" />

      <nav className="flex items-center gap-1 text-ink-sub">
        <TopAction icon={<UserCircle2 size={16} />} label="帳號" onClick={() => setProfile(true)} />
        <TopAction icon={<Settings size={16} />} label="設定" />
        <TopAction icon={<LogOut size={16} />} label="登出" />
      </nav>
      {profile && <ProfileModal onClose={() => setProfile(false)} />}
    </header>
  )
}

/**
 * 案別與縣市 dropdown — 支援複數勾選，左右雙欄結構：
 * 左欄為案別清單（支援全選／半選／未選），右欄即時顯示該案別所涵蓋的縣市（各案別縣市不同）。
 * 勾選變動即時同步至 useCaseFilter 與系統總覽，不需另外點按套用。
 * TODO: 案別與縣市清單及篩選邏輯需接 API；目前為前端 demo。
 */
function CaseDropdown() {
  const [open, setOpen] = useState(false)
  const [activeCaseId, setActiveCaseId] = useState<string>(CASES[0].id)
  const selectedCountiesByCase = useCaseFilter((s) => s.selectedCountiesByCase)
  const toggle = useCaseFilter((s) => s.toggle)
  const toggleCounty = useCaseFilter((s) => s.toggleCounty)
  const setCaseCounties = useCaseFilter((s) => s.setCaseCounties)
  const selectAll = useCaseFilter((s) => s.selectAll)
  const clearAll = useCaseFilter((s) => s.clearAll)
  const ref = useRef<HTMLDivElement>(null)

  // close on outside click
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [open])

  const label = caseFilterLabel(selectedCountiesByCase)
  const snapshot = getFilterSnapshot(selectedCountiesByCase)
  const summaryRows = caseFilterSummary(selectedCountiesByCase)
  const showSummaryTip = !open && !snapshot.isAllSelected && !snapshot.isEmpty
  const activeCase = CASES.find((c) => c.id === activeCaseId) ?? CASES[0]
  const activeCaseAllCounties = CASE_COUNTY_MAP[activeCase.id] ?? []
  const activeCasePicked = selectedCountiesByCase[activeCase.id] ?? new Set<string>()
  const activeCaseAllOn = activeCaseAllCounties.length > 0 && activeCasePicked.size === activeCaseAllCounties.length

  return (
    <div ref={ref} className="relative shrink-0 group">
      <button
        onClick={() => setOpen((o) => !o)}
        className="ml-2 flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-brand-soft px-3 py-1.5 text-sm hover:bg-brand-soft-hover"
      >
        <span className="text-ink-sub">案別</span>
        <span className="text-brand font-semibold whitespace-nowrap">{label}</span>
        <ChevronDown size={15} className={`text-brand transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {/* 關閉狀態下，若有套用篩選則滑過按鈕浮出完整已選明細 */}
      {showSummaryTip && (
        <div className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-150 absolute left-2 top-full mt-1.5 z-40 w-[340px] rounded-xl bg-surface border border-border shadow-card p-3">
          <div className="text-[11px] font-medium text-ink-mut mb-1.5">
            目前已套用篩選（{snapshot.selectedCaseCount} 案・{snapshot.activeCounties.size} 縣市）
          </div>
          <div className="flex flex-col gap-1.5 max-h-[240px] overflow-y-auto">
            {summaryRows.map((row) => (
              <div key={row.id} className="flex items-start gap-2 text-[12px] leading-snug">
                <span className="font-semibold text-ink shrink-0">{row.caseText}</span>
                <span className={row.isFull ? 'text-ink-mut' : 'text-brand font-medium'}>
                  {row.countyText}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {open && (
        <div className="absolute left-0 top-full mt-1.5 z-40 w-[496px] rounded-xl bg-surface border border-border shadow-card overflow-hidden">
          {/* 頂部操作列 */}
          <div className="flex items-center justify-between px-3.5 py-2 border-b border-divider bg-inset/40">
            <span className="text-[12px] font-medium text-ink-sub">案別與縣市篩選（可複選）</span>
            <div className="flex items-center gap-2.5">
              {!snapshot.isAllSelected && (
                <button
                  type="button"
                  onClick={selectAll}
                  className="text-[11.5px] font-medium text-brand hover:underline"
                >
                  全部全選
                </button>
              )}
              {!snapshot.isEmpty && (
                <button
                  type="button"
                  onClick={clearAll}
                  className="text-[11.5px] text-ink-sub hover:text-brand hover:underline"
                >
                  全部清空
                </button>
              )}
            </div>
          </div>

          {/* 雙欄主體：左欄案別 ｜ 右欄該案別涵蓋縣市 */}
          <div className="flex min-h-[230px]">
            {/* 左欄：案別 */}
            <div className="w-[236px] shrink-0 border-r border-divider flex flex-col">
              <div className="px-3 py-1.5 text-[11px] font-medium text-ink-mut border-b border-divider/60 bg-inset/20">
                案別（點擊檢視涵蓋縣市）
              </div>
              <div className="py-1 overflow-y-auto max-h-[240px]">
              {CASES.map((c) => {
                const allCounties = CASE_COUNTY_MAP[c.id] ?? []
                const pickedCount = selectedCountiesByCase[c.id]?.size ?? 0
                const isAll = allCounties.length > 0 && pickedCount === allCounties.length
                const isPartial = pickedCount > 0 && pickedCount < allCounties.length
                const isFocused = activeCase.id === c.id

                return (
                  <div
                    key={c.id}
                    onClick={() => setActiveCaseId(c.id)}
                    className={`w-full flex items-center gap-2 px-3 py-2 text-[13px] cursor-pointer transition-colors ${
                      isFocused ? 'bg-brand-soft/80' : 'hover:bg-inset'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        toggle(c.id)
                        setActiveCaseId(c.id)
                      }}
                      title={isAll ? `取消全選${c.name}` : `全選${c.name}所有縣市`}
                      aria-label={isAll ? `取消全選${c.name}` : `全選${c.name}`}
                      className={`grid place-items-center h-4 w-4 rounded border shrink-0 transition-colors ${
                        isAll || isPartial
                          ? 'bg-brand border-brand text-white'
                          : 'bg-surface border-border-strong text-transparent hover:border-brand/60'
                      }`}
                      style={isAll || isPartial ? undefined : { borderColor: '#D8C9CC' }}
                    >
                      {isAll && <Check size={12} strokeWidth={3} />}
                      {isPartial && <Minus size={12} strokeWidth={3} />}
                    </button>

                    <div className="flex-1 min-w-0 flex items-baseline gap-1.5">
                      <span className={pickedCount > 0 || isFocused ? 'text-ink font-semibold' : 'text-ink-sub'}>
                        {c.name}
                      </span>
                      <span
                        className={`font-mono text-[11px] tabular-nums ${
                          pickedCount > 0 ? 'text-brand font-medium' : 'text-ink-mut'
                        }`}
                      >
                        {c.code}-{c.vendor}
                      </span>
                    </div>

                    <span
                      className={`text-[11px] tabular-nums px-1.5 py-0.5 rounded ${
                        isPartial
                          ? 'bg-brand/10 text-brand font-semibold'
                          : pickedCount > 0
                            ? 'text-ink-sub'
                            : 'text-ink-mut'
                      }`}
                    >
                      {pickedCount}/{allCounties.length}
                    </span>

                    <ChevronRight
                      size={14}
                      className={`shrink-0 transition-colors ${isFocused ? 'text-brand' : 'text-ink-mut/60'}`}
                    />
                  </div>
                )
              })}
              </div>
            </div>

            {/* 右欄：該案別涵蓋的縣市勾選 */}
            <div className="flex-1 min-w-0 flex flex-col">
              <div className="flex items-center justify-between px-3 py-1.5 border-b border-divider/60 bg-inset/20">
                <span className="text-[11.5px] font-medium text-ink">
                  {activeCase.name}
                  <span className="ml-1 font-mono text-[11px] text-ink-mut">
                    ({activeCase.code}-{activeCase.vendor})
                  </span>
                  <span className="ml-1.5 text-ink-sub">涵蓋縣市</span>
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setCaseCounties(activeCase.id, activeCaseAllOn ? [] : activeCaseAllCounties)
                  }
                  className="text-[11px] font-medium text-brand hover:underline shrink-0"
                >
                  {activeCaseAllOn ? '清空' : '全選'}
                </button>
              </div>

              <div className="flex-1 p-2 overflow-y-auto max-h-[220px]">
                <div className="grid grid-cols-2 gap-1">
                  {activeCaseAllCounties.map((cid) => {
                    const checked = activeCasePicked.has(cid)
                    const countyName = COUNTY_NAME_MAP[cid] ?? cid
                    return (
                      <button
                        key={cid}
                        type="button"
                        onClick={() => toggleCounty(activeCase.id, cid)}
                        className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[13px] text-left transition-colors ${
                          checked ? 'bg-brand-soft/60 hover:bg-brand-soft' : 'hover:bg-inset'
                        }`}
                      >
                        <span
                          className={`grid place-items-center h-4 w-4 rounded border shrink-0 transition-colors ${
                            checked
                              ? 'bg-brand border-brand text-white'
                              : 'bg-surface border-border-strong text-transparent'
                          }`}
                          style={checked ? undefined : { borderColor: '#D8C9CC' }}
                        >
                          {checked && <Check size={12} strokeWidth={3} />}
                        </span>
                        <span className={checked ? 'text-ink font-medium' : 'text-ink-sub'}>
                          {countyName}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* 底部即時統計 */}
          <div className="flex items-center justify-between px-3.5 py-1.5 text-[11px] text-ink-mut border-t border-divider bg-inset/30">
            <span>
              已選 <b className="text-ink-sub font-semibold">{snapshot.selectedCaseCount}</b> 案・
              <b className="text-ink-sub font-semibold">{snapshot.activeCounties.size}</b> 縣市
            </span>
          </div>
        </div>
      )}
    </div>
  )
}

function TopAction({ icon, label, onClick }: { icon: React.ReactNode; label: string; onClick?: () => void }) {
  return (
    <button onClick={onClick} className="flex items-center gap-1.5 text-sm px-2.5 py-1.5 rounded-lg hover:bg-inset hover:text-ink">
      {icon}
      <span>{label}</span>
    </button>
  )
}
