import React, { useState, useEffect, useCallback } from 'react';
import { pointApi, clearRequestCache } from '../../../services/apiService';

interface PointGood {
  id: number;
  name: string;
  imageUrl: string;
  cost: number;
  stock: number;
  status: 'ON_SHELF' | 'OFF_SHELF';
  description: string;
  createdAt: string;
  updatedAt: string;
}

// API基础URL配置
// 使用相对路径让请求通过Vite代理，避免HTTPS证书问题
const API_BASE_URL = '';

interface PointOrder {
  id: string;
  userId: string;
  goodId: number;
  costSnapshot: number;
  status: 'PENDING' | 'COMPLETED';
  createdAt: string;
}

interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

interface GrowthMallProps {
  refreshTrigger?: number;
  onRedeemSuccess?: () => void;
}

const GrowthMall: React.FC<GrowthMallProps> = ({ refreshTrigger = 0, onRedeemSuccess }) => {
  const [activeTab, setActiveTab] = useState<'goods' | 'orders'>('goods');
  const [goods, setGoods] = useState<PointGood[]>([]);
  const [orders, setOrders] = useState<PointOrder[]>([]);
  const [pointBalance, setPointBalance] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedGood, setSelectedGood] = useState<PointGood | null>(null);
  const [showConfirmDialog, setShowConfirmDialog] = useState(false);
  
  // 成功提示弹窗状态
  const [showSuccessDialog, setShowSuccessDialog] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');
  
  // 分页状态
  const [pagination, setPagination] = useState<Pagination>({
    page: 1,
    limit: 6,
    total: 0,
    totalPages: 0
  });

  // 获取商品列表（支持分页）
  const fetchGoods = useCallback(async (page: number = 1) => {
    try {
      setLoading(true);
      // 清除缓存，确保获取最新数据
      clearRequestCache('/points/goods');
      
      const goodsData = await pointApi.getGoods(page, 6);
      
      if (goodsData?.goods) {
        setGoods(goodsData.goods);
        setPagination(goodsData.pagination || {
          page,
          limit: 6,
          total: goodsData.goods.length,
          totalPages: Math.ceil(goodsData.goods.length / 6)
        });
      } else {
        setGoods([]);
      }
    } catch (err) {
      console.error('Failed to fetch goods:', err);
      setError('获取商品列表失败，请重试');
    } finally {
      setLoading(false);
    }
  }, []);

  // 获取积分余额
  const fetchBalance = useCallback(async () => {
    try {
      const balanceData = await pointApi.getPointBalance();
      setPointBalance(balanceData?.balance ?? 0);
    } catch (err) {
      console.error('Failed to fetch balance:', err);
    }
  }, []);

  // 获取订单列表
  const fetchOrders = useCallback(async () => {
    try {
      clearRequestCache('/points/orders');
      const ordersData = await pointApi.getOrders();
      setOrders(ordersData?.orders ?? []);
    } catch (err) {
      console.error('Failed to fetch orders:', err);
    }
  }, []);

  // 组件挂载和刷新触发时获取数据
  useEffect(() => {
    if (activeTab === 'goods') {
      fetchGoods(pagination.page);
      fetchBalance();
    } else {
      fetchOrders();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, refreshTrigger, pagination.page]);

  // 切换标签时触发刷新
  const handleTabChange = (tab: 'goods' | 'orders') => {
    setActiveTab(tab);
    if (tab === 'goods') {
      setPagination(prev => ({ ...prev, page: 1 }));
    }
  };

  // 页码切换
  const handlePageChange = (newPage: number) => {
    if (newPage >= 1 && newPage <= pagination.totalPages) {
      setPagination(prev => ({ ...prev, page: newPage }));
    }
  };

  // Handle redeem button click
  const handleRedeemClick = (good: PointGood) => {
    setSelectedGood(good);
    setShowConfirmDialog(true);
  };

  // Handle confirm redemption
  const handleConfirmRedeem = async () => {
    if (!selectedGood) return;

    try {
      setLoading(true);
      const response = await pointApi.redeemGood(selectedGood.id);
      
      if (response.success) {
        // Update local state
        setPointBalance(response.data.balance);
        
        // 清除缓存
        clearRequestCache('/points/goods');
        clearRequestCache('/points/orders');
        clearRequestCache('/points/balance');
        clearRequestCache('/points/logs');
        
        // 立即刷新所有相关数据
        await Promise.all([
          fetchGoods(pagination.page),
          fetchOrders(),
          fetchBalance()
        ]);
        
        // Close confirm dialog
        setShowConfirmDialog(false);
        setSelectedGood(null);
        
        // Show success dialog
        setSuccessMessage(`成功兑换 "${selectedGood.name}"，消耗 ${selectedGood.cost} 积分\n当前余额: ${response.data.balance} 积分`);
        setShowSuccessDialog(true);
        
        // 通知父组件刷新
        if (onRedeemSuccess) {
          onRedeemSuccess();
        }
      } else {
        setError(response.error || '兑换失败，请重试');
      }
    } catch (err: any) {
      console.error('Failed to redeem good:', err);
      setError(err?.message || '兑换失败，请重试');
    } finally {
      setLoading(false);
    }
  };

  // 格式化发布时间
  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    });
  };

  if (loading && goods.length === 0) {
    return (
      <div className="flex items-center justify-center h-64" style={{ color: 'var(--text-muted)' }}>
        <p>加载中...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center justify-center h-64" style={{ color: '#dc2626' }}>
        <p>{error}</p>
      </div>
    );
  }

  return (
    <div>
      {/* Mall Tabs */}
      <div className="border-b mb-6" style={{ borderColor: 'rgba(196, 30, 58, 0.1)' }}>
        <ul className="flex space-x-8">
          <li>
            <button
              onClick={() => handleTabChange('goods')}
              className="px-1 py-4 text-sm font-medium border-b-2 transition-colors"
              style={activeTab === 'goods' ? { borderColor: '#c41e3a', color: '#c41e3a' } : { borderColor: 'transparent', color: 'var(--text-muted)' }}
            >
              商品列表
            </button>
          </li>
          <li>
            <button
              onClick={() => handleTabChange('orders')}
              className="px-1 py-4 text-sm font-medium border-b-2 transition-colors"
              style={activeTab === 'orders' ? { borderColor: '#c41e3a', color: '#c41e3a' } : { borderColor: 'transparent', color: 'var(--text-muted)' }}
            >
              我的兑换
            </button>
          </li>
        </ul>
      </div>

      {/* Mall Content */}
      {activeTab === 'goods' ? (
        <div>
          {/* Goods Grid */}
          {goods.length === 0 ? (
            <div className="text-center py-12" style={{ color: 'var(--text-muted)' }}>
              <i className="fas fa-shopping-cart text-4xl mb-2 opacity-50"></i>
              <p>暂无商品</p>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {goods.map((good) => (
                  <div key={good.id} className="bg-white border rounded-xl shadow-md overflow-hidden hover:shadow-lg transition-shadow flex flex-col h-[440px]" style={{ borderColor: 'rgba(196, 30, 58, 0.08)' }}>
                    {/* Product Image - 固定高度 200px */}
                    <div className="h-[200px] flex items-center justify-center overflow-hidden flex-shrink-0" style={{ backgroundColor: 'var(--bg-primary)' }}>
                      <img
                        src={good.imageUrl ? `${API_BASE_URL}${good.imageUrl}` : '/default-product.png'}
                        alt={good.name}
                        className="w-full h-full object-cover"
                        onError={(e) => {
                          const target = e.target as HTMLImageElement;
                          console.error('Image failed to load:', target.src);
                          // 防止无限循环：如果已经是默认图片则不再处理
                          if (target.src.includes('/default-product.png')) {
                            return;
                          }
                          target.src = '/default-product.png';
                          target.alt = '商品图片';
                        }}
                      />
                    </div>
                    
                    {/* Product Info - 固定高度布局 */}
                    <div className="p-4 flex flex-col flex-1">
                      {/* 商品名称 - 固定高度 */}
                      <h3 className="text-lg font-semibold h-[28px] leading-[28px] truncate" style={{ color: 'var(--text-primary)' }}>{good.name}</h3>
                      
                      {/* 发布时间 */}
                      <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
                        发布时间: {formatDate(good.createdAt)}
                      </p>
                      
                      {/* 积分和库存 - 固定高度 */}
                      <div className="flex justify-between items-center h-[32px] mt-2">
                        <span className="text-xl font-bold" style={{ color: '#c41e3a' }}>{good.cost} 积分</span>
                        <span className="text-sm font-medium" style={{ color: good.stock > 0 ? '#16a34a' : '#dc2626' }}>
                          库存: {good.stock}
                        </span>
                      </div>
                      
                      {/* 商品描述 - 固定两行高度 */}
                      <p className="text-sm mt-2 h-[40px] line-clamp-2 overflow-hidden" style={{ color: 'var(--text-secondary)' }}>{good.description || ' '}</p>
                      
                      {/* Redeem Button - 固定在底部 */}
                      <div className="mt-auto pt-3">
                        <button
                          onClick={() => handleRedeemClick(good)}
                          disabled={good.stock === 0 || pointBalance < good.cost}
                          className="w-full py-2 px-4 rounded-full font-medium transition-all disabled:cursor-not-allowed"
                          style={good.stock === 0 || pointBalance < good.cost
                            ? { backgroundColor: 'var(--bg-tertiary)', color: 'var(--text-muted)' }
                            : { background: 'linear-gradient(135deg, #f8f4f4 0%, #fdf8f8 100%)', color: '#c41e3a', border: '1px solid #e8d5d5', boxShadow: '0 2px 8px rgba(196, 30, 58, 0.1)' }}
                          title={good.stock === 0 ? '已抢光' : pointBalance < good.cost ? `还差${good.cost - pointBalance}分` : '立即兑换'}
                        >
                          {good.stock === 0 
                            ? '已抢光' 
                            : pointBalance < good.cost 
                              ? `还差${good.cost - pointBalance}分` 
                              : '立即兑换'}
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              
              {/* Pagination */}
              {pagination.totalPages > 1 && (
                <div className="flex justify-center items-center mt-8 space-x-2">
                  <button
                    onClick={() => handlePageChange(pagination.page - 1)}
                    disabled={pagination.page === 1}
                    className="px-4 py-2 rounded-full font-medium transition-all disabled:cursor-not-allowed"
                    style={pagination.page === 1
                      ? { backgroundColor: 'var(--bg-tertiary)', color: 'var(--text-muted)' }
                      : { backgroundColor: 'white', color: 'var(--text-secondary)', border: '1px solid rgba(196, 30, 58, 0.1)' }}
                  >
                    上一页
                  </button>
                  
                  <div className="flex space-x-1">
                    {Array.from({ length: pagination.totalPages }, (_, i) => i + 1).map((pageNum) => (
                      <button
                        key={pageNum}
                        onClick={() => handlePageChange(pageNum)}
                        className="w-10 h-10 rounded-full font-medium transition-all"
                        style={pagination.page === pageNum
                          ? { background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)', color: 'white' }
                          : { backgroundColor: 'white', color: 'var(--text-secondary)', border: '1px solid rgba(196, 30, 58, 0.1)' }}
                      >
                        {pageNum}
                      </button>
                    ))}
                  </div>
                  
                  <button
                    onClick={() => handlePageChange(pagination.page + 1)}
                    disabled={pagination.page === pagination.totalPages}
                    className="px-4 py-2 rounded-full font-medium transition-all disabled:cursor-not-allowed"
                    style={pagination.page === pagination.totalPages
                      ? { backgroundColor: 'var(--bg-tertiary)', color: 'var(--text-muted)' }
                      : { backgroundColor: 'white', color: 'var(--text-secondary)', border: '1px solid rgba(196, 30, 58, 0.1)' }}
                  >
                    下一页
                  </button>
                </div>
              )}
              
              {/* 分页信息 */}
              <div className="text-center mt-4 text-sm" style={{ color: 'var(--text-muted)' }}>
                共 {pagination.total} 件商品，第 {pagination.page}/{pagination.totalPages} 页
              </div>
            </>
          )}
        </div>
      ) : (
        <div>
          {/* Orders Table */}
          {orders.length === 0 ? (
            <div className="text-center py-12 text-gray-500">
              <i className="fas fa-box text-4xl mb-2 opacity-50"></i>
              <p>暂无兑换记录</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left bg-white border rounded-xl shadow-md" style={{ borderColor: 'rgba(196, 30, 58, 0.08)' }}>
                <thead>
                  <tr className="border-b" style={{ backgroundColor: 'var(--bg-primary)', borderColor: 'rgba(196, 30, 58, 0.08)' }}>
                    <th className="py-3 px-4 text-sm font-medium" style={{ color: 'var(--text-muted)' }}>订单号</th>
                    <th className="py-3 px-4 text-sm font-medium" style={{ color: 'var(--text-muted)' }}>商品</th>
                    <th className="py-3 px-4 text-sm font-medium" style={{ color: 'var(--text-muted)' }}>消耗积分</th>
                    <th className="py-3 px-4 text-sm font-medium" style={{ color: 'var(--text-muted)' }}>状态</th>
                    <th className="py-3 px-4 text-sm font-medium" style={{ color: 'var(--text-muted)' }}>兑换时间</th>
                  </tr>
                </thead>
                <tbody>
                  {orders.map((order) => {
                    const orderGood = goods.find(g => g.id === order.goodId);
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
                      <tr key={order.id} className="border-b" style={{ borderColor: 'rgba(196, 30, 58, 0.05)' }}>
                        <td className="py-4 px-4 text-sm" style={{ color: 'var(--text-secondary)' }}>
                          {order.id.slice(0, 8)}...{order.id.slice(-8)}
                        </td>
                        <td className="py-4 px-4 text-sm" style={{ color: 'var(--text-primary)' }}>
                          {orderGood?.name || '商品已删除'}
                        </td>
                        <td className="py-4 px-4 text-sm font-medium" style={{ color: '#dc2626' }}>
                          {order.costSnapshot}
                        </td>
                        <td className="py-4 px-4">
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium" style={
                            order.status === 'COMPLETED'
                              ? { backgroundColor: 'rgba(34, 197, 94, 0.1)', color: '#16a34a' }
                              : { backgroundColor: 'rgba(245, 158, 11, 0.1)', color: '#d97706' }
                          }>
                            {order.status === 'COMPLETED' ? '已发放' : '待发放'}
                          </span>
                        </td>
                        <td className="py-4 px-4 text-sm" style={{ color: 'var(--text-muted)' }}>
                          {formatTime(order.createdAt)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Confirmation Dialog */}
      {showConfirmDialog && selectedGood && (
        <div className="fixed inset-0 flex items-center justify-center z-50" style={{ backgroundColor: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)' }}>
          <div className="bg-white rounded-xl p-6 max-w-md w-full" style={{ boxShadow: '0 24px 64px rgba(196, 30, 58, 0.15)' }}>
            <h3 className="text-lg font-semibold mb-4" style={{ color: 'var(--text-primary)' }}>确认兑换</h3>
            <p className="mb-6" style={{ color: 'var(--text-secondary)' }}>
              确定要消耗 <span className="font-bold" style={{ color: '#dc2626' }}>{selectedGood.cost} 积分</span> 兑换 <span className="font-bold" style={{ color: 'var(--text-primary)' }}>{selectedGood.name}</span> 吗？
            </p>
            <div className="flex justify-end space-x-4">
              <button
                onClick={() => {
                  setShowConfirmDialog(false);
                  setSelectedGood(null);
                }}
                className="px-4 py-2 text-sm font-medium rounded-lg transition-all"
                style={{ backgroundColor: 'var(--bg-tertiary)', color: 'var(--text-secondary)' }}
              >
                取消
              </button>
              <button
                onClick={handleConfirmRedeem}
                className="px-4 py-2 text-sm font-medium rounded-full transition-all"
                style={{ background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)', color: 'white' }}
              >
                确认兑换
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Success Dialog */}
      {showSuccessDialog && (
        <div className="fixed inset-0 flex items-center justify-center z-50" style={{ backgroundColor: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)' }}>
          <div className="bg-white rounded-xl p-6 max-w-md w-full" style={{ boxShadow: '0 24px 64px rgba(196, 30, 58, 0.15)' }}>
            <div className="text-center">
              <div className="w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4" style={{ backgroundColor: 'rgba(34, 197, 94, 0.1)' }}>
                <i className="fas fa-check text-2xl" style={{ color: '#16a34a' }}></i>
              </div>
              <h3 className="text-lg font-semibold mb-2" style={{ color: 'var(--text-primary)' }}>兑换成功</h3>
              <p className="mb-6 whitespace-pre-line" style={{ color: 'var(--text-secondary)' }}>{successMessage}</p>
              <button
                onClick={() => {
                  setShowSuccessDialog(false);
                  setSuccessMessage('');
                }}
                className="px-6 py-2 text-sm font-medium rounded-full transition-all"
                style={{ background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)', color: 'white' }}
              >
                确定
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default GrowthMall;
