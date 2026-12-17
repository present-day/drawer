export type Photo = { name: string; background: string }
export type Message = {
  id: string
  from: string
  subject: string
  body: string[]
  photos: Photo[]
}

const PEOPLE = ['Ada', 'Ben', 'Chloe', 'Dev', 'Elena', 'Femi', 'Grace', 'Hugo']
const SUBJECTS = [
  'Photos from Saturday',
  'The new place on 4th',
  'League night moved',
  'Table four is free',
]
const PHOTOS: Photo[] = [
  {
    name: 'The break',
    background: 'linear-gradient(135deg, #0b6e4f, #08a045)',
  },
  {
    name: 'Corner pocket',
    background: 'linear-gradient(135deg, #1b3a6b, #4a7fd1)',
  },
  {
    name: 'The winning shot',
    background: 'linear-gradient(135deg, #7a1f3d, #d1495b)',
  },
  {
    name: 'Everyone after',
    background: 'linear-gradient(135deg, #5f4b8b, #a98ad6)',
  },
]

const pick = <T>(list: readonly T[], i: number) => list[i % list.length] as T

export const MESSAGES: Message[] = Array.from({ length: 30 }, (_, i) => ({
  id: `m${i + 1}`,
  from: `${pick(PEOPLE, i)} ${i + 1}`,
  subject: pick(SUBJECTS, i),
  body: Array.from(
    { length: 12 },
    (_, line) =>
      `${line + 1}. We played until close and nobody wanted to leave. Same time next week, and bring the good chalk.`,
  ),
  photos: PHOTOS,
}))
