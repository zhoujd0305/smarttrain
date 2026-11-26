import React, { useState, useRef } from 'react';
import { courseApi } from '../../services/apiService';

interface AIGenerateThumbnailModalProps {
  isOpen: boolean;
  onClose: () => void;
  onThumbnailGenerated: (imageUrl: string) => void;
}

const AIGenerateThumbnailModal: React.FC<AIGenerateThumbnailModalProps> = ({
  isOpen,
  onClose,
  onThumbnailGenerated
}) => {
  const [prompt, setPrompt] = useState('');
  const [negativePrompt, setNegativePrompt] = useState('低分辨率，低画质，肢体畸形，手指畸形，画面过饱和，蜡像感，人脸无细节，过度光滑，画面具有AI感。构图混乱。文字模糊，扭曲。');
  const [generatedImageUrl, setGeneratedImageUrl] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // 预设提示词模板
  const promptTemplates = [
    {
      title: '商务培训',
      prompt: '现代商务培训场景，专业的会议室环境，讲师在白板前讲解，学员们认真听讲，明亮的自然光线，蓝色和白色为主的色调，简洁现代的设计风格，高清画质'
    },
    {
      title: '技术培训',
      prompt: '技术培训课程场景，现代化的计算机实验室，多个显示器显示代码，专业讲师指导学生，科技感十足的环境，蓝色和紫色的灯光效果，未来感设计'
    },
    {
      title: '安全培训',
      prompt: '企业安全培训场景，工厂或仓库环境，工人佩戴安全帽和防护服，安全标识清晰可见，黄色和橙色为主的安全色调，专业严肃的氛围'
    },
    {
      title: '销售培训',
      prompt: '销售技巧培训场景，现代化的培训室，讲师使用图表和数据展示，学员们积极互动，红色和金色为主的激励色调，充满活力的氛围'
    },
    {
      title: '领导力培训',
      prompt: '领导力培训课程，高管会议室场景，圆桌讨论形式，成熟的商务人士交流，深色木质装饰，金色和深蓝色的高端色调，庄重专业的氛围'
    }
  ];

  const handleGenerate = async () => {
    if (!prompt.trim()) {
      setError('请输入提示词');
      return;
    }

    setIsGenerating(true);
    setError(null);
    setSuccessMessage(null);
    setGeneratedImageUrl(null);

    try {
      const response = await courseApi.generateCourseThumbnail(prompt, negativePrompt);

      // request() 已把 { success, data } 解包，兼容两种结构
      const imageUrl = response?.imageUrl || response?.data?.imageUrl;
      if (imageUrl) {
        setGeneratedImageUrl(imageUrl);
        setSuccessMessage('封面图生成成功！');
      } else {
        setError('生成失败，请稍后重试');
      }
    } catch (err) {
      console.error('Failed to generate thumbnail:', err);
      setError(`生成失败：${err instanceof Error ? err.message : '请稍后重试'}`);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSave = async () => {
    if (!generatedImageUrl) return;

    setIsSaving(true);
    setError(null);

    try {
      const response = await courseApi.saveGeneratedThumbnail(generatedImageUrl);

      // request() 已把 { success, data } 解包，兼容两种结构
      const imageUrl = response?.imageUrl || response?.data?.imageUrl;
      if (imageUrl) {
        onThumbnailGenerated(imageUrl);
        setSuccessMessage('封面图保存成功！');
        // 延迟关闭模态框
        setTimeout(() => {
          handleClose();
        }, 1500);
      } else {
        setError('保存失败，请稍后重试');
      }
    } catch (err) {
      console.error('Failed to save thumbnail:', err);
      setError(`保存失败：${err instanceof Error ? err.message : '请稍后重试'}`);
    } finally {
      setIsSaving(false);
    }
  };

  const handleUseDirectly = () => {
    if (generatedImageUrl) {
      onThumbnailGenerated(generatedImageUrl);
      handleClose();
    }
  };

  const handleClose = () => {
    setPrompt('');
    setGeneratedImageUrl(null);
    setError(null);
    setSuccessMessage(null);
    onClose();
  };

  const applyTemplate = (templatePrompt: string) => {
    setPrompt(templatePrompt);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-gradient-to-br from-purple-500 to-blue-500 rounded-xl flex items-center justify-center">
              <i className="fas fa-magic text-white text-lg"></i>
            </div>
            <div>
              <h2 className="text-xl font-bold text-gray-800">AI生成封面图</h2>
              <p className="text-sm text-gray-500">使用阿里云Qwen-Image-Max模型生成课程封面</p>
            </div>
          </div>
          <button
            onClick={handleClose}
            className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-gray-100 transition-colors"
          >
            <i className="fas fa-times text-gray-500"></i>
          </button>
        </div>

        <div className="p-6">
          {/* 提示词模板 */}
          <div className="mb-6">
            <label className="block text-sm font-semibold text-gray-700 mb-3">
              <i className="fas fa-lightbulb text-yellow-500 mr-2"></i>
              快速选择模板
            </label>
            <div className="flex flex-wrap gap-2">
              {promptTemplates.map((template, index) => (
                <button
                  key={index}
                  onClick={() => applyTemplate(template.prompt)}
                  className="px-4 py-2 bg-gray-100 hover:bg-purple-100 text-gray-700 hover:text-purple-700 rounded-lg text-sm transition-colors border border-gray-200 hover:border-purple-300"
                >
                  {template.title}
                </button>
              ))}
            </div>
          </div>

          {/* 提示词输入 */}
          <div className="mb-4">
            <label className="block text-sm font-semibold text-gray-700 mb-2">
              <i className="fas fa-pen text-blue-500 mr-2"></i>
              提示词 <span className="text-red-500">*</span>
            </label>
            <textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="描述您想要的封面图内容，例如：现代商务培训场景，专业的会议室环境，讲师在白板前讲解..."
              className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-purple-500 focus:border-transparent resize-none"
              rows={4}
              maxLength={800}
            />
            <div className="text-right text-xs text-gray-400 mt-1">
              {prompt.length}/800
            </div>
          </div>

          {/* 反向提示词输入 */}
          <div className="mb-6">
            <label className="block text-sm font-semibold text-gray-700 mb-2">
              <i className="fas fa-ban text-red-500 mr-2"></i>
              反向提示词（可选）
            </label>
            <textarea
              value={negativePrompt}
              onChange={(e) => setNegativePrompt(e.target.value)}
              placeholder="描述您不希望在图像中出现的内容..."
              className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-purple-500 focus:border-transparent resize-none"
              rows={2}
              maxLength={500}
            />
            <div className="text-right text-xs text-gray-400 mt-1">
              {negativePrompt.length}/500
            </div>
          </div>

          {/* 生成按钮 */}
          <div className="flex gap-3 mb-6">
            <button
              onClick={handleGenerate}
              disabled={isGenerating || !prompt.trim()}
              className="flex-1 py-3 px-6 bg-gradient-to-r from-purple-600 to-blue-600 text-white rounded-xl font-semibold hover:from-purple-700 hover:to-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2"
            >
              {isGenerating ? (
                <>
                  <i className="fas fa-spinner fa-spin"></i>
                  生成中...
                </>
              ) : (
                <>
                  <i className="fas fa-wand-magic-sparkles"></i>
                  生成封面图
                </>
              )}
            </button>
            {generatedImageUrl && (
              <button
                onClick={handleGenerate}
                disabled={isGenerating}
                className="px-6 py-3 border-2 border-purple-500 text-purple-600 rounded-xl font-semibold hover:bg-purple-50 disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center gap-2"
              >
                <i className="fas fa-rotate-right"></i>
                重新生成
              </button>
            )}
          </div>

          {/* 错误提示 */}
          {error && (
            <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-xl flex items-center gap-3">
              <i className="fas fa-exclamation-circle text-red-500"></i>
              <span className="text-red-700">{error}</span>
            </div>
          )}

          {/* 成功提示 */}
          {successMessage && (
            <div className="mb-4 p-4 bg-green-50 border border-green-200 rounded-xl flex items-center gap-3">
              <i className="fas fa-check-circle text-green-500"></i>
              <span className="text-green-700">{successMessage}</span>
            </div>
          )}

          {/* 生成的图片预览 */}
          {generatedImageUrl && (
            <div className="border-t border-gray-200 pt-6">
              <h3 className="text-lg font-semibold text-gray-800 mb-4">
                <i className="fas fa-image text-purple-500 mr-2"></i>
                生成结果预览
              </h3>
              <div className="bg-gray-100 rounded-xl p-4 mb-4">
                <img
                  src={generatedImageUrl}
                  alt="AI生成的封面图"
                  className="w-full max-h-96 object-contain rounded-lg shadow-md"
                  onError={(e) => {
                    const target = e.target as HTMLImageElement;
                    target.src = '/default-course.png';
                  }}
                />
              </div>
              <div className="flex gap-3">
                <button
                  onClick={handleSave}
                  disabled={isSaving}
                  className="flex-1 py-3 px-6 bg-green-600 text-white rounded-xl font-semibold hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2"
                >
                  {isSaving ? (
                    <>
                      <i className="fas fa-spinner fa-spin"></i>
                      保存中...
                    </>
                  ) : (
                    <>
                      <i className="fas fa-check"></i>
                      保存到课程封面
                    </>
                  )}
                </button>
                <button
                  onClick={handleUseDirectly}
                  className="px-6 py-3 border-2 border-gray-300 text-gray-700 rounded-xl font-semibold hover:bg-gray-50 transition-all flex items-center gap-2"
                >
                  <i className="fas fa-link"></i>
                  直接使用
                </button>
              </div>
              <p className="text-xs text-gray-500 mt-3 text-center">
                <i className="fas fa-info-circle mr-1"></i>
                提示："保存到课程封面"会将图片下载到服务器并生成缩略图；"直接使用"会直接使用阿里云返回的图片链接（24小时有效）
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default AIGenerateThumbnailModal;
