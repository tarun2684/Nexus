// Original low-poly icons: flat facets only, lit from the upper left.
export type IconName = 'sword' | 'camp' | 'crown' | 'scroll' | 'heart' | 'star' | 'crack' | 'coin' | 'flame' | 'gem'

type Facet = [points: string, shade: 'light' | 'base' | 'dark']

const SHAPES: Record<IconName, Facet[]> = {
  sword: [['20,2 22,10 10,26 8,24', 'light'], ['22,10 22,2 20,2', 'base'], ['22,2 22,10 10,26 9,22', 'base'], ['3,19 13,29 10,30 2,22', 'dark'], ['6,23 9,26 4,31 1,28', 'base']],
  camp: [['16,4 3,27 16,27', 'light'], ['16,4 29,27 16,27', 'dark'], ['16,16 11,27 21,27', 'base']],
  crown: [['3,10 10,17 16,5 16,26 5,26', 'light'], ['29,10 22,17 16,5 16,26 27,26', 'base'], ['5,26 27,26 26,30 6,30', 'dark']],
  scroll: [['7,4 26,4 23,26 4,26', 'light'], ['26,4 29,8 25,28 23,26', 'dark'], ['4,26 23,26 25,28 8,30', 'base']],
  heart: [['16,9 9,4 2,11 16,29', 'light'], ['16,9 23,4 30,11 16,29', 'base'], ['30,11 16,29 16,18', 'dark']],
  star: [['16,2 12,12 16,17', 'light'], ['16,2 20,12 16,17', 'base'], ['20,12 30,13 16,17', 'light'], ['30,13 22,20 16,17', 'dark'], ['22,20 25,30 16,17', 'base'], ['25,30 16,24 16,17', 'dark'], ['16,24 7,30 16,17', 'base'], ['7,30 10,20 16,17', 'light'], ['10,20 2,13 16,17', 'dark'], ['2,13 12,12 16,17', 'base']],
  crack: [['16,9 9,4 2,11 16,29 12,18 18,15', 'base'], ['18,8 23,4 30,11 18,28 15,19 21,15', 'dark']],
  coin: [['16,2 27,7 30,18 22,29 10,29 2,18 5,7', 'base'], ['16,2 27,7 16,16 5,7', 'light'], ['30,18 22,29 16,16', 'dark']],
  flame: [['17,2 27,18 23,29 10,29 5,19 11,9 14,15', 'base'], ['17,2 14,15 11,9 5,19 10,29', 'light'], ['16,16 21,23 18,29 13,29 11,23', 'light']],
  gem: [['16,2 30,12 16,17', 'base'], ['16,2 2,12 16,17', 'light'], ['2,12 16,17 16,30', 'base'], ['30,12 16,17 16,30', 'dark']],
}

export type Tone = 'gold' | 'teal' | 'moss' | 'violet' | 'ember'

const TONES: Record<Tone, Record<Facet[1], string>> = {
  gold: { light: '#ffd779', base: '#f4b942', dark: '#b97a22' },
  teal: { light: '#a6f2e6', base: '#4fd1c0', dark: '#2a8d84' },
  moss: { light: '#c3efb0', base: '#86cf6b', dark: '#4e8f43' },
  violet: { light: '#d3c3ff', base: '#a78bfa', dark: '#6d54c4' },
  ember: { light: '#ffb09c', base: '#f0705a', dark: '#b04438' },
}

export function Icon({ name, tone = 'gold', size = 24 }: { name: IconName; tone?: Tone; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false" style={{ flexShrink: 0 }}>
      {SHAPES[name].map(([points, shade]) => <polygon key={points} points={points} fill={TONES[tone][shade]} />)}
    </svg>
  )
}
