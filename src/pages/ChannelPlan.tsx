import { useRef, useState } from 'react'
import { ClipboardList } from 'lucide-react'
import { Th, FilterHead, MenuItem, InfiniteFooter, useInfiniteRows } from '@/components/table/tableBits'
import { PageTitle } from '@/components/shared/PageTitle'
import { SpectrumChart } from '@/components/module/SpectrumChart'
import { ChannelManageModal } from '@/components/module/ChannelManageModal'
import { LANES, laneColor, CHANNEL_ROWS, rowKey, type Lane, type ChannelRow } from '@/data/channelPlan'

/**
 * 裝置模組 → 頻道規劃。
 *
 * 2026-11-04 業主意見：頻譜圖放在表格下方、版面撐滿視窗（表格吃剩下高度並自捲，頻譜圖固定在底部）。
 * 2026-11-11 業主意見：
 *   · 頻點改照業主提供的「頻點資料」：欄位 案別／HES設定／Channel1／頻點1／Channel2／頻點2（資料見 data/channelPlan.ts）
 *   · 分類維持**廠商**（業主：不要以案別分）；HES 設定 → 廠商 的對照目前是 mock
 *   · 頻點容易集中在一小段 → 頻譜圖可動態拉伸（見 components/module/SpectrumChart.tsx）
 * 2026-11-19 業主意見：CCM 改稱 Channel；DELTA 分成（二案）（四五案）兩列；合併標籤 R.sR → R/sR；
 *   同廠商頻點不再用深淺區分主副頻道，「組別」改成點選時的動態框（點表格列或頻譜色塊）。
 * 表格篩選廠商時，頻譜圖其他列淡化；滑過表格列或頻譜色塊，兩邊同步以動態框／反白標出同組頻點；點選則固定框選。
 */
const ALL = 'ALL'
const fmt = (f: number) => (Math.round(f * 100) / 100).toString()

