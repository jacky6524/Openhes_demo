import { createPortal } from 'react-dom'
import { create } from 'zustand'
import { AlertCircle, AlertTriangle, CircleCheck, Info, X } from 'lucide-react'
import { status as statusTok } from '@/tokens'

export type MessageType = 'success' | 'warning' | 'error' | 'info'

export interface MessageItem {
  id: number
  type: MessageType
  title?: string
  text: string
}

interface MessageStore {
  items: MessageItem[]
  push: (item: Omit<MessageItem, 'id'>, duration?: number) => number
  dismiss: (id: number) => void
}

let nextId = 1
const timers = new Map<number, number>()

export const useMessageStore = create<MessageStore>((set) => ({
  items: [],
  push: (item, duration = 4500) => {
    const id = nextId++
    set((s) => ({ items: [...s.items.slice(-3), { ...item, id }] }))
    if (duration > 0) {
      const t = window.setTimeout(() => {
        timers.delete(id)
        set((s) => ({ items: s.items.filter((x) => x.id !== id) }))
      }, duration)
      timers.set(id, t)
    }
    return id
  },
  dismiss: (id) => {
    const t = timers.get(id)
    if (t) {
      window.clearTimeout(t)
      timers.delete(id)
    }
    set((s) => ({ items: s.items.filter((x) => x.id !== id) }))
  },
}))

export const appMessage = {
  success: (text: string, title?: string, duration = 3500) =>
    useMessageStore.getState().push({ type: 'success', title, text }, duration),
  warning: (text: string, title?: string, duration = 4000) =>
    useMessageStore.getState().push({ type: 'warning', title, text }, duration),
  error: (text: string, title?: string, duration = 4000) =>
    useMessageStore.getState().push({ type: 'error', title, text }, duration),
  info: (text: string, title?: string, duration = 3500) =>
    useMessageStore.getState().push({ type: 'info', title, text }, duration),
}

const STYLE: Record<
  MessageType,
  { bg: string; bd: string; iconColor: string; titleColor: string; Icon: typeof Info }
> = {
  success: {
    bg: statusTok.normal.bg,
    bd: statusTok.normal.bd,
    iconColor: statusTok.normal.fg,
    titleColor: '#047857',
    Icon: CircleCheck,
  },
  warning: {
    bg: statusTok.warning.bg,
    bd: statusTok.warning.bd,
    iconColor: '#D97706',
    titleColor: '#B45309',
    Icon: AlertTriangle,
  },
  error: {
    bg: statusTok.danger.bg,
    bd: statusTok.danger.bd,
    iconColor: statusTok.critical.fg,
    titleColor: statusTok.critical.fg,
    Icon: AlertCircle,
  },
  info: {
    bg: statusTok.info.bg,
    bd: statusTok.info.bd,
    iconColor: statusTok.info.fg,
    titleColor: '#1D4ED8',
    Icon: Info,
  },
}

/** 頁面正上方浮動訊息（類似 Ant Design / Element Plus 的全局 Message） */
export function MessageHost() {
  const items = useMessageStore((s) => s.items)
  const dismiss = useMessageStore((s) => s.dismiss)

  if (items.length === 0) return null

  return createPortal(
    <div className="pointer-events-none fixed inset-x-0 top-4 z-[100] flex flex-col items-center gap-2 px-4">
      {items.map((item) => {
        const st = STYLE[item.type]
        const Icon = st.Icon
        return (
          <div
            key={item.id}
            role="status"
            className={`pointer-events-auto flex max-w-[520px] gap-2 rounded-xl border px-3.5 py-2 text-[13px] leading-snug shadow-drawer modal-pop ${
              item.title ? 'items-start' : 'items-center'
            }`}
            style={{ background: st.bg, borderColor: st.bd }}
          >
            <Icon
              size={15}
              className={`shrink-0 ${item.title ? 'mt-0.5' : ''}`}
              style={{ color: st.iconColor }}
            />
            <div className="min-w-0 flex-1 break-words">
              {item.title && (
                <div className="font-semibold" style={{ color: st.titleColor }}>
                  {item.title}
                </div>
              )}
              <div className={item.title ? 'mt-0.5 text-ink' : 'font-medium text-ink'}>
                {item.text}
              </div>
            </div>
            <button
              type="button"
              onClick={() => dismiss(item.id)}
              title="關閉"
              aria-label="關閉訊息"
              className={`ml-0.5 shrink-0 rounded p-0.5 text-ink-mut hover:bg-black/5 hover:text-ink ${
                item.title ? 'mt-0.5' : ''
              }`}
            >
              <X size={14} />
            </button>
          </div>
        )
      })}
    </div>,
    document.body,
  )
}
