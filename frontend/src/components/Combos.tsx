import { UserState } from '../api'

interface CombosProps {
  userState?: UserState
}

const COMBO_LABELS: Record<string, string> = {
  morning_warrior: 'Morning Warrior',
  balanced_day: 'Balanced Day',
  iron_will: 'Iron Will',
  grinder: 'Grinder',
}

function Combos({ userState }: CombosProps) {
  const fired = userState?.combos_fired_today ?? []

  return (
    <section className="character-panel" aria-label="Combos">
      <h3>Combos</h3>
      {fired.length === 0 ? (
        <p className="text-muted">No combos fired today. Complete more quests to chain bonuses!</p>
      ) : (
        <ul className="combo-list">
          {fired.map((comboId) => (
            <li key={comboId} className="combo-chip">
              🔥 {COMBO_LABELS[comboId] ?? comboId}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

export default Combos
