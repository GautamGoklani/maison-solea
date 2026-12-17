import { useEffect, useRef, useState, type ReactNode } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight, ChevronDown, Check, X, Clock3 } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { api, today, shift, dateText } from '../services'
import './controls.css'

export type Option = string | [string, string]
type FieldProps = {
  label: string
  value?: string
  defaultValue?: string
  onChange?: (v: string) => void
  name?: string
}
function useField({ value, defaultValue = '', onChange }: FieldProps) {
  const [internal, set] = useState(defaultValue)
  return [
    value ?? internal,
    (v: string) => {
      set(v)
      onChange?.(v)
    },
  ] as const
}
function Popup({ label, close, children }: { label: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    const target =
      d.querySelector<HTMLButtonElement>('[data-current=true]') ??
      d.querySelector<HTMLButtonElement>('.picklist button,.days button:enabled')
    target?.focus({ preventScroll: true })
    target?.scrollIntoView({ block: 'nearest' })
    return () => d.close()
  }, [])
  return (
    <dialog
      className="picker"
      ref={ref}
      aria-label={label}
      onCancel={(e) => {
        e.stopPropagation()
        close()
      }}
      onClick={(e) => {
        e.stopPropagation()
        if (e.target === ref.current) close()
      }}
    >
      <div className="pickerBody">
        <div className="row justify-between">
          <small>{label}</small>
          <button type="button" aria-label="Close picker" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
export function Select(props: FieldProps & { options: Option[]; time?: boolean }) {
  const { options, label, name, time } = props
  const values = options.map((o) => (typeof o === 'string' ? [o, o] : o))
  const [value, choose] = useField({ ...props, defaultValue: props.defaultValue ?? values[0]?.[0] }),
    [open, set] = useState(false)
  const selected = values.find(([key]) => key === value)
  return (
    <div className="customField">
      <span>{label}</span>
      {name && <input type="hidden" name={name} value={value} />}
      <button
        className="control"
        type="button"
        aria-label={label}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => set(true)}
      >
        {time && <Clock3 />}
        {selected?.[1] || value || 'Choose'}
        <ChevronDown />
      </button>
      {open && (
        <Popup label={label} close={() => set(false)}>
          <div
            className="picklist"
            onKeyDown={(e) => {
              const buttons = Array.from(e.currentTarget.querySelectorAll('button'))
              const i = buttons.indexOf(e.target as HTMLButtonElement)
              const next = (
                { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: buttons.length - 1 } as Record<
                  string,
                  number
                >
              )[e.key]
              if (next !== undefined) {
                e.preventDefault()
                buttons[(next + buttons.length) % buttons.length]?.focus()
              } else if (e.key.length === 1 && e.key !== ' ')
                buttons
                  .find((b) => b.textContent?.toLowerCase().startsWith(e.key.toLowerCase()))
                  ?.focus()
            }}
          >
            {values.map(([key, text]) => (
              <button
                type="button"
                key={key}
                data-current={key === value}
                aria-pressed={key === value}
                onClick={() => {
                  choose(key)
                  set(false)
                }}
              >
                {text}
                {key === value && <Check />}
              </button>
            ))}
          </div>
        </Popup>
      )}
    </div>
  )
}
const first = (date: string) => date.slice(0, 7) + '-01'
function month(date: string, d: number) {
  const x = new Date(first(date))
  x.setUTCMonth(x.getUTCMonth() + d)
  return x.toISOString().slice(0, 10)
}
export function DateField(
  props: FieldProps & {
    min?: string
    max?: string
    compact?: boolean
    clearable?: boolean
    range?: string[]
    category?: string
    quantity?: number
  },
) {
  const { label, min, max, name, compact, range, clearable } = props
  const [value, choose] = useField(props),
    [open, set] = useState(false)
  const [cursor, move] = useState(first(value || min || today()))
  const {
    data: stock,
    isFetching,
    error,
  } = useQuery<Record<string, number>>({
    queryKey: ['calendar', props.category, cursor],
    queryFn: () => api('calendar', { category: props.category, start: cursor }),
    enabled: open && !!props.category,
    staleTime: 15000,
  })
  const offset = (new Date(cursor).getUTCDay() + 6) % 7
  const disabled = (v: string) =>
    !!((stock && stock[v] < (props.quantity ?? 1)) || (min && v < min) || (max && v > max))
  const grid = useRef<HTMLDivElement>(null)
  const goto = (date: string) => {
    if (disabled(date)) return
    move(first(date))
    requestAnimationFrame(() =>
      grid.current?.querySelector<HTMLButtonElement>('[data-date="' + date + '"]')?.focus(),
    )
  }
  const text = value ? dateText(value) : 'Any date'
  const popup = open && (
    <Popup label={label} close={() => set(false)}>
      <div className="month">
        <button
          className="circle"
          type="button"
          aria-label="Previous month"
          disabled={!!min && cursor <= first(min)}
          onClick={() => move(month(cursor, -1))}
        >
          <ChevronLeft />
        </button>
        <strong aria-live="polite">
          {new Date(cursor).toLocaleDateString('en-GB', {
            month: 'long',
            year: 'numeric',
            timeZone: 'UTC',
          })}
        </strong>
        <button
          className="circle"
          aria-label="Next month"
          type="button"
          disabled={!!max && month(cursor, 1) > max}
          onClick={() => move(month(cursor, 1))}
        >
          <ChevronRight />
        </button>
      </div>
      {props.category && (
        <p className="calendarNote">
          {isFetching
            ? 'Checking inventory…'
            : error
              ? 'Inventory unavailable. Check dates before booking.'
              : 'Rooms available each night shown below the date'}
        </p>
      )}
      <div className="days" ref={grid}>
        {['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((d) => (
          <span key={d}>{d}</span>
        ))}
        {Array.from({ length: 42 }, (_, i) => {
          const date = shift(cursor, i - offset),
            num = Number(date.slice(-2))
          if (first(date) !== cursor) return <span key={date} />
          return (
            <button
              type="button"
              key={date}
              aria-label={dateText(date)}
              aria-pressed={date === value}
              data-date={date}
              data-current={date === value}
              disabled={disabled(date)}
              className={
                date === today() ? 'now' : range && date >= range[0] && date <= range[1] ? 'inRange' : ''
              }
              onKeyDown={(e) => {
                const n = (
                  { ArrowLeft: -1, ArrowRight: 1, ArrowDown: 7, ArrowUp: -7 } as Record<string, number>
                )[e.key]
                if (n) {
                  e.preventDefault()
                  goto(shift(date, n))
                }
                if (e.key === 'PageDown' || e.key === 'PageUp') {
                  e.preventDefault()
                  goto(month(date, e.key === 'PageDown' ? 1 : -1))
                }
              }}
              onClick={() => {
                choose(date)
                set(false)
              }}
            >
              {num}
              {stock && <span className="nightStock">{stock[date] || 'Full'}</span>}
            </button>
          )
        })}
      </div>
      <div className="row justify-between">
        {!disabled(today()) && (
          <button
            className="line"
            type="button"
            onClick={() => {
              choose(today())
              set(false)
            }}
          >
            Today
          </button>
        )}
        {clearable && (
          <button
            className="line"
            type="button"
            onClick={() => {
              choose('')
              set(false)
            }}
          >
            Clear
          </button>
        )}
        <button className="line" type="button" onClick={() => set(false)}>
          Cancel
        </button>
      </div>
    </Popup>
  )
  const trigger = (
    <button
      type="button"
      className={compact ? 'dateField' : 'control'}
      aria-label={label}
      aria-haspopup="dialog"
      aria-expanded={open}
      onClick={() => {
        move(first(value || min || today()))
        set(true)
      }}
    >
      <CalendarDays />
      <span>
        {compact && <small>{label}</small>}
        {text}
      </span>
      <ChevronDown />
    </button>
  )
  return compact ? (
    <>
      {trigger}
      {popup}
    </>
  ) : (
    <div className="customField">
      <span>{label}</span>
      {name && <input type="hidden" name={name} value={value} />}
      {trigger}
      {popup}
    </div>
  )
}
