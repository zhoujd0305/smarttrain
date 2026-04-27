import React from 'react';
import { createRoot, Root } from 'react-dom/client';

// Toast 配置
interface ToastConfig {
  message: string;
  type: 'success' | 'error' | 'warning' | 'info';
  duration?: number;
}

// Toast 组件
const Toast: React.FC<ToastConfig & { onClose: () => void }> = ({
  message,
  type = 'info',
  duration = 3000,
  onClose
}) => {
  const [isVisible, setIsVisible] = React.useState(true);

  React.useEffect(() => {
    const timer = setTimeout(() => {
      setIsVisible(false);
      setTimeout(() => {
        onClose();
      }, 300);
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
          icon: 'fa-check-circle'
        };
      case 'warning':
        return {
          bgColor: 'bg-yellow-100',
          borderColor: 'border-yellow-300',
          textColor: 'text-yellow-700',
          icon: 'fa-exclamation-triangle'
        };
      case 'info':
        return {
          bgColor: 'bg-blue-100',
          borderColor: 'border-blue-300',
          textColor: 'text-blue-700',
          icon: 'fa-info-circle'
        };
      case 'error':
      default:
        return {
          bgColor: 'bg-red-100',
          borderColor: 'border-red-300',
          textColor: 'text-red-700',
          icon: 'fa-times-circle'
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
        <div className="flex-shrink-0 mt-0.5 mr-3">
          <i className={`fas ${styles.icon} text-xl`}></i>
        </div>
        <div className="flex-grow">
          <p className="text-sm font-medium">{message}</p>
        </div>
        <button
          onClick={() => setIsVisible(false)}
          className="flex-shrink-0 ml-3 text-gray-400 hover:text-gray-600 transition-colors"
          aria-label="Close"
        >
          <i className="fas fa-times"></i>
        </button>
      </div>
    </div>
  );
};

// 显示 Toast 的函数
let toastContainer: HTMLDivElement | null = null;
const rootMap = new WeakMap<HTMLElement, Root>();

export const showToast = (message: string, type: 'success' | 'error' | 'warning' | 'info' = 'info', duration: number = 3000) => {
  // 创建容器
  if (!toastContainer) {
    toastContainer = document.createElement('div');
    toastContainer.id = 'toast-container';
    document.body.appendChild(toastContainer);
  }

  // 创建 toast 元素
  const toastElement = document.createElement('div');
  toastContainer.appendChild(toastElement);

  // 创建 root 并渲染
  const root = createRoot(toastElement);
  rootMap.set(toastElement, root);

  // 渲染 Toast 组件
  const handleClose = () => {
    if (toastElement && toastContainer) {
      const root = rootMap.get(toastElement);
      if (root) {
        root.unmount();
        rootMap.delete(toastElement);
      }
      toastContainer.removeChild(toastElement);
    }
  };

  root.render(
    <Toast
      message={message}
      type={type}
      duration={duration}
      onClose={handleClose}
    />
  );
};

export default { showToast };
