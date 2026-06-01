import { useState, useCallback, useRef, useEffect } from 'react';
import {
  GuardState,
  CheckTaskPayload,
  StageResultReport,
  PresenceGuardConfig,
} from './guardTypes';
import { presenceApi } from './presenceApi';
import { useCameraStream } from './useCameraStream';
import { useFaceDetector } from './useFaceDetector';
import { usePresenceHeartbeat } from './usePresenceHeartbeat';
import { initFaceDetector } from './services/faceDetectorMain';

const L1_SAMPLE_FRAMES = 3;
const L1_SAMPLE_INTERVAL_MS = 500;
const FACE_AREA_RATIO_MIN = 0.05;
const FACE_AREA_RATIO_MAX = 0.70;
const STATIC_MOVE_RATIO_THRESHOLD = 0.02;

export function useStudyGuard() {
  const [guardState, setGuardState] = useState<GuardState>('IDLE');
  const [effectiveDuration, setEffectiveDuration] = useState(0);
  const [pauseDuration, setPauseDuration] = useState(0);
  const [lastCheckResult, setLastCheckResult] = useState<'passed' | 'failed' | null>(null);
  const [anomalyCount, setAnomalyCount] = useState(0);

  const sessionIdRef = useRef<string | null>(null);
  const courseIdRef = useRef<string | null>(null);
  const guardConfigRef = useRef<PresenceGuardConfig | null>(null);
  const localTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const currentTaskRef = useRef<CheckTaskPayload | null>(null);
  const processingCheckRef = useRef(false);

  const { permission, startStream, stopStream } = useCameraStream();
  const { isReady: detectorReady, videoRef, detect } = useFaceDetector();
  const { startHeartbeat, stopHeartbeat } = usePresenceHeartbeat();

  // 本地有效时长计时器
  const startLocalTimer = useCallback(() => {
    if (localTimerRef.current) clearInterval(localTimerRef.current);
    localTimerRef.current = setInterval(() => {
      if (!document.hidden && guardState === 'GUARD_ACTIVE') {
        setEffectiveDuration((prev) => prev + 1);
      }
    }, 1000);
  }, [guardState]);

  const stopLocalTimer = useCallback(() => {
    if (localTimerRef.current) {
      clearInterval(localTimerRef.current);
      localTimerRef.current = null;
    }
  }, []);

  // 启动会话（L0 检查流程）
  const startSession = useCallback(async (sessionId: string, courseId: string) => {
    setGuardState('L0_CHECKING');
    sessionIdRef.current = sessionId;
    courseIdRef.current = courseId;

    try {
      // 1. 获取课程配置
      const configRes = await presenceApi.getGuardConfig(courseId);
      guardConfigRef.current = configRes.config;

      if (!configRes.enabled) {
        setGuardState('NOT_APPLICABLE');
        return;
      }

      // 2. 浏览器支持检查
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setGuardState('NOT_APPLICABLE');
        return;
      }

      // 3. 安全上下文检查
      const isSecure = window.isSecureContext;
      if (!isSecure) {
        setGuardState('NOT_APPLICABLE');
        return;
      }

      // 4. 摄像头授权检查
      const stream = await startStream();
      if (!stream) {
        setGuardState('NOT_APPLICABLE');
        return;
      }

      // 5. 同意状态检查
      const consentRes = await presenceApi.getConsentStatus(courseId);
      if (!consentRes.hasConsented) {
        // 这里会由 CameraPermissionModal 处理同意流程
        // 为简化，直接假设用户已同意（实际应在 UI 层处理）
        // 如果未同意，进入 NOT_APPLICABLE
        setGuardState('NOT_APPLICABLE');
        stopStream();
        return;
      }

      // 6. 预初始化人脸检测器
      try {
        await initFaceDetector();
      } catch (err) {
        console.warn('[useStudyGuard] Face detector init failed, continuing without detection:', err);
      }

      // 7. 激活在席检测
      await presenceApi.activate(sessionId);

      // 8. 启动心跳
      startHeartbeat(sessionId, (resp) => {
        setEffectiveDuration((prev) => Math.max(prev, resp.effectiveDuration));
        setPauseDuration(resp.pauseDuration);
        setAnomalyCount(0); // 服务端 anomalyCount 暂不同步
      });

      // 9. 启动本地计时
      startLocalTimer();

      setGuardState('GUARD_ACTIVE');
    } catch (err: any) {
      console.error('[useStudyGuard] startSession failed:', err);
      setGuardState('NOT_APPLICABLE');
      stopStream();
    }
  }, [startStream, stopStream, startHeartbeat, startLocalTimer]);

  // 结束会话
  const endSession = useCallback(async () => {
    const sessionId = sessionIdRef.current;
    if (sessionId) {
      try {
        await presenceApi.deactivate(sessionId);
      } catch (err) {
        console.error('[useStudyGuard] deactivate failed:', err);
      }
    }

    stopLocalTimer();
    stopHeartbeat();
    stopStream();
    sessionIdRef.current = null;
    courseIdRef.current = null;
    currentTaskRef.current = null;
    setGuardState('IDLE');
    setEffectiveDuration(0);
    setPauseDuration(0);
    setLastCheckResult(null);
    setAnomalyCount(0);
  }, [stopLocalTimer, stopHeartbeat, stopStream]);

  // 处理检测任务（L1）
  const handleCheckTask = useCallback(async (task: CheckTaskPayload) => {
    if (processingCheckRef.current) return;
    if (guardState !== 'GUARD_ACTIVE') return;

    processingCheckRef.current = true;
    currentTaskRef.current = task;
    setGuardState('L1_RUNNING');

    try {
      // 前置拦截：页面不可见时直接失败
      if (document.hidden) {
        await reportL1Result(task, 'failed', false, 0, 0, 0, 'page_hidden');
        return;
      }

      // 采样 3 帧
      const frames: Array<{ detected: boolean; confidence: number; faceAreaRatio: number; centerX: number; centerY: number }> = [];

      for (let i = 0; i < L1_SAMPLE_FRAMES; i++) {
        const result = detect();
        if (result.faceDetected && result.boundingBox) {
          frames.push({
            detected: true,
            confidence: result.confidence,
            faceAreaRatio: result.faceAreaRatio,
            centerX: result.boundingBox.x + result.boundingBox.width / 2,
            centerY: result.boundingBox.y + result.boundingBox.height / 2,
          });
        } else {
          frames.push({ detected: false, confidence: 0, faceAreaRatio: 0, centerX: 0, centerY: 0 });
        }
        if (i < L1_SAMPLE_FRAMES - 1) {
          await sleep(L1_SAMPLE_INTERVAL_MS);
        }
      }

      // 判定通过条件
      const passedFrames = frames.filter((f) =>
        f.detected &&
        f.confidence >= 0.6 &&
        f.faceAreaRatio >= FACE_AREA_RATIO_MIN &&
        f.faceAreaRatio <= FACE_AREA_RATIO_MAX
      );

      const validPassCount = passedFrames.length;
      const totalPassThreshold = 2; // 3帧中 >= 2帧通过

      let status: 'passed' | 'failed' = 'failed';
      let reasonCode = '';

      if (validPassCount >= totalPassThreshold) {
        // 帧间人脸变化检测（防止静态画面）
        const centers = passedFrames.map((f) => ({ x: f.centerX, y: f.centerY }));
        const videoWidth = videoRef.current?.videoWidth || 640;
        let maxMoveRatio = 0;
        for (let i = 1; i < centers.length; i++) {
          const dx = centers[i].x - centers[i - 1].x;
          const dy = centers[i].y - centers[i - 1].y;
          const move = Math.sqrt(dx * dx + dy * dy);
          const moveRatio = move / videoWidth;
          if (moveRatio > maxMoveRatio) maxMoveRatio = moveRatio;
        }

        if (maxMoveRatio < STATIC_MOVE_RATIO_THRESHOLD) {
          status = 'failed';
          reasonCode = 'static_frame';
        } else {
          status = 'passed';
          reasonCode = '';
        }
      } else {
        reasonCode = validPassCount === 0 ? 'no_face' : 'insufficient_frames';
      }

      const avgConfidence = passedFrames.length > 0
        ? passedFrames.reduce((sum, f) => sum + f.confidence, 0) / passedFrames.length
        : 0;

      await reportL1Result(
        task,
        status,
        validPassCount > 0,
        validPassCount > 0 ? 1 : 0,
        avgConfidence,
        validPassCount > 0 ? passedFrames[0].faceAreaRatio : 0,
        reasonCode
      );
    } catch (err: any) {
      console.error('[useStudyGuard] L1 check error:', err);
      // 检测异常时保守处理：直接失败
      try {
        await reportL1Result(task, 'failed', false, 0, 0, 0, 'detection_error');
      } catch (reportErr) {
        console.error('[useStudyGuard] Failed to report L1 error:', reportErr);
      }
    } finally {
      processingCheckRef.current = false;
      currentTaskRef.current = null;
    }
  }, [guardState, detect, videoRef]);

  // 上报 L1 结果
  async function reportL1Result(
    task: CheckTaskPayload,
    status: 'passed' | 'failed',
    faceDetected: boolean,
    faceCount: number,
    confidence: number,
    faceAreaRatio: number,
    reasonCode: string
  ) {
    const sessionId = sessionIdRef.current;
    if (!sessionId) return;

    const report: StageResultReport = {
      sessionId,
      checkId: task.checkId,
      stage: 'L1_LOCAL_PASSIVE',
      status,
      faceDetected,
      faceCount,
      confidence,
      faceAreaRatio,
      validFrames: status === 'passed' ? 3 : 0,
      totalFrames: 3,
      serverNonce: task.serverNonce,
      clientResultId: crypto.randomUUID(),
      detectorVersion: 'mediapipe-face-detector@0.10.18',
      capturedAtClient: Date.now(),
      browser: navigator.userAgent,
    };

    if (reasonCode) {
      (report as any).reasonCode = reasonCode;
    }

    try {
      const decision = await presenceApi.reportCheckResult(report);

      if (decision.decision === 'continue') {
        setGuardState('GUARD_ACTIVE');
        setLastCheckResult('passed');
      } else if (decision.decision === 'pause') {
        setGuardState('GUARD_PAUSED');
        setLastCheckResult('failed');
        setAnomalyCount((prev) => prev + 1);
        setPauseDuration((prev) => prev + 1);
        // 暂停时本地计时也暂停
      }
    } catch (err) {
      console.error('[useStudyGuard] reportCheckResult failed:', err);
      // 上报失败时不改变状态，等待下一次检测
      setGuardState('GUARD_ACTIVE');
    }
  }

  // 恢复学习
  const resumeSession = useCallback(async () => {
    const sessionId = sessionIdRef.current;
    if (!sessionId) return;

    try {
      await presenceApi.resume(sessionId);
      setGuardState('GUARD_ACTIVE');
      startLocalTimer();
    } catch (err: any) {
      console.error('[useStudyGuard] resumeSession failed:', err);
    }
  }, [startLocalTimer]);

  // 页面可见性监听
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.hidden && guardState === 'GUARD_ACTIVE') {
        // 页面隐藏时暂停本地计时
        // 实际暂停由服务端心跳超时或调度器处理
      } else if (!document.hidden && guardState === 'GUARD_ACTIVE') {
        // 页面显示时恢复
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [guardState]);

  // 清理
  useEffect(() => {
    return () => {
      stopLocalTimer();
      stopHeartbeat();
      stopStream();
    };
  }, [stopLocalTimer, stopHeartbeat, stopStream]);

  return {
    guardState,
    effectiveDuration,
    pauseDuration,
    lastCheckResult,
    anomalyCount,
    detectorReady,
    videoRef,
    permission,
    startSession,
    endSession,
    handleCheckTask,
    resumeSession,
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
