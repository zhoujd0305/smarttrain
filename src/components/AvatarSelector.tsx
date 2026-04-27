import React, { useState } from 'react';
import { userApi } from '../../services/apiService';

interface PresetAvatar {
  id: string;
  name: string;
  url: string;
  category: string;
}

interface AvatarSelectorProps {
  currentAvatar?: string;
  userName?: string;
  onAvatarChange: (avatarUrl: string) => void;
  onResetAvatar?: () => Promise<void>;
}

// 内置头像库 - 使用可爱的卡通、表情和自然元素风格
const BUILTIN_AVATARS: PresetAvatar[] = [
  // 黄色皮肤卡通人物 - 使用 adventurer 风格
  { id: '1', name: '黄皮肤女孩1', url: 'https://api.dicebear.com/7.x/adventurer/svg?seed=Yumi&skinColor=f8d9ce&backgroundColor=ffd5dc', category: '卡通人物' },
  { id: '2', name: '黄皮肤男孩1', url: 'https://api.dicebear.com/7.x/adventurer/svg?seed=Kenji&skinColor=f8d9ce&backgroundColor=b6e3f4', category: '卡通人物' },
  { id: '3', name: '黄皮肤女孩2', url: 'https://api.dicebear.com/7.x/adventurer/svg?seed=Mei&skinColor=f8d9ce&backgroundColor=c0aede', category: '卡通人物' },
  { id: '4', name: '黄皮肤男孩2', url: 'https://api.dicebear.com/7.x/adventurer/svg?seed=Hiro&skinColor=f8d9ce&backgroundColor=ffdfbf', category: '卡通人物' },
  { id: '5', name: '黄皮肤女孩3', url: 'https://api.dicebear.com/7.x/adventurer/svg?seed=Sakura&skinColor=f8d9ce&backgroundColor=d1d4f9', category: '卡通人物' },
  { id: '6', name: '黄皮肤男孩3', url: 'https://api.dicebear.com/7.x/adventurer/svg?seed=Ren&skinColor=f8d9ce&backgroundColor=98fb98', category: '卡通人物' },
  { id: '7', name: '黄皮肤女孩4', url: 'https://api.dicebear.com/7.x/adventurer/svg?seed=Aiko&skinColor=f8d9ce&backgroundColor=ffb7c5', category: '卡通人物' },
  { id: '8', name: '黄皮肤男孩4', url: 'https://api.dicebear.com/7.x/adventurer/svg?seed=Kaito&skinColor=f8d9ce&backgroundColor=87ceeb', category: '卡通人物' },
  { id: '9', name: '黄皮肤女孩5', url: 'https://api.dicebear.com/7.x/adventurer/svg?seed=Hana&skinColor=f8d9ce&backgroundColor=e6e6fa', category: '卡通人物' },
  { id: '10', name: '黄皮肤男孩5', url: 'https://api.dicebear.com/7.x/adventurer/svg?seed=Takeshi&skinColor=f8d9ce&backgroundColor=fffacd', category: '卡通人物' },
  { id: '11', name: '黄皮肤女孩6', url: 'https://api.dicebear.com/7.x/adventurer/svg?seed=Akira&skinColor=f8d9ce&backgroundColor=ffdab9', category: '卡通人物' },
  { id: '12', name: '黄皮肤男孩6', url: 'https://api.dicebear.com/7.x/adventurer/svg?seed=Ryota&skinColor=f8d9ce&backgroundColor=d1d4f9', category: '卡通人物' },
  { id: '12a', name: '黄皮肤帅气男孩1', url: 'https://api.dicebear.com/7.x/adventurer/svg?seed=Kazuki&skinColor=f8d9ce&backgroundColor=87ceeb', category: '卡通人物' },
  { id: '12b', name: '黄皮肤帅气男孩2', url: 'https://api.dicebear.com/7.x/adventurer/svg?seed=Haruto&skinColor=f8d9ce&backgroundColor=98fb98', category: '卡通人物' },
  { id: '12c', name: '黄皮肤帅气男孩3', url: 'https://api.dicebear.com/7.x/adventurer/svg?seed=Sota&skinColor=f8d9ce&backgroundColor=c0aede', category: '卡通人物' },
  { id: '12d', name: '黄皮肤帅气男孩4', url: 'https://api.dicebear.com/7.x/adventurer/svg?seed=Yuto&skinColor=f8d9ce&backgroundColor=ffb7c5', category: '卡通人物' },
  { id: '12e', name: '黄皮肤帅气男孩5', url: 'https://api.dicebear.com/7.x/adventurer/svg?seed=Daiki&skinColor=f8d9ce&backgroundColor=e6e6fa', category: '卡通人物' },

  // 白色皮肤卡通人物 - 使用 adventurer 风格
  { id: '13', name: '白皮肤女孩1', url: 'https://api.dicebear.com/7.x/adventurer/svg?seed=Luna&skinColor=ffdbac&backgroundColor=e6e6fa', category: '卡通人物' },
  { id: '14', name: '白皮肤男孩1', url: 'https://api.dicebear.com/7.x/adventurer/svg?seed=Felix&skinColor=ffdbac&backgroundColor=fffacd', category: '卡通人物' },
  { id: '15', name: '白皮肤女孩2', url: 'https://api.dicebear.com/7.x/adventurer/svg?seed=Momo&skinColor=ffdbac&backgroundColor=ffdab9', category: '卡通人物' },
  { id: '16', name: '白皮肤男孩2', url: 'https://api.dicebear.com/7.x/adventurer/svg?seed=Sunny&skinColor=ffdbac&backgroundColor=d1d4f9', category: '卡通人物' },
  { id: '17', name: '白皮肤女孩3', url: 'https://api.dicebear.com/7.x/adventurer/svg?seed=Emma&skinColor=ffdbac&backgroundColor=ffb7c5', category: '卡通人物' },
  { id: '18', name: '白皮肤男孩3', url: 'https://api.dicebear.com/7.x/adventurer/svg?seed=Leo&skinColor=ffdbac&backgroundColor=87ceeb', category: '卡通人物' },
  { id: '19', name: '白皮肤女孩4', url: 'https://api.dicebear.com/7.x/adventurer/svg?seed=Olivia&skinColor=ffdbac&backgroundColor=c0aede', category: '卡通人物' },
  { id: '20', name: '白皮肤男孩4', url: 'https://api.dicebear.com/7.x/adventurer/svg?seed=Max&skinColor=ffdbac&backgroundColor=98fb98', category: '卡通人物' },
  { id: '21', name: '白皮肤女孩5', url: 'https://api.dicebear.com/7.x/adventurer/svg?seed=Sophia&skinColor=ffdbac&backgroundColor=ffd5dc', category: '卡通人物' },
  { id: '22', name: '白皮肤男孩5', url: 'https://api.dicebear.com/7.x/adventurer/svg?seed=Lucas&skinColor=ffdbac&backgroundColor=b6e3f4', category: '卡通人物' },
  { id: '23', name: '白皮肤女孩6', url: 'https://api.dicebear.com/7.x/adventurer/svg?seed=Ava&skinColor=ffdbac&backgroundColor=ffdfbf', category: '卡通人物' },
  { id: '24', name: '白皮肤男孩6', url: 'https://api.dicebear.com/7.x/adventurer/svg?seed=Noah&skinColor=ffdbac&backgroundColor=c0aede', category: '卡通人物' },
  { id: '24a', name: '白皮肤帅气男孩1', url: 'https://api.dicebear.com/7.x/adventurer/svg?seed=Ethan&skinColor=ffdbac&backgroundColor=87ceeb', category: '卡通人物' },
  { id: '24b', name: '白皮肤帅气男孩2', url: 'https://api.dicebear.com/7.x/adventurer/svg?seed=Mason&skinColor=ffdbac&backgroundColor=98fb98', category: '卡通人物' },
  { id: '24c', name: '白皮肤帅气男孩3', url: 'https://api.dicebear.com/7.x/adventurer/svg?seed=Logan&skinColor=ffdbac&backgroundColor=c0aede', category: '卡通人物' },
  { id: '24d', name: '白皮肤帅气男孩4', url: 'https://api.dicebear.com/7.x/adventurer/svg?seed=Aiden&skinColor=ffdbac&backgroundColor=ffb7c5', category: '卡通人物' },
  { id: '24e', name: '白皮肤帅气男孩5', url: 'https://api.dicebear.com/7.x/adventurer/svg?seed=Jackson&skinColor=ffdbac&backgroundColor=e6e6fa', category: '卡通人物' },

  // 可爱表情 - 笑容系列
  { id: '25', name: '大笑脸', url: 'https://api.dicebear.com/7.x/fun-emoji/svg?seed=BigSmile&backgroundColor=ffdfbf', category: '可爱表情' },
  { id: '26', name: '开心笑', url: 'https://api.dicebear.com/7.x/fun-emoji/svg?seed=HappyLaugh&backgroundColor=ffd5dc', category: '可爱表情' },
  { id: '27', name: '眯眼笑', url: 'https://api.dicebear.com/7.x/fun-emoji/svg?seed=Grin&backgroundColor=b6e3f4', category: '可爱表情' },
  { id: '28', name: '露齿笑', url: 'https://api.dicebear.com/7.x/fun-emoji/svg?seed=TeethSmile&backgroundColor=c0aede', category: '可爱表情' },
  { id: '29', name: '害羞笑', url: 'https://api.dicebear.com/7.x/fun-emoji/svg?seed=ShySmile&backgroundColor=e6e6fa', category: '可爱表情' },
  { id: '30', name: '甜蜜笑', url: 'https://api.dicebear.com/7.x/fun-emoji/svg?seed=SweetSmile&backgroundColor=fffacd', category: '可爱表情' },
  { id: '31', name: '眨眼笑', url: 'https://api.dicebear.com/7.x/fun-emoji/svg?seed=WinkSmile&backgroundColor=d1d4f9', category: '可爱表情' },
  { id: '32', name: '调皮笑', url: 'https://api.dicebear.com/7.x/fun-emoji/svg?seed=NaughtySmile&backgroundColor=98fb98', category: '可爱表情' },
  { id: '33', name: '爱心笑', url: 'https://api.dicebear.com/7.x/fun-emoji/svg?seed=LoveSmile&backgroundColor=ffb7c5', category: '可爱表情' },
  { id: '34', name: '星星笑', url: 'https://api.dicebear.com/7.x/fun-emoji/svg?seed=StarSmile&backgroundColor=87ceeb', category: '可爱表情' },

  // 可爱表情 - 其他情绪
  { id: '35', name: '惊讶脸', url: 'https://api.dicebear.com/7.x/fun-emoji/svg?seed=Surprised&backgroundColor=ffdab9', category: '可爱表情' },
  { id: '36', name: '震惊脸', url: 'https://api.dicebear.com/7.x/fun-emoji/svg?seed=Shocked&backgroundColor=e6e6fa', category: '可爱表情' },
  { id: '37', name: '疲惫脸', url: 'https://api.dicebear.com/7.x/fun-emoji/svg?seed=Tired&backgroundColor=d1d4f9', category: '可爱表情' },
  { id: '38', name: '打瞌睡', url: 'https://api.dicebear.com/7.x/fun-emoji/svg?seed=Sleepy&backgroundColor=c0aede', category: '可爱表情' },
  { id: '39', name: '困困脸', url: 'https://api.dicebear.com/7.x/fun-emoji/svg?seed=Drowsy&backgroundColor=98fb98', category: '可爱表情' },
  { id: '40', name: '生气脸', url: 'https://api.dicebear.com/7.x/fun-emoji/svg?seed=Angry&backgroundColor=ffb7c5', category: '可爱表情' },
  { id: '41', name: '委屈脸', url: 'https://api.dicebear.com/7.x/fun-emoji/svg?seed=Sad&backgroundColor=b6e3f4', category: '可爱表情' },
  { id: '42', name: '哭泣脸', url: 'https://api.dicebear.com/7.x/fun-emoji/svg?seed=Crying&backgroundColor=87ceeb', category: '可爱表情' },
  { id: '43', name: '困惑脸', url: 'https://api.dicebear.com/7.x/fun-emoji/svg?seed=Confused&backgroundColor=ffd5dc', category: '可爱表情' },
  { id: '44', name: '思考脸', url: 'https://api.dicebear.com/7.x/fun-emoji/svg?seed=Thinking&backgroundColor=ffdfbf', category: '可爱表情' },
  { id: '45', name: '酷酷脸', url: 'https://api.dicebear.com/7.x/fun-emoji/svg?seed=Cool&backgroundColor=d1d4f9', category: '可爱表情' },
  { id: '46', name: '得意脸', url: 'https://api.dicebear.com/7.x/fun-emoji/svg?seed=Proud&backgroundColor=fffacd', category: '可爱表情' },

  // 简约纯色 - 使用 initials 风格配合柔和色彩
  { id: '47', name: '樱花粉', url: 'https://api.dicebear.com/7.x/initials/svg?seed=A&backgroundColor=ffb7c5&textColor=ffffff&fontSize=40', category: '简约纯色' },
  { id: '48', name: '天空蓝', url: 'https://api.dicebear.com/7.x/initials/svg?seed=B&backgroundColor=87ceeb&textColor=ffffff&fontSize=40', category: '简约纯色' },
  { id: '49', name: '薄荷绿', url: 'https://api.dicebear.com/7.x/initials/svg?seed=C&backgroundColor=98fb98&textColor=2e8b57&fontSize=40', category: '简约纯色' },
  { id: '50', name: '薰衣草紫', url: 'https://api.dicebear.com/7.x/initials/svg?seed=D&backgroundColor=e6e6fa&textColor=9370db&fontSize=40', category: '简约纯色' },
  { id: '51', name: '蜜桃橙', url: 'https://api.dicebear.com/7.x/initials/svg?seed=E&backgroundColor=ffdab9&textColor=ff8c00&fontSize=40', category: '简约纯色' },
  { id: '52', name: '柠檬黄', url: 'https://api.dicebear.com/7.x/initials/svg?seed=F&backgroundColor=fffacd&textColor=daa520&fontSize=40', category: '简约纯色' },
];

