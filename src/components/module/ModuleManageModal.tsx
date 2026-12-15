import { Fragment, useMemo, useState } from 'react'
import { ChevronDown, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { SimpleModal } from '@/components/shared/SimpleModal'
import { PillTabs } from '@/components/shared/PillTabs'
import { appMessage } from '@/components/shared/MessageHost'
import { VENDORS, VENDOR_COLOR, type Vendor } from '@/data/channelPlan'

export type ModuleComm = 'RF' | 'PLC' | 'NB-IoT' | 'LTE'
export const MODULE_COMMS: ModuleComm[] = ['RF', 'PLC', 'NB-IoT', 'LTE']

export type ModuleKind = 'fan' | 'dcu'
export const MODULE_KINDS = [
  { key: 'fan', label: 'FAN' },
  { key: 'dcu', label: 'DCU' },
] as const

export interface ModuleRow {
  id: string
  vendor: Vendor
  series: string
  displayModel: string // 顯示型號
  uploadModel: string // 上拋型號
  comm: ModuleComm
}

interface Draft {
  kind: ModuleKind
  vendor: Vendor
  comm: ModuleComm
  series: string
  displayModel: string
  uploadModel: string
}

const CTL =
  'h-9 rounded-md border border-border bg-surface px-2.5 text-[13px] text-ink placeholder:text-ink-mut focus:border-brand focus:outline-none'
const CTL_SELECT =
  'h-9 rounded-md border border-border bg-surface pl-2.5 pr-8 text-[13px] text-ink focus:border-brand focus:outline-none'

function draftFromRow(kind: ModuleKind, r: ModuleRow): Draft {
  return {
    kind,
    vendor: r.vendor,
    comm: r.comm,
    series: r.series,
    displayModel: r.displayModel,
    uploadModel: r.uploadModel,
  }
}

function emptyDraft(kind: ModuleKind, vendor: Vendor, comm: ModuleComm): Draft {
  return {
    kind,
    vendor,
    comm,
    series: '',
    displayModel: '',
    uploadModel: '',
  }
}

/**
 * 模組管理彈窗（視覺與操作比照「頻道管理」彈窗，採即時生效模式）：
 * - 標題最右側為淡粉「+ 新增」按鈕
 * - 頂部提供 FAN／DCU 切換、廠商篩選、通訊篩選與關鍵字搜尋
 * - 新增、編輯或刪除立即同步更新外層模組型號清單
 * - 「新增」表單在清單上方；列尾「編輯」在該列正下方展開表單（2026-12-14 業主意見）
 */
export function ModuleManageModal({
  data,
  initialKind,
  onApply,
  onClose,
}: {
  data: Record<ModuleKind, ModuleRow[]>
  initialKind: ModuleKind
  onApply: (next: Record<ModuleKind, ModuleRow[]>) => void
  onClose: () => void
}) {
  const [kind, setKind] = useState<ModuleKind>(initialKind)
  const [filterVendor, setFilterVendor] = useState<string>('ALL')
  const [filterComm, setFilterComm] = useState<string>('ALL')
  const [query, setQuery] = useState('')

  // editorMode: null = 僅瀏覽 | 'create' = 新增 | string (row.id) = 編輯該筆
  const [editorMode, setEditorMode] = useState<null | 'create' | string>(null)
  const [editingKind, setEditingKind] = useState<ModuleKind>(initialKind)
  const [draft, setDraft] = useState<Draft>(() => emptyDraft(initialKind, VENDORS[0], MODULE_COMMS[0]))

  const currentRows = data[kind]

  const shownItems = useMemo(() => {
    const q = query.trim().toLowerCase()
    return currentRows.filter((r) => {
      if (filterVendor !== 'ALL' && r.vendor !== filterVendor) return false
      if (filterComm !== 'ALL' && r.comm !== filterComm) return false
      if (!q) return true
      return (
        r.vendor.toLowerCase().includes(q) ||
        r.comm.toLowerCase().includes(q) ||
        r.series.toLowerCase().includes(q) ||
        r.displayModel.toLowerCase().includes(q) ||
        r.uploadModel.toLowerCase().includes(q)
      )
    })
  }, [currentRows, filterVendor, filterComm, query])

  const openCreate = () => {
    const defaultVendor: Vendor = filterVendor !== 'ALL' ? (filterVendor as Vendor) : VENDORS[0]
    const defaultComm: ModuleComm = filterComm !== 'ALL' ? (filterComm as ModuleComm) : MODULE_COMMS[0]
    setEditorMode('create')
    setEditingKind(kind)
    setDraft(emptyDraft(kind, defaultVendor, defaultComm))
  }

  const openEdit = (r: ModuleRow) => {
    setEditorMode(r.id)
    setEditingKind(kind)
    setDraft(draftFromRow(kind, r))
  }

  const closeEditor = () => setEditorMode(null)

  const editingId = editorMode && editorMode !== 'create' ? editorMode : null

  const validationError = useMemo(() => {
    if (!editorMode) return null
    const series = draft.series.trim()
    const displayModel = draft.displayModel.trim()
    const uploadModel = draft.uploadModel.trim()
    if (!series) return '請輸入系列名稱'
    if (!displayModel) return '請輸入顯示型號'
    if (!uploadModel) return '請輸入上拋型號'
    const dup = data[draft.kind].some(
      (r) => r.displayModel.toLowerCase() === displayModel.toLowerCase() && r.id !== editingId,
    )
    if (dup) return `${draft.kind.toUpperCase()} 已有相同的顯示型號「${displayModel}」`
    return null
  }, [editorMode, draft, data, editingId])

  const commitEditor = () => {
    if (validationError || !editorMode) return
    const nextRow: ModuleRow = {
      id: editingId ?? `${draft.kind}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      vendor: draft.vendor,
      comm: draft.comm,
      series: draft.series.trim(),
      displayModel: draft.displayModel.trim(),
      uploadModel: draft.uploadModel.trim(),
    }

    const nextData: Record<ModuleKind, ModuleRow[]> = {
      fan: [...data.fan],
      dcu: [...data.dcu],
    }

    if (editingId === null) {
      nextData[draft.kind] = [nextRow, ...nextData[draft.kind]]
    } else if (editingKind === draft.kind) {
      nextData[draft.kind] = nextData[draft.kind].map((r) => (r.id === editingId ? nextRow : r))
    } else {
      nextData[editingKind] = nextData[editingKind].filter((r) => r.id !== editingId)
      nextData[draft.kind] = [nextRow, ...nextData[draft.kind]]
    }

    onApply(nextData)
    setKind(draft.kind)
    appMessage.success(
      editingId === null
        ? `已新增 ${draft.kind.toUpperCase()} 型號「${nextRow.displayModel}」`
        : `已更新 ${draft.kind.toUpperCase()} 型號「${nextRow.displayModel}」`,
    )
    setEditorMode(null)
  }

  const removeItem = (r: ModuleRow) => {
    const nextData: Record<ModuleKind, ModuleRow[]> = {
      fan: kind === 'fan' ? data.fan.filter((x) => x.id !== r.id) : data.fan,
      dcu: kind === 'dcu' ? data.dcu.filter((x) => x.id !== r.id) : data.dcu,
    }
    onApply(nextData)
    appMessage.success(`已刪除 ${kind.toUpperCase()} 型號「${r.displayModel}」`)
    if (editingId === r.id) setEditorMode(null)
  }

  /** 新增／編輯表單；inline=true 時放在被編輯列下方（不重複外框） */
  const renderEditor = (inline = false) => (
      <div className={inline ? 'space-y-3' : 'space-y-3 rounded-xl border border-brand/20 bg-brand-soft/20 p-3.5'}>
        <div className="flex items-center gap-2">
          <span className="size-2.5 rounded-sm" style={{ background: VENDOR_COLOR[draft.vendor] }} />
          <span className="text-[13.5px] font-semibold text-ink">
            {editorMode === 'create' ? `新增 ${draft.kind.toUpperCase()} 模組型號` : `正在編輯：${draft.displayModel}`}
          </span>
        </div>

        {/* 第一排：模組分類、廠商、通訊 */}
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1">
            <span className="text-[12px] text-ink-sub">類型</span>
            <select
              value={draft.kind}
              onChange={(e) => setDraft((d) => ({ ...d, kind: e.target.value as ModuleKind }))}
              className={`${CTL_SELECT} w-[100px]`}
            >
              {MODULE_KINDS.map((k) => (
                <option key={k.key} value={k.key}>{k.label}</option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-[12px] text-ink-sub">廠商</span>
            <select
              value={draft.vendor}
              onChange={(e) => setDraft((d) => ({ ...d, vendor: e.target.value as Vendor }))}
              className={`${CTL_SELECT} w-[132px]`}
            >
              {VENDORS.map((v) => (
                <option key={v} value={v}>{v}</option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-[12px] text-ink-sub">通訊</span>
            <select
              value={draft.comm}
              onChange={(e) => setDraft((d) => ({ ...d, comm: e.target.value as ModuleComm }))}
              className={`${CTL_SELECT} w-[120px]`}
            >
              {MODULE_COMMS.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </label>
        </div>

        {/* 第二排：系列、顯示型號、上拋型號 與動作按鈕 */}
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1">
            <span className="text-[12px] text-ink-sub">系列</span>
            <input
              value={draft.series}
              onChange={(e) => setDraft((d) => ({ ...d, series: e.target.value }))}
              placeholder="例：SGCM-W15-TFB"
              className={`${CTL} w-[180px]`}
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-[12px] text-ink-sub">顯示型號</span>
            <input
              value={draft.displayModel}
              onChange={(e) => setDraft((d) => ({ ...d, displayModel: e.target.value }))}
              placeholder="例：SGCM-W15-TFB-1"
              className={`${CTL} w-[190px]`}
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-[12px] text-ink-sub">上拋型號</span>
            <input
              value={draft.uploadModel}
              onChange={(e) => setDraft((d) => ({ ...d, uploadModel: e.target.value }))}
              placeholder="例：SGCM-W15-TFB"
              className={`${CTL} w-[180px]`}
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
      title="模組管理"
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
        {/* 頂部篩選列：FAN／DCU 切換、廠商篩選、通訊篩選、關鍵字搜尋 */}
        <div className="flex flex-wrap items-center gap-2">
          <PillTabs
            tabs={MODULE_KINDS}
            value={kind}
            onChange={(nextKind) => {
              setKind(nextKind)
              if (editorMode !== null && editorMode !== 'create') setEditorMode(null)
            }}
          />
          <select
            value={filterVendor}
            onChange={(e) => setFilterVendor(e.target.value)}
            aria-label="篩選廠商"
            className="h-9 rounded-lg border border-border bg-surface pl-3 pr-8 text-[13px] text-ink focus:border-brand focus:outline-none"
          >
            <option value="ALL">全部廠商（{currentRows.length}）</option>
            {VENDORS.map((v) => (
              <option key={v} value={v}>
                {v}（{currentRows.filter((r) => r.vendor === v).length}）
              </option>
            ))}
          </select>
          <select
            value={filterComm}
            onChange={(e) => setFilterComm(e.target.value)}
            aria-label="篩選通訊"
            className="h-9 rounded-lg border border-border bg-surface pl-3 pr-8 text-[13px] text-ink focus:border-brand focus:outline-none"
          >
            <option value="ALL">全部通訊</option>
            {MODULE_COMMS.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <div className="relative">
            <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-mut" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜尋系列／顯示型號／上拋型號"
              className="h-9 w-[230px] rounded-lg border border-border bg-surface pl-8 pr-3 text-[13px] text-ink placeholder:text-ink-mut focus:border-brand focus:outline-none"
            />
          </div>
        </div>

        {/* 新增：表單在清單上方；編輯：表單在該列正下方展開（見表格） */}
        {editorMode === 'create' && renderEditor()}

        {/* 下方模組型號清單表格 */}
        <div className="rounded-xl border border-border overflow-hidden">
          <div className="max-h-[420px] overflow-y-auto">
            <table className="w-full text-left text-[13px] border-collapse">
              <thead>
                <tr className="sticky top-0 z-10 border-b border-border bg-inset text-ink-sub">
                  <th className="px-3.5 py-2.5 font-medium whitespace-nowrap">廠商</th>
                  <th className="px-3.5 py-2.5 font-medium whitespace-nowrap">通訊</th>
                  <th className="px-3.5 py-2.5 font-medium whitespace-nowrap">系列</th>
                  <th className="px-3.5 py-2.5 font-medium whitespace-nowrap">顯示型號</th>
                  <th className="px-3.5 py-2.5 font-medium whitespace-nowrap">上拋型號</th>
                  <th className="px-3.5 py-2.5" />
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {shownItems.map((r) => {
                  const isEditing = editingId === r.id
                  return (
                    <Fragment key={r.id}>
                    <tr
                      className={`transition-colors ${isEditing ? 'bg-brand-soft/40' : 'hover:bg-inset/30'}`}
                    >
                      <td className="px-3.5 py-3 whitespace-nowrap">
                        <span className="inline-flex items-center gap-2 font-semibold text-ink">
                          <span className="size-2.5 shrink-0 rounded-sm" style={{ background: VENDOR_COLOR[r.vendor] }} />
                          {r.vendor}
                        </span>
                      </td>
                      <td className="px-3.5 py-3 whitespace-nowrap text-ink-sub">{r.comm}</td>
                      <td className="px-3.5 py-3 whitespace-nowrap tabular-nums text-ink">{r.series}</td>
                      <td className="px-3.5 py-3 whitespace-nowrap font-semibold tabular-nums text-ink">{r.displayModel}</td>
                      <td className="px-3.5 py-3 whitespace-nowrap tabular-nums text-ink-sub">{r.uploadModel}</td>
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
                            title="刪除此模組型號"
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
                      查無符合條件的模組型號。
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
