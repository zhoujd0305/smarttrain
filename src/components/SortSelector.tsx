import React from 'react';

export type SortOption = 'default' | 'like_count' | 'flower_count';

interface SortSelectorProps {
  value: SortOption;
  onChange: (value: SortOption) => void;
  className?: string;
}

const SortSelector: React.FC<SortSelectorProps> = ({
  value,
  onChange,
  className = ''
}) => {
  const options: { value: SortOption; label: string; icon: string; isImage?: boolean }[] = [
    { value: 'default', label: '默认排序', icon: 'fa-clock' },
    { value: 'like_count', label: '最多点赞', icon: 'fa-thumbs-up' },
    { value: 'flower_count', label: '最多送花', icon: '/花.png', isImage: true }
  ];

  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <span className="text-sm" style={{ color: '#8b6b6b' }}>排序：</span>
      <div className="flex rounded-lg p-1" style={{ backgroundColor: '#f5eded' }}>
        {options.map((option) => (
          <button
            key={option.value}
            onClick={() => onChange(option.value)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition-all duration-200"
            style={value === option.value
              ? { backgroundColor: 'white', color: '#c41e3a', boxShadow: '0 1px 3px rgba(0,0,0,0.1)' }
              : { color: '#5c4033' }
            }
            onMouseEnter={(e) => {
              if (value !== option.value) {
                e.currentTarget.style.backgroundColor = '#e8d5d5';
                e.currentTarget.style.color = '#2d1810';
              }
            }}
            onMouseLeave={(e) => {
              if (value !== option.value) {
                e.currentTarget.style.backgroundColor = 'transparent';
                e.currentTarget.style.color = '#5c4033';
              }
            }}
          >
            {option.isImage ? (
              <img
                src={option.icon}
                alt="送花"
                className="w-4 h-4 object-contain"
                style={{ filter: value === option.value ? 'none' : 'brightness(0)' }}
              />
            ) : (
              <i className={`fas ${option.icon}`}></i>
            )}
            <span>{option.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
};

export default SortSelector;
