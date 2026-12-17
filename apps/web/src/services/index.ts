import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { createContext, useContext, useEffect, useState } from 'react'
import { toast } from 'sonner'
import {
  today,
  shift,
  stay,
  type Account,
  type Availability,
  type Stay,
  type Catalog,
} from '../../../../packages/shared/index.ts'
export * from '../../../../packages/shared/index.ts'
export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message)
  }
}
export async function api<T>(path: string, body?: unknown): Promise<T> {
  const r = await fetch(
    '/api/' + path,
    body === undefined
      ? {}
      : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) },
  ).catch(() => {
    throw new ApiError('We could not reach the hotel. Check your connection and try again.', 0)
  })
  const data = await r.json().catch(() => ({}))
  if (!r.ok) throw new ApiError(data.error || 'Something went wrong. Please try again.', r.status)
  return data
}
export const initial = (): Stay => ({
  arrival: shift(today(), 1),
  departure: shift(today(), 3),
  adults: 2,
  children: 0,
  quantity: 1,
  extras: [],
  coupon: '',
})
function read<T>(store: Storage, key: string, fallback: T): T {
  try {
    return JSON.parse(store.getItem(key) ?? '') ?? fallback
  } catch {
    return fallback
  }
}
/** The unfinished booking lives in this tab, so a refresh keeps it and closing the tab clears it. */
export const draft = {
  stay: () => {
    const saved = stay.safeParse(read(sessionStorage, 'stay', null))
    return saved.success ? saved.data : initial()
  },
  guest: () => read<Record<string, string>>(sessionStorage, 'guest', {}),
  save: (key: 'stay' | 'guest', value: unknown) => sessionStorage.setItem(key, JSON.stringify(value)),
  clear: () => ['stay', 'guest'].forEach((key) => sessionStorage.removeItem(key)),
}
export const compareLimit = 3
export function useModel() {
  const [s, set] = useState<Stay>(draft.stay)
  const [saved, save] = useState(() => read<string[]>(localStorage, 'saved', []))
  const [compare, choose] = useState(() =>
    read<string[]>(localStorage, 'compare', []).slice(0, compareLimit),
  )
  useEffect(() => draft.save('stay', s), [s])
  function toggle(id: string, key: 'saved' | 'compare') {
    const values = key === 'saved' ? saved : compare
    if (key === 'compare' && !values.includes(id) && values.length >= compareLimit)
      return toast.error('You can compare up to three rooms. Remove one first.')
    const next = values.includes(id) ? values.filter((x) => x !== id) : [...values, id]
    localStorage[key] = JSON.stringify(next)
    if (key === 'saved') save(next)
    else choose(next)
  }
  return {
    s,
    update: (patch: Partial<Stay>) => set((old) => ({ ...old, ...patch })),
    /** Start afresh once a booking is made. */
    reset: () => {
      draft.clear()
      set(initial())
    },
    saved,
    compare,
    toggle,
  }
}
export const Model = createContext<ReturnType<typeof useModel> & Catalog>(null!)
export const useHotel = () => useContext(Model)
export function availabilityQuery(s: Stay) {
  const { category: _, ...search } = s
  return {
    queryKey: ['availability', search],
    queryFn: () => api<Availability>('availability', search),
    enabled: stay.safeParse(search).success,
    refetchInterval: 60000,
    placeholderData: keepPreviousData,
  }
}
export const useAvailability = () => useQuery(availabilityQuery(useHotel().s))
export const useAccount = () =>
  useQuery({
    queryKey: ['account'],
    queryFn: () => api<{ account: Account | null }>('account'),
    staleTime: 0,
  })
const zone = { timeZone: 'UTC' } as const
export const dateText = (d: string) =>
  new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', ...zone })
export const dayText = (d: string) =>
  new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...zone })
/** Date and time at the hotel. */
export const momentText = (d: string) =>
  new Date(d).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata',
  })
export const manageLink = (token: string) => location.origin + '/manage#' + token
export function copy(text: string) {
  navigator.clipboard
    .writeText(text)
    .then(() => toast.success('Link copied'))
    .catch(() => toast.error('Select the link to copy it.'))
}
export function download(name: string, content: string, type = 'text/plain') {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([content], { type }))
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
