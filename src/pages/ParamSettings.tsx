import { useMemo, useRef, useState } from 'react'
import { RotateCcw, Globe, CircleCheck } from 'lucide-react'
import { PageTitle } from '@/components/shared/PageTitle'
import { Th } from '@/components/table/tableBits'
import { health } from '@/tokens'
import {
  useThresholds, METRICS, LIMIT, SIGNAL_LIMIT, validate,
  type ApiMetric, type ApiThreshold, type ChangeLog, type MetricMeta,
} from '@/config/statusThresholds'

/**
 * 權限管理 · 參數調整（2026-11-04 新增；無設計稿）。
 *
 * 目前只有「燈號門檻」一區：五個指標各一組 良好（綠燈）／注意（黃燈）門檻，低於注意＝警告（紅燈）。
 * 規則照後端 AppConfig 的 status 分類（GET /api/config 實打取得）：
 *   · 值域 50%～100%（後端存 0.5～1），良好必須大於注意
 *   · 改值後「下次使用（≤30 秒）」生效、不需二次確認（confirmRequired=false）
 *   · 每個設定鍵有原廠預設（defaultValue）→ 每列提供「還原預設」
 * 畫面上編輯的是草稿，改了才亮「取消／儲存變更」（同角色權限管理）；有驗證錯誤時不能儲存。
 * demo 只改記憶體（useThresholds），重新整理還原。
 * 2026-11-19 業主意見：「良好／注意門檻」輸入框與「燈號預覽」拖曳色帶整併成一欄「門檻設定」
 *   （色帶在上、注意／良好輸入框並排在色帶下方），列高放寬。
 * TODO: 儲存時逐鍵打 PUT /api/config/key/openhes.status.<slug>.good|warning，body { value: '0.97', updatedBy: 'webui:<帳號>' }。
 */
const DEMO_USER = 'webui:admin'

type Draft = Record<ApiMetric, { good: string; warning: string }>
const toDraft = (v: Record<ApiMetric, ApiThreshold>): Draft =>
  Object.fromEntries(METRICS.map((m) => [m.key, { good: String(v[m.key].good), warning: String(v[m.key].warning) }])) as Draft
const parse = (d: { good: string; warning: string }): ApiThreshold => ({ good: Number(d.good), warning: Number(d.warning) })

