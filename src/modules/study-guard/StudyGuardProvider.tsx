import React, { createContext, useContext, useEffect, useRef, useCallback } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useStudyGuard } from './useStudyGuard';
import { CheckTaskPayload } from './guardTypes';

interface StudyGuardContextValue {
  guardState: ReturnType<typeof useStudyGuard>['guardState'];
  effectiveDuration: number;
  pauseDuration: number;
  lastCheckResult: 'passed' | 'failed' | null;
  anomalyCount: number;
  detectorReady: boolean;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  startSession: (sessionId: string, courseId: string) => Promise<void>;
  endSession: () => Promise<void>;
  resumeSession: () => Promise<void>;
}

const StudyGuardContext = createContext<StudyGuardContextValue | null>(null);

export function useStudyGuardContext() {
  const ctx = useContext(StudyGuardContext);
  if (!ctx) {
    throw new Error('useStudyGuardContext must be used within StudyGuardProvider');
  }
  return ctx;
}

export function StudyGuardProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const studyGuard = useStudyGuard();
  const socketRef = useRef<any>(null);

  const handleCheckTask = useCallback(
    (task: CheckTaskPayload) => {
      studyGuard.handleCheckTask(task);
    },
    [studyGuard]
  );

  useEffect(() => {
    if (!user?.id) return;

    // 动态导入 socket.io-client
    let socket: any;
    const initSocket = async () => {
      const { io } = await import('socket.io-client');
      socket = io(window.location.origin, {
        transports: ['websocket', 'polling'],
      });
      socketRef.current = socket;

      socket.on('connect', () => {
        console.log('[StudyGuard] Socket connected');
        socket.emit('joinUserRoom', user.id);
      });

      socket.on('presence:checkTask', (task: CheckTaskPayload) => {
        console.log('[StudyGuard] Received check task:', task.checkId);
        handleCheckTask(task);
      });

      socket.on('presence:l3Result', (result: any) => {
        console.log('[StudyGuard] L3 result:', result);
      });

      socket.on('disconnect', () => {
        console.log('[StudyGuard] Socket disconnected');
      });
    };

    initSocket();

    return () => {
      if (socket) {
        socket.disconnect();
      }
    };
  }, [user?.id, handleCheckTask]);

  const value: StudyGuardContextValue = {
    guardState: studyGuard.guardState,
    effectiveDuration: studyGuard.effectiveDuration,
    pauseDuration: studyGuard.pauseDuration,
    lastCheckResult: studyGuard.lastCheckResult,
    anomalyCount: studyGuard.anomalyCount,
    detectorReady: studyGuard.detectorReady,
    videoRef: studyGuard.videoRef,
    startSession: studyGuard.startSession,
    endSession: studyGuard.endSession,
    resumeSession: studyGuard.resumeSession,
  };

  return (
    <StudyGuardContext.Provider value={value}>
      {children}
      {/* 隐藏的 video 元素，用于人脸检测取帧 */}
      <video
        ref={studyGuard.videoRef}
        autoPlay
        playsInline
        muted
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          width: 1,
          height: 1,
          opacity: 0,
          pointerEvents: 'none',
          zIndex: -1,
        }}
      />
    </StudyGuardContext.Provider>
  );
}
