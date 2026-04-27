import React, { useState, useEffect } from 'react';
import { pointApi, clearRequestCache } from '../../../services/apiService';

// 格式化积分数字，最多显示两位小数
const formatPoints = (value: number): string => {
  return Number(value.toFixed(2)).toString();
};

interface PointLog {
  id: string;
  type: 'EARN' | 'SPEND';
  amount: number;
  balanceSnapshot: number;
  sourceType: 'COURSE' | 'EXAM' | 'MALL' | 'COMMUNITY' | 'SYSTEM';
  sourceId: number | null;
  description: string;
  createdAt: string;
}

// 获取积分类型显示文本
const getPointTypeText = (type: 'EARN' | 'SPEND', sourceType: 'COURSE' | 'EXAM' | 'MALL' | 'COMMUNITY' | 'SYSTEM'): string => {
  if (type === 'EARN') {
    return '获得';
  }
  // SPEND 类型
  if (sourceType === 'SYSTEM') {
    return '扣除';
  }
  return '消费';
};

// 获取积分类型样式类
const getPointTypeClass = (type: 'EARN' | 'SPEND', sourceType: 'COURSE' | 'EXAM' | 'MALL' | 'COMMUNITY' | 'SYSTEM'): string => {
  if (type === 'EARN') {
    return 'bg-green-100 text-green-800';
  }
  // SPEND 类型
  if (sourceType === 'SYSTEM') {
    return 'bg-orange-100 text-orange-800';
  }
  return 'bg-red-100 text-red-800';
};

interface GrowthDashboardProps {
  refreshTrigger?: number;
}

