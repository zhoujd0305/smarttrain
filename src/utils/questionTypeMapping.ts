/**
 * 前端题型类型映射工具
 * 与 backend/src/utils/questionTypeMapping.ts 保持语义一致
 */

export type FrontendQuestionType =
  | 'single_choice'
  | 'multiple_choice'
  | 'true_false'
  | 'fill_in_the_blank_single'
  | 'fill_in_the_blank_multi'
  | 'short_answer';

export type BackendQuestionType =
  | 'single'
  | 'multiple'
  | 'judgment'
  | 'fill'
  | 'fill_multi'
  | 'essay'
  | 'short_answer';

export const FRONTEND_TO_BACKEND: Record<string, BackendQuestionType> = {
  single_choice: 'single',
  multiple_choice: 'multiple',
  true_false: 'judgment',
  fill_in_the_blank_single: 'fill',
  fill_in_the_blank_multi: 'fill_multi',
  short_answer: 'essay',
};

export const BACKEND_TO_FRONTEND: Record<string, FrontendQuestionType> = {
  single: 'single_choice',
  multiple: 'multiple_choice',
  judgment: 'true_false',
  fill: 'fill_in_the_blank_single',
  fill_multi: 'fill_in_the_blank_multi',
  essay: 'short_answer',
};

export const TYPE_LABELS: Record<FrontendQuestionType, string> = {
  single_choice: '单选题',
  multiple_choice: '多选题',
  true_false: '判断题',
  fill_in_the_blank_single: '填空题（单个空）',
  fill_in_the_blank_multi: '多空填空题',
  short_answer: '简答题',
};

export const TYPE_COLORS: Record<FrontendQuestionType, string> = {
  single_choice: '#3b82f6',
  multiple_choice: '#8b5cf6',
  true_false: '#10b981',
  fill_in_the_blank_single: '#f59e0b',
  fill_in_the_blank_multi: '#ef4444',
  short_answer: '#06b6d4',
};

export function toBackendType(frontend: string): BackendQuestionType {
  return FRONTEND_TO_BACKEND[frontend] || (frontend as BackendQuestionType);
}

export function toFrontendType(backend: string): FrontendQuestionType {
  return BACKEND_TO_FRONTEND[backend] || (backend as FrontendQuestionType);
}

export function getTypeLabel(type: string): string {
  return TYPE_LABELS[toFrontendType(type) as FrontendQuestionType] || type;
}

export interface ParsedCorrectAnswer {
  isArray: boolean;
  value?: string;
  values?: string[];
}

export function parseCorrectAnswer(raw: string | null | undefined): ParsedCorrectAnswer {
  const trimmed = (raw || '').trim();
  if (trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return { isArray: true, values: parsed.map(String) };
      }
    } catch {
      // fall through to string
    }
  }
  return { isArray: false, value: trimmed };
}

export function serializeCorrectAnswer(value: string | string[]): string {
  if (Array.isArray(value)) {
    return JSON.stringify(value);
  }
  return value;
}

export function countBlanks(text: string): number {
  const matches = text.match(/____/g);
  return matches ? matches.length : 0;
}

export const STATS_KEY_MAP: Record<string, string> = {
  single: 'single',
  multiple: 'multiple',
  judgment: 'judgment',
  fill: 'fill',
  fill_multi: 'fill_multi',
  essay: 'essay',
  short_answer: 'short_answer',
};
