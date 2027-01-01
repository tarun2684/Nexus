// Mirrors app/engine/levels.py so the XP bar matches the server.
function xpThreshold(level: number): number {
  if (level <= 1) return 100
  let total = 0
  for (let current = 1; current <= Math.min(level, 100); current += 1) total += Math.floor(100 * 1.5 ** (current - 1))
  return total
}

export function levelProgress(level: number, totalXp: number) {
  if (level >= 100) return { percent: 100, toNext: 0 }
  const floor = level <= 1 ? 0 : xpThreshold(level)
  const ceiling = xpThreshold(level + 1)
  const percent = Math.min(100, Math.max(0, ((totalXp - floor) / Math.max(1, ceiling - floor)) * 100))
  return { percent, toNext: Math.max(0, ceiling - totalXp) }
}

export function rankTitle(level: number): string {
  const ranks: [number, string][] = [[100, 'Legend'], [75, 'Grandmaster'], [50, 'Master'], [30, 'Expert'], [20, 'Artisan'], [10, 'Journeyman'], [5, 'Apprentice']]
  return ranks.find(([min]) => level >= min)?.[1] ?? 'Novice'
}
