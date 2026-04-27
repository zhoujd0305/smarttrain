import React, { useState, useEffect, useCallback } from 'react';
import LearningReportContent from './LearningReportContent';

interface LearningReportCardProps {
  reportId: string;
  learningReport: any;
  examDetails?: any;
  onRetry?: () => void;
}

const STORAGE_KEY_PREFIX = 'learning_report_card_expand_state_';

const LearningReportCard: React.FC<LearningReportCardProps> = ({
  reportId,
  learningReport,
  examDetails,
  onRetry
}) => {
  // 从 sessionStorage 读取保存的状态
  const getInitialExpandedState = useCallback(() => {
    try {
      const savedState = sessionStorage.getItem(`${STORAGE_KEY_PREFIX}${reportId}`);
      return savedState === 'true';
    } catch {
      return false;
    }
  }, [reportId]);

  const [isExpanded, setIsExpanded] = useState<boolean>(getInitialExpandedState);

  // 当展开状态改变时，保存到 sessionStorage
  useEffect(() => {
    try {
      sessionStorage.setItem(`${STORAGE_KEY_PREFIX}${reportId}`, String(isExpanded));
    } catch (e) {
      console.warn('Failed to save expand state to sessionStorage:', e);
    }
  }, [isExpanded, reportId]);

  const handleToggle = () => {
    setIsExpanded(!isExpanded);
  };

  // 如果没有学习报告数据，显示生成中状态
  if (!learningReport) {
    return (
      <div className="bg-blue-50 border border-blue-200 rounded-lg p-6">
        <div className="flex items-start gap-4">
          <div className="w-10 h-10 bg-blue-100 rounded-full flex items-center justify-center shrink-0">
            <div className="w-5 h-5 border-2 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
          </div>
          <div className="flex-1">
            <h4 className="font-semibold text-blue-800 mb-2">学习报告生成中</h4>
            <p className="text-blue-700 text-sm leading-relaxed mb-3">
              AI正在根据您的考试表现生成个性化学习报告，包含薄弱知识点分析、学习建议和学习计划。预计需要1-3分钟，请稍候...
            </p>
            <div className="flex items-center gap-2 text-xs text-blue-600">
              <i className="fas fa-sync-alt fa-spin"></i>
              <span>报告生成需要一定的时间，请稍后再来查看吧~</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-100 border-l-4 border-primary overflow-hidden">
      {/* 头部 - 始终显示 */}
      <div className="p-6">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-bold flex items-center gap-2">
            <i className="fas fa-robot text-primary"></i>
            AI学习报告
          </h3>
          
          {/* 展开/收起按钮 */}
          <button
            onClick={handleToggle}
            className="group flex items-center gap-2 px-4 py-2 
                       bg-blue-50 hover:bg-blue-100 text-blue-600 hover:text-blue-700
                       rounded-lg transition-all duration-200 ease-in-out
                       focus:outline-none focus:ring-2 focus:ring-blue-300 focus:ring-offset-2"
            aria-expanded={isExpanded}
            aria-label={isExpanded ? '收起内容' : '展开查看更多'}
          >
            <span className="font-medium text-sm">
              {isExpanded ? '收起' : '展开'}
            </span>
            <i
              className={`fas fa-chevron-down transition-transform duration-300 ease-in-out ${
                isExpanded ? 'rotate-180' : ''
              }`}
            ></i>
          </button>
        </div>
      </div>

      {/* 内容区域 - 可展开/收起 */}
      <div
        className={`overflow-hidden transition-all duration-300 ease-in-out ${
          isExpanded ? 'max-h-[5000px] opacity-100' : 'max-h-0 opacity-0'
        }`}
      >
        <div className="px-6 pb-6 space-y-6">
          {/* 考试情况分析 */}
          {learningReport.examAnalysis && (
            <div>
              <h4 className="font-semibold text-gray-800 mb-3 flex items-center gap-2">
                <i className="fas fa-chart-line text-green-500"></i>
                考试分析
              </h4>
              <div className="bg-gray-50 rounded-lg p-4 space-y-3">
                {learningReport.examAnalysis.overallAssessment && (
                  <div>
                    <span className="text-sm font-medium text-gray-600">整体评价：</span>
                    <p className="text-sm text-gray-700 mt-1">{learningReport.examAnalysis.overallAssessment}</p>
                  </div>
                )}
                {learningReport.examAnalysis.scoreAnalysis && (
                  <div>
                    <span className="text-sm font-medium text-gray-600">得分分析：</span>
                    <p className="text-sm text-gray-700 mt-1">{learningReport.examAnalysis.scoreAnalysis}</p>
                  </div>
                )}
                {learningReport.examAnalysis.accuracyAnalysis && (
                  <div>
                    <span className="text-sm font-medium text-gray-600">正确率分析：</span>
                    <p className="text-sm text-gray-700 mt-1">{learningReport.examAnalysis.accuracyAnalysis}</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 薄弱知识点 */}
          {learningReport.weakPoints && learningReport.weakPoints.length > 0 && (
            <div>
              <h4 className="font-semibold text-gray-800 mb-3 flex items-center gap-2">
                <i className="fas fa-exclamation-triangle text-orange-500"></i>
                薄弱知识点
              </h4>
              <div className="flex flex-wrap gap-2">
                {learningReport.weakPoints.map((point: string, index: number) => (
                  <span key={index} className="px-3 py-1.5 bg-orange-50 text-orange-700 text-sm rounded-full border border-orange-200">
                    {point}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* 掌握良好的知识点 */}
          {learningReport.strongPoints && learningReport.strongPoints.length > 0 && (
            <div>
              <h4 className="font-semibold text-gray-800 mb-3 flex items-center gap-2">
                <i className="fas fa-check-circle text-green-500"></i>
                掌握良好的知识点
              </h4>
              <div className="flex flex-wrap gap-2">
                {learningReport.strongPoints.map((point: string, index: number) => (
                  <span key={index} className="px-3 py-1.5 bg-green-50 text-green-700 text-sm rounded-full border border-green-200">
                    {point}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* 学习建议 */}
          {learningReport.learningSuggestions && (
            <div>
              <h4 className="font-semibold text-gray-800 mb-3 flex items-center gap-2">
                <i className="fas fa-lightbulb text-yellow-500"></i>
                学习建议
              </h4>
              <div className="space-y-3">
                {learningReport.learningSuggestions.immediateActions && learningReport.learningSuggestions.immediateActions.length > 0 && (
                  <div className="bg-blue-50 rounded-lg p-3">
                    <span className="text-sm font-medium text-blue-700">立即行动：</span>
                    <ul className="mt-2 space-y-1">
                      {learningReport.learningSuggestions.immediateActions.map((action: string, index: number) => (
                        <li key={index} className="text-sm text-blue-600 flex items-start gap-2">
                          <span className="text-blue-400 mt-1">•</span>
                          {action}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {learningReport.learningSuggestions.shortTermGoals && learningReport.learningSuggestions.shortTermGoals.length > 0 && (
                  <div className="bg-purple-50 rounded-lg p-3">
                    <span className="text-sm font-medium text-purple-700">短期目标（1-2周）：</span>
                    <ul className="mt-2 space-y-1">
                      {learningReport.learningSuggestions.shortTermGoals.map((goal: string, index: number) => (
                        <li key={index} className="text-sm text-purple-600 flex items-start gap-2">
                          <span className="text-purple-400 mt-1">•</span>
                          {goal}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 学习计划 */}
          {learningReport.learningPlan && (
            <div>
              <h4 className="font-semibold text-gray-800 mb-3 flex items-center gap-2">
                <i className="fas fa-calendar-alt text-primary"></i>
                学习计划
              </h4>
              <div className="space-y-3">
                {learningReport.learningPlan.phase1 && (
                  <div className="border-l-4 border-blue-400 pl-4 py-2">
                    <span className="text-sm font-semibold text-blue-700">{learningReport.learningPlan.phase1.duration}</span>
                    <p className="text-sm text-gray-600 mt-1">{learningReport.learningPlan.phase1.focus}</p>
                  </div>
                )}
                {learningReport.learningPlan.phase2 && (
                  <div className="border-l-4 border-purple-400 pl-4 py-2">
                    <span className="text-sm font-semibold text-purple-700">{learningReport.learningPlan.phase2.duration}</span>
                    <p className="text-sm text-gray-600 mt-1">{learningReport.learningPlan.phase2.focus}</p>
                  </div>
                )}
                {learningReport.learningPlan.phase3 && (
                  <div className="border-l-4 border-green-400 pl-4 py-2">
                    <span className="text-sm font-semibold text-green-700">{learningReport.learningPlan.phase3.duration}</span>
                    <p className="text-sm text-gray-600 mt-1">{learningReport.learningPlan.phase3.focus}</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 完整报告内容 */}
          {learningReport.reportContent && (
            <div className="pt-4 border-t border-gray-200">
              <h4 className="font-semibold text-gray-800 mb-3">完整报告</h4>
              <div className="bg-gray-50 rounded-xl p-6">
                <LearningReportContent
                  content={learningReport.reportContent}
                  reportId={reportId}
                  previewLines={3}
                  previewWords={150}
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 收起状态下的预览提示 */}
      {!isExpanded && (
        <div className="px-6 pb-4">
          <div className="flex items-center gap-2 text-sm text-gray-500 bg-gray-50 rounded-lg p-3">
            <i className="fas fa-info-circle text-gray-400"></i>
            <span>点击"展开"查看完整的考试分析、薄弱知识点、学习建议和学习计划</span>
          </div>
        </div>
      )}
    </div>
  );
};

export default LearningReportCard;
