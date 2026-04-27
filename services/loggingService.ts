import { systemLogApi } from './apiService';

// Log levels
export type LogLevel = 'DEBUG' | 'INFO' | 'WARN' | 'ERROR';

// Event types
export type EventType =
  | 'PAGE_VIEW'
  | 'PAGE_LEAVE'
  | 'TAB_SWITCH'
  | 'BUTTON_CLICK'
  | 'MENU_CLICK'
  | 'LINK_CLICK'
  | 'DROPDOWN_SELECT'
  | 'MODAL_OPEN'
  | 'MODAL_CLOSE'
  | 'FORM_SUBMIT'
  | 'FORM_CANCEL'
  | 'SEARCH'
  | 'FILTER_APPLY'
  | 'SORT_CHANGE'
  | 'PAGINATION_CHANGE'
  | 'DATA_REFRESH'
  | 'ERROR_OCCUR'
  | 'NETWORK_ERROR'
  | 'PERFORMANCE_ISSUE';

// Event metadata interface
export interface EventMetadata {
  // Page info
  pageUrl?: string;
  pageTitle?: string;
  referrer?: string;
  
  // Element info
  elementId?: string;
  elementName?: string;
  elementText?: string;
  elementType?: string;
  componentName?: string;
  
  // Action info
  action?: string;
  actionParams?: Record<string, any>;
  
  // Performance
  duration?: number;
  loadTime?: number;
  
  // Error info
  errorMessage?: string;
  errorStack?: string;
  errorCode?: string;
  
  // Additional context
  notes?: string;
  tags?: string[];
}

// Session info
interface SessionInfo {
  sessionId: string;
  startTime: number;
  pageViews: number;
  lastActivity: number;
}

