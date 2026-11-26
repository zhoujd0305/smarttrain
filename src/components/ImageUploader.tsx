import React, { useState, useRef, useCallback } from 'react';
import imageCompression from 'browser-image-compression';
import ReactCrop, { makeAspectCrop, Crop, centerCrop, PixelCrop, convertToPixelCrop } from 'react-image-crop';
import 'react-image-crop/dist/ReactCrop.css';

interface ImageUploaderProps {
  onImageSelect: (file: File, previewUrl: string) => void;
  onImageCrop?: (croppedFile: File) => void;
  maxWidth?: number;
  maxHeight?: number;
  maxSizeMB?: number;
  aspectRatio?: number;
  className?: string;
}

const ImageUploader: React.FC<ImageUploaderProps> = ({
  onImageSelect,
  onImageCrop,
  maxWidth = 1200,
  maxHeight = 1200,
  maxSizeMB = 2,
  aspectRatio,
  className = ''
}) => {
  const [crop, setCrop] = useState<Crop>();
  const [completedCrop, setCompletedCrop] = useState<PixelCrop>();
  const [imageSrc, setImageSrc] = useState<string>('');
  const [isCompressing, setIsCompressing] = useState(false);
  const [compressionProgress, setCompressionProgress] = useState(0);
  const [showCropper, setShowCropper] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // 验证文件类型
  const validateFile = (file: File): boolean => {
    const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp'];
    if (!allowedTypes.includes(file.type)) {
      alert('只支持 JPG、PNG、GIF、WEBP 格式的图片');
      return false;
    }
    if (file.size > 10 * 1024 * 1024) {
      alert('图片大小不能超过 10MB');
      return false;
    }
    return true;
  };

  // 图片压缩
  const compressImage = async (file: File): Promise<File> => {
    // 已经在目标大小以内就不压缩，避免无谓等待（也绕开部分浏览器
    // 中 browser-image-compression 长时间不返回的问题）
    if (file.size <= maxSizeMB * 1024 * 1024) {
      return file;
    }

    setIsCompressing(true);
    setCompressionProgress(0);

    const options = {
      maxWidthOrHeight: Math.max(maxWidth, maxHeight),
      maxSizeMB: maxSizeMB,
      // 不用 Web Worker：部分浏览器/内嵌环境中 Worker 会一直挂起，
      // 表现就是一直停在“图片压缩中”
      useWebWorker: false,
      fileType: 'image/jpeg',
      initialQuality: 0.85,
      onProgress: (progress: number) => {
        setCompressionProgress(Math.round(progress * 100));
      }
    };

    try {
      const compressedFile = await Promise.race([
        imageCompression(file, options),
        new Promise<File>((_, reject) =>
          setTimeout(() => reject(new Error('图片压缩超时')), 20000)
        )
      ]);
      return compressedFile;
    } catch (error) {
      // 压缩失败或超时都回退为原图，后端 sharp 仍会做尺寸/质量处理
      console.warn('图片压缩失败或超时，改为直接使用原图:', error);
      return file;
    } finally {
      setIsCompressing(false);
    }
  };

  // 处理文件选择
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!validateFile(file)) {
      e.target.value = '';
      return;
    }

    // 压缩图片
    const compressedFile = await compressImage(file);

    // 读取图片预览
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      setImageSrc(result);
      
      // 始终显示裁剪弹窗，允许用户自由裁剪
      setShowCropper(true);
    };
    reader.readAsDataURL(compressedFile);
  };

  // 图片加载完成，初始化裁剪区域
  const onImageLoad = useCallback((e: React.SyntheticEvent<HTMLImageElement>) => {
    const { width, height } = e.currentTarget;
    
    // 初始化裁剪区域为图片的90%，不限制比例
    const crop = centerCrop(
      makeAspectCrop(
        { unit: '%', width: 90, height: 90 },
        width / height,
        width,
        height
      ),
      width,
      height
    );
    setCrop(crop);
  }, []);

  // 获取裁剪后的图片
  const getCroppedImg = useCallback(async (pixelCrop: PixelCrop): Promise<File | null> => {
    if (!imgRef.current || !pixelCrop || !pixelCrop.width || !pixelCrop.height) return null;

    const image = imgRef.current;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const scaleX = image.naturalWidth / image.width;
    const scaleY = image.naturalHeight / image.height;

    canvas.width = pixelCrop.width;
    canvas.height = pixelCrop.height;

    ctx.drawImage(
      image,
      pixelCrop.x * scaleX,
      pixelCrop.y * scaleY,
      pixelCrop.width * scaleX,
      pixelCrop.height * scaleY,
      0,
      0,
      pixelCrop.width,
      pixelCrop.height
    );

    return new Promise((resolve) => {
      canvas.toBlob((blob) => {
        if (!blob) {
          resolve(null);
          return;
        }
        const croppedFile = new File([blob], 'cropped-image.jpg', { type: 'image/jpeg' });
        resolve(croppedFile);
      }, 'image/jpeg', 0.9);
    });
  }, []);

  // 确认裁剪
  const handleCropConfirm = async () => {
    // onComplete 只在用户拖动/缩放后触发。如果用户直接点“确认裁剪”，
    // completedCrop 还是 undefined，需要把初始的百分比裁剪框转换为像素框。
    const image = imgRef.current;
    let pixelCrop = completedCrop;
    if (!pixelCrop && image && crop) {
      pixelCrop = convertToPixelCrop(crop, image.width, image.height);
    }

    if (!pixelCrop || !pixelCrop.width || !pixelCrop.height) {
      alert('请先选择裁剪区域');
      return;
    }

    const croppedFile = await getCroppedImg(pixelCrop);
    if (croppedFile) {
      const reader = new FileReader();
      reader.onload = () => {
        const result = reader.result as string;
        onImageSelect(croppedFile, result);
        if (onImageCrop) {
          onImageCrop(croppedFile);
        }
        setShowCropper(false);
        setImageSrc('');
      };
      reader.readAsDataURL(croppedFile);
    }
  };

  // 取消裁剪
  const handleCropCancel = () => {
    setShowCropper(false);
    setImageSrc('');
    setCrop(undefined);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  return (
    <div className={`relative ${className}`}>
      {/* 上传区域 */}
      {!showCropper && (
        <div className="border-2 border-dashed border-gray-300 rounded-lg p-6 hover:border-primary/50 transition-all">
          <div className="text-center">
            <div className="w-12 h-12 bg-blue-50 rounded-full flex items-center justify-center mx-auto mb-3">
              <i className="fas fa-cloud-upload-alt text-xl text-primary"></i>
            </div>
            <h5 className="text-sm font-medium text-gray-700 mb-1">点击或拖拽文件到此处上传</h5>
            <p className="text-xs text-gray-500 mb-3">
              支持 JPG、PNG、GIF、WEBP 格式，最大 10MB
              <br />
              建议尺寸: {maxWidth}x{maxHeight} 像素
            </p>
            <label className="inline-flex items-center justify-center px-4 py-2 bg-primary text-white rounded-md text-sm font-medium cursor-pointer hover:bg-blue-600 transition-colors">
              <i className="fas fa-file-image mr-2"></i>
              选择图片
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleFileChange}
              />
            </label>
          </div>

          {/* 压缩进度条 */}
          {isCompressing && (
            <div className="mt-4">
              <div className="flex justify-between text-sm text-gray-600 mb-1">
                <span>图片压缩中...</span>
                <span>{compressionProgress}%</span>
              </div>
              <div className="w-full bg-gray-200 rounded-full h-2">
                <div
                  className="bg-gradient-to-r from-blue-500 to-purple-500 h-2 rounded-full transition-all duration-300"
                  style={{ width: `${compressionProgress}%` }}
                ></div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 裁剪弹窗 */}
      {showCropper && imageSrc && (
        <div className="fixed inset-0 bg-black bg-opacity-75 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-2xl w-full max-h-[90vh] overflow-auto">
            <div className="p-6">
              <h3 className="text-lg font-semibold text-gray-800 mb-4">裁剪图片</h3>
              <p className="text-sm text-gray-500 mb-4">拖动边框自由调整裁剪区域</p>
              
              <div className="flex justify-center mb-4">
                <ReactCrop
                  crop={crop}
                  onChange={(c) => setCrop(c)}
                  onComplete={(c) => setCompletedCrop(c)}
                  className="max-w-full"
                >
                  <img
                    ref={imgRef}
                    src={imageSrc}
                    alt="Crop preview"
                    onLoad={onImageLoad}
                    className="max-w-full max-h-[400px] object-contain"
                  />
                </ReactCrop>
              </div>

              <div className="flex justify-end gap-3">
                <button
                  onClick={handleCropCancel}
                  className="px-4 py-2 bg-gray-100 text-gray-700 rounded-md hover:bg-gray-200 transition-colors"
                >
                  取消
                </button>
                <button
                  onClick={handleCropConfirm}
                  className="px-4 py-2 bg-primary text-white rounded-md hover:bg-blue-600 transition-colors"
                >
                  确认裁剪
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ImageUploader;
