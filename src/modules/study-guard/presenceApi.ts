import { CheckDecision, StageResultReport, LearningReport, HeartbeatResponse } from './guardTypes';

const API_BASE = '/api/presence';

async function request(url: string, options: RequestInit = {}): Promise<any> {
  const headers: Record<string, string> = {};
  // Only set JSON content-type when body is not FormData
  if (!(options.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }
  // 添加 JWT Authorization 头
  const token = localStorage.getItem('token');
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  if (options.headers) {
    const rawHeaders = options.headers as Record<string, string>;
    Object.keys(rawHeaders).forEach((key) => {
      headers[key] = rawHeaders[key];
    });
  }

  const response = await fetch(url, {
    ...options,
    headers,
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ message: '请求失败' }));
    throw new Error(error.message || `HTTP ${response.status}`);
  }

  return response.json();
}

export const presenceApi = {
  // 获取课程在席检测配置
  getGuardConfig: (courseId: string) =>
    request(`${API_BASE}/guard-config/${courseId}`),

  // 上报检测结果
  reportCheckResult: (report: StageResultReport): Promise<CheckDecision> =>
    request(`${API_BASE}/check-report`, {
      method: 'POST',
      body: JSON.stringify(report),
    }),

  // 上传异常截图
  uploadEvidence: (formData: FormData) =>
    request(`${API_BASE}/check-evidence`, {
      method: 'POST',
      body: formData,
    }),

  // 查询 L3 结果
  resolveCheck: (checkId: string, sessionId: string) =>
    request(`${API_BASE}/check-resolve`, {
      method: 'POST',
      body: JSON.stringify({ checkId, sessionId }),
    }),

  // 心跳
  heartbeat: (data: { sessionId: string; timestamp: number; pageVisible: boolean; pageFocused: boolean; videoPlaying?: boolean }): Promise<HeartbeatResponse> =>
    request(`${API_BASE}/heartbeat`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  // 获取学习报表
  getLearningReport: (courseId: string): Promise<LearningReport> =>
    request(`${API_BASE}/learning-report/${courseId}`),

  // 记录同意
  recordConsent: (data: { courseId: string; agreed: boolean; policyVersion: string; consentTextHash: string }) =>
    request(`${API_BASE}/consent`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  // 撤回同意
  revokeConsent: (courseId: string) =>
    request(`${API_BASE}/consent/revoke`, {
      method: 'POST',
      body: JSON.stringify({ courseId }),
    }),

  // 查询同意状态
  getConsentStatus: (courseId?: string) =>
    request(`${API_BASE}/consent/status${courseId ? `?courseId=${courseId}` : ''}`),

  // 激活在席检测（完成摄像头授权后调用）
  activate: (sessionId: string) =>
    request(`${API_BASE}/activate`, {
      method: 'POST',
      body: JSON.stringify({ sessionId }),
    }),

  // 关闭在席检测（用户拒绝授权或放弃时调用）
  deactivate: (sessionId: string) =>
    request(`${API_BASE}/deactivate`, {
      method: 'POST',
      body: JSON.stringify({ sessionId }),
    }),

  // 恢复在席检测（用户点击"继续学习"后调用）
  resume: (sessionId: string) =>
    request(`${API_BASE}/resume`, {
      method: 'POST',
      body: JSON.stringify({ sessionId }),
    }),
};
