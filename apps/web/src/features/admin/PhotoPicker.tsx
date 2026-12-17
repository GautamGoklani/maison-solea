import { useState } from 'react'
import { Photo, Modal } from '../../components/ui'
import { Check } from 'lucide-react'
export default function PhotoPicker({ name, initial }: { name: string; initial: number[] }) {
  const [ids, choose] = useState(initial),
    [open, set] = useState(false)
  const multi = name === 'images',
    title = multi ? 'Gallery photographs' : 'Cover photograph'
  function toggle(id: number) {
    if (!multi) {
      choose([id])
      set(false)
      return
    }
    if (ids.includes(id)) {
      if (ids.length > 1) choose(ids.filter((x) => x !== id))
    } else choose([...ids, id])
  }
  return (
    <div className="customField">
      <input type="hidden" name={name} value={ids.join(',')} />
      <span>{title}</span>
      <button type="button" className="previewStrip" onClick={() => set(true)}>
        {ids.map((i) => (
          <Photo key={i} id={i} />
        ))}
        <span>Change</span>
      </button>
      {open && (
        <Modal title={title} close={() => set(false)}>
          <div className="photoPicker">
            <h2>{title}</h2>
            {multi && <p>Choose photographs in display order. Select again to remove one.</p>}
            <div>
              {Array.from({ length: 25 }, (_, i) => (
                <button
                  aria-label={'Photo ' + (i + 1)}
                  aria-pressed={ids.includes(i)}
                  type="button"
                  key={i}
                  onClick={() => toggle(i)}
                >
                  <Photo id={i} />
                  {ids.includes(i) && <span>{multi ? ids.indexOf(i) + 1 : <Check />}</span>}
                </button>
              ))}
            </div>
            <button className="btn" type="button" onClick={() => set(false)}>
              Done
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}
