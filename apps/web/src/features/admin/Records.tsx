import { useState } from 'react'
import PhotoPicker from './PhotoPicker'
import { Select, DateField, type Option } from '../../components/controls'
import { Field, Modal, Photo } from '../../components/ui'
import { dateText, money, plural, times } from '../../services'
import { type Action, type Data, type FieldDef, type Kind, type Row, defaults, fields, singular } from './data'
const categoryName = (d: Data, id: unknown) =>
  String(d.categories.find((c) => c.id === id)?.name ?? id)
const roomName = (d: Data, id: unknown) => {
  const room = d.rooms.find((r) => r.id === id)
  return String(id) + (room ? ' · ' + categoryName(d, room.category) : '')
}
/** Title, detail line and figure shown for a record in its list. */
function describe(kind: Kind, r: Row, d: Data): [string, string, string?] {
  const span = r.arrival ? dateText(String(r.arrival)) + ' to ' + dateText(String(r.departure)) : ''
  switch (kind) {
    case 'rooms':
      return ['Room ' + r.id, categoryName(d, r.category)]
    case 'rates':
      return [categoryName(d, r.category), span, money(Number(r.price))]
    case 'blocks':
      return ['Room ' + roomName(d, r.unit), span]
    case 'coupons':
      return [
        String(r.name),
        `Code ${String(r.id).toUpperCase()} · ${Number(r.minNights) > 1 ? plural(Number(r.minNights), 'night') + ' or more' : 'Any length of stay'} · ${r.description}`,
        r.price + '%',
      ]
    case 'settings':
      return [String(r.name), String(r.email), r.price + '% tax']
    case 'guests':
      return [String(r.name), `${r.email} · ${r.phone} · ${r.id}`]
    case 'enquiries':
      return [String(r.name), `${r.email} · ${r.phone} · ${r.message}`]
    case 'experiences':
      return [
        String(r.name),
        (r.type === 'addon' ? 'Stay add-on · ' : 'Experience · ') + r.description,
        money(Number(r.price)),
      ]
    case 'categories':
      return [
        String(r.name),
        `${r.kind} · Sleeps ${r.capacity} · ${plural(d.rooms.filter((x) => x.category === r.id && x.active).length, 'room')} in service`,
        money(Number(r.price)),
      ]
    default:
      return [String(r.name), String(r.description)]
  }
}
function Input({ def, value, d }: { def: FieldDef; value: Row[string]; d: Data }) {
  const { name, label, type, help, optional } = def
  if (type === 'photo' || type === 'photos')
    return (
      <PhotoPicker name={name} initial={Array.isArray(value) ? value.map(Number) : [Number(value)]} />
    )
  if (type === 'select') {
    let options: Option[] =
      def.options === 'categories'
        ? d.categories.map((c) => [String(c.id), String(c.name)])
        : def.options === 'rooms'
          ? d.rooms.filter((r) => r.active || r.id === value).map((r) => [String(r.id), roomName(d, r.id)])
          : def.options!
    // Keep an older value selectable, such as a room type typed before the list existed.
    if (value && !options.some((o) => (typeof o === 'string' ? o : o[0]) === value))
      options = [...options, String(value)]
    return <Select label={label} name={name} defaultValue={String(value) || undefined} options={options} />
  }
  if (type === 'time')
    return (
      <Select label={label} time name={name} options={times} defaultValue={String(value).slice(0, 5)} />
    )
  if (type === 'date') return <DateField label={label} name={name} defaultValue={String(value)} />
  if (type === 'check')
    return (
      <label className="check">
        <input type="checkbox" name={name} defaultChecked={!!value} /> {label}
      </label>
    )
  return (
    <Field label={label} help={help}>
      {type === 'area' ? (
        <textarea name={name} required={!optional} defaultValue={String(value ?? '')} />
      ) : (
        <input
          name={name}
          required={!optional}
          type={type === 'number' || type === 'price' ? 'number' : type === 'email' ? 'email' : 'text'}
          min={type === 'number' || type === 'price' ? 0 : undefined}
          step={type === 'number' || type === 'price' ? 1 : undefined}
          defaultValue={
            type === 'price'
              ? Math.round(Number(value) / 100)
              : Array.isArray(value)
                ? value.join(', ')
                : String(value ?? '')
          }
        />
      )}
    </Field>
  )
}
export default function Records({ kind, d, act }: { kind: Kind; d: Data; act: Action }) {
  const [edit, set] = useState<Row>(),
    [adding, add] = useState(false),
    [busy, wait] = useState(false)
  const rows = d[kind] ?? [],
    blank = defaults[kind]
  return (
    <>
      {blank && (
        <button
          className="btn"
          onClick={() => {
            set(blank)
            add(true)
          }}
        >
          Add {singular[kind]}
        </button>
      )}
      {!rows.length && <p className="notice">Nothing here yet.</p>}
      {rows.map((r) => {
        const [title, detail, figure] = describe(kind, r, d)
        return (
          <div className="record" key={String(r.id)}>
            {typeof r.image === 'number' && <Photo id={r.image} />}
            <div className="grow">
              <strong>{title}</strong>
              {r.active === false && (
                <span className="badge">{kind === 'enquiries' ? 'Closed' : 'Off'}</span>
              )}
              <br />
              {detail}
            </div>
            {figure}
            <button
              className="btn secondary"
              aria-label={'Edit ' + title}
              onClick={() => {
                set({ ...blank, ...r })
                add(false)
              }}
            >
              Edit
            </button>
          </div>
        )
      })}
      {edit && (
        <Modal title={(adding ? 'Add ' : 'Edit ') + singular[kind]} close={() => set(undefined)}>
          <form
            className="pad stack"
            onSubmit={async (e) => {
              e.preventDefault()
              const f = new FormData(e.currentTarget),
                data: Record<string, unknown> = { ...edit }
              for (const { name, type, once } of fields[kind]) {
                if (once && !adding) continue
                const value = String(f.get(name) ?? '').trim(),
                  list = value
                    .split(',')
                    .map((x) => x.trim())
                    .filter(Boolean)
                data[name] =
                  type === 'check'
                    ? f.has(name)
                    : type === 'price'
                      ? Math.round(Number(value)) * 100
                      : type === 'number' || type === 'photo'
                        ? Number(value)
                        : type === 'photos'
                          ? list.map(Number)
                          : type === 'list'
                            ? list
                            : value
              }
              wait(true)
              const saved = await act('save', { kind, data, adding })
              wait(false)
              if (saved) set(undefined)
            }}
          >
            <h2>
              {adding ? 'Add' : 'Edit'} {singular[kind]}
            </h2>
            {fields[kind]
              .filter((def) => adding || !def.once)
              .map((def) => (
                <Input key={def.name} def={def} value={edit[def.name]} d={d} />
              ))}
            <div className="actions">
              <button className="btn" disabled={busy}>
                {busy ? 'Saving…' : 'Save changes'}
              </button>
              <button type="button" className="btn secondary" onClick={() => set(undefined)}>
                Close without saving
              </button>
            </div>
          </form>
        </Modal>
      )}
    </>
  )
}
