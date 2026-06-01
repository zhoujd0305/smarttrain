import React from 'react';
import { CameraPermissionState } from './guardTypes';

interface CameraPermissionModalProps {
  permission: CameraPermissionState;
  onAgree: () => void;
  onDecline: () => void;
}

export function CameraPermissionModal({ permission, onAgree, onDecline }: CameraPermissionModalProps) {
  if (permission.state === 'granted') return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div className="w-full max-w-md rounded-lg bg-white p-6 shadow-xl">
        <h2 className="mb-4 text-lg font-bold text-gray-900">学习在席检测说明</h2>

        <div className="mb-4 space-y-2 text-sm text-gray-700">
          <p>1. 为了保证您的学习效果，本课程启用了在席检测功能。</p>
          <p>2. 系统将通过摄像头随机检测您是否在学习页面。</p>
          <p>3. 检测到不在席时，学习计时将自动暂停。</p>
          <p className="font-medium text-red-600">
            4. 我们不做身份识别、不存人脸模板、不输出个人信息；仅在异常时上传一张低分辨率截图供复核。
          </p>
        </div>

        {permission.state === 'denied' && (
          <div className="mb-4 rounded bg-yellow-50 p-3 text-sm text-yellow-800">
            摄像头权限已被拒绝。您可以在浏览器设置中重新授权，或选择"拒绝（不计时）"进入不计时模式。
          </div>
        )}

        {permission.state === 'unavailable' && (
          <div className="mb-4 rounded bg-gray-50 p-3 text-sm text-gray-600">
            未检测到摄像头设备，将进入不计时模式。
          </div>
        )}

        <div className="flex justify-end gap-3">
          <button
            onClick={onDecline}
            className="rounded px-4 py-2 text-sm text-gray-600 hover:bg-gray-100"
          >
            拒绝（不计时）
          </button>
          <button
            onClick={onAgree}
            className="rounded bg-[#c41e3a] px-4 py-2 text-sm text-white hover:bg-[#a01830]"
          >
            同意并继续
          </button>
        </div>
      </div>
    </div>
  );
}
