import { useMemo, useRef, useState } from 'react'
import {
  Th, SortHead, FilterHead, MenuItem, InfiniteFooter, useInfiniteRows, RED, type SortDir,
} from '@/components/table/tableBits'
import { status as statusTok } from '@/tokens'
import { PageTitle } from '@/components/shared/PageTitle'
import { Field, QueryButtons } from '@/components/shared/QueryFields'
import { FIELD_BOX } from '@/components/shared/TargetSearch'

/**
 * 裝置管理 · 註冊衝突（Figma 3971:30755；2026-10-22 業主新版設計稿「註冊衝突.png」）。
 *
 * 2026-11-11 業主意見＋設計稿（1111調整內容/1110修改）：
 *   - 移除「資料與回報不一致」這個大分類：衝突原因直接標「未匯入資料」或對不上的欄位（電號／MAC/IMEI／模組型號，可多個）
 *   - 上方改成「衝突數量統計」卡：衝突總數／未匯入資料／電號衝突／MAC/IMEI衝突／模組型號衝突；點卡片＝篩選
 *     （2026-11-19 業主：衝突總數排到最左）
 *   - 列表上方加搜尋列：表號、電號、MAC/IMEI、DCU編號
 *   - 移除欄位裡的打勾／叉叉圖示；對不上的欄位維持「灰字資料＋紅字回報」
 * 一筆回報一列；未匯入資料的列，電號／MAC·IMEI／模組型號直接顯示回報值。資料全為 mock。
 */
type FieldKey = 'elecNo' | 'mac' | 'model'
type Reason = 'unimported' | FieldKey
type FilterMode = null | 'conflict' | Reason
interface Triple { elecNo: string; mac: string; model: string }
interface Conflict {
  reportNo: string // 回報表號
  unimported: boolean
  reported: Triple // 模組實際回報的值
  data: Triple // OpenHES 內的資料；「未匯入資料」列不會用到
  dcu: string // DCU編號
  address: string
  at: string
}

const MODELS = ['SGCM-W15-TFB', 'SGCM-W61-TFB', 'SGCM-N71-NBF']
const FIELDS: FieldKey[] = ['elecNo', 'mac', 'model']

/** 45 筆：前 30 筆未匯入，之後 15 筆有欄位對不上；三個欄位依序輪流錯開，每筆至少錯一個 */
const ROWS: Conflict[] = Array.from({ length: 45 }, (_, i) => {
  const n = i + 1
  const reported: Triple = {
    elecNo: `08-${88407303 + (n % 4) * 11}`,
    mac: String(35534545436 + (n % 4) * 97),
    model: MODELS[0],
  }
  const unimported = i < 30
  // mask 的 bit 決定哪個欄位對不上（1..7，不會是 0）
  const mask = 1 + ((i - 30) % 7)
  const data: Triple = {
    elecNo: mask & 1 ? `08-${88407303 + n * 3}` : reported.elecNo,
    mac: mask & 2 ? String(35534318436 + n * 7) : reported.mac,
    model: mask & 4 ? MODELS[1] : reported.model,
  }
  return {
    reportNo: `AB-TR-${String(n).padStart(3, '0')}`,
    unimported,
    reported,
    data,
    dcu: i % 3 === 0 ? '--' : `04997BC0900-${1 + (i % 3)}`,
    address: '新北市新店區寶元路一段84巷3號',
    at: `2025/01/${String(1 + (i % 28)).padStart(2, '0')} 10:30:00`,
  }
})

const mismatch = (r: Conflict, k: FieldKey) => !r.unimported && r.data[k] !== r.reported[k]
const reasonsOf = (r: Conflict): Reason[] => (r.unimported ? ['unimported'] : FIELDS.filter((k) => mismatch(r, k)))

/**
 * 統計卡與表格 Tag 配色（參考 MDMS 查詢卡片低飽和色底 tint ＋ 主色 line）：
 * - 衝突總數：品牌紅；三類欄位衝突刻意拉開色相（藍紫／青藍／暖琥珀），避免與衝突總數相近
 * - 未匯入資料（獨立分類，不計入衝突總數）：中性石板灰
 */
const REASON: Record<Reason, { label: string; stat: string; line: string; tint: string }> = {
  elecNo: { label: '電號', stat: '電號衝突', line: '#5B5BD6', tint: '#F2F2FD' },
  mac: { label: 'MAC/IMEI', stat: 'MAC/IMEI衝突', line: '#0E8FA8', tint: '#EAF6FA' },
  model: { label: '模組型號', stat: '模組型號衝突', line: '#B45309', tint: '#FDF6EB' },
  unimported: { label: '未匯入資料', stat: '未匯入資料', line: '#475569', tint: '#F3F4F6' },
}
const CONFLICT_TONE = { line: '#C10007', tint: '#FDF2F2' }
const REASON_KEYS: Reason[] = ['elecNo', 'mac', 'model', 'unimported']

