import React, { useState, useCallback, useEffect } from 'react';
import GrowthDashboard from './GrowthDashboard';
import GrowthMall from './GrowthMall';
import { pointApi } from '../../../services/apiService';

interface PointConfig {
  id: number;
  configType: string;
  configName: string;
  configValue: number;
  description: string;
}

const GrowthCenter: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'dashboard' | 'mall'>('dashboard');
  // 共享刷新触发器，用于兑换后刷新积分数据
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  // 积分规则弹窗状态
  const [showPointRules, setShowPointRules] = useState(false);
  const [pointConfigs, setPointConfigs] = useState<PointConfig[]>([]);
  const [isLoadingConfigs, setIsLoadingConfigs] = useState(false);

  // 触发刷新的回调函数
  const triggerRefresh = useCallback(() => {
    setRefreshTrigger(prev => prev + 1);
  }, []);

  // 加载积分配置
  const loadPointConfigs = useCallback(async () => {
    setIsLoadingConfigs(true);
    try {
      const response = await pointApi.getPointConfigs();
      setPointConfigs(response?.configs || []);
    } catch (error) {
      console.error('Failed to load point configs:', error);
      setPointConfigs([]);
    } finally {
      setIsLoadingConfigs(false);
    }
  }, []);

  // 打开积分规则弹窗时重新加载最新配置
  useEffect(() => {
    if (showPointRules) {
      loadPointConfigs();
    }
  }, [showPointRules, loadPointConfigs]);

  // 获取配置值的辅助函数
  const getConfigValue = (configType: string): number => {
    const config = pointConfigs.find(c => c.configType === configType);
    return config?.configValue || 0;
  };

  return (
    <div className="bg-white rounded-lg p-6" style={{ boxShadow: '0 2px 8px rgba(196, 30, 58, 0.06)', border: '1px solid rgba(196, 30, 58, 0.05)' }}>
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold" style={{ color: '#2d1810', fontFamily: 'Georgia, Cambria, Times New Roman, Times, serif' }}>成长中心</h1>
        <button
          onClick={() => setShowPointRules(true)}
          className="flex items-center gap-1 px-4 py-1.5 rounded-full font-medium transition-all hover:shadow-md"
          style={{
            background: 'linear-gradient(135deg, #f8f4f4 0%, #fdf8f8 100%)',
            color: '#c41e3a',
            border: '1px solid #e8d5d5',
            boxShadow: '0 2px 8px rgba(196, 30, 58, 0.1)',
            fontSize: '13px'
          }}
        >
          <svg xmlns="http://www.w3.org/2000/svg" className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" style={{ filter: 'none' }}>
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          积分规则
        </button>
      </div>
      
      {/* Tab Navigation */}
      <div className="border-b mb-6" style={{ borderColor: 'rgba(196, 30, 58, 0.1)' }}>
        <ul className="flex space-x-8">
          <li>
            <button
              onClick={() => setActiveTab('dashboard')}
              className={`px-1 py-4 text-sm font-medium border-b-2 transition-colors ${activeTab === 'dashboard' 
                ? '' 
                : ''}`}
              style={activeTab === 'dashboard' ? { borderColor: '#c41e3a', color: '#c41e3a' } : { borderColor: 'transparent', color: '#8b6b6b' }}
            >
              我的成长
            </button>
          </li>
          <li>
            <button
              onClick={() => setActiveTab('mall')}
              className={`px-1 py-4 text-sm font-medium border-b-2 transition-colors ${activeTab === 'mall' 
                ? '' 
                : ''}`}
              style={activeTab === 'mall' ? { borderColor: '#c41e3a', color: '#c41e3a' } : { borderColor: 'transparent', color: '#8b6b6b' }}
            >
              福利商城
            </button>
          </li>
        </ul>
      </div>

      {/* Tab Content */}
      {activeTab === 'dashboard' 
        ? <GrowthDashboard refreshTrigger={refreshTrigger} /> 
        : <GrowthMall refreshTrigger={refreshTrigger} onRedeemSuccess={triggerRefresh} />
      }

      {/* 积分规则弹窗 */}
      {showPointRules && (
        <div className="fixed inset-0 flex items-center justify-center z-50" style={{ backgroundColor: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)' }}>
          <div className="bg-white rounded-lg max-w-lg w-full mx-4 max-h-[80vh] overflow-hidden" style={{ boxShadow: '0 24px 64px rgba(196, 30, 58, 0.15)' }}>
            <div className="flex justify-between items-center px-6 py-4 border-b" style={{ borderColor: 'rgba(196, 30, 58, 0.1)' }}>
              <h2 className="text-lg font-semibold" style={{ color: '#2d1810' }}>积分规则说明</h2>
              <button
                onClick={() => setShowPointRules(false)}
                style={{ color: '#8b6b6b' }}
              >
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            
            <div className="px-6 py-4 overflow-y-auto max-h-[60vh]">
              {isLoadingConfigs ? (
                <div className="flex justify-center py-8">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2" style={{ borderColor: '#c41e3a' }}></div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="p-4 rounded-lg" style={{ backgroundColor: 'rgba(196, 30, 58, 0.04)' }}>
                    <h3 className="font-medium mb-2" style={{ color: '#c41e3a' }}>如何获得积分？</h3>
                    <p className="text-sm" style={{ color: '#5c4033' }}>用户可以通过完成学习任务、考试通过、发表评论等方式获得积分。</p>
                  </div>

                  <div>
                    <h3 className="font-medium mb-3" style={{ color: '#2d1810' }}>积分获得规则</h3>
                    <div className="space-y-3">
                      <div className="flex justify-between items-center p-3 rounded" style={{ backgroundColor: '#fdf8f8' }}>
                        <div>
                          <div className="font-medium" style={{ color: '#2d1810' }}>完成课程学习</div>
                          <div className="text-sm" style={{ color: '#8b6b6b' }}>课程学习进度达到100%</div>
                        </div>
                        <div className="text-lg font-semibold" style={{ color: '#16a34a' }}>
                          +{getConfigValue('COURSE_COMPLETE')} 积分
                        </div>
                      </div>

                      <div className="flex justify-between items-center p-3 rounded" style={{ backgroundColor: '#fdf8f8' }}>
                        <div>
                          <div className="font-medium" style={{ color: '#2d1810' }}>考试通过</div>
                          <div className="text-sm" style={{ color: '#8b6b6b' }}>
                            考试分数 ≥ 及格分数，获得 {getConfigValue('EXAM_PASS')} × (得分/100) 积分
                          </div>
                        </div>
                        <div className="text-lg font-semibold" style={{ color: '#16a34a' }}>
                          最高 +{getConfigValue('EXAM_PASS')} 积分
                        </div>
                      </div>

                      <div className="flex justify-between items-center p-3 rounded" style={{ backgroundColor: '#fdf8f8' }}>
                        <div>
                          <div className="font-medium" style={{ color: '#2d1810' }}>评论审核通过</div>
                          <div className="text-sm" style={{ color: '#8b6b6b' }}>发表100字以上评论且审核通过</div>
                        </div>
                        <div className="text-lg font-semibold" style={{ color: '#16a34a' }}>
                          +{getConfigValue('COMMENT_APPROVE')} 积分
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="border-t pt-4" style={{ borderColor: 'rgba(196, 30, 58, 0.1)' }}>
                    <h3 className="font-medium mb-2" style={{ color: '#2d1810' }}>积分使用规则</h3>
                    <ul className="text-sm space-y-1" style={{ color: '#5c4033' }}>
                      <li>• 积分可在福利商城兑换商品</li>
                      <li>• 积分不可转让给他人</li>
                      <li>• 积分有效期为一年</li>
                      <li>• 已发放的积分不会因课程/考试/评论删除而删除</li>
                    </ul>
                  </div>

                  <div className="border-t pt-4" style={{ borderColor: 'rgba(196, 30, 58, 0.1)' }}>
                    <h3 className="font-medium mb-2" style={{ color: '#2d1810' }}>注意事项</h3>
                    <ul className="text-sm space-y-1" style={{ color: '#5c4033' }}>
                      <li>• 每门课程、每场考试、每条评论只能获得一次积分</li>
                      <li>• 考试未通过时不会获得积分</li>
                      <li>• 评论字数不足100字时不会获得积分</li>
                      <li>• 积分配置由管理员设置，可能随时调整</li>
                    </ul>
                  </div>
                </div>
              )}
            </div>

            <div className="px-6 py-4 border-t" style={{ backgroundColor: '#fdf8f8', borderColor: 'rgba(196, 30, 58, 0.1)' }}>
              <button
                onClick={() => setShowPointRules(false)}
                className="w-full py-2 rounded-full font-medium transition-all hover:shadow-md"
                style={{
                  background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)',
                  color: 'white',
                  boxShadow: '0 2px 8px rgba(196, 30, 58, 0.1)'
                }}
              >
                我知道了
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default GrowthCenter;
