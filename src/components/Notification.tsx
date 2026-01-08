import React, { useEffect, useState } from 'react';

interface NotificationProps {
  message: string;
  type?: 'success' | 'error' | 'warning' | 'info';
  duration?: number;
  onClose: () => void;
}

const Notification: React.FC<NotificationProps> = ({ 
  message, 
  type = 'error', 
  duration = 3000, 
  onClose 
}) => {
  const [isVisible, setIsVisible] = useState(true);

  useEffect(() => {
    const timer = setTimeout(() => {
      setIsVisible(false);
      setTimeout(() => {
        onClose();
      }, 300); // Wait for fade out animation
    }, duration);

    return () => clearTimeout(timer);
  }, [duration, onClose]);

  const getTypeStyles = () => {
    switch (type) {
      case 'success':
        return {
          bgColor: 'bg-green-100',
          borderColor: 'border-green-300',
          textColor: 'text-green-700',
          icon: '✓'
        };
      case 'warning':
        return {
          bgColor: 'bg-yellow-100',
          borderColor: 'border-yellow-300',
          textColor: 'text-yellow-700',
          icon: '⚠'
        };
      case 'info':
        return {
          bgColor: 'bg-blue-100',
          borderColor: 'border-blue-300',
          textColor: 'text-blue-700',
          icon: 'ℹ'
        };
      case 'error':
      default:
        return {
          bgColor: 'bg-red-100',
          borderColor: 'border-red-300',
          textColor: 'text-red-700',
          icon: '✗'
        };
    }
  };

  const styles = getTypeStyles();

  return (
    <div
      className={`fixed top-4 right-4 z-50 ${styles.bgColor} ${styles.borderColor} ${styles.textColor} 
                 border-l-4 p-4 rounded-lg shadow-lg max-w-md w-full transition-all duration-300 ease-in-out
                 ${isVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-[-10px]'}`}
    >
      <div className="flex items-start">
        <div className="flex-shrink-0 mt-0.5 mr-3 text-xl">{styles.icon}</div>
        <div className="flex-grow">
          <p className="text-sm font-medium">{message}</p>
        </div>
        <button
          onClick={() => setIsVisible(false)}
          className="flex-shrink-0 ml-3 text-gray-400 hover:text-gray-600 transition-colors"
          aria-label="Close"
        >
          <span className="text-lg">×</span>
        </button>
      </div>
    </div>
  );
};

export default Notification;