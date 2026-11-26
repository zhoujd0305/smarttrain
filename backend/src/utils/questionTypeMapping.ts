/**
 * 前后端题型类型映射工具
 * 统一管理题型标识符转换，禁止在业务代码中散落 if/else 映射
 */

// ===== 前端类型标识符 =====
export type FrontendQuestionType =
  | 'single_choice'
  | 'multiple_choice'
  | 'true_false'
  | 'fill_in_the_blank_single'
  | 'fill_in_the_blank_multi'
  | 'short_answer';

// ===== 后端/数据库类型标识符 =====
export type BackendQuestionType =
  | 'single'
  | 'multiple'
  | 'judgment'
  | 'fill'
  | 'fill_multi'
  | 'essay'
  | 'short_answer';

// 前端 → 后端
export const FRONTEND_TO_BACKEND: Record<string, BackendQuestionType> = {
  single_choice: 'single',
  multiple_choice: 'multiple',
  true_false: 'judgment',
  fill_in_the_blank: 'fill',
  fill_in_the_blank_single: 'fill',
  fill_in_the_blank_multi: 'fill_multi',
  short_answer: 'essay',
};

// 后端 → 前端
export const BACKEND_TO_FRONTEND: Record<string, FrontendQuestionType> = {
  single: 'single_choice',
  multiple: 'multiple_choice',
  judgment: 'true_false',
  fill: 'fill_in_the_blank_single',
  fill_multi: 'fill_in_the_blank_multi',
  essay: 'short_answer',
};

// 题型中文标签
export const TYPE_LABELS: Record<FrontendQuestionType, string> = {
  single_choice: '单选题',
  multiple_choice: '多选题',
  true_false: '判断题',
  fill_in_the_blank_single: '填空题（单个空）',
  fill_in_the_blank_multi: '多空填空题',
  short_answer: '简答题',
};

// 题型颜色标识（用于 UI 标签）
export const TYPE_COLORS: Record<FrontendQuestionType, string> = {
  single_choice: '#3b82f6',
  multiple_choice: '#8b5cf6',
  true_false: '#10b981',
  fill_in_the_blank_single: '#f59e0b',
  fill_in_the_blank_multi: '#ef4444',
  short_answer: '#06b6d4',
};

/**
 * 前端类型转后端类型
 */
export function toBackendType(frontend: string): BackendQuestionType {
  return FRONTEND_TO_BACKEND[frontend] || (frontend as BackendQuestionType);
}

/**
 * 后端类型转前端类型
 */
export function toFrontendType(backend: string): FrontendQuestionType {
  return BACKEND_TO_FRONTEND[backend] || (backend as FrontendQuestionType);
}

/**
 * 获取题型中文标签
 */
export function getTypeLabel(type: string): string {
  return TYPE_LABELS[toFrontendType(type) as FrontendQuestionType] || type;
}

// ===== correctAnswer 兼容式解析/序列化 =====

export interface ParsedCorrectAnswer {
  isArray: boolean;
  value?: string;
  values?: string[];
}

/**
 * 解析 correctAnswer 字段
 * 兼容纯字符串和 JSON 数组字符串两种格式
 */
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

/**
 * 序列化 correctAnswer
 */
export function serializeCorrectAnswer(value: string | string[]): string {
  if (Array.isArray(value)) {
    return JSON.stringify(value);
  }
  return value;
}

/**
 * 计算题目中填空位置数量
 */
export function countBlanks(text: string): number {
  const matches = text.match(/____/g);
  return matches ? matches.length : 0;
}

/**
 * 题库统计字段映射（后端统计 key → 前端统计 key）
 */
export const STATS_KEY_MAP: Record<string, string> = {
  single: 'single',
  multiple: 'multiple',
  judgment: 'judgment',
  fill: 'fill',
  fill_multi: 'fill_multi',
  essay: 'essay',
  short_answer: 'short_answer',
};
