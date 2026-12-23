export const spots = [
  {
    id: 'oahu',
    name: 'Оаху',
    country: 'Гавайи',
    height: 4.5,
    difficulty: 'Легко',
    pace: 10.1,
    gap: 3.2,
    section: 190,
    tube: 41,
    offset: 0,
  },
  {
    id: 'bali',
    name: 'Улувату',
    country: 'Бали',
    height: 5.5,
    difficulty: 'Средне',
    pace: 11.6,
    gap: 2.85,
    section: 197,
    tube: 60,
    offset: 2,
  },
  {
    id: 'lofoten',
    name: 'Лофотены',
    country: 'Норвегия',
    height: 6.5,
    difficulty: 'Сложно',
    pace: 13.3,
    gap: 2.5,
    section: 210,
    tube: 78,
    offset: 4,
  },
] as const
export type Spot = (typeof spots)[number]
export type Mode = 'score' | 'free'
export const roundTime = 90