// Generate unique session ID
function generateSessionId(): string {
  return `sess_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
}

// Get device info
function getDeviceInfo() {
  const ua = navigator.userAgent;
  
  // Browser detection
  let browser = 'Unknown';
  if (ua.includes('Chrome')) browser = 'Chrome';
  else if (ua.includes('Firefox')) browser = 'Firefox';
  else if (ua.includes('Safari') && !ua.includes('Chrome')) browser = 'Safari';
  else if (ua.includes('Edge')) browser = 'Edge';
  else if (ua.includes('Opera')) browser = 'Opera';
  
  // OS detection
  let os = 'Unknown';
  if (ua.includes('Windows')) os = 'Windows';
  else if (ua.includes('Mac')) os = 'MacOS';
  else if (ua.includes('Linux')) os = 'Linux';
  else if (ua.includes('Android')) os = 'Android';
  else if (ua.includes('iOS') || ua.includes('iPhone') || ua.includes('iPad')) os = 'iOS';
  
  // Device type
  let deviceType = 'Desktop';
  if (/Mobi|Android/i.test(ua)) deviceType = 'Mobile';
  else if (/Tablet|iPad/i.test(ua)) deviceType = 'Tablet';
  
  return {
    browser,
    os,
    deviceType,
    screenResolution: `${window.screen.width}x${window.screen.height}`,
    language: navigator.language,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  };
}

// Logging service class
class LoggingService {
  private session: SessionInfo;
  private buffer: any[] = [];
  private bufferSize = 10;
  private flushInterval = 30000; // 30 seconds
  private isEnabled = true;
  private userId: string | null = null;
  private username: string | null = null;
  private userRole: string | null = null;

  constructor() {
    this.session = {
      sessionId: generateSessionId(),
      startTime: Date.now(),
      pageViews: 0,
      lastActivity: Date.now(),
    };
    
    this.initFlushInterval();
    this.trackPageVisibility();
  }

  // Initialize flush interval
  private initFlushInterval() {
    setInterval(() => {
      this.flush();
    }, this.flushInterval);
  }

  // Track page visibility changes
  private trackPageVisibility() {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        this.flush();
      }
    });
  }

  // Set user info
  setUserInfo(userId: string, username: string, userRole: string) {
    this.userId = userId;
    this.username = username;
    this.userRole = userRole;
  }

  // Clear user info (on logout)
  clearUserInfo() {
    this.userId = null;
    this.username = null;
    this.userRole = null;
  }

  // Enable/disable logging
  setEnabled(enabled: boolean) {
    this.isEnabled = enabled;
  }

  // Log page view
  logPageView(pageUrl?: string, pageTitle?: string, metadata?: EventMetadata) {
    if (!this.isEnabled) return;

    this.session.pageViews++;
    this.session.lastActivity = Date.now();

    const deviceInfo = getDeviceInfo();
    
    this.sendLog({
      eventCategory: 'PAGE',
      operationType: 'PAGE_VIEW',
      operationDesc: `访问页面: ${pageTitle || document.title}`,
      metadata: {
        pageUrl: pageUrl || window.location.href,
        pageTitle: pageTitle || document.title,
        referrer: document.referrer,
        sessionId: this.session.sessionId,
        ...deviceInfo,
        ...metadata,
      },
    });
  }

  // Log page leave
  logPageLeave(pageUrl?: string, pageTitle?: string, metadata?: EventMetadata) {
    if (!this.isEnabled) return;

    const duration = Date.now() - this.session.lastActivity;
    
    this.sendLog({
      eventCategory: 'PAGE',
      operationType: 'PAGE_LEAVE',
      operationDesc: `离开页面: ${pageTitle || document.title}`,
      metadata: {
        pageUrl: pageUrl || window.location.href,
        pageTitle: pageTitle || document.title,
        sessionId: this.session.sessionId,
        duration,
        ...metadata,
      },
    });
  }

  // Log tab switch
  logTabSwitch(fromTab: string, toTab: string, metadata?: EventMetadata) {
    if (!this.isEnabled) return;

    this.sendLog({
      eventCategory: 'PAGE',
      operationType: 'TAB_SWITCH',
      operationDesc: `切换标签: ${fromTab} -> ${toTab}`,
      metadata: {
        fromTab,
        toTab,
        pageUrl: window.location.href,
        ...metadata,
      },
    });
  }

  // Log button click
  logButtonClick(
    buttonId: string,
    buttonName: string,
    options?: {
      buttonText?: string;
      componentId?: string;
      componentType?: string;
      action?: string;
      eventParams?: Record<string, any>;
      metadata?: EventMetadata;
    }
  ) {
    if (!this.isEnabled) return;

    this.session.lastActivity = Date.now();

    this.sendLog({
      eventCategory: 'CLICK',
      operationType: 'BUTTON_CLICK',
      operationDesc: `点击按钮: ${buttonName}`,
      metadata: {
        buttonId,
        buttonName,
        buttonText: options?.buttonText,
        componentId: options?.componentId,
        componentType: options?.componentType,
        action: options?.action,
        pageUrl: window.location.href,
        eventParams: options?.eventParams,
        ...options?.metadata,
      },
    });
  }

  // Log menu click
  logMenuClick(menuId: string, menuName: string, metadata?: EventMetadata) {
    if (!this.isEnabled) return;

    this.sendLog({
      eventCategory: 'CLICK',
      operationType: 'MENU_CLICK',
      operationDesc: `点击菜单: ${menuName}`,
      metadata: {
        menuId,
        menuName,
        pageUrl: window.location.href,
        ...metadata,
      },
    });
  }

  // Log link click
  logLinkClick(linkId: string, linkText: string, href: string, metadata?: EventMetadata) {
    if (!this.isEnabled) return;

    this.sendLog({
      eventCategory: 'CLICK',
      operationType: 'LINK_CLICK',
      operationDesc: `点击链接: ${linkText}`,
      metadata: {
        linkId,
        linkText,
        href,
        pageUrl: window.location.href,
        ...metadata,
      },
    });
  }

  // Log modal open
  logModalOpen(modalId: string, modalName: string, metadata?: EventMetadata) {
    if (!this.isEnabled) return;

    this.sendLog({
      eventCategory: 'CLICK',
      operationType: 'MODAL_OPEN',
      operationDesc: `打开弹窗: ${modalName}`,
      metadata: {
        modalId,
        modalName,
        pageUrl: window.location.href,
        ...metadata,
      },
    });
  }

  // Log modal close
  logModalClose(modalId: string, modalName: string, metadata?: EventMetadata) {
    if (!this.isEnabled) return;

    this.sendLog({
      eventCategory: 'CLICK',
      operationType: 'MODAL_CLOSE',
      operationDesc: `关闭弹窗: ${modalName}`,
      metadata: {
        modalId,
        modalName,
        pageUrl: window.location.href,
        ...metadata,
      },
    });
  }

  // Log dropdown select
  logDropdownSelect(
    dropdownId: string,
    dropdownName: string,
    selectedValue: string,
    selectedLabel: string,
    metadata?: EventMetadata
  ) {
    if (!this.isEnabled) return;

    this.sendLog({
      eventCategory: 'CLICK',
      operationType: 'DROPDOWN_SELECT',
      operationDesc: `下拉选择: ${dropdownName} = ${selectedLabel}`,
      metadata: {
        dropdownId,
        dropdownName,
        selectedValue,
        selectedLabel,
        pageUrl: window.location.href,
        ...metadata,
      },
    });
  }

  // Log form submit
  logFormSubmit(formId: string, formName: string, metadata?: EventMetadata) {
    if (!this.isEnabled) return;

    this.sendLog({
      eventCategory: 'CLICK',
      operationType: 'FORM_SUBMIT',
      operationDesc: `提交表单: ${formName}`,
      metadata: {
        formId,
        formName,
        pageUrl: window.location.href,
        ...metadata,
      },
    });
  }

  // Log search
  logSearch(searchQuery: string, searchType?: string, resultsCount?: number, metadata?: EventMetadata) {
    if (!this.isEnabled) return;

    this.sendLog({
      eventCategory: 'CLICK',
      operationType: 'SEARCH',
      operationDesc: `搜索: ${searchQuery}`,
      metadata: {
        searchQuery,
        searchType,
        resultsCount,
        pageUrl: window.location.href,
        ...metadata,
      },
    });
  }

  // Log filter apply
  logFilterApply(filterName: string, filterValue: any, metadata?: EventMetadata) {
    if (!this.isEnabled) return;

    this.sendLog({
      eventCategory: 'CLICK',
      operationType: 'FILTER_APPLY',
      operationDesc: `应用筛选: ${filterName}`,
      metadata: {
        filterName,
        filterValue,
        pageUrl: window.location.href,
        ...metadata,
      },
    });
  }

  // Log error
  logError(
    error: Error,
    context?: string,
    metadata?: EventMetadata
  ) {
    if (!this.isEnabled) return;

    this.sendLog({
      eventCategory: 'OTHER',
      operationType: 'ERROR_OCCUR',
      operationDesc: `错误发生: ${context || error.message}`,
      status: 'FAILURE',
      errorMessage: error.message,
      errorCode: metadata?.errorCode,
      metadata: {
        errorStack: error.stack,
        context,
        pageUrl: window.location.href,
        ...metadata,
      },
    });
  }

  // Log performance issue
  logPerformanceIssue(
    issue: string,
    duration: number,
    threshold: number,
    metadata?: EventMetadata
  ) {
    if (!this.isEnabled) return;

    this.sendLog({
      eventCategory: 'OTHER',
      operationType: 'PERFORMANCE_ISSUE',
      operationDesc: `性能问题: ${issue}`,
      metadata: {
        issue,
        duration,
        threshold,
        exceededBy: duration - threshold,
        pageUrl: window.location.href,
        ...metadata,
      },
    });
  }

  // Log data modification (for frontend-initiated changes)
  logDataChange(
    operationType: string,
    entityType: string,
    entityId: string,
    entityName: string,
    options?: {
      oldValue?: object;
      newValue?: object;
      metadata?: EventMetadata;
    }
  ) {
    if (!this.isEnabled) return;

    this.sendLog({
      eventCategory: 'DATA',
      operationType: operationType as any,
      operationDesc: `数据操作: ${entityType} - ${entityName}`,
      targetId: entityId,
      targetType: entityType,
      targetName: entityName,
      oldValue: options?.oldValue,
      newValue: options?.newValue,
      metadata: {
        pageUrl: window.location.href,
        ...options?.metadata,
      },
    });
  }

  // Send log to server
  private sendLog(logData: any) {
    const logEntry = {
      ...logData,
      userId: this.userId,
      username: this.username,
      userRole: this.userRole,
      timestamp: new Date().toISOString(),
    };

    // Add to buffer
    this.buffer.push(logEntry);

    // Flush if buffer is full
    if (this.buffer.length >= this.bufferSize) {
      this.flush();
    }
  }

  // Flush buffer to server
  private async flush() {
    if (this.buffer.length === 0) return;

    const logsToSend = [...this.buffer];
    this.buffer = [];

    try {
      // Send logs to server via beacon API for reliability
      if (navigator.sendBeacon) {
        const blob = new Blob([JSON.stringify({ logs: logsToSend })], {
          type: 'application/json',
        });
        navigator.sendBeacon('/api/system-logs/batch', blob);
      } else {
        // Fallback to fetch
        await fetch('/api/system-logs/batch', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ logs: logsToSend }),
          keepalive: true,
        });
      }
    } catch (error) {
      console.error('Failed to send logs:', error);
      // Put logs back in buffer
      this.buffer.unshift(...logsToSend);
    }
  }

  // Get session info
  getSessionInfo(): SessionInfo {
    return { ...this.session };
  }

  // Track performance metrics
  trackPerformance() {
    if (!this.isEnabled) return;

    // Track page load time
    window.addEventListener('load', () => {
      setTimeout(() => {
        const timing = performance.timing;
        const loadTime = timing.loadEventEnd - timing.navigationStart;
        
        if (loadTime > 3000) {
          this.logPerformanceIssue('页面加载时间过长', loadTime, 3000);
        }

        this.sendLog({
          eventCategory: 'PAGE',
          operationType: 'PAGE_VIEW',
          operationDesc: '页面性能指标',
          metadata: {
            pageUrl: window.location.href,
            loadTime,
            domReady: timing.domContentLoadedEventEnd - timing.navigationStart,
            firstPaint: this.getFirstPaint(),
          },
        });
      }, 0);
    });
  }

  // Get first paint time
  private getFirstPaint(): number | null {
    const paintEntries = performance.getEntriesByType('paint');
    const firstPaint = paintEntries.find(entry => entry.name === 'first-contentful-paint');
    return firstPaint ? firstPaint.startTime : null;
  }
}

// Create singleton instance
export const loggingService = new LoggingService();

// React hook for logging
export function useLogging() {
  return {
    logPageView: (pageUrl?: string, pageTitle?: string, metadata?: EventMetadata) =>
      loggingService.logPageView(pageUrl, pageTitle, metadata),
    logPageLeave: (pageUrl?: string, pageTitle?: string, metadata?: EventMetadata) =>
      loggingService.logPageLeave(pageUrl, pageTitle, metadata),
    logTabSwitch: (fromTab: string, toTab: string, metadata?: EventMetadata) =>
      loggingService.logTabSwitch(fromTab, toTab, metadata),
    logButtonClick: (
      buttonId: string,
      buttonName: string,
      options?: Parameters<typeof loggingService.logButtonClick>[2]
    ) => loggingService.logButtonClick(buttonId, buttonName, options),
    logMenuClick: (menuId: string, menuName: string, metadata?: EventMetadata) =>
      loggingService.logMenuClick(menuId, menuName, metadata),
    logLinkClick: (linkId: string, linkText: string, href: string, metadata?: EventMetadata) =>
      loggingService.logLinkClick(linkId, linkText, href, metadata),
    logModalOpen: (modalId: string, modalName: string, metadata?: EventMetadata) =>
      loggingService.logModalOpen(modalId, modalName, metadata),
    logModalClose: (modalId: string, modalName: string, metadata?: EventMetadata) =>
      loggingService.logModalClose(modalId, modalName, metadata),
    logDropdownSelect: (
      dropdownId: string,
      dropdownName: string,
      selectedValue: string,
      selectedLabel: string,
      metadata?: EventMetadata
    ) => loggingService.logDropdownSelect(dropdownId, dropdownName, selectedValue, selectedLabel, metadata),
    logFormSubmit: (formId: string, formName: string, metadata?: EventMetadata) =>
      loggingService.logFormSubmit(formId, formName, metadata),
    logSearch: (searchQuery: string, searchType?: string, resultsCount?: number, metadata?: EventMetadata) =>
      loggingService.logSearch(searchQuery, searchType, resultsCount, metadata),
    logFilterApply: (filterName: string, filterValue: any, metadata?: EventMetadata) =>
      loggingService.logFilterApply(filterName, filterValue, metadata),
    logError: (error: Error, context?: string, metadata?: EventMetadata) =>
      loggingService.logError(error, context, metadata),
    logDataChange: (
      operationType: string,
      entityType: string,
      entityId: string,
      entityName: string,
      options?: Parameters<typeof loggingService.logDataChange>[4]
    ) => loggingService.logDataChange(operationType, entityType, entityId, entityName, options),
    setUserInfo: (userId: string, username: string, userRole: string) =>
      loggingService.setUserInfo(userId, username, userRole),
    clearUserInfo: () => loggingService.clearUserInfo(),
    getSessionInfo: () => loggingService.getSessionInfo(),
  };
}

export default loggingService;
