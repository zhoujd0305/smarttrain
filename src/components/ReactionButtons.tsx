import React, { useState, useCallback, useEffect } from 'react';
import { reactionApi } from '../../services/apiService';

interface ReactionButtonsProps {
  postId: string;
  initialLikeCount: number;
  initialFlowerCount: number;
  initialUserLiked?: boolean;
  initialUserFlowered?: boolean;
  onReactionChange?: (postId: string, type: 'LIKE' | 'FLOWER', action: 'added' | 'removed', newCount: number) => void;
  size?: 'small' | 'medium' | 'large';
  className?: string;
}

const ReactionButtons: React.FC<ReactionButtonsProps> = ({
  postId,
  initialLikeCount,
  initialFlowerCount,
  initialUserLiked = false,
  initialUserFlowered = false,
  onReactionChange,
  size = 'medium',
  className = ''
}) => {
  const [likeCount, setLikeCount] = useState(initialLikeCount);
  const [flowerCount, setFlowerCount] = useState(initialFlowerCount);
  const [userLiked, setUserLiked] = useState(initialUserLiked);
  const [userFlowered, setUserFlowered] = useState(initialUserFlowered);
  const [isLoading, setIsLoading] = useState<{ like: boolean; flower: boolean }>({ like: false, flower: false });

  useEffect(() => {
    setLikeCount(initialLikeCount);
  }, [initialLikeCount]);

  useEffect(() => {
    setFlowerCount(initialFlowerCount);
  }, [initialFlowerCount]);

  useEffect(() => {
    setUserLiked(initialUserLiked);
  }, [initialUserLiked]);

  useEffect(() => {
    setUserFlowered(initialUserFlowered);
  }, [initialUserFlowered]);

  // 尺寸配置
  const sizeConfig = {
    small: {
      button: 'px-2 py-1 text-xs',
      icon: 'text-sm',
      gap: 'gap-1'
    },
    medium: {
      button: 'px-3 py-1.5 text-sm',
      icon: 'text-base',
      gap: 'gap-2'
    },
    large: {
      button: 'px-4 py-2 text-base',
      icon: 'text-lg',
      gap: 'gap-3'
    }
  };

  const config = sizeConfig[size];

  // 处理点赞/取消点赞
  const handleLike = useCallback(async () => {
    if (isLoading.like) return;

    setIsLoading(prev => ({ ...prev, like: true }));

    // 乐观更新
    const newLiked = !userLiked;
    const newCount = newLiked ? likeCount + 1 : Math.max(0, likeCount - 1);
    setUserLiked(newLiked);
    setLikeCount(newCount);

    try {
      const response = await reactionApi.toggleReaction({
        postId,
        reactionType: 'LIKE'
      });

      // 同步服务器返回的数据
      if (response && typeof response.count === 'number') {
        setLikeCount(response.count);
        onReactionChange?.(postId, 'LIKE', response.action, response.count);
      }
    } catch (error) {
      // 失败时回滚
      setUserLiked(userLiked);
      setLikeCount(likeCount);
      console.error('点赞操作失败:', error);
    } finally {
      setIsLoading(prev => ({ ...prev, like: false }));
    }
  }, [postId, userLiked, likeCount, isLoading.like, onReactionChange]);

  // 处理送花/取消送花
  const handleFlower = useCallback(async () => {
    if (isLoading.flower) return;

    setIsLoading(prev => ({ ...prev, flower: true }));

    // 乐观更新
    const newFlowered = !userFlowered;
    const newCount = newFlowered ? flowerCount + 1 : Math.max(0, flowerCount - 1);
    setUserFlowered(newFlowered);
    setFlowerCount(newCount);

    try {
      const response = await reactionApi.toggleReaction({
        postId,
        reactionType: 'FLOWER'
      });

      // 同步服务器返回的数据
      if (response && typeof response.count === 'number') {
        setFlowerCount(response.count);
        onReactionChange?.(postId, 'FLOWER', response.action, response.count);
      }
    } catch (error) {
      // 失败时回滚
      setUserFlowered(userFlowered);
      setFlowerCount(flowerCount);
      console.error('送花操作失败:', error);
    } finally {
      setIsLoading(prev => ({ ...prev, flower: false }));
    }
  }, [postId, userFlowered, flowerCount, isLoading.flower, onReactionChange]);

  return (
    <div className={`flex items-center ${config.gap} ${className}`}>
      {/* 点赞按钮 */}
      <button
        onClick={handleLike}
        disabled={isLoading.like}
        className={`
          flex items-center ${config.gap} rounded-lg transition-all duration-200
          ${config.button}
          ${userLiked
            ? 'bg-blue-100 text-blue-600 border border-blue-300 hover:bg-blue-200'
            : 'bg-gray-100 text-gray-600 border border-gray-200 hover:bg-gray-200 hover:text-gray-700'
          }
          disabled:opacity-50 disabled:cursor-not-allowed
          active:scale-95
        `}
        title={userLiked ? '取消点赞' : '点赞'}
      >
        {isLoading.like ? (
          <i className={`fa-solid fa-spinner fa-spin ${config.icon}`}></i>
        ) : (
          <i className={`${userLiked ? 'fa-solid' : 'fa-regular'} fa-thumbs-up ${config.icon}`}></i>
        )}
        <span className="font-medium">{likeCount}</span>
      </button>

      {/* 送花按钮 */}
      <button
        onClick={handleFlower}
        disabled={isLoading.flower}
        className={`
          flex items-center ${config.gap} rounded-lg transition-all duration-200
          ${config.button}
          ${userFlowered
            ? 'bg-pink-100 text-pink-600 border border-pink-300 hover:bg-pink-200'
            : 'bg-gray-100 text-gray-600 border border-gray-200 hover:bg-gray-200 hover:text-gray-700'
          }
          disabled:opacity-50 disabled:cursor-not-allowed
          active:scale-95
        `}
        title={userFlowered ? '取消送花' : '送花'}
      >
        {isLoading.flower ? (
          <i className={`fa-solid fa-spinner fa-spin ${config.icon}`}></i>
        ) : (
          <img
            src="/花.png"
            alt="送花"
            className={`${config.icon} inline-block`}
            style={{
              width: '1.2em',
              height: '1.2em',
              objectFit: 'contain',
              filter: userFlowered ? 'none' : 'brightness(0)'
            }}
          />
        )}
        <span className="font-medium">{flowerCount}</span>
      </button>
    </div>
  );
};

export default ReactionButtons;