const AvatarSelector: React.FC<AvatarSelectorProps> = ({
  currentAvatar,
  userName,
  onAvatarChange,
  onResetAvatar
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<string>('全部');
  const [presetAvatars] = useState<PresetAvatar[]>(BUILTIN_AVATARS);

  // AI生成头像相关状态
  const [showAIGenerator, setShowAIGenerator] = useState(false);
  const [prompt, setPrompt] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatedImageUrl, setGeneratedImageUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // 重置头像相关状态
  const [isResetting, setIsResetting] = useState(false);

  // 获取所有分类
  const categories = ['全部', ...Array.from(new Set(BUILTIN_AVATARS.map(a => a.category)))];

  // 根据分类筛选头像
  const filteredAvatars = selectedCategory === '全部'
    ? presetAvatars
    : presetAvatars.filter(avatar => avatar.category === selectedCategory);

  // 选择预设头像
  const handleSelectPreset = (avatar: PresetAvatar) => {
    onAvatarChange(avatar.url);
    setIsOpen(false);
  };

  // 生成默认头像URL
  const getDefaultAvatarUrl = () => {
    if (userName) {
      return `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(userName)}&backgroundColor=4F46E5&textColor=ffffff&fontSize=40`;
    }
    return 'https://api.dicebear.com/7.x/initials/svg?seed=User&backgroundColor=4F46E5&textColor=ffffff&fontSize=40';
  };

  // AI生成头像预设模板
  const avatarPromptTemplates = [
    {
      title: '商务风格',
      prompt: '专业的商务人士头像，穿着正装，自信的微笑，简洁的纯色背景，高清画质，正面照，专业照明'
    },
    {
      title: '卡通风格',
      prompt: '可爱的卡通风格头像，明亮的色彩，友好的表情，简洁的背景，适合作为个人头像，高清画质'
    },
    {
      title: '科技风格',
      prompt: '科技感十足的头像，蓝色和紫色调，未来感设计，数字化元素，专业形象，高清画质'
    },
    {
      title: '自然风格',
      prompt: '自然清新的头像，柔和的光线，绿色植物背景，温暖友好的表情，高清画质，适合职场'
    },
    {
      title: '艺术风格',
      prompt: '艺术感的抽象头像，独特的色彩搭配，创意设计风格，现代艺术感，高清画质'
    }
  ];

  // 处理AI生成头像
  const handleGenerateAvatar = async () => {
    if (!prompt.trim()) {
      setError('请输入描述您想要头像的提示词');
      return;
    }

    setIsGenerating(true);
    setError(null);
    setGeneratedImageUrl(null);

    try {
      const response = await userApi.generateAvatar(prompt);
      
      if (response.success && response.data?.imageUrl) {
        setGeneratedImageUrl(response.data.imageUrl);
      } else {
        setError('生成失败，请稍后重试');
      }
    } catch (err) {
      console.error('Failed to generate avatar:', err);
      setError('生成失败，请稍后重试');
    } finally {
      setIsGenerating(false);
    }
  };

  // 保存AI生成的头像
  const handleSaveAIAvatar = async () => {
    if (!generatedImageUrl) return;

    try {
      const response = await userApi.saveGeneratedAvatar(generatedImageUrl);
      
      if (response.success && response.data?.imageUrl) {
        onAvatarChange(response.data.imageUrl);
        setShowAIGenerator(false);
        setIsOpen(false);
        // 重置状态
        setPrompt('');
        setGeneratedImageUrl(null);
        setError(null);
      } else {
        setError('保存失败，请稍后重试');
      }
    } catch (err) {
      console.error('Failed to save avatar:', err);
      setError('保存失败，请稍后重试');
    }
  };

  // 直接使用AI生成的头像（不保存到服务器）
  const handleUseAIAvatarDirectly = () => {
    if (generatedImageUrl) {
      onAvatarChange(generatedImageUrl);
      setShowAIGenerator(false);
      setIsOpen(false);
      // 重置状态
      setPrompt('');
      setGeneratedImageUrl(null);
      setError(null);
    }
  };

  // 应用模板
  const applyTemplate = (templatePrompt: string) => {
    setPrompt(templatePrompt);
  };

  // 关闭AI生成器
  const handleCloseAIGenerator = () => {
    setShowAIGenerator(false);
    setPrompt('');
    setGeneratedImageUrl(null);
    setError(null);
  };

  // 处理重置头像
  const handleResetAvatar = async () => {
    if (!window.confirm('确定要重置头像吗？这将根据您的姓名生成一个默认头像。')) {
      return;
    }

    setIsResetting(true);
    setError(null);

    try {
      if (onResetAvatar) {
        // 使用外部传入的重置函数（PersonalCenter中定义）
        await onResetAvatar();
      } else {
        // 直接调用API
        const response = await userApi.resetAvatar();
        if (response.success && response.data?.avatar) {
          onAvatarChange(response.data.avatar);
        } else {
          setError('重置头像失败，请稍后重试');
        }
      }
    } catch (err) {
      console.error('Failed to reset avatar:', err);
      setError('重置头像失败，请稍后重试');
    } finally {
      setIsResetting(false);
    }
  };

  return (
    <div className="relative">
      {/* 当前头像显示 */}
      <div className="flex items-center gap-4">
        <div className="relative group">
          <img
            src={currentAvatar || getDefaultAvatarUrl()}
            alt="当前头像"
            className="w-20 h-20 rounded-full object-cover border-4 border-white shadow-lg cursor-pointer"
            onClick={() => setIsOpen(true)}
          />
        </div>
        <div>
          <div className="flex gap-2">
            <button
              onClick={() => setIsOpen(true)}
              className="px-4 py-2 rounded-full text-sm font-medium transition-all"
              style={{
                background: 'rgba(196, 30, 58, 0.08)',
                backdropFilter: 'blur(10px)',
                color: '#c41e3a',
                border: '1px solid rgba(196, 30, 58, 0.15)',
                boxShadow: '0 2px 8px rgba(196, 30, 58, 0.08)'
              }}
            >
              更换头像
            </button>
            <button
              onClick={handleResetAvatar}
              disabled={isResetting}
              className="px-4 py-2 rounded-full text-sm font-medium transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              style={{
                background: 'rgba(245, 237, 237, 0.8)',
                backdropFilter: 'blur(10px)',
                color: '#5c4033',
                border: '1px solid rgba(196, 30, 58, 0.1)',
                boxShadow: '0 2px 8px rgba(196, 30, 58, 0.05)'
              }}
            >
              {isResetting ? (
                <span className="flex items-center gap-1">
                  <i className="fas fa-spinner fa-spin"></i>
                  重置中...
                </span>
              ) : (
                <span className="flex items-center gap-1">
                  <i className="fas fa-undo"></i>
                  重置头像
                </span>
              )}
            </button>
          </div>
          <p className="text-xs text-gray-500 mt-1">
            从头像库中选择您喜欢的头像，或重置为基于姓名的默认头像
          </p>
        </div>
      </div>

      {/* AI生成头像弹窗 - 已隐藏 */}
      {/* {showAIGenerator && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          ... AI生成头像弹窗内容 ...
        </div>
      )} */}

      {/* 头像选择弹窗 */}
      {isOpen && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl w-full max-w-3xl max-h-[85vh] flex flex-col">
            {/* 弹窗头部 */}
            <div className="flex items-center justify-between p-6 border-b border-gray-100">
              <div>
                <h3 className="text-xl font-bold text-gray-800">选择头像</h3>
                <p className="text-sm text-gray-500 mt-1">共 {BUILTIN_AVATARS.length} 个头像可供选择</p>
              </div>
              <button
                onClick={() => setIsOpen(false)}
                className="text-gray-400 hover:text-gray-600 transition-colors"
              >
                <i className="fas fa-times text-xl"></i>
              </button>
            </div>

            {/* 分类筛选 */}
            <div className="flex flex-wrap gap-2 p-4 border-b border-gray-100" style={{ background: 'linear-gradient(135deg, #fdf8f8 0%, #f5eded 100%)' }}>
              {categories.map(category => (
                <button
                  key={category}
                  onClick={() => setSelectedCategory(category)}
                  className="px-4 py-2 rounded-full text-sm font-medium transition-all"
                  style={{
                    background: selectedCategory === category
                      ? 'rgba(196, 30, 58, 0.12)'
                      : 'rgba(255, 255, 255, 0.7)',
                    backdropFilter: 'blur(10px)',
                    color: selectedCategory === category ? '#c41e3a' : '#5c4033',
                    border: selectedCategory === category
                      ? '1px solid rgba(196, 30, 58, 0.2)'
                      : '1px solid rgba(196, 30, 58, 0.1)',
                    boxShadow: selectedCategory === category
                      ? '0 2px 8px rgba(196, 30, 58, 0.1)'
                      : '0 2px 8px rgba(196, 30, 58, 0.05)'
                  }}
                >
                  {category}
                </button>
              ))}
            </div>

            {/* 头像网格 */}
            <div className="flex-1 overflow-y-auto p-6">
              <div className="grid grid-cols-5 sm:grid-cols-6 md:grid-cols-8 gap-4">
                {filteredAvatars.map(avatar => (
                  <button
                    key={avatar.id}
                    onClick={() => handleSelectPreset(avatar)}
                    className="relative aspect-square rounded-xl overflow-hidden border-2 border-transparent hover:border-primary transition-all duration-200 hover:shadow-lg group"
                  >
                    <img
                      src={avatar.url}
                      alt={avatar.name}
                      className="w-full h-full object-cover"
                      loading="lazy"
                    />
                    {/* 当前选中标记 */}
                    {currentAvatar === avatar.url && (
                      <div className="absolute top-1 right-1 w-5 h-5 bg-primary text-white rounded-full flex items-center justify-center text-xs">
                        <i className="fas fa-check"></i>
                      </div>
                    )}
                  </button>
                ))}
              </div>
            </div>

            {/* 底部提示 */}
            <div className="p-4 border-t border-gray-100 bg-gray-50 text-center">
              <p className="text-sm text-gray-500">
                点击头像即可更换，头像将立即应用到您的账户
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AvatarSelector;
