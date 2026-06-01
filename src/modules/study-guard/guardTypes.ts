export type GuardState =
  | 'IDLE'
  | 'L0_CHECKING'
  | 'GUARD_ACTIVE'
  | 'L1_RUNNING'
  | 'GUARD_PAUSED'
  | 'NOT_APPLICABLE';

export type CameraPermissionState = {
  state: 'prompt' | 'granted' | 'denied' | 'unavailable';
  stream: MediaStream | null;
  error: string | null;
};

export interface FaceDetectionResult {
  faceDetected: boolean;
  faceCount: number;
  confidence: number;
  faceAreaRatio: number;
  boundingBox?: { x: number; y: number; width: number; height: number };
}

export interface CheckTaskPayload {
  checkId: string;
  sessionId: string;
  stage: 'L1' | 'L2' | 'L3';
  serverNonce: string;
  deadlineAt: number;
}

export interface StageResultReport {
  sessionId: string;
  checkId: string;
  stage: 'L1_LOCAL_PASSIVE' | 'L2_ACTIVE_LOCAL';
  status: 'passed' | 'failed';
  faceDetected: boolean;
  faceCount: number;
  confidence: number;
  faceAreaRatio: number;
  validFrames: number;
  totalFrames: number;
  serverNonce: string;
  clientResultId: string;
  detectorVersion: string;
  capturedAtClient: number;
  browser?: string;
}

export interface CheckDecision {
  decision: 'continue' | 'pause' | 'retry';
  nextCheckAt?: number;
  serverTime: number;
}

export interface PresenceGuardConfig {
  enabled: boolean;
  l1?: {
    checkMinIntervalSec: number;
    checkMaxIntervalSec: number;
    sampleFrames: number;
    passThreshold: number;
  };
  l2?: {
    enabled: boolean;
    timeoutSec: number;
    minValidFrames: number;
  };
  l3?: {
    enabled: boolean;
    model: string;
  };
}

export interface LearningReport {
  courseId: string;
  userId: string;
  totalDuration: number;
  effectiveDuration: number;
  pauseDuration: number;
  checkCount: number;
  passCount: number;
  failCount: number;
  anomalyCount: number;
  riskLevel: 'low' | 'medium' | 'high';
  sessions: Array<{
    sessionId: string;
    startedAt: string;
    endedAt: string | null;
    duration: number;
    effectiveDuration: number;
    pauseDuration: number;
    anomalyCount: number;
    guardStatus: string;
  }>;
}

export interface HeartbeatResponse {
  sessionId: string;
  guardStatus: string;
  effectiveDuration: number;
  pauseDuration: number;
  serverTime: number;
}
