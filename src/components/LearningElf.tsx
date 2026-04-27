import React, { useState, useEffect, useCallback, useRef } from 'react';

interface LearningElfProps {
  isLearning: boolean;
  onStartLearning?: () => void;
  showHint?: boolean;
}

const LearningElf: React.FC<LearningElfProps> = ({ 
  isLearning, 
  onStartLearning,
  showHint = true 
}) => {
  const [isVisible, setIsVisible] = useState(true);
  const [showBubble, setShowBubble] = useState(false);
  const [bubbleMessage, setBubbleMessage] = useState('');
  const [isAnimating, setIsAnimating] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  
  // 拖拽相关状态
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const dragStartPos = useRef({ x: 0, y: 0 });
  const initialPos = useRef({ x: 0, y: 0 });
  const containerRef = useRef<HTMLDivElement>(null);

  // 精灵的提示语
  const hintMessages = [
    '点击"开始学习"记录进度哦！📚',
    '准备好开始学习了吗？加油！💪',
    '学习使我快乐，一起进步吧！✨',
    '记得点击“开始学习“按钮哦！🎯',
    '加油完成今天的学习目标，冲鸭！🚀'
  ];

  const learningMessages = [
    '认真学习的样子最棒了！📖',
    '保持专注，继续加油！💪',
    '学习进度正在记录中...✨',
    '你真棒！坚持就是胜利！🌟',
    '知识就是力量！📚'
  ];

  // 显示气泡提示
  const showBubbleMessage = useCallback((message: string, duration: number = 15000) => {
    setBubbleMessage(message);
    setShowBubble(true);
    setTimeout(() => {
      setShowBubble(false);
    }, duration);
  }, []);

  // 初始显示提示
  useEffect(() => {
    if (showHint && !isLearning) {
      const timer = setTimeout(() => {
        const randomMessage = hintMessages[Math.floor(Math.random() * hintMessages.length)];
        showBubbleMessage(randomMessage, 20000);
      }, 1500);
      return () => clearTimeout(timer);
    }
  }, [showHint, isLearning, hintMessages, showBubbleMessage]);

  // 学习状态变化时的提示
  useEffect(() => {
    if (isLearning) {
      const randomMessage = learningMessages[Math.floor(Math.random() * learningMessages.length)];
      showBubbleMessage(randomMessage, 15000);
    }
  }, [isLearning, learningMessages, showBubbleMessage]);

  // 定时随机提示（每60秒，降低频率）
  useEffect(() => {
    if (!isLearning && showHint) {
      const interval = setInterval(() => {
        // 只有气泡当前不显示时才显示新提示，避免频繁切换
        if (!showBubble && Math.random() > 0.7) {
          const randomMessage = hintMessages[Math.floor(Math.random() * hintMessages.length)];
          showBubbleMessage(randomMessage, 15000);
        }
      }, 60000);
      return () => clearInterval(interval);
    }
  }, [isLearning, showHint, hintMessages, showBubbleMessage, showBubble]);

  // 点击精灵时的反应
  const handleElfClick = () => {
    if (isDragging) return; // 拖拽时不触发点击
    
    setIsAnimating(true);

    if (!isLearning && onStartLearning) {
      showBubbleMessage('快点击下方的"开始学习"按钮吧！👉', 12000);
    } else {
      const messages = isLearning ? learningMessages : hintMessages;
      const randomMessage = messages[Math.floor(Math.random() * messages.length)];
      showBubbleMessage(randomMessage, 12000);
    }

    setTimeout(() => setIsAnimating(false), 600);
  };

  // 开始拖拽
  const handleMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    setIsDragging(true);
    dragStartPos.current = { x: e.clientX, y: e.clientY };
    initialPos.current = { ...position };
  };

  // 处理拖拽移动
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!isDragging) return;
      
      const deltaX = e.clientX - dragStartPos.current.x;
      const deltaY = e.clientY - dragStartPos.current.y;
      
      setPosition({
        x: initialPos.current.x + deltaX,
        y: initialPos.current.y + deltaY
      });
    };

    const handleMouseUp = () => {
      setIsDragging(false);
    };

    if (isDragging) {
      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
    }

    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDragging]);

  // 触摸支持
  const handleTouchStart = (e: React.TouchEvent) => {
    const touch = e.touches[0];
    setIsDragging(true);
    dragStartPos.current = { x: touch.clientX, y: touch.clientY };
    initialPos.current = { ...position };
  };

  useEffect(() => {
    const handleTouchMove = (e: TouchEvent) => {
      if (!isDragging) return;
      const touch = e.touches[0];
      
      const deltaX = touch.clientX - dragStartPos.current.x;
      const deltaY = touch.clientY - dragStartPos.current.y;
      
      setPosition({
        x: initialPos.current.x + deltaX,
        y: initialPos.current.y + deltaY
      });
    };

    const handleTouchEnd = () => {
      setIsDragging(false);
    };

    if (isDragging) {
      document.addEventListener('touchmove', handleTouchMove);
      document.addEventListener('touchend', handleTouchEnd);
    }

    return () => {
      document.removeEventListener('touchmove', handleTouchMove);
      document.removeEventListener('touchend', handleTouchEnd);
    };
  }, [isDragging]);

  if (!isVisible) return null;

  return (
    <div
      ref={containerRef}
      className="fixed z-40 flex flex-col items-end select-none"
      style={{
        right: '24px',
        bottom: '96px',
        transform: `translate(${position.x}px, ${position.y}px)`,
        cursor: isDragging ? 'grabbing' : 'grab'
      }}
    >
      {/* 聊天气泡 */}
      <div 
        className={`mb-3 mr-2 transition-all duration-500 transform ${
          showBubble 
            ? 'opacity-100 translate-y-0 scale-100' 
            : 'opacity-0 translate-y-4 scale-95 pointer-events-none'
        }`}
      >
        <div className="relative bg-white rounded-2xl rounded-br-md shadow-lg border border-blue-100 p-4 max-w-[200px]">
          {/* 气泡内容 */}
          <p className="text-sm text-gray-700 leading-relaxed font-medium">
            {bubbleMessage}
          </p>
          
          {/* 小三角 */}
          <div className="absolute -bottom-2 right-4 w-4 h-4 bg-white border-r border-b border-blue-100 transform rotate-45"></div>
        </div>
      </div>

      {/* 精灵主体 */}
      <div 
        className="relative group"
        onMouseEnter={() => !isDragging && setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        onClick={handleElfClick}
        onMouseDown={handleMouseDown}
        onTouchStart={handleTouchStart}
      >
        {/* 拖拽提示 - 仅在悬停时显示 */}
        <div className={`absolute -top-8 left-1/2 transform -translate-x-1/2 bg-gray-800 text-white text-xs px-2 py-1 rounded whitespace-nowrap transition-opacity ${isHovered && !isDragging ? 'opacity-100' : 'opacity-0'}`}>
          拖动我
          <div className="absolute top-full left-1/2 transform -translate-x-1/2 border-4 border-transparent border-t-gray-800"></div>
        </div>

        {/* 光晕效果 */}
        <div 
          className={`absolute inset-0 bg-gradient-to-r from-cyan-400 to-blue-500 rounded-full blur-xl transition-all duration-500 ${
            isHovered ? 'opacity-50 scale-110' : 'opacity-30 scale-100'
          }`}
        ></div>
        
        {/* 精灵SVG */}
        <div 
          className={`relative w-28 h-28 transition-transform duration-300 ${
            isAnimating ? 'scale-110' : ''
          } ${isHovered ? 'scale-105' : ''}`}
        >
          <svg 
            viewBox="0 0 140 140" 
            className="w-full h-full drop-shadow-lg"
            style={{
              animation: isDragging ? 'none' : 'elfFloat 3s ease-in-out infinite'
            }}
          >
            <defs>
              {/* 身体渐变 - Cyber Blue */}
              <radialGradient id="headGradient" cx="40%" cy="30%" r="70%">
                <stop offset="0%" stopColor="#7DD3FC" />
                <stop offset="50%" stopColor="#0EA5E9" />
                <stop offset="100%" stopColor="#0284C7" />
              </radialGradient>
              
              {/* 身体渐变 */}
              <linearGradient id="bodyGradient" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#38BDF8" />
                <stop offset="50%" stopColor="#0EA5E9" />
                <stop offset="100%" stopColor="#0369A1" />
              </linearGradient>

              {/* 学士帽渐变 */}
              <linearGradient id="capGradient" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#1E3A5F" />
                <stop offset="50%" stopColor="#0F172A" />
                <stop offset="100%" stopColor="#020617" />
              </linearGradient>

              {/* 书本渐变 - 金色发光 */}
              <linearGradient id="bookGradient" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#FDE68A" />
                <stop offset="30%" stopColor="#FCD34D" />
                <stop offset="70%" stopColor="#F59E0B" />
                <stop offset="100%" stopColor="#D97706" />
              </linearGradient>

              {/* 光晕渐变 */}
              <radialGradient id="glowGradient" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.5" />
                <stop offset="50%" stopColor="#0EA5E9" stopOpacity="0.2" />
                <stop offset="100%" stopColor="#0284C7" stopOpacity="0" />
              </radialGradient>

              {/* 滤镜效果 */}
              <filter id="glow">
                <feGaussianBlur stdDeviation="2" result="coloredBlur"/>
                <feMerge>
                  <feMergeNode in="coloredBlur"/>
                  <feMergeNode in="SourceGraphic"/>
                </feMerge>
              </filter>
            </defs>

            {/* 背景光晕 */}
            <circle cx="70" cy="70" r="60" fill="url(#glowGradient)" opacity="0.4">
              <animate attributeName="r" values="60;65;60" dur="3s" repeatCount="indefinite" />
              <animate attributeName="opacity" values="0.4;0.25;0.4" dur="3s" repeatCount="indefinite" />
            </circle>

            {/* 身体 */}
            <ellipse cx="70" cy="95" rx="20" ry="22" fill="url(#bodyGradient)" />
            
            {/* 头部 - 圆润光滑 */}
            <circle cx="70" cy="55" r="32" fill="url(#headGradient)" />

            {/* 学士帽 */}
            <g transform="translate(70, 22)">
              {/* 帽檐 */}
              <ellipse cx="0" cy="12" rx="28" ry="8" fill="url(#capGradient)" />
              
              {/* 帽顶 */}
              <path d="M-25 12 L0 -15 L25 12 L0 8 Z" fill="url(#capGradient)" />
              
              {/* 帽顶高光 */}
              <path d="M-20 10 L0 -10 L20 10" fill="none" stroke="#334155" strokeWidth="1" opacity="0.5" />
              
              {/* 流苏 */}
              <g>
                {/* 流苏线 */}
                <line x1="22" y1="8" x2="28" y2="22" stroke="#FCD34D" strokeWidth="2.5" strokeLinecap="round">
                  <animate attributeName="x2" values="28;30;26;28" dur="2s" repeatCount="indefinite" />
                </line>
                {/* 流苏球 */}
                <circle cx="28" cy="24" r="4" fill="#FCD34D">
                  <animate attributeName="cx" values="28;30;26;28" dur="2s" repeatCount="indefinite" />
                </circle>
                {/* 流苏高光 */}
                <circle cx="27" cy="23" r="1.5" fill="#FEF3C7" opacity="0.8">
                  <animate attributeName="cx" values="27;29;25;27" dur="2s" repeatCount="indefinite" />
                </circle>
              </g>
              
              {/* 帽顶装饰 */}
              <circle cx="0" cy="-15" r="3" fill="#FCD34D" />
              <circle cx="0" cy="-15" r="1.5" fill="#FEF3C7" opacity="0.8" />
            </g>

            {/* 眼睛 - 大号青色表达眼 */}
            <g>
              {/* 左眼 */}
              <ellipse cx="58" cy="58" rx="9" ry="10" fill="white" />
              <ellipse cx="59" cy="58" rx="6" ry="7" fill="#14B8A6">
                <animate attributeName="ry" values="7;6.5;7" dur="4s" repeatCount="indefinite" />
              </ellipse>
              <circle cx="60" cy="56" r="3" fill="#0D9488" />
              <circle cx="61" cy="55" r="1.8" fill="white" />
              
              {/* 右眼 */}
              <ellipse cx="82" cy="58" rx="9" ry="10" fill="white" />
              <ellipse cx="81" cy="58" rx="6" ry="7" fill="#14B8A6">
                <animate attributeName="ry" values="7;6.5;7" dur="4s" repeatCount="indefinite" />
              </ellipse>
              <circle cx="80" cy="56" r="3" fill="#0D9488" />
              <circle cx="81" cy="55" r="1.8" fill="white" />
            </g>

            {/* 腮红 */}
            <ellipse cx="48" cy="68" rx="5" ry="3" fill="#F472B6" opacity="0.4" />
            <ellipse cx="92" cy="68" rx="5" ry="3" fill="#F472B6" opacity="0.4" />

            {/* 嘴巴 - 甜美微笑 */}
            <path 
              d="M64 72 Q70 77 76 72" 
              stroke="#0C4A6E" 
              strokeWidth="2" 
              fill="none" 
              strokeLinecap="round"
            />

            {/* 左手 */}
            <ellipse cx="48" cy="92" rx="7" ry="12" fill="url(#bodyGradient)" transform="rotate(-25 48 92)">
              <animateTransform 
                attributeName="transform" 
                type="rotate" 
                values="-25 48 92;-15 48 92;-25 48 92" 
                dur="2s" 
                repeatCount="indefinite" 
              />
            </ellipse>

            {/* 右手和发光魔法书 */}
            <g>
              <ellipse cx="92" cy="92" rx="7" ry="12" fill="url(#bodyGradient)" transform="rotate(25 92 92)">
                <animateTransform 
                  attributeName="transform" 
                  type="rotate" 
                  values="25 92 92;35 92 92;25 92 92" 
                  dur="2s" 
                  repeatCount="indefinite" 
                />
              </ellipse>
              
              {/* 魔法书 */}
              <g transform="translate(82, 72)">
                {/* 书本魔法光晕 */}
                <ellipse cx="12" cy="15" rx="22" ry="25" fill="#FCD34D" opacity="0.25" filter="url(#glow)">
                  <animate attributeName="opacity" values="0.25;0.5;0.25" dur="1.5s" repeatCount="indefinite" />
                  <animate attributeName="rx" values="22;25;22" dur="1.5s" repeatCount="indefinite" />
                  <animate attributeName="ry" values="25;28;25" dur="1.5s" repeatCount="indefinite" />
                </ellipse>
                
                {/* 书本主体 */}
                <path d="M0 10 Q12 5 24 10 L24 28 Q12 23 0 28 Z" fill="url(#bookGradient)" stroke="#D97706" strokeWidth="0.5"/>
                
                {/* 书页 */}
                <path d="M2 12 Q12 8 22 12 L22 26 Q12 22 2 26 Z" fill="#FEF3C7" />
                
                {/* 书页文字线条 */}
                <line x1="6" y1="15" x2="18" y2="15" stroke="#D97706" strokeWidth="0.8" opacity="0.7"/>
                <line x1="6" y1="18" x2="18" y2="18" stroke="#D97706" strokeWidth="0.8" opacity="0.7"/>
                <line x1="6" y1="21" x2="16" y2="21" stroke="#D97706" strokeWidth="0.8" opacity="0.7"/>
                
                {/* 魔法光芒 */}
                <circle cx="12" cy="10" r="4" fill="#FEF3C7" filter="url(#glow)">
                  <animate attributeName="r" values="4;7;4" dur="1s" repeatCount="indefinite" />
                  <animate attributeName="opacity" values="0.9;0.3;0.9" dur="1s" repeatCount="indefinite" />
                </circle>
                
                {/* 魔法粒子 */}
                <circle cx="5" cy="5" r="1.2" fill="#FCD34D">
                  <animate attributeName="cy" values="5;0;5" dur="2s" repeatCount="indefinite" />
                  <animate attributeName="opacity" values="1;0;1" dur="2s" repeatCount="indefinite" />
                </circle>
                <circle cx="20" cy="8" r="1" fill="#FCD34D">
                  <animate attributeName="cy" values="8;2;8" dur="1.8s" repeatCount="indefinite" begin="0.3s"/>
                  <animate attributeName="opacity" values="1;0;1" dur="1.8s" repeatCount="indefinite" begin="0.3s"/>
                </circle>
                <circle cx="12" cy="3" r="0.8" fill="#FCD34D">
                  <animate attributeName="cy" values="3;-2;3" dur="2.2s" repeatCount="indefinite" begin="0.6s"/>
                  <animate attributeName="opacity" values="1;0;1" dur="2.2s" repeatCount="indefinite" begin="0.6s"/>
                </circle>
              </g>
            </g>

            {/* 周围装饰星星 */}
            <g>
              <text x="25" y="40" fontSize="12" fill="#FCD34D" filter="url(#glow)">✨
                <animate attributeName="opacity" values="1;0.3;1" dur="2s" repeatCount="indefinite" />
                <animate attributeName="fontSize" values="12;14;12" dur="2s" repeatCount="indefinite" />
              </text>
              <text x="105" y="35" fontSize="10" fill="#FCD34D">⭐
                <animate attributeName="opacity" values="0.3;1;0.3" dur="2s" repeatCount="indefinite" />
              </text>
              <text x="18" y="85" fontSize="8" fill="#67E8F9">✦
                <animate attributeName="opacity" values="0.5;1;0.5" dur="1.5s" repeatCount="indefinite" />
              </text>
              <text x="115" y="80" fontSize="8" fill="#67E8F9">✦
                <animate attributeName="opacity" values="1;0.5;1" dur="1.5s" repeatCount="indefinite" />
              </text>
              <text x="70" y="25" fontSize="6" fill="#FCD34D">✦
                <animate attributeName="opacity" values="0.8;0.2;0.8" dur="1.8s" repeatCount="indefinite" />
              </text>
            </g>

            {/* 漂浮粒子 */}
            <g>
              <circle cx="35" cy="35" r="1.2" fill="#38BDF8" opacity="0.6">
                <animate attributeName="cy" values="35;25;35" dur="3s" repeatCount="indefinite" />
                <animate attributeName="opacity" values="0.6;0;0.6" dur="3s" repeatCount="indefinite" />
              </circle>
              <circle cx="105" cy="40" r="1" fill="#38BDF8" opacity="0.6">
                <animate attributeName="cy" values="40;30;40" dur="2.5s" repeatCount="indefinite" />
                <animate attributeName="opacity" values="0.6;0;0.6" dur="2.5s" repeatCount="indefinite" />
              </circle>
              <circle cx="50" cy="22" r="0.9" fill="#FCD34D" opacity="0.5">
                <animate attributeName="cy" values="22;15;22" dur="2s" repeatCount="indefinite" />
                <animate attributeName="opacity" values="0.5;0;0.5" dur="2s" repeatCount="indefinite" />
              </circle>
              <circle cx="90" cy="25" r="0.8" fill="#A78BFA" opacity="0.5">
                <animate attributeName="cy" values="25;18;25" dur="2.8s" repeatCount="indefinite" />
                <animate attributeName="opacity" values="0.5;0;0.5" dur="2.8s" repeatCount="indefinite" />
              </circle>
            </g>
          </svg>
        </div>

        {/* 关闭按钮 */}
        <button
          onClick={(e) => {
            e.stopPropagation();
            setIsVisible(false);
          }}
          className="absolute -top-1 -right-1 w-5 h-5 bg-gray-200 hover:bg-gray-300 rounded-full flex items-center justify-center text-gray-500 text-xs opacity-0 group-hover:opacity-100 transition-opacity"
        >
          <i className="fas fa-times"></i>
        </button>
      </div>

      {/* CSS动画 */}
      <style>{`
        @keyframes elfFloat {
          0%, 100% {
            transform: translateY(0px);
          }
          50% {
            transform: translateY(-12px);
          }
        }
      `}</style>
    </div>
  );
};

export default LearningElf;
