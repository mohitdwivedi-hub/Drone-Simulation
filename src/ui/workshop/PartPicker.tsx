import type { Build } from '../../sim/parts'
import { useBuildStore } from '../state/buildStore'

export type PartOption = { id: string; name: string; mass_g: number; spec: string }

type Props = {
  title: string
  partKey: keyof Build
  options: PartOption[]
}

/** One row of selectable cards for a part category. */
export function PartPicker({ title, partKey, options }: Props) {
  const selected = useBuildStore((s) => s.build[partKey])
  const setPart = useBuildStore((s) => s.setPart)

  return (
    <fieldset className="picker">
      <legend>{title}</legend>
      <div className="picker-cards" role="radiogroup" aria-label={title}>
        {options.map((o) => {
          const active = o.id === selected
          return (
            <button
              key={o.id}
              type="button"
              role="radio"
              aria-checked={active}
              className={active ? 'part-card selected' : 'part-card'}
              onClick={() => setPart(partKey, o.id)}
            >
              <span className="part-name">{o.name}</span>
              <span className="part-meta">
                <span>{o.mass_g} g</span>
                <span>{o.spec}</span>
              </span>
            </button>
          )
        })}
      </div>
    </fieldset>
  )
}