const GrowthDashboard: React.FC<GrowthDashboardProps> = ({ refreshTrigger = 0 }) => {
  const [pointBalance, setPointBalance] = useState(0);
  const [pointLogs, setPointLogs] = useState<PointLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Calculate total earned and spent points
  const totalEarned = pointLogs
    .filter(log => log.type === 'EARN')
    .reduce((sum, log) => sum + log.amount, 0);

  const totalSpent = pointLogs
    .filter(log => log.type === 'SPEND')
    .reduce((sum, log) => sum + log.amount, 0);

  // Fetch point data on component mount and when refreshTrigger changes
  useEffect(() => {
    const fetchPointData = async () => {
      try {
        setLoading(true);
        setError(null);

        // 清除缓存，确保获取最新数据
        clearRequestCache('/points/balance');
        clearRequestCache('/points/logs');

        // Fetch point balance
        const balanceResponse = await pointApi.getPointBalance();
        setPointBalance(balanceResponse.balance || 0);

        // Fetch point logs
        const logsResponse = await pointApi.getPointLogs();
        setPointLogs(logsResponse.logs || []);
      } catch (err) {
        console.error('Failed to fetch point data:', err);
        setError('获取积分数据失败，请重试');
      } finally {
        setLoading(false);
      }
    };

    fetchPointData();
  }, [refreshTrigger]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64 text-gray-500">
        <p>加载中...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center justify-center h-64 text-red-500">
        <p>{error}</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Point Balance Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Current Balance Card */}
        <div className="rounded-xl p-6 text-white shadow-lg" style={{ background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)' }}>
          <h3 className="text-sm font-medium opacity-90 mb-2">当前积分余额</h3>
          <div className="flex items-baseline">
            <span className="text-4xl font-bold">{formatPoints(pointBalance)}</span>
            <span className="ml-2 text-lg opacity-80">积分</span>
          </div>
          <p className="mt-4 text-sm opacity-80">
            可用于兑换福利商城的商品
          </p>
        </div>

        {/* Total Earned Card */}
        <div className="bg-white border rounded-xl p-6 shadow-lg" style={{ borderColor: 'rgba(196, 30, 58, 0.1)', boxShadow: 'var(--shadow-sm)' }}>
          <h3 className="text-sm font-medium mb-2" style={{ color: 'var(--text-muted)' }}>累计获得积分</h3>
          <div className="flex items-baseline">
            <span className="text-4xl font-bold" style={{ color: '#16a34a' }}>{formatPoints(totalEarned)}</span>
            <span className="ml-2 text-lg" style={{ color: 'var(--text-muted)' }}>积分</span>
          </div>
          <p className="mt-4 text-sm" style={{ color: 'var(--text-muted)' }}>
            通过课程学习、考试通关和社区贡献获得
          </p>
        </div>

        {/* Total Spent Card */}
        <div className="bg-white border rounded-xl p-6 shadow-lg" style={{ borderColor: 'rgba(196, 30, 58, 0.1)', boxShadow: 'var(--shadow-sm)' }}>
          <h3 className="text-sm font-medium mb-2" style={{ color: 'var(--text-muted)' }}>累计消费积分</h3>
          <div className="flex items-baseline">
            <span className="text-4xl font-bold" style={{ color: '#dc2626' }}>{formatPoints(totalSpent)}</span>
            <span className="ml-2 text-lg" style={{ color: 'var(--text-muted)' }}>积分</span>
          </div>
          <p className="mt-4 text-sm" style={{ color: 'var(--text-muted)' }}>
            在福利商城兑换商品消耗
          </p>
        </div>
      </div>

      {/* Point Logs Table */}
      <div className="bg-white border rounded-xl shadow-lg" style={{ borderColor: 'rgba(196, 30, 58, 0.08)' }}>
        <div className="p-6">
          <h2 className="text-xl font-bold mb-4" style={{ color: 'var(--text-primary)' }}>积分明细</h2>
          
          {pointLogs.length === 0 ? (
            <div className="text-center py-12" style={{ color: 'var(--text-muted)' }}>
              <i className="fas fa-history text-4xl mb-2 opacity-50"></i>
              <p>暂无积分记录</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b" style={{ borderColor: 'rgba(196, 30, 58, 0.08)' }}>
                    <th className="py-3 px-4 text-sm font-medium" style={{ color: 'var(--text-muted)' }}>时间</th>
                    <th className="py-3 px-4 text-sm font-medium" style={{ color: 'var(--text-muted)' }}>描述</th>
                    <th className="py-3 px-4 text-sm font-medium" style={{ color: 'var(--text-muted)' }}>类型</th>
                    <th className="py-3 px-4 text-sm font-medium" style={{ color: 'var(--text-muted)' }}>积分变动</th>
                    <th className="py-3 px-4 text-sm font-medium" style={{ color: 'var(--text-muted)' }}>余额快照</th>
                  </tr>
                </thead>
                <tbody>
                  {pointLogs.map((log) => {
                    // 格式化时间 - 后端返回UTC时间，需要减去8小时得到北京时间
                    const formatTime = (dateString: string) => {
                      const date = new Date(dateString);
                      // 减去8小时（北京时间 = UTC+8）
                      const beijingTime = new Date(date.getTime() - 8 * 60 * 60 * 1000);
                      const year = beijingTime.getFullYear();
                      const month = String(beijingTime.getMonth() + 1).padStart(2, '0');
                      const day = String(beijingTime.getDate()).padStart(2, '0');
                      const hour = String(beijingTime.getHours()).padStart(2, '0');
                      const minute = String(beijingTime.getMinutes()).padStart(2, '0');
                      const second = String(beijingTime.getSeconds()).padStart(2, '0');
                      return `${year}/${month}/${day} ${hour}:${minute}:${second}`;
                    };
                    return (
                    <tr key={log.id} className="border-b" style={{ borderColor: 'rgba(196, 30, 58, 0.05)' }}>
                      <td className="py-4 px-4 text-sm" style={{ color: 'var(--text-muted)' }}>
                        {formatTime(log.createdAt)}
                      </td>
                      <td className="py-4 px-4 text-sm" style={{ color: 'var(--text-primary)' }}>
                        {log.description}
                      </td>
                      <td className="py-4 px-4">
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                          log.type === 'EARN' ? 'text-green-600' : log.sourceType === 'SYSTEM' ? 'text-orange-600' : 'text-red-600'
                        }`} style={{
                          backgroundColor: log.type === 'EARN' ? 'rgba(34, 197, 94, 0.1)' : log.sourceType === 'SYSTEM' ? 'rgba(249, 115, 22, 0.1)' : 'rgba(239, 68, 68, 0.1)'
                        }}>
                          {getPointTypeText(log.type, log.sourceType)}
                        </span>
                      </td>
                      <td className={`py-4 px-4 text-sm font-medium ${log.type === 'EARN'
                        ? 'text-green-600'
                        : log.sourceType === 'SYSTEM' ? 'text-orange-600' : 'text-red-600'}`}>
                        {log.type === 'EARN' ? '+' : '-'}{formatPoints(log.amount)}
                      </td>
                      <td className="py-4 px-4 text-sm" style={{ color: 'var(--text-secondary)' }}>
                        {formatPoints(log.balanceSnapshot)}
                      </td>
                    </tr>
                  );})}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default GrowthDashboard;