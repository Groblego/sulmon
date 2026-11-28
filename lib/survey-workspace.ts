import type { Draft, Question } from './domain'

export const answerQuestionTypes = { short: '단답형', long: '장문형', radio: '객관식', check: '체크박스', dropdown: '드롭다운' }
export const questionTypes = { ...answerQuestionTypes, info: '안내문' } satisfies Record<Question['type'], string>
export const maxQuestions = 50
export const maxGeneratedQuestions = 20
export const maxPromptLength = 4000

export type SuggestedQuestion = Omit<Question, 'id' | 'type'> & { type: keyof typeof answerQuestionTypes }
export type PromptResult = { prompt: string; count: number; questions: SuggestedQuestion[] }
export type SavedItem<T> = { id: string; updated: string; data: T }
export type SurveyWorkspace = { drafts: SavedItem<Draft>[]; prompts: SavedItem<PromptResult>[] }
