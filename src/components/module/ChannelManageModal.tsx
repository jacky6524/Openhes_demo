import { Fragment, useMemo, useState } from 'react'
import { AlertTriangle, ChevronDown, Pencil, Plus, Search, Sparkles, Trash2 } from 'lucide-react'
import { SimpleModal } from '@/components/shared/SimpleModal'
import { appMessage } from '@/components/shared/MessageHost'
import {
  CHANNEL_CASES,
  LANES,
  LANE_META,
  SPECTRUM_MAX,
  SPECTRUM_MIN,
  buildChannelRow,
  expectedFreq,
  laneColor,
  rowKey,
  type ChannelRow,
  type Lane,
} from '@/data/channelPlan'

interface Draft {
  lane: Lane
  caseId: string
  hes: string
  ch1: string
  f1: string
  ch2: string
  f2: string
}

const fmt = (n: number) => (Math.round(n * 100) / 100).toString()

function draftFromRow(r: ChannelRow): Draft {
  return {
    lane: r.lane,
    caseId: r.cases[0] ?? LANE_META[r.lane].cases[0] ?? CHANNEL_CASES[0],
    hes: r.hes,
    ch1: String(r.ch1),
    f1: fmt(r.f1),
    ch2: r.ch2 === null ? '' : String(r.ch2),
    f2: r.f2 === null ? '' : fmt(r.f2),
  }
}

function emptyDraft(lane: Lane): Draft {
  return {
    lane,
    caseId: LANE_META[lane].cases[0] ?? CHANNEL_CASES[0],
    hes: '',
    ch1: '',
    f1: '',
    ch2: '',
    f2: '',
  }
}

const CTL =
  'h-9 rounded-md border border-border bg-surface px-2.5 text-[13px] text-ink placeholder:text-ink-mut focus:border-brand focus:outline-none'
const CTL_SELECT =
  'h-9 rounded-md border border-border bg-surface pl-2.5 pr-8 text-[13px] text-ink focus:border-brand focus:outline-none'

/**
 * 頻道管理彈窗（視覺比照統計報表「排程管理」彈窗，採即時生效模式）：
 * - 新增、編輯或刪除後立即同步更新外層頻道規劃表格與頻譜圖，不需二次按儲存
 * - 上方提供廠商篩選、搜尋與「新增」；「新增」表單在清單上方，列尾「編輯」則在該列正下方展開表單（2026-12-14 業主意見）
 * - 下方以單欄清單表格呈現所有 HES 設定，列尾提供「編輯」與「刪除」按鈕
 */
