import type { Draft, Question } from './domain'

export const questionTypes = { short: '단답형', long: '장문형', radio: '객관식', check: '체크박스' } satisfies Record<Question['type'], string>
export const maxQuestions = 50
export const maxGeneratedQuestions = 20
export const maxPromptLength = 4000

export type SuggestedQuestion = Omit<Question, 'id'>
export type PromptResult = { prompt: string; count: number; questions: SuggestedQuestion[] }
export type SavedItem<T> = { id: string; updated: string; data: T }
export type SurveyWorkspace = { drafts: SavedItem<Draft>[]; prompts: SavedItem<PromptResult>[] }