export function ParamSettings() {
  const values = useThresholds((s) => s.values)
  const log = useThresholds((s) => s.log)
  const saveAll = useThresholds((s) => s.save)
  const [draft, setDraft] = useState<Draft>(() => toDraft(values))
  const [notice, setNotice] = useState('')

  const parsed = useMemo(
    () => Object.fromEntries(METRICS.map((m) => [m.key, parse(draft[m.key])])) as Record<ApiMetric, ApiThreshold>,
    [draft],
  )
  const errors = useMemo(
    () => Object.fromEntries(METRICS.map((m) => [m.key, validate(parsed[m.key], m)])) as Record<ApiMetric, string | null>,
    [parsed],
  )
  const changed = METRICS.filter((m) => parsed[m.key].good !== values[m.key].good || parsed[m.key].warning !== values[m.key].warning)
  const dirty = changed.length > 0
  const hasError = METRICS.some((m) => errors[m.key])

  const set = (k: ApiMetric, side: 'good' | 'warning', v: string) => {
    setNotice('')
    setDraft((d) => ({ ...d, [k]: { ...d[k], [side]: v } }))
  }
  const resetRow = (m: MetricMeta) => {
    setNotice('')
    setDraft((d) => ({ ...d, [m.key]: { good: String(m.defaultValue.good), warning: String(m.defaultValue.warning) } }))
  }
  const revert = () => { setDraft(toDraft(values)); setNotice('') }
  const save = () => {
    if (!dirty || hasError) return
    saveAll(parsed, DEMO_USER)
    setNotice(`已儲存 ${changed.length} 個指標的門檻，約 30 秒內生效`)
  }

  return (
    <div className="flex h-full min-w-[1180px] flex-col">
      {/* 頁面標題列（同權限管理其他頁） */}
      <div className="flex h-14 shrink-0 items-center gap-2 px-6">
        <PageTitle title="參數調整" icon={<Globe size={20} className="text-brand" />} />
      </div>

      <div className="flex min-h-0 flex-1 flex-col px-6 pb-6 pt-3">
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl bg-surface shadow-card">
          <div className="flex shrink-0 items-center gap-3 border-b border-divider px-4 py-3">
            <div className="min-w-0 flex-1">
              <h2 className="text-[17px] font-semibold text-ink">燈號門檻</h2>
              <p className="mt-0.5 text-[13.5px] text-ink-sub">
                數值達到<b className="text-ink">良好／強門檻</b>顯示綠燈；介於注意／中與良好／強之間顯示黃燈；低於<b className="text-ink">注意／中門檻</b>顯示紅燈。
                比率類範圍 {LIMIT.min}%～{LIMIT.max}%、訊號強度範圍 {SIGNAL_LIMIT.min}～{SIGNAL_LIMIT.max} dBm，良好／強必須大於注意／中。儲存後約 30 秒內生效。
              </p>
            </div>
            {notice && (
              <span className="inline-flex items-center gap-1.5 text-[14px] font-semibold" style={{ color: health.good.stroke }}>
                <CircleCheck size={16} />{notice}
              </span>
            )}
            <button
              onClick={revert}
              disabled={!dirty}
              className="rounded-lg border-[0.5px] border-border-strong px-3 py-1.5 text-[14px] font-semibold text-ink-sub hover:bg-inset disabled:opacity-40 disabled:hover:bg-transparent"
            >
              取消
            </button>
            <button
              onClick={save}
              disabled={!dirty || hasError}
              title={hasError ? '請先修正標紅的欄位' : undefined}
              className="rounded-lg bg-[#1F2939] px-3 py-1.5 text-[14px] font-semibold text-white hover:opacity-90 disabled:opacity-40 disabled:hover:opacity-40"
            >
              儲存變更{dirty && ` (${changed.length})`}
            </button>
          </div>

          <div className="min-h-0 flex-1 overflow-auto">
            <table className="w-full table-fixed text-[14px] border-collapse">
              <colgroup>
                <col style={{ width: '18%' }} />
                <col style={{ width: '46%' }} />
                <col style={{ width: '13%' }} />
                <col style={{ width: '15%' }} />
                <col style={{ width: '124px' }} />
              </colgroup>
              <thead>
                <tr className="text-ink-sub">
                  <Th className="sticky top-0 z-10 bg-inset">指標</Th>
                  <Th className="sticky top-0 z-10 bg-inset">門檻設定（輸入數值或拖曳箭頭）</Th>
                  <Th className="sticky top-0 z-10 bg-inset">套用畫面</Th>
                  <Th className="sticky top-0 z-10 bg-inset">最後修改</Th>
                  <Th className="sticky top-0 z-10 bg-inset" />
                </tr>
              </thead>
              <tbody>
                {METRICS.map((m) => {
                  const err = errors[m.key]
                  const t = parsed[m.key]
                  const rowChanged = changed.includes(m)
                  const isDefault = t.good === m.defaultValue.good && t.warning === m.defaultValue.warning
                  const fmtUnit = (v: number) => (m.unit === '%' ? `${v}%` : `${v} ${m.unit}`)
                  return (
                    <tr key={m.key} className={`border-b border-divider align-middle ${rowChanged ? 'bg-brand-soft/40' : ''}`}>
                      <td className="px-3 py-6">
                        <div className="text-[15px] font-semibold text-ink">{m.label}</div>
                        <div className="mt-0.5 break-all font-mono text-[12.5px] text-ink-mut">openhes.status.{m.slug}.*</div>
                      </td>
                      <td className="px-3 py-6">
                        {/* 色帶在上、數值輸入在下（2026-11-19 業主：不一定要左右）；拖箭頭或打字都會同步 */}
                        {err ? (
                          <div className="pt-[11px]">
                            <div className="h-2.5 rounded-full bg-inset" />
                            <div className="mt-1 h-5" />
                          </div>
                        ) : (
                          <LightBar meta={m} t={t} onChange={(side, v) => set(m.key, side, String(v))} />
                        )}
                        <div className="mt-2 flex flex-wrap items-center justify-center gap-x-6 gap-y-1">
                          <ThresholdInput
                            label={m.warningLabel}
                            color={health.warning.stroke}
                            value={draft[m.key].warning}
                            min={m.min}
                            max={m.max}
                            step={m.step}
                            unit={m.unit}
                            invalid={!!err}
                            onChange={(v) => set(m.key, 'warning', v)}
                          />
                          <ThresholdInput
                            label={m.goodLabel}
                            color={health.good.stroke}
                            value={draft[m.key].good}
                            min={m.min}
                            max={m.max}
                            step={m.step}
                            unit={m.unit}
                            invalid={!!err}
                            onChange={(v) => set(m.key, 'good', v)}
                          />
                          {err && <span className="w-full text-center text-[13px]" style={{ color: health.alert.stroke }}>{err}</span>}
                        </div>
                      </td>
                      <td className="px-3 py-6 text-[14px] text-ink">{m.usedBy}</td>
                      <td className="px-3 py-6 text-[13px] leading-relaxed text-ink">
                        <LogLine side={m.goodLabel} log={log[m.key].good} />
                        <LogLine side={m.warningLabel} log={log[m.key].warning} />
                      </td>
                      <td className="px-3 py-6 text-right">
                        <button
                          onClick={() => resetRow(m)}
                          disabled={isDefault}
                          title={`還原為原廠預設（${m.goodLabel} ${fmtUnit(m.defaultValue.good)}／${m.warningLabel} ${fmtUnit(m.defaultValue.warning)}）`}
                          className="inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-1 text-[14px] text-ink-sub hover:bg-inset hover:text-ink disabled:opacity-40 disabled:hover:bg-transparent"
                        >
                          <RotateCcw size={14} />還原預設
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            <p className="px-4 py-3 text-[13px] leading-relaxed text-ink-sub">
              「套用畫面」為 prototype 目前接上這組門檻的畫面。系統總覽與 DCU總覽仍使用各自的門檻設定，尚未改接這裡。
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}

function ThresholdInput({ label, color, value, min, max, step, unit, invalid, onChange }: {
  label: string
  color: string
  value: string
  min: number
  max: number
  step: number
  unit: string
  invalid: boolean
  onChange: (v: string) => void
}) {
  const isDbm = unit !== '%'
  return (
    <label className="flex shrink-0 items-center gap-2">
      <span className="flex items-center gap-1.5 whitespace-nowrap text-[14px] font-semibold text-ink">
        <span className="size-2 rounded-full" style={{ background: color }} />{label} ≥
      </span>
      <div className={`relative ${isDbm ? 'w-[132px]' : 'w-[108px]'}`}>
        <input
          type="number"
          inputMode="decimal"
          step={step}
          min={min}
          max={max}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={`h-9 w-full rounded-md border bg-surface pl-3 ${isDbm ? 'pr-12' : 'pr-7'} text-[15px] tabular-nums text-ink focus:outline-none ${invalid ? 'border-danger focus:border-danger' : 'border-border focus:border-brand'}`}
        />
        <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[14px] text-ink-sub">{unit}</span>
      </div>
    </label>
  )
}

type Side = 'good' | 'warning'
const roundByStep = (v: number, step: number) =>
  step >= 1 ? Math.round(v / step) * step : Math.round(v * 10) / 10

/**
 * 門檻色帶：紅（< 注意／中）／黃（注意～良好）／綠（≥ 良好／強），上方兩個箭頭可拖曳調整。
 * 支援百分比（50%～100%，每格 0.1%）與訊號強度（-120～-50 dBm，每格 1 dBm）。
 */
function LightBar({ meta, t, onChange }: { meta: MetricMeta; t: ApiThreshold; onChange?: (side: Side, v: number) => void }) {
  const span = meta.max - meta.min
  const at = (v: number) => ((v - meta.min) / span) * 100
  const trackRef = useRef<HTMLDivElement>(null)
  const [dragging, setDragging] = useState<Side | null>(null)
  const fmtUnit = (v: number) => (meta.unit === '%' ? `${v}%` : `${v} ${meta.unit}`)

  /** 依另一端限制範圍，回傳合法值 */
  const clampSide = (side: Side, v: number) =>
    side === 'warning'
      ? roundByStep(Math.min(Math.max(v, meta.min), t.good - meta.step), meta.step)
      : roundByStep(Math.max(Math.min(v, meta.max), t.warning + meta.step), meta.step)
  const valueAt = (clientX: number) => {
    const box = trackRef.current!.getBoundingClientRect()
    return meta.min + ((clientX - box.left) / box.width) * span
  }
  const move = (side: Side, v: number) => {
    const nv = clampSide(side, v)
    if (nv !== t[side]) onChange?.(side, nv)
  }

  const onDown = (e: React.PointerEvent<HTMLDivElement>, forced?: Side) => {
    if (!onChange || e.button !== 0) return
    e.preventDefault()
    const v = valueAt(e.clientX)
    // 按在色帶上：比良好還右邊→良好、比注意還左邊→注意，夾在中間取較近的
    const side: Side = forced ?? (v >= t.good ? 'good' : v <= t.warning ? 'warning' : v - t.warning < t.good - v ? 'warning' : 'good')
    trackRef.current!.setPointerCapture(e.pointerId)
    setDragging(side)
    // 直接抓箭頭時不跳值（避免按下的瞬間因為沒對準箭頭中心就變動）；按在色帶上才跳過去
    if (!forced) move(side, v)
  }
  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragging) move(dragging, valueAt(e.clientX))
  }
  const onKey = (side: Side) => (e: React.KeyboardEvent) => {
    const d = e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : 0
    if (!d) return
    e.preventDefault()
    const fast = meta.step >= 1 ? 5 : 1
    move(side, t[side] + d * (e.shiftKey ? fast : meta.step))
  }

  const handle = (side: Side) => {
    const active = dragging === side
    const color = side === 'good' ? health.good.stroke : health.warning.stroke
    const label = side === 'good' ? meta.goodLabel : meta.warningLabel
    return (
      <button
        type="button"
        role="slider"
        aria-label={`${label}門檻`}
        aria-valuemin={meta.min}
        aria-valuemax={meta.max}
        aria-valuenow={t[side]}
        title={`${label}門檻 ${fmtUnit(t[side])}（拖曳調整；←→ 微調 ${meta.step}，Shift 加速）`}
        onKeyDown={onKey(side)}
        onPointerDown={(e) => { e.stopPropagation(); onDown(e as unknown as React.PointerEvent<HTMLDivElement>, side) }}
        className="absolute top-0 -translate-x-1/2 cursor-ew-resize rounded-sm px-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
        // 良好在右、注意在左：兩個很靠近時，良好的箭頭疊在上面
        style={{ left: `${at(t[side])}%`, zIndex: side === 'good' ? 2 : 1 }}
      >
        <svg width="12" height="9" viewBox="0 0 12 9" className={active ? 'scale-125' : ''} style={{ transition: 'transform .1s' }}>
          <path d="M1 1h10L6 8z" fill={color} stroke="#fff" strokeWidth="1" strokeLinejoin="round" />
        </svg>
      </button>
    )
  }

  return (
    <div className="pt-1">
      {/* 拖曳範圍＝箭頭列＋色帶 */}
      <div
        ref={trackRef}
        className={`relative pt-[11px] ${onChange ? 'cursor-pointer touch-none select-none' : ''}`}
        onPointerDown={(e) => onDown(e)}
        onPointerMove={onMove}
        onPointerUp={() => setDragging(null)}
        onPointerCancel={() => setDragging(null)}
      >
        {onChange && handle('warning')}
        {onChange && handle('good')}
      <div className="flex h-2.5 overflow-hidden rounded-full">
        <span style={{ width: `${at(t.warning)}%`, background: health.alert.fill }} />
        <span style={{ width: `${at(t.good) - at(t.warning)}%`, background: health.warning.fill }} />
        <span className="flex-1" style={{ background: health.good.fill }} />
      </div>
      </div>
      {/* 2026-11-19 門檻數值已在兩側輸入框，色帶下只標兩端刻度 */}
      <div className="mt-1 flex h-5 justify-between text-[13px] tabular-nums text-ink-sub">
        <span>{fmtUnit(meta.min)}</span>
        <span>{fmtUnit(meta.max)}</span>
      </div>
    </div>
  )
}

function LogLine({ side, log }: { side: string; log: ChangeLog | null }) {
  return (
    <div>
      <span className="text-ink-sub">{side}：</span>
      {log ? <span className="tabular-nums text-ink">{log.at}・{log.by}</span> : <span className="text-ink-mut">系統預設</span>}
    </div>
  )
}