const CONFLICT_ROWS = ROWS.filter((r) => !r.unimported)
const CONFLICT_TOTAL = CONFLICT_ROWS.length
const SINGLE_CONFLICT_COUNT = CONFLICT_ROWS.filter((r) => reasonsOf(r).length === 1).length
const MULTI_CONFLICT_COUNT = CONFLICT_TOTAL - SINGLE_CONFLICT_COUNT
const COUNT: Record<Reason, number> = {
  unimported: ROWS.filter((r) => r.unimported).length,
  elecNo: ROWS.filter((r) => mismatch(r, 'elecNo')).length,
  mac: ROWS.filter((r) => mismatch(r, 'mac')).length,
  model: ROWS.filter((r) => mismatch(r, 'model')).length,
}

type SortKey = 'reportNo' | 'dcu' | 'address' | 'at'
interface Query { reportNo: string; elecNo: string; mac: string; dcu: string }
const EMPTY_Q: Query = { reportNo: '', elecNo: '', mac: '', dcu: '' }
const has = (v: string, q: string) => !q.trim() || v.toLowerCase().includes(q.trim().toLowerCase())

export function RegistrationConflict() {
  const [filterMode, setFilterMode] = useState<FilterMode>(null)
  const [draft, setDraft] = useState<Query>(EMPTY_Q)
  const [query, setQuery] = useState<Query>(EMPTY_Q)
  const [filterOpen, setFilterOpen] = useState(false)
  const [sortKey, setSortKey] = useState<SortKey | null>(null)
  const [sortDir, setSortDir] = useState<SortDir>('asc')
  const scrollRef = useRef<HTMLDivElement>(null)

  const toggleFilter = (mode: Exclude<FilterMode, null>) =>
    setFilterMode((cur) => (cur === mode ? null : mode))

  const rows = useMemo(() => {
    const hit = ROWS.filter((r) => {
      const matchMode =
        filterMode === null
          ? true
          : filterMode === 'conflict'
            ? !r.unimported
            : reasonsOf(r).includes(filterMode)
      return (
        matchMode &&
        has(r.reportNo, query.reportNo) &&
        // 電號、MAC/IMEI：資料值或回報值任一符合都算（不一致時兩個值都可能是使用者手上的那個）
        (has(r.reported.elecNo, query.elecNo) || (!r.unimported && has(r.data.elecNo, query.elecNo))) &&
        (has(r.reported.mac, query.mac) || (!r.unimported && has(r.data.mac, query.mac))) &&
        has(r.dcu === '--' ? '' : r.dcu, query.dcu)
      )
    })
    if (!sortKey) return hit
    return [...hit].sort((a, b) => (sortDir === 'asc' ? 1 : -1) * a[sortKey].localeCompare(b[sortKey]))
  }, [filterMode, query, sortKey, sortDir])
  const { visible, sentinelRef, hasMore } = useInfiniteRows(rows.length, [filterMode, query, sortKey, sortDir], 10)

  const toggleSort = (k: SortKey) => {
    if (k === sortKey) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    else { setSortKey(k); setSortDir('asc') }
  }
  const head = (k: SortKey, label: string) => (
    <Th className="sticky top-0 z-10 bg-inset"><SortHead label={label} active={sortKey === k} dir={sortDir} onClick={() => toggleSort(k)} /></Th>
  )
  const input = (k: keyof Query, label: string) => (
    <Field label={label}>
      <input
        value={draft[k]}
        onChange={(e) => setDraft({ ...draft, [k]: e.target.value })}
        onKeyDown={(e) => e.key === 'Enter' && setQuery(draft)}
        placeholder="請輸入"
        className={`${FIELD_BOX} h-9 w-[220px] py-0`}
      />
    </Field>
  )

  return (
    <div className="flex h-full min-h-0 flex-col gap-3 p-4 min-w-[1280px]">
      <div className="shrink-0">
        <PageTitle title="註冊衝突" />
      </div>

      <div className="grid shrink-0 grid-cols-[minmax(0,4fr)_minmax(0,1fr)] items-stretch gap-3">
        {/* 左：衝突數量統計（衝突總數與三項欄位不符包在同一組） */}
        <Panel title="衝突數量統計" className="flex min-w-0 flex-col">
          <div className="grid flex-1 grid-cols-4 items-stretch gap-3">
            {/* 衝突總數（HES 與回報不符，不含未匯入資料） */}
            <Stat
              label="衝突總數"
              value={CONFLICT_TOTAL}
              tone={CONFLICT_TONE}
              breakdown={[
                { label: '單項不符', value: SINGLE_CONFLICT_COUNT },
                { label: '多項不符', value: MULTI_CONFLICT_COUNT },
              ]}
              active={filterMode === 'conflict'}
              onClick={() => toggleFilter('conflict')}
            />
            {FIELDS.map((k) => {
              const pct = CONFLICT_TOTAL ? (COUNT[k] / CONFLICT_TOTAL) * 100 : 0
              return (
                <Stat
                  key={k}
                  label={REASON[k].stat}
                  value={COUNT[k]}
                  progress={{ pct, basisLabel: '佔衝突總數', ratioText: `${COUNT[k]} / ${CONFLICT_TOTAL} 筆` }}
                  tone={REASON[k]}
                  active={filterMode === k}
                  onClick={() => toggleFilter(k)}
                />
              )
            })}
          </div>
        </Panel>

        {/* 右：未匯入資料（獨立卡片，不計入衝突總數） */}
        <Panel title="未匯入資料" className="flex min-w-0 flex-col">
          <Stat
            label="尚未匯入系統"
            value={COUNT.unimported}
            progress={{
              pct: ROWS.length ? (COUNT.unimported / ROWS.length) * 100 : 0,
              basisLabel: '佔清單總筆數',
              ratioText: `${COUNT.unimported} / ${ROWS.length} 筆`,
            }}
            tone={REASON.unimported}
            active={filterMode === 'unimported'}
            onClick={() => toggleFilter('unimported')}
            className="flex-1"
          />
        </Panel>
      </div>

      <Panel title="註冊衝突列表" className="flex min-h-0 flex-1 flex-col">
        <div className="mb-3 flex shrink-0 flex-wrap items-end gap-2">
          {input('reportNo', '表號')}
          {input('elecNo', '電號')}
          {input('mac', 'MAC/IMEI')}
          {input('dcu', 'DCU編號')}
          <QueryButtons onClear={() => { setDraft(EMPTY_Q); setQuery(EMPTY_Q); setFilterMode(null) }} onSearch={() => setQuery(draft)} />
        </div>

        <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border border-divider">
          <div ref={scrollRef} className="min-h-0 flex-1 overflow-auto">
            <table className="w-full min-w-[1240px] text-[13px] border-collapse">
              <thead>
                <tr className="text-ink-sub">
                  {head('reportNo', '回報表號')}
                  <Th className="sticky top-0 z-20 bg-inset">
                    <FilterHead label="衝突原因" open={filterOpen} onToggle={() => setFilterOpen((o) => !o)}>
                      <MenuItem active={filterMode === null} onClick={() => { setFilterMode(null); setFilterOpen(false) }}>全部</MenuItem>
                      <MenuItem active={filterMode === 'conflict'} onClick={() => { setFilterMode('conflict'); setFilterOpen(false) }}>全部衝突</MenuItem>
                      {REASON_KEYS.map((k) => (
                        <MenuItem key={k} active={filterMode === k} onClick={() => { setFilterMode(k); setFilterOpen(false) }}>{REASON[k].label}</MenuItem>
                      ))}
                    </FilterHead>
                  </Th>
                  <Th className="sticky top-0 z-10 bg-inset">電號</Th>
                  <Th className="sticky top-0 z-10 bg-inset">MAC/IMEI</Th>
                  <Th className="sticky top-0 z-10 bg-inset">模組型號</Th>
                  {head('dcu', 'DCU編號')}
                  {head('address', '用電地址')}
                  {head('at', '回報時間')}
                </tr>
              </thead>
              <tbody>
                {rows.slice(0, visible).map((r) => (
                  <tr key={r.reportNo} className="border-b border-divider hover:bg-inset/40">
                    <td className="px-3 py-3 whitespace-nowrap text-ink">{r.reportNo}</td>
                    <td className="px-3 py-3">
                      <ReasonSlots r={r} />
                    </td>
                    {FIELDS.map((k) => (
                      <td key={k} className="px-3 py-2 align-middle"><Compare r={r} k={k} /></td>
                    ))}
                    <td className="px-3 py-3 text-ink">{r.dcu}</td>
                    <td className="max-w-[220px] truncate px-3 py-3 whitespace-nowrap text-ink" title={r.address}>{r.address}</td>
                    <td className="px-3 py-3 tabular-nums whitespace-nowrap text-ink">{r.at}</td>
                  </tr>
                ))}
                {rows.length === 0 && (
                  <tr><td colSpan={8} className="px-3 py-10 text-center text-ink-mut">沒有符合條件的註冊衝突</td></tr>
                )}
              </tbody>
            </table>
            <div ref={sentinelRef} />
          </div>
          <InfiniteFooter loaded={Math.min(visible, rows.length)} total={rows.length} hasMore={hasMore} onTop={() => scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' })} />
        </div>
      </Panel>
    </div>
  )
}

/** 單一欄位：對得上（或未匯入）＝單一值；對不上＝灰字HES／紅字回報兩行（不再加勾叉圖示） */
function Compare({ r, k }: { r: Conflict; k: FieldKey }) {
  if (!mismatch(r, k)) return <span className="tabular-nums text-ink">{r.reported[k]}</span>
  return (
    <span className="flex flex-col leading-[1.35] tabular-nums">
      <span className="text-ink-mut">{r.data[k]} (HES)</span>
      <span style={{ color: RED }}>{r.reported[k]} (回報)</span>
    </span>
  )
}

/**
 * 衝突原因標籤（2026-11-19 業主：多種原因時，同種要上下對齊）——
 * 電號／MAC/IMEI／模組型號 各佔一個固定寬度的格子，沒有該原因就留空，所以每一列同種標籤都在同一個位置。
 * 「未匯入資料」只會單獨出現，從第一格開始橫跨。
 */
const SLOT_COLS = '46px 82px 70px'
function ReasonSlots({ r }: { r: Conflict }) {
  const rs = reasonsOf(r)
  return (
    <span className="grid gap-1" style={{ gridTemplateColumns: SLOT_COLS }}>
      {r.unimported ? (
        <span className="col-span-3"><ReasonPill reason="unimported" /></span>
      ) : (
        FIELDS.map((k) => <span key={k}>{rs.includes(k) && <ReasonPill reason={k} />}</span>)
      )}
    </span>
  )
}

function ReasonPill({ reason }: { reason: Reason }) {
  const t = REASON[reason]
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-md px-1.5 py-0.5 text-[12px] font-medium text-ink" style={{ background: t.tint }}>
      <span className="size-1.5 rounded-full" style={{ background: t.line }} />{t.label}
    </span>
  )
}