export function ChannelPlan() {
  const [allRows, setAllRows] = useState<ChannelRow[]>(() => CHANNEL_ROWS)
  const [vendor, setVendor] = useState<string>(ALL)
  const [open, setOpen] = useState(false)
  const [manageOpen, setManageOpen] = useState(false)
  const [hover, setHover] = useState<string[]>([])
  const [selected, setSelected] = useState<string | null>(null)
  const rows = allRows.filter((r) => vendor === ALL || r.lane === vendor)
  const scrollRef = useRef<HTMLDivElement>(null)
  const { visible, sentinelRef, hasMore } = useInfiniteRows(rows.length, [vendor, allRows.length], 40)

  const scrollToRow = (k: string) => {
    const container = scrollRef.current
    const el = document.getElementById(`channel-row-${k}`)
    if (container && el) {
      const containerRect = container.getBoundingClientRect()
      const elRect = el.getBoundingClientRect()
      const offset = elRect.top - containerRect.top + container.scrollTop - (container.clientHeight / 2) + (elRect.height / 2)
      container.scrollTo({ top: Math.max(0, offset), behavior: 'smooth' })
    }
  }

  // 點選頻譜色塊或表格列時切換選取狀態，並自動平滑捲動到對應的那一列
  const handleSelect = (k: string | null) => {
    setSelected(k)
    if (!k) return

    // 若點選的項目所屬廠商被目前過濾器隱藏，切回 ALL 以確保表格列顯示
    const targetRow = allRows.find((r) => rowKey(r) === k)
    if (targetRow && vendor !== ALL && targetRow.lane !== vendor) {
      setVendor(ALL)
    }

    requestAnimationFrame(() => scrollToRow(k))
    setTimeout(() => scrollToRow(k), 40)
    setTimeout(() => scrollToRow(k), 120)
  }

  // 頻道管理：按右上「儲存」後一次套用所有變更
  const handleApplyChannels = (nextRows: ChannelRow[], focusKey?: string | null) => {
    setAllRows(nextRows)
    setHover([])
    if (focusKey && nextRows.some((r) => rowKey(r) === focusKey)) {
      setSelected(focusKey)
    } else if (selected && !nextRows.some((r) => rowKey(r) === selected)) {
      setSelected(null)
    }
  }

  return (
    <div className="flex h-full min-w-[1280px] flex-col gap-3 p-4">
      <div className="flex shrink-0 items-center justify-between gap-3">
        <PageTitle title="頻道規劃" icon={<ClipboardList size={20} className="text-brand" />} />
        <button
          type="button"
          onClick={() => setManageOpen(true)}
          className="rounded-lg bg-[#E7000B] px-3 py-1.5 text-[14px] font-semibold text-white hover:opacity-90"
        >
          頻道管理
        </button>
      </div>

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-card border border-border bg-surface shadow-card">
        <div ref={scrollRef} className="min-h-[220px] flex-1 overflow-auto">
          <table className="w-full table-fixed text-[13px] border-collapse">
            <colgroup>
              <col style={{ width: '160px' }} />
              <col style={{ width: '120px' }} />
              <col style={{ width: '120px' }} />
              <col /><col /><col /><col />
            </colgroup>
            <thead>
              <tr className="text-ink-sub">
                <Th className="sticky top-0 z-20 bg-inset">
                  <FilterHead label={vendor === ALL ? '廠商' : `廠商：${vendor}`} open={open} onToggle={() => setOpen((o) => !o)}>
                    {[ALL, ...LANES].map((c) => (
                      <MenuItem key={c} active={vendor === c} onClick={() => { setVendor(c); setOpen(false) }}>{c}</MenuItem>
                    ))}
                  </FilterHead>
                </Th>
                {['案別', 'HES設定', 'Channel1', '頻點1（MHz）', 'Channel2', '頻點2（MHz）'].map((c) => (
                  <Th key={c} className="sticky top-0 z-10 bg-inset">{c}</Th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, visible).map((r) => {
                const k = rowKey(r)
                const on = selected === k
                return (
                  <tr
                    key={k}
                    id={`channel-row-${k}`}
                    onMouseEnter={() => setHover([k])}
                    onMouseLeave={() => setHover([])}
                    onClick={() => handleSelect(on ? null : k)}
                    title={on ? '再點一次取消選取' : '點選以在頻譜圖框出這組頻點'}
                    className={[
                      'cursor-pointer border-b border-divider transition-colors duration-150',
                      on ? 'bg-brand-soft ring-1 ring-inset ring-brand/40 font-medium' : hover.includes(k) ? 'bg-inset' : '',
                    ].join(' ')}
                  >
                    <td className="px-3 py-2.5">
                      <span className="inline-flex items-center gap-2 font-semibold text-ink">
                        <span className="size-2.5 rounded-sm" style={{ background: laneColor(r.lane) }} />{r.lane}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-ink-sub">{r.cases.join('/')}</td>
                    <td className="px-3 py-2.5 font-semibold text-ink">{r.hes}</td>
                    <td className="px-3 py-2.5 tabular-nums text-ink">{r.ch1}</td>
                    <FreqCell r={r} field="f1" />
                    <td className="px-3 py-2.5 tabular-nums text-ink">{r.ch2 ?? '-'}</td>
                    <FreqCell r={r} field="f2" />
                  </tr>
                )
              })}
            </tbody>
          </table>
          <div ref={sentinelRef} />
        </div>
        <InfiniteFooter loaded={Math.min(visible, rows.length)} total={rows.length} hasMore={hasMore} onTop={() => scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' })} />
      </div>

      <SpectrumChart rows={allRows} focus={vendor === ALL ? null : (vendor as Lane)} highlight={hover} onHover={setHover} selected={selected} onSelect={handleSelect} />

      {manageOpen && (
        <ChannelManageModal
          rows={allRows}
          onApply={handleApplyChannels}
          onClose={() => setManageOpen(false)}
        />
      )}
    </div>
  )
}

/** 頻點欄：與 Channel 換算對不上的（原始資料疑似筆誤）用橘字＋說明，不擅自更正 */
function FreqCell({ r, field }: { r: ChannelRow; field: 'f1' | 'f2' }) {
  const v = r[field]
  if (v === null) return <td className="px-3 py-2.5 text-ink">-</td>
  const bad = r.suspect?.field === field ? r.suspect.expected : null
  return (
    <td className="px-3 py-2.5 tabular-nums">
      {bad === null ? (
        <span className="text-ink">{fmt(v)}</span>
      ) : (
        <span className="text-[#B45309]" title={`依 Channel 換算應為 ${fmt(bad)}，原始資料為 ${fmt(v)}，待業主確認`}>
          {fmt(v)} <span className="text-[12px]">（換算應為 {fmt(bad)}，待確認）</span>
        </span>
      )}
    </td>
  )
}
