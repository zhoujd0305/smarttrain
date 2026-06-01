import React, { useState, useEffect, useRef } from 'react';

interface PresenceCheckOverlayProps {
  isOpen: boolean;
  onComplete: (success: boolean) => void;
  onCancel: () => void;
}

export function PresenceCheckOverlay({ isOpen, onComplete, onCancel }: PresenceCheckOverlayProps) {
  const [countdown, setCountdown] = useState(10);
  const [status, setStatus] = useState<'counting' | 'passed' | 'failed'>('counting');
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    setCountdown(10);
    setStatus('counting');

    timerRef.current = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          if (timerRef.current) clearInterval(timerRef.current);
          setStatus('failed');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70">
      <div className="w-full max-w-sm rounded-lg bg-white p-6 shadow-xl text-center">
        <h3 className="mb-2 text-lg font-bold text-gray-900">在席检测</h3>

        {status === 'counting' && (
          <>
            <p className="mb-4 text-sm text-gray-600">
              请保持面部在摄像头范围内
            </p>
            <div className="mb-4 flex items-center justify-center">
              <div className="relative h-24 w-24">
                <svg className="h-full w-full -rotate-90" viewBox="0 0 36 36">
                  <path
                    className="text-gray-200"
                    d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="3"
                  />
                  <path
                    className="text-[#c41e3a]"
                    d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="3"
                    strokeDasharray={`${(countdown / 10) * 100}, 100`}
                  />
                </svg>
                <span className="absolute inset-0 flex items-center justify-center text-2xl font-bold text-gray-900">
                  {countdown}
                </span>
              </div>
            </div>
          </>
        )}

        {status === 'failed' && (
          <>
            <p className="mb-4 text-sm text-red-600">检测未通过</p>
            <div className="flex justify-center gap-3">
              <button
                onClick={() => onComplete(false)}
                className="rounded bg-gray-100 px-4 py-2 text-sm text-gray-700 hover:bg-gray-200"
              >
                确认
              </button>
              <button
                onClick={() => {
                  setCountdown(10);
                  setStatus('counting');
                }}
                className="rounded bg-[#c41e3a] px-4 py-2 text-sm text-white hover:bg-[#a01830]"
              >
                重试
              </button>
            </div>
          </>
        )}

        {status === 'counting' && (
          <button
            onClick={onCancel}
            className="mt-2 text-xs text-gray-400 hover:text-gray-600"
          >
            取消检测
          </button>
        )}
      </div>
    </div>
  );
}