export function ChannelManageModal({
  rows,
  onApply,
  onClose,
}: {
  rows: ChannelRow[]
  onApply: (nextRows: ChannelRow[], focusKey?: string | null) => void
  onClose: () => void
}) {
  const [filterLane, setFilterLane] = useState<string>('ALL')
  const [query, setQuery] = useState('')

  // editorMode: null = 僅瀏覽清單 | 'create' = 新增 | string (rowKey) = 編輯指定列
  const [editorMode, setEditorMode] = useState<null | 'create' | string>(null)
  const [draft, setDraft] = useState<Draft>(() => emptyDraft(LANES[0]))

  const shownItems = useMemo(() => {
    const q = query.trim().toLowerCase()
    return rows.filter((r) => {
      if (filterLane !== 'ALL' && r.lane !== filterLane) return false
      if (!q) return true
      return (
        r.hes.toLowerCase().includes(q) ||
        r.lane.toLowerCase().includes(q) ||
        r.cases.join('/').toLowerCase().includes(q) ||
        String(r.ch1).includes(q) ||
        String(r.f1).includes(q)
      )
    })
  }, [rows, filterLane, query])

  const openCreate = () => {
    const lane: Lane = filterLane !== 'ALL' ? (filterLane as Lane) : LANES[0]
    setEditorMode('create')
    setDraft(emptyDraft(lane))
  }

  const openEdit = (r: ChannelRow) => {
    setEditorMode(rowKey(r))
    setDraft(draftFromRow(r))
  }

  const closeEditor = () => setEditorMode(null)

  const handleLaneChange = (nextLane: Lane) => {
    setDraft((d) => ({
      ...d,
      lane: nextLane,
      caseId: LANE_META[nextLane].cases[0] ?? CHANNEL_CASES[0],
    }))
  }

  const handleChannelInput = (slot: 1 | 2, raw: string) => {
    setDraft((d) => {
      const chField = slot === 1 ? 'ch1' : 'ch2'
      const fField = slot === 1 ? 'f1' : 'f2'
      const prevChNum = d[chField].trim() === '' ? NaN : Number(d[chField])
      const nextChNum = raw.trim() === '' ? NaN : Number(raw)
      const prevAuto = Number.isInteger(prevChNum) ? fmt(expectedFreq(d.lane, prevChNum)) : ''
      const shouldAutoFill = d[fField].trim() === '' || d[fField].trim() === prevAuto
      let nextF = d[fField]
      if (shouldAutoFill) {
        nextF = Number.isInteger(nextChNum) && nextChNum >= 0 ? fmt(expectedFreq(d.lane, nextChNum)) : ''
      }
      return { ...d, [chField]: raw, [fField]: nextF }
    })
  }

  const applyFormula = (slot: 1 | 2) => {
    const chVal = Number(slot === 1 ? draft.ch1 : draft.ch2)
    if (!Number.isInteger(chVal) || chVal < 0) return
    const calc = fmt(expectedFreq(draft.lane, chVal))
    setDraft((d) => (slot === 1 ? { ...d, f1: calc } : { ...d, f2: calc }))
  }

  const ch1Num = draft.ch1.trim() === '' ? NaN : Number(draft.ch1)
  const f1Num = draft.f1.trim() === '' ? NaN : Number(draft.f1)
  const hasSecond = draft.ch2.trim() !== '' || draft.f2.trim() !== ''
  const ch2Num = draft.ch2.trim() === '' ? NaN : Number(draft.ch2)
  const f2Num = draft.f2.trim() === '' ? NaN : Number(draft.f2)

  const exp1 = Number.isInteger(ch1Num) && ch1Num >= 0 ? expectedFreq(draft.lane, ch1Num) : null
  const exp2 = Number.isInteger(ch2Num) && ch2Num >= 0 ? expectedFreq(draft.lane, ch2Num) : null

  const editingKey = editorMode && editorMode !== 'create' ? editorMode : null

  const validationError = useMemo(() => {
    if (!editorMode) return null
    const hes = draft.hes.trim()
    if (!hes) return '請輸入 HES 設定代碼'
    if (!draft.caseId) return '請選擇適用案別'
    const nextKey = `${draft.lane}|${hes}`
    const dup = rows.some((r) => rowKey(r) === nextKey && rowKey(r) !== editingKey)
    if (dup) return `${draft.lane} 已有相同的 HES 設定「${hes}」`

    if (!Number.isInteger(ch1Num) || ch1Num < 0) return 'Channel1 請輸入 0 以上的整數'
    if (!Number.isFinite(f1Num) || f1Num < SPECTRUM_MIN || f1Num > SPECTRUM_MAX) {
      return `頻點1 需介於 ${SPECTRUM_MIN}～${SPECTRUM_MAX} MHz`
    }
    if (hasSecond) {
      if (draft.ch2.trim() === '' || draft.f2.trim() === '') return 'Channel2 與 頻點2 需同時填寫或同時留空'
      if (!Number.isInteger(ch2Num) || ch2Num < 0) return 'Channel2 請輸入 0 以上的整數'
      if (!Number.isFinite(f2Num) || f2Num < SPECTRUM_MIN || f2Num > SPECTRUM_MAX) {
        return `頻點2 需介於 ${SPECTRUM_MIN}～${SPECTRUM_MAX} MHz`
      }
      if (ch1Num === ch2Num && Math.round(f1Num * 100) === Math.round(f2Num * 100)) {
        return '主頻道與副頻道不可完全相同'
      }
    }
    return null
  }, [editorMode, draft, rows, editingKey, ch1Num, f1Num, hasSecond, ch2Num, f2Num])

  const commitEditor = () => {
    if (validationError || !editorMode) return
    const nextRow = buildChannelRow({
      lane: draft.lane,
      cases: [draft.caseId],
      hes: draft.hes.trim(),
      ch1: ch1Num,
      f1: f1Num,
      ch2: hasSecond ? ch2Num : null,
      f2: hasSecond ? f2Num : null,
    })

    let updated: ChannelRow[]
    if (editingKey === null) {
      const lastSameLane = rows.reduce((idx, r, i) => (r.lane === nextRow.lane ? i : idx), -1)
      updated =
        lastSameLane >= 0
          ? [...rows.slice(0, lastSameLane + 1), nextRow, ...rows.slice(lastSameLane + 1)]
          : [...rows, nextRow]
    } else {
      const prevRow = rows.find((r) => rowKey(r) === editingKey)
      if (prevRow && prevRow.lane === nextRow.lane) {
        updated = rows.map((r) => (rowKey(r) === editingKey ? nextRow : r))
      } else {
        const without = rows.filter((r) => rowKey(r) !== editingKey)
        const lastSameLane = without.reduce((idx, r, i) => (r.lane === nextRow.lane ? i : idx), -1)
        updated =
          lastSameLane >= 0
            ? [...without.slice(0, lastSameLane + 1), nextRow, ...without.slice(lastSameLane + 1)]
            : [...without, nextRow]
      }
    }
    const sorted = [...updated].sort((a, b) => LANES.indexOf(a.lane) - LANES.indexOf(b.lane))
    onApply(sorted, rowKey(nextRow))
    appMessage.success(editingKey === null ? `已新增 ${nextRow.lane} 的 HES「${nextRow.hes}」` : `已更新 ${nextRow.lane} 的 HES「${nextRow.hes}」`)
    setEditorMode(null)
  }

  const removeItem = (r: ChannelRow) => {
    const k = rowKey(r)
    const nextRows = rows.filter((x) => rowKey(x) !== k)
    onApply(nextRows, null)
    appMessage.success(`已刪除 ${r.lane} 的 HES「${r.hes}」`)
    if (editingKey === k) setEditorMode(null)
  }

  const laneMeta = LANE_META[draft.lane]

  /** 新增／編輯表單；inline=true 時放在被編輯列下方（不重複外框） */
  const renderEditor = (inline = false) => (
      <div className={inline ? 'space-y-3' : 'space-y-3 rounded-xl border border-brand/20 bg-brand-soft/20 p-3.5'}>
        <div className="flex items-center gap-2">
          <span className="size-2.5 rounded-sm" style={{ background: laneColor(draft.lane) }} />
          <span className="text-[13.5px] font-semibold text-ink">
            {editorMode === 'create' ? '新增頻點設定' : `正在編輯：${draft.lane} · HES ${draft.hes}`}
          </span>
          <span className="text-[11.5px] tabular-nums text-ink-mut">
            （參考公式：{laneMeta.base} + {laneMeta.step} × CH）
          </span>
        </div>

        {/* 第一排：廠商、HES 代碼、適用案別 */}
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1">
            <span className="text-[12px] text-ink-sub">廠商／分組</span>
            <select
              value={draft.lane}
              onChange={(e) => handleLaneChange(e.target.value as Lane)}
              className={`${CTL_SELECT} w-[160px]`}
            >
              {LANES.map((l) => (
                <option key={l} value={l}>{l}</option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-[12px] text-ink-sub">HES 設定</span>
            <input
              value={draft.hes}
              onChange={(e) => setDraft((d) => ({ ...d, hes: e.target.value }))}
              placeholder="例：A、O、sO"
              className={`${CTL} w-[120px]`}
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-[12px] text-ink-sub">適用案別</span>
            <select
              value={draft.caseId}
              onChange={(e) => setDraft((d) => ({ ...d, caseId: e.target.value }))}
              className={`${CTL_SELECT} w-[130px]`}
            >
              {CHANNEL_CASES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </label>
        </div>

        {/* 第二排：Channel 1 / 頻點 1、Channel 2 / 頻點 2 與動作按鈕 */}
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1">
            <span className="text-[12px] text-ink-sub">Channel 1</span>
            <input
              type="number"
              min={0}
              step={1}
              value={draft.ch1}
              onChange={(e) => handleChannelInput(1, e.target.value)}
              placeholder="整數"
              className={`${CTL} w-[92px] tabular-nums`}
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="flex items-center gap-1.5 text-[12px] text-ink-sub">
              頻點 1（MHz）
              {exp1 !== null && draft.f1.trim() !== fmt(exp1) && (
                <button
                  type="button"
                  onClick={() => applyFormula(1)}
                  title={`帶入公式換算值 ${fmt(exp1)} MHz`}
                  className="inline-flex items-center gap-0.5 text-[11px] font-medium text-brand hover:underline"
                >
                  <Sparkles size={10} />
                  {fmt(exp1)}
                </button>
              )}
            </span>
            <input
              type="number"
              step={0.01}
              min={SPECTRUM_MIN}
              max={SPECTRUM_MAX}
              value={draft.f1}
              onChange={(e) => setDraft((d) => ({ ...d, f1: e.target.value }))}
              placeholder="841.30"
              className={`${CTL} w-[116px] tabular-nums`}
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-[12px] text-ink-sub">Channel 2（選填）</span>
            <input
              type="number"
              min={0}
              step={1}
              value={draft.ch2}
              onChange={(e) => handleChannelInput(2, e.target.value)}
              placeholder="留空為單頻"
              className={`${CTL} w-[112px] tabular-nums`}
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="flex items-center gap-1.5 text-[12px] text-ink-sub">
              頻點 2（MHz）
              {exp2 !== null && draft.f2.trim() !== fmt(exp2) && (
                <button
                  type="button"
                  onClick={() => applyFormula(2)}
                  title={`帶入公式換算值 ${fmt(exp2)} MHz`}
                  className="inline-flex items-center gap-0.5 text-[11px] font-medium text-brand hover:underline"
                >
                  <Sparkles size={10} />
                  {fmt(exp2)}
                </button>
              )}
            </span>
            <input
              type="number"
              step={0.01}
              min={SPECTRUM_MIN}
              max={SPECTRUM_MAX}
              value={draft.f2}
              onChange={(e) => setDraft((d) => ({ ...d, f2: e.target.value }))}
              placeholder="留空為單頻"
              className={`${CTL} w-[116px] tabular-nums`}
            />
          </label>

          <div className="ml-auto flex items-center gap-2">
            <button
              type="button"
              onClick={closeEditor}
              className="inline-flex h-9 items-center justify-center rounded-lg border border-border bg-surface px-3 text-[13px] font-medium text-ink-sub hover:bg-inset hover:text-ink"
            >
              取消
            </button>
            <button
              type="button"
              onClick={commitEditor}
              disabled={!!validationError}
              className="inline-flex h-9 items-center justify-center rounded-lg bg-[#E7000B] px-3.5 text-[13px] font-semibold text-white shadow-sm hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40 transition-opacity"
            >
              {editorMode === 'create' ? '新增' : '儲存變更'}
            </button>
          </div>
        </div>

        {validationError && (
          <div className="text-[12px] text-danger">{validationError}</div>
        )}
      </div>
  )

  return (
    <SimpleModal
      title="頻道管理"
      onClose={onClose}
      width={940}
      actions={
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex h-8 items-center gap-1 rounded-lg bg-brand-soft px-3 text-[13px] font-semibold text-brand hover:bg-brand-soft-hover transition-colors"
        >
          <Plus size={14} strokeWidth={2.4} />
          <span>新增</span>
        </button>
      }
    >
      <div className="space-y-4">
        {/* 頂部篩選列：廠商篩選、關鍵字搜尋 */}
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={filterLane}
            onChange={(e) => setFilterLane(e.target.value)}
            aria-label="篩選廠商"
            className="h-9 rounded-lg border border-border bg-surface pl-3 pr-8 text-[13px] text-ink focus:border-brand focus:outline-none"
          >
            <option value="ALL">全部廠商（{rows.length}）</option>
            {LANES.map((l) => (
              <option key={l} value={l}>
                {l}（{rows.filter((r) => r.lane === l).length}）
              </option>
            ))}
          </select>
          <div className="relative">
            <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-mut" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜尋 HES／案別／頻點"
              className="h-9 w-[210px] rounded-lg border border-border bg-surface pl-8 pr-3 text-[13px] text-ink placeholder:text-ink-mut focus:border-brand focus:outline-none"
            />
          </div>
        </div>

        {/* 新增：表單在清單上方；編輯：表單在該列正下方展開（見表格） */}
        {editorMode === 'create' && renderEditor()}

        {/* 下方 HES 設定清單表格（完全比照排程管理表格樣式） */}
        <div className="rounded-xl border border-border overflow-hidden">
          <div className="max-h-[420px] overflow-y-auto">
            <table className="w-full text-left text-[13px] border-collapse">
              <thead>
                <tr className="sticky top-0 z-10 border-b border-border bg-inset text-ink-sub">
                  <th className="px-3.5 py-2.5 font-medium whitespace-nowrap">廠商</th>
                  <th className="px-3.5 py-2.5 font-medium whitespace-nowrap">案別</th>
                  <th className="px-3.5 py-2.5 font-medium whitespace-nowrap">HES設定</th>
                  <th className="px-3.5 py-2.5 font-medium whitespace-nowrap">主頻道（CH1 / 頻點1）</th>
                  <th className="px-3.5 py-2.5 font-medium whitespace-nowrap">副頻道（CH2 / 頻點2）</th>
                  <th className="px-3.5 py-2.5" />
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {shownItems.map((r) => {
                  const k = rowKey(r)
                  const isEditing = editingKey === k
                  return (
                    <Fragment key={k}>
                    <tr
                      className={`transition-colors ${isEditing ? 'bg-brand-soft/40' : 'hover:bg-inset/30'}`}
                    >
                      <td className="px-3.5 py-3 whitespace-nowrap">
                        <span className="inline-flex items-center gap-2 font-semibold text-ink">
                          <span className="size-2.5 shrink-0 rounded-sm" style={{ background: laneColor(r.lane) }} />
                          {r.lane}
                        </span>
                      </td>
                      <td className="px-3.5 py-3 whitespace-nowrap text-ink-sub">
                        {r.cases.join('/')}
                      </td>
                      <td className="px-3.5 py-3 whitespace-nowrap font-semibold text-ink">
                        {r.hes}
                      </td>
                      <td className="px-3.5 py-3 tabular-nums">
                        <div className="font-medium text-ink">
                          CH {r.ch1} <span className="mx-1 text-ink-fai">·</span> {fmt(r.f1)} MHz
                        </div>
                        {r.suspect?.field === 'f1' && (
                          <div className="mt-0.5 inline-flex items-center gap-1 text-[11.5px] text-[#B45309]">
                            <AlertTriangle size={11} />
                            換算應為 {fmt(r.suspect.expected)}
                          </div>
                        )}
                      </td>
                      <td className="px-3.5 py-3 tabular-nums">
                        {r.ch2 !== null && r.f2 !== null ? (
                          <>
                            <div className="font-medium text-ink">
                              CH {r.ch2} <span className="mx-1 text-ink-fai">·</span> {fmt(r.f2)} MHz
                            </div>
                            {r.suspect?.field === 'f2' && (
                              <div className="mt-0.5 inline-flex items-center gap-1 text-[11.5px] text-[#B45309]">
                                <AlertTriangle size={11} />
                                換算應為 {fmt(r.suspect.expected)}
                              </div>
                            )}
                          </>
                        ) : (
                          <span className="text-ink-mut">—</span>
                        )}
                      </td>
                      <td className="px-3.5 py-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => (isEditing ? closeEditor() : openEdit(r))}
                            title={isEditing ? '收合編輯' : '在此列下方展開編輯'}
                            aria-expanded={isEditing}
                            className={`inline-flex h-7 items-center gap-1 rounded-md border px-2 text-[12px] font-medium ${isEditing ? 'border-brand bg-brand-soft text-brand' : 'border-border text-ink-sub hover:bg-inset hover:text-ink'}`}
                          >
                            <Pencil size={11} />
                            <span>編輯</span>
                            <ChevronDown size={12} className={`transition-transform ${isEditing ? 'rotate-180' : ''}`} />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeItem(r)}
                            title="刪除此 HES 設定"
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-ink-mut hover:text-danger hover:bg-danger/10"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                    {isEditing && (
                      <tr>
                        <td colSpan={6} className="bg-brand-soft/20 px-3.5 py-3">
                          {renderEditor(true)}
                        </td>
                      </tr>
                    )}
                    </Fragment>
                  )
                })}
                {shownItems.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-ink-mut">
                      查無符合條件的 HES 設定。
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </SimpleModal>
  )
}