function Panel({ title, extra, className = '', children }: { title: string; extra?: React.ReactNode; className?: string; children: React.ReactNode }) {
  return (
    <section className={`rounded-card border border-border bg-surface p-4 shadow-card ${className}`}>
      <div className="mb-3 flex shrink-0 items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="h-4 w-[3px] rounded-full bg-danger" />
          <h3 className="text-[15px] font-semibold text-ink">{title}</h3>
        </div>
        {extra}
      </div>
      {children}
    </section>
  )
}

/**
 * 統計卡兼篩選鈕（比照 MDMS 查詢卡片 RateCard 風格）：
 * - 分項卡片：顯示白色軌道佔比進度條，並於條下方明確標示計算依據（例：佔衝突總數 8 / 15 筆）。
 * - 衝突總數：本身為基準總數、不放進度條，改顯示「單項不符／多項不符」構成拆解。
 */
function Stat({
  label,
  value,
  progress,
  breakdown,
  tone,
  active,
  onClick,
  className = '',
}: {
  label: string
  value: number
  progress?: { pct: number; basisLabel: string; ratioText: string }
  breakdown?: { label: string; value: number }[]
  tone: { line: string; tint: string }
  active: boolean
  onClick: () => void
  className?: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      title={active ? '目前篩選條件（再點一次取消）' : `篩選「${label}」`}
      className={`flex flex-col justify-between rounded-card px-4 pb-3.5 pt-3 text-left transition-shadow hover:shadow-card ${className}`}
      style={{
        background: tone.tint,
        boxShadow: active ? `inset 0 0 0 2px ${tone.line}` : undefined,
      }}
    >
      {/* 標題 */}
      <div className="truncate text-[14px] font-semibold text-ink">{label}</div>

      {/* 主數值＋單位 */}
      <div
        className="mt-2 flex items-baseline gap-1 font-bold tabular-nums"
        style={{ color: tone.line, fontSize: 32, lineHeight: 1.1 }}
      >
        {value}
        <span className="text-[12px] font-medium text-ink-sub">筆</span>
      </div>

      {/* 下段：分項顯示進度條＋明確計算依據；總數顯示構成拆解（不放進度條） */}
      {progress ? (
        <div className="mt-3 w-full">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface">
            <div
              className="h-full rounded-full transition-all"
              style={{ width: `${Math.min(100, Math.max(0, progress.pct))}%`, background: tone.line }}
            />
          </div>
          <div className="mt-1.5 flex items-center justify-between gap-2 text-[12px] tabular-nums">
            <span className="text-ink-sub">{progress.basisLabel}</span>
            <span className="font-semibold text-ink">{progress.ratioText}</span>
          </div>
        </div>
      ) : breakdown ? (
        <div className="mt-3 flex w-full items-center justify-between gap-2 border-t border-black/[0.06] pt-2 text-[12px] tabular-nums">
          {breakdown.map((b) => (
            <span key={b.label} className="flex items-baseline gap-1">
              <span className="text-ink-sub">{b.label}</span>
              <b className="font-semibold text-ink">{b.value} 筆</b>
            </span>
          ))}
        </div>
      ) : null}
    </button>
  )
}
