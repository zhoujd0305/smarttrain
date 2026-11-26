/**
 * LLM API 错误诊断工具
 *
 * axios 抛出的 error.message 通常只有一句
 * "Request failed with status code 400"，真正的原因（模型不存在、余额不足、
 * 上下文超长、参数不支持、限流等）在 error.response.data 里。
 * 这里统一提取成可读文本，供日志和报告失败原因使用。
 */

function truncate(value: string, max = 2000): string {
  return value.length > max
    ? `${value.slice(0, max)}...(已截断，原始长度 ${value.length} 字符)`
    : value;
}

function stringifyBody(data: any): string {
  if (data === undefined || data === null) return '';
  if (typeof data === 'string') return truncate(data);
  try {
    return truncate(JSON.stringify(data));
  } catch {
    return truncate(String(data));
  }
}

/** 从 axios 请求配置里取出本次调用的 model（不记录 prompt / 密钥） */
function extractModel(error: any): string | undefined {
  try {
    const raw = error?.config?.data;
    if (typeof raw === 'string') {
      return JSON.parse(raw)?.model;
    }
    return raw?.model;
  } catch {
    return undefined;
  }
}

/**
 * 把 axios 错误格式化为一行可读详情，例如：
 * HTTP 400 Bad Request | 原因: model not found | code=model_not_found |
 * url=https://... | model=DeepSeek-V4.1-Flash
 */
export function formatLLMError(error: any): string {
  if (!error) return '未知错误';

  const parts: string[] = [];
  const response = error.response;

  if (response) {
    parts.push(`HTTP ${response.status}${response.statusText ? ` ${response.statusText}` : ''}`);

    // OpenAI 兼容格式：{ error: { message, type, code, param } }
    const apiError = response.data?.error;
    const detail =
      apiError?.message ||
      (typeof apiError === 'string' ? apiError : undefined) ||
      response.data?.message ||
      response.data?.detail;
    const code = apiError?.code || response.data?.code;
    const type = apiError?.type || response.data?.type;
    const body = stringifyBody(response.data);

    if (detail) parts.push(`原因: ${detail}`);
    if (code) parts.push(`code=${code}`);
    if (type) parts.push(`type=${type}`);
    // 结构化字段都拿不到时，退化为打印响应体
    if (!detail && body) parts.push(`响应体: ${body}`);

    const requestId =
      response.headers?.['x-request-id'] ||
      response.headers?.['request-id'] ||
      response.headers?.['x-dashscope-request-id'];
    if (requestId) parts.push(`request-id=${requestId}`);

    const retryAfter = response.headers?.['retry-after'];
    if (retryAfter) parts.push(`retry-after=${retryAfter}`);
  } else if (error.request) {
    // 请求已发出但没有收到响应：网络不通、DNS、超时等
    parts.push(
      `无响应（网络错误/超时）${error.code ? ` code=${error.code}` : ''}: ${
        error.message || 'unknown'
      }`
    );
  } else {
    parts.push(error.message || String(error));
  }

  const url = error.config?.url;
  const model = extractModel(error);
  if (url) parts.push(`url=${url}`);
  if (model) parts.push(`model=${model}`);

  return parts.join(' | ');
}

/**
 * 记录详细错误日志，并返回同样的描述，方便调用方写入数据库或向前端透出。
 */
export function logLLMError(
  tag: string,
  error: any,
  extra?: Record<string, string | number | undefined>
): string {
  const detail = formatLLMError(error);
  const extraText = extra
    ? Object.entries(extra)
        .filter(([, v]) => v !== undefined && v !== '')
        .map(([k, v]) => `${k}=${v}`)
        .join(' ')
    : '';
  console.error(`${tag}: ${detail}${extraText ? ` | ${extraText}` : ''}`);
  return detail;
}
