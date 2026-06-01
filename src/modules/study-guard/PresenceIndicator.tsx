import React from 'react';
import { useStudyGuardContext } from './StudyGuardProvider';

function formatDuration(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function PresenceIndicator() {
  const {
    guardState,
    effectiveDuration,
    pauseDuration,
    lastCheckResult,
    anomalyCount,
    resumeSession,
  } = useStudyGuardContext();

  if (guardState === 'IDLE' || guardState === 'NOT_APPLICABLE') {
    return null;
  }

  const isPaused = guardState === 'GUARD_PAUSED';
  const isRunning = guardState === 'GUARD_ACTIVE' || guardState === 'L1_RUNNING';

  return (
    <div className="fixed bottom-4 right-4 z-40 flex flex-col items-end gap-2">
      {/* 状态卡片 */}
      <div
        className={`rounded-lg px-4 py-3 shadow-lg ${
          isPaused
            ? 'bg-red-50 border border-red-200'
            : isRunning
            ? 'bg-green-50 border border-green-200'
            : 'bg-gray-50 border border-gray-200'
        }`}
      >
        <div className="flex items-center gap-2 mb-1">
          <span
            className={`inline-block h-2.5 w-2.5 rounded-full ${
              isPaused ? 'bg-red-500 animate-pulse' : isRunning ? 'bg-green-500' : 'bg-gray-400'
            }`}
          />
          <span className="text-xs font-medium text-gray-700">
            {isPaused
              ? '计时已暂停'
              : isRunning
              ? '正在计时'
              : '检查中'}
          </span>
          {lastCheckResult === 'passed' && (
            <span className="text-xs text-green-600">上次检测通过</span>
          )}
          {lastCheckResult === 'failed' && (
            <span className="text-xs text-red-600">上次检测未通过</span>
          )}
        </div>

        <div className="flex items-center gap-4 text-xs">
          <div>
            <span className="text-gray-500">有效时长:</span>{' '}
            <span className="font-mono font-medium text-gray-900">
              {formatDuration(effectiveDuration)}
            </span>
          </div>
          {pauseDuration > 0 && (
            <div>
              <span className="text-gray-500">暂停:</span>{' '}
              <span className="font-mono font-medium text-red-600">
                {formatDuration(pauseDuration)}
              </span>
            </div>
          )}
        </div>

        {anomalyCount > 0 && (
          <div className="mt-1 text-xs text-orange-600">
            异常次数: {anomalyCount}
          </div>
        )}
      </div>

      {/* 暂停恢复按钮 */}
      {isPaused && (
        <button
          onClick={resumeSession}
          className="rounded-lg bg-[#c41e3a] px-5 py-2.5 text-sm font-medium text-white shadow-lg hover:bg-[#a01830] transition-colors"
        >
          继续学习
        </button>
      )}
    </div>
  );
}
