import React, { useState, useRef } from 'react';
import { userApi } from '../../services/apiService';

interface AddUserModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  departments: string[];
}

interface UserFormData {
  name: string;
  email: string;
  password: string;
  department: string;
  role: 'EMPLOYEE' | 'ADMIN';
}

interface BatchResult {
  success: any[];
  failed: any[];
  total: number;
  successCount: number;
  failedCount: number;
}

const AddUserModal: React.FC<AddUserModalProps> = ({ isOpen, onClose, onSuccess, departments }) => {
  const [activeTab, setActiveTab] = useState<'single' | 'batch'>('single');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [batchResult, setBatchResult] = useState<BatchResult | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Single user form state
  const [singleForm, setSingleForm] = useState<UserFormData>({
    name: '',
    email: '',
    password: '',
    department: departments[1] || '管理部',
    role: 'EMPLOYEE'
  });

  // Batch upload state
  const [batchData, setBatchData] = useState<UserFormData[]>([]);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [isParsing, setIsParsing] = useState(false);

  // Form validation
  const validateSingleForm = (): string | null => {
    if (!singleForm.name.trim()) return '请输入用户名';
    if (!singleForm.email.trim()) return '请输入邮箱';
    if (!singleForm.password.trim()) return '请输入密码';
    
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(singleForm.email)) return '邮箱格式不正确';
    
    if (singleForm.password.length < 8) return '密码长度不能少于8位';
    
    return null;
  };

  // Handle single user submit
  const handleSingleSubmit = async () => {
    const validationError = validateSingleForm();
    if (validationError) {
      setError(validationError);
      return;
    }

    setIsLoading(true);
    setError(null);
    setSuccessMessage(null);

    try {
      await userApi.batchCreateUsers([singleForm]);
      setSuccessMessage('账号创建成功！');
      setSingleForm({
        name: '',
        email: '',
        password: '',
        department: departments[1] || '管理部',
        role: 'EMPLOYEE'
      });
      onSuccess();
      setTimeout(() => {
        onClose();
        setSuccessMessage(null);
      }, 1500);
    } catch (err: any) {
      setError(err.message || '创建账号失败，请重试');
    } finally {
      setIsLoading(false);
    }
  };

  // Parse CSV file
  const parseCSV = (content: string): UserFormData[] => {
    const lines = content.split('\n').filter(line => line.trim());
    const users: UserFormData[] = [];
    
    // Skip header row
    for (let i = 1; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;
      
      // Handle quoted fields and commas
      const fields: string[] = [];
      let field = '';
      let inQuotes = false;
      
      for (let j = 0; j < line.length; j++) {
        const char = line[j];
        if (char === '"') {
          inQuotes = !inQuotes;
        } else if (char === ',' && !inQuotes) {
          fields.push(field.trim());
          field = '';
        } else {
          field += char;
        }
      }
      fields.push(field.trim());
      
      if (fields.length >= 4) {
        users.push({
          name: fields[0],
          department: fields[1],
          email: fields[2],
          password: fields[3],
          role: (fields[4] as 'EMPLOYEE' | 'ADMIN') || 'EMPLOYEE'
        });
      }
    }
    
    return users;
  };

  // Handle file upload
  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setIsParsing(true);
    setError(null);
    setBatchResult(null);

    const reader = new FileReader();
    
    reader.onprogress = (e) => {
      if (e.lengthComputable) {
        setUploadProgress(Math.round((e.loaded / e.total) * 100));
      }
    };

    reader.onload = (e) => {
      try {
        const content = e.target?.result as string;
        const users = parseCSV(content);
        
        if (users.length === 0) {
          setError('文件中没有找到有效的用户数据，请检查文件格式');
          setBatchData([]);
        } else if (users.length > 100) {
          setError('单次最多支持导入100个用户');
          setBatchData([]);
        } else {
          setBatchData(users);
          setSuccessMessage(`成功解析 ${users.length} 个用户数据，请检查无误后提交`);
        }
      } catch (err) {
        setError('文件解析失败，请检查文件格式是否正确');
        setBatchData([]);
      } finally {
        setIsParsing(false);
        setUploadProgress(0);
      }
    };

    reader.onerror = () => {
      setError('文件读取失败，请重试');
      setIsParsing(false);
      setUploadProgress(0);
    };

    reader.readAsText(file);
  };

  // Handle batch submit
  const handleBatchSubmit = async () => {
    if (batchData.length === 0) {
      setError('请先上传文件');
      return;
    }

    setIsLoading(true);
    setError(null);
    setSuccessMessage(null);
    setBatchResult(null);

    try {
      const response = await userApi.batchCreateUsers(batchData);
      setBatchResult(response.results);
      
      if (response.results.failedCount === 0) {
        setSuccessMessage(`成功创建 ${response.results.successCount} 个账号！`);
        onSuccess();
        setTimeout(() => {
          onClose();
          setSuccessMessage(null);
          setBatchResult(null);
          setBatchData([]);
        }, 2000);
      } else if (response.results.successCount === 0) {
        setError('所有账号创建失败，请查看下方错误详情');
      } else {
        setSuccessMessage(`部分成功：创建 ${response.results.successCount} 个账号，${response.results.failedCount} 个失败`);
        onSuccess();
      }
    } catch (err: any) {
      setError(err.message || '批量创建失败，请重试');
    } finally {
      setIsLoading(false);
    }
  };

  // Download template
  const downloadTemplate = () => {
    const template = '用户名,部门,邮箱,密码,角色\n张三,财务部,zhangsan@example.com,Password123!,EMPLOYEE\n李四,市场部,lisi@example.com,Password123!,ADMIN';
    // Add BOM for Excel UTF-8 support
    const BOM = '\uFEFF';
    const blob = new Blob([BOM + template], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = '用户导入模板.csv';
    link.click();
  };

  // Generate random password
  const generatePassword = () => {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*';
    let password = '';
    for (let i = 0; i < 12; i++) {
      password += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setSingleForm({ ...singleForm, password });
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 flex items-center justify-center z-50 animate-fade-in" style={{ backgroundColor: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)' }}>
      <div className="bg-white rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-hidden" style={{ boxShadow: '0 24px 64px rgba(196, 30, 58, 0.15)' }}>
        {/* Header */}
        <div className="flex justify-between items-center p-6" style={{ borderBottom: '1px solid rgba(196, 30, 58, 0.1)' }}>
          <h3 className="text-lg font-semibold" style={{ color: '#2d1810', fontFamily: 'Playfair Display, Noto Sans SC, serif' }}>新增账号</h3>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full flex items-center justify-center transition-all"
            style={{ backgroundColor: 'rgba(196, 30, 58, 0.08)', color: '#8b6b6b' }}
            onMouseEnter={(e) => {
              e.currentTarget.style.backgroundColor = 'rgba(196, 30, 58, 0.15)';
              e.currentTarget.style.color = '#c41e3a';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = 'rgba(196, 30, 58, 0.08)';
              e.currentTarget.style.color = '#8b6b6b';
            }}
          >
            <i className="fas fa-times"></i>
          </button>
        </div>

        {/* Tabs */}
        <div className="flex" style={{ borderBottom: '1px solid rgba(196, 30, 58, 0.1)' }}>
          <button
            onClick={() => {
              setActiveTab('single');
              setError(null);
              setSuccessMessage(null);
              setBatchResult(null);
            }}
            className="flex-1 py-3 text-sm font-medium transition-all"
            style={{
              color: activeTab === 'single' ? '#c41e3a' : '#8b6b6b',
              borderBottom: activeTab === 'single' ? '2px solid #c41e3a' : '2px solid transparent'
            }}
            onMouseEnter={(e) => {
              if (activeTab !== 'single') {
                e.currentTarget.style.color = '#5c4033';
              }
            }}
            onMouseLeave={(e) => {
              if (activeTab !== 'single') {
                e.currentTarget.style.color = '#8b6b6b';
              }
            }}
          >
            <i className="fas fa-user mr-2"></i>单个添加
          </button>
          <button
            onClick={() => {
              setActiveTab('batch');
              setError(null);
              setSuccessMessage(null);
              setBatchResult(null);
            }}
            className="flex-1 py-3 text-sm font-medium transition-all"
            style={{
              color: activeTab === 'batch' ? '#c41e3a' : '#8b6b6b',
              borderBottom: activeTab === 'batch' ? '2px solid #c41e3a' : '2px solid transparent'
            }}
            onMouseEnter={(e) => {
              if (activeTab !== 'batch') {
                e.currentTarget.style.color = '#5c4033';
              }
            }}
            onMouseLeave={(e) => {
              if (activeTab !== 'batch') {
                e.currentTarget.style.color = '#8b6b6b';
              }
            }}
          >
            <i className="fas fa-users mr-2"></i>批量添加
          </button>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto max-h-[60vh]" style={{ backgroundColor: '#fdf8f8' }}>
          {/* Error Message */}
          {error && (
            <div className="mb-4 p-3 rounded-lg text-sm" style={{ backgroundColor: 'rgba(239, 68, 68, 0.08)', border: '1px solid rgba(239, 68, 68, 0.2)', color: '#ef4444' }}>
              <i className="fas fa-exclamation-circle mr-2"></i>
              {error}
            </div>
          )}

          {/* Success Message */}
          {successMessage && (
            <div className="mb-4 p-3 rounded-lg text-sm" style={{ backgroundColor: 'rgba(22, 163, 74, 0.08)', border: '1px solid rgba(22, 163, 74, 0.2)', color: '#16a34a' }}>
              <i className="fas fa-check-circle mr-2"></i>
              {successMessage}
            </div>
          )}

          {activeTab === 'single' ? (
            /* Single User Form */
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1" style={{ color: '#5c4033' }}>
                  用户名 <span style={{ color: '#c41e3a' }}>*</span>
                </label>
                <input
                  type="text"
                  value={singleForm.name}
                  onChange={(e) => setSingleForm({ ...singleForm, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg text-sm outline-none transition-all"
                  style={{ border: '1px solid rgba(196, 30, 58, 0.1)', backgroundColor: 'white', color: '#2d1810' }}
                  onFocus={(e) => {
                    e.currentTarget.style.borderColor = '#c41e3a';
                    e.currentTarget.style.boxShadow = '0 0 0 3px rgba(196, 30, 58, 0.1)';
                  }}
                  onBlur={(e) => {
                    e.currentTarget.style.borderColor = 'rgba(196, 30, 58, 0.1)';
                    e.currentTarget.style.boxShadow = 'none';
                  }}
                  placeholder="请输入用户名"
                />
              </div>

              <div>
                <label className="block text-sm font-medium mb-1" style={{ color: '#5c4033' }}>
                  部门 <span style={{ color: '#c41e3a' }}>*</span>
                </label>
                <select
                  value={singleForm.department}
                  onChange={(e) => setSingleForm({ ...singleForm, department: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg text-sm outline-none transition-all"
                  style={{ border: '1px solid rgba(196, 30, 58, 0.1)', backgroundColor: 'white', color: '#2d1810' }}
                  onFocus={(e) => {
                    e.currentTarget.style.borderColor = '#c41e3a';
                    e.currentTarget.style.boxShadow = '0 0 0 3px rgba(196, 30, 58, 0.1)';
                  }}
                  onBlur={(e) => {
                    e.currentTarget.style.borderColor = 'rgba(196, 30, 58, 0.1)';
                    e.currentTarget.style.boxShadow = 'none';
                  }}
                >
                  {departments.filter(d => d !== 'All').map(dept => (
                    <option key={dept} value={dept}>{dept}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium mb-1" style={{ color: '#5c4033' }}>
                  邮箱 <span style={{ color: '#c41e3a' }}>*</span>
                </label>
                <input
                  type="email"
                  value={singleForm.email}
                  onChange={(e) => setSingleForm({ ...singleForm, email: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg text-sm outline-none transition-all"
                  style={{ border: '1px solid rgba(196, 30, 58, 0.1)', backgroundColor: 'white', color: '#2d1810' }}
                  onFocus={(e) => {
                    e.currentTarget.style.borderColor = '#c41e3a';
                    e.currentTarget.style.boxShadow = '0 0 0 3px rgba(196, 30, 58, 0.1)';
                  }}
                  onBlur={(e) => {
                    e.currentTarget.style.borderColor = 'rgba(196, 30, 58, 0.1)';
                    e.currentTarget.style.boxShadow = 'none';
                  }}
                  placeholder="请输入邮箱作为登录账号"
                />
              </div>

              <div>
                <label className="block text-sm font-medium mb-1" style={{ color: '#5c4033' }}>
                  密码 <span style={{ color: '#c41e3a' }}>*</span>
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={singleForm.password}
                    onChange={(e) => setSingleForm({ ...singleForm, password: e.target.value })}
                    className="flex-1 px-3 py-2 rounded-lg text-sm outline-none transition-all"
                    style={{ border: '1px solid rgba(196, 30, 58, 0.1)', backgroundColor: 'white', color: '#2d1810' }}
                    onFocus={(e) => {
                      e.currentTarget.style.borderColor = '#c41e3a';
                      e.currentTarget.style.boxShadow = '0 0 0 3px rgba(196, 30, 58, 0.1)';
                    }}
                    onBlur={(e) => {
                      e.currentTarget.style.borderColor = 'rgba(196, 30, 58, 0.1)';
                      e.currentTarget.style.boxShadow = 'none';
                    }}
                    placeholder="密码长度不少于8位"
                  />
                  <button
                    onClick={generatePassword}
                    className="px-3 py-2 rounded-lg text-sm transition-all"
                    style={{ backgroundColor: 'rgba(196, 30, 58, 0.08)', color: '#c41e3a' }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.backgroundColor = 'rgba(196, 30, 58, 0.15)';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.backgroundColor = 'rgba(196, 30, 58, 0.08)';
                    }}
                    title="生成随机密码"
                  >
                    <i className="fas fa-key"></i>
                  </button>
                </div>
                <p className="mt-1 text-xs" style={{ color: '#8b6b6b' }}>
                  密码长度不少于8位，建议包含大小写字母、数字和特殊符号
                </p>
              </div>

              <div>
                <label className="block text-sm font-medium mb-1" style={{ color: '#5c4033' }}>
                  角色 <span style={{ color: '#c41e3a' }}>*</span>
                </label>
                <select
                  value={singleForm.role}
                  onChange={(e) => setSingleForm({ ...singleForm, role: e.target.value as 'EMPLOYEE' | 'ADMIN' })}
                  className="w-full px-3 py-2 rounded-lg text-sm outline-none transition-all"
                  style={{ border: '1px solid rgba(196, 30, 58, 0.1)', backgroundColor: 'white', color: '#2d1810' }}
                  onFocus={(e) => {
                    e.currentTarget.style.borderColor = '#c41e3a';
                    e.currentTarget.style.boxShadow = '0 0 0 3px rgba(196, 30, 58, 0.1)';
                  }}
                  onBlur={(e) => {
                    e.currentTarget.style.borderColor = 'rgba(196, 30, 58, 0.1)';
                    e.currentTarget.style.boxShadow = 'none';
                  }}
                >
                  <option value="EMPLOYEE">普通学员</option>
                  <option value="ADMIN">培训管理员</option>
                </select>
              </div>
            </div>
          ) : (
            /* Batch Upload */
            <div className="space-y-4">
              <div className="flex justify-between items-center">
                <p className="text-sm" style={{ color: '#8b6b6b' }}>
                  支持上传 CSV 文件批量导入用户
                </p>
                <button
                  onClick={downloadTemplate}
                  className="text-sm flex items-center gap-1 transition-all"
                  style={{ color: '#c41e3a' }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.color = '#e85d75';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.color = '#c41e3a';
                  }}
                >
                  <i className="fas fa-download"></i>
                  下载模板
                </button>
              </div>

              <div className="border-2 border-dashed rounded-lg p-8 text-center transition-all" style={{ borderColor: 'rgba(196, 30, 58, 0.2)', backgroundColor: 'white' }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.borderColor = 'rgba(196, 30, 58, 0.4)';
                  e.currentTarget.style.backgroundColor = 'rgba(196, 30, 58, 0.02)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.borderColor = 'rgba(196, 30, 58, 0.2)';
                  e.currentTarget.style.backgroundColor = 'white';
                }}
              >
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleFileUpload}
                  accept=".csv,.txt"
                  className="hidden"
                />
                <button
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isParsing}
                  className="w-full py-4 transition-colors"
                  style={{ color: '#8b6b6b' }}
                >
                  {isParsing ? (
                    <div className="flex flex-col items-center">
                      <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 mb-2" style={{ borderColor: '#c41e3a' }}></div>
                      <span className="text-sm" style={{ color: '#5c4033' }}>解析中... {uploadProgress}%</span>
                    </div>
                  ) : (
                    <>
                      <i className="fas fa-cloud-upload-alt text-3xl mb-2" style={{ color: '#c41e3a' }}></i>
                      <p className="text-sm" style={{ color: '#5c4033' }}>点击上传文件</p>
                      <p className="text-xs mt-1" style={{ color: '#8b6b6b' }}>支持 CSV 格式，单次最多100条</p>
                    </>
                  )}
                </button>
              </div>

              {/* Parsed Data Preview */}
              {batchData.length > 0 && (
                <div className="mt-4">
                  <h4 className="text-sm font-medium mb-2" style={{ color: '#5c4033' }}>
                    数据预览 (共 {batchData.length} 条)
                  </h4>
                  <div className="max-h-48 overflow-auto rounded-lg" style={{ border: '1px solid rgba(196, 30, 58, 0.1)' }}>
                    <table className="w-full text-sm">
                      <thead className="sticky top-0" style={{ backgroundColor: '#fdf8f8' }}>
                        <tr>
                          <th className="px-3 py-2 text-left" style={{ color: '#5c4033' }}>用户名</th>
                          <th className="px-3 py-2 text-left" style={{ color: '#5c4033' }}>部门</th>
                          <th className="px-3 py-2 text-left" style={{ color: '#5c4033' }}>邮箱</th>
                          <th className="px-3 py-2 text-left" style={{ color: '#5c4033' }}>角色</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y" style={{ borderColor: 'rgba(196, 30, 58, 0.05)' }}>
                        {batchData.map((user, index) => (
                          <tr key={index} style={{ backgroundColor: 'white' }}>
                            <td className="px-3 py-2" style={{ color: '#2d1810' }}>{user.name}</td>
                            <td className="px-3 py-2" style={{ color: '#5c4033' }}>{user.department}</td>
                            <td className="px-3 py-2" style={{ color: '#5c4033' }}>{user.email}</td>
                            <td className="px-3 py-2">
                              <span className="text-xs" style={{ color: user.role === 'ADMIN' ? '#c41e3a' : '#5c4033' }}>
                                {user.role === 'ADMIN' ? '培训管理员' : '普通学员'}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Batch Result */}
              {batchResult && batchResult.failed.length > 0 && (
                <div className="mt-4">
                  <h4 className="text-sm font-medium mb-2" style={{ color: '#ef4444' }}>
                    <i className="fas fa-exclamation-triangle mr-1"></i>
                    失败详情 ({batchResult.failed.length} 条)
                  </h4>
                  <div className="max-h-48 overflow-auto rounded-lg" style={{ border: '1px solid rgba(239, 68, 68, 0.2)', backgroundColor: 'rgba(239, 68, 68, 0.02)' }}>
                    <table className="w-full text-sm">
                      <thead className="sticky top-0" style={{ backgroundColor: 'rgba(239, 68, 68, 0.08)' }}>
                        <tr>
                          <th className="px-3 py-2 text-left" style={{ color: '#5c4033' }}>行号</th>
                          <th className="px-3 py-2 text-left" style={{ color: '#5c4033' }}>邮箱</th>
                          <th className="px-3 py-2 text-left" style={{ color: '#5c4033' }}>错误原因</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y" style={{ borderColor: 'rgba(239, 68, 68, 0.1)' }}>
                        {batchResult.failed.map((item, index) => (
                          <tr key={index} style={{ backgroundColor: 'white' }}>
                            <td className="px-3 py-2" style={{ color: '#5c4033' }}>{item.index + 1}</td>
                            <td className="px-3 py-2" style={{ color: '#5c4033' }}>{item.data.email || '-'}</td>
                            <td className="px-3 py-2" style={{ color: '#ef4444' }}>{item.error}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex justify-end gap-3 p-6" style={{ borderTop: '1px solid rgba(196, 30, 58, 0.1)', backgroundColor: 'white' }}>
          <button
            onClick={onClose}
            className="px-5 py-2.5 rounded-full text-sm font-medium transition-all"
            style={{ border: '1px solid rgba(196, 30, 58, 0.1)', color: '#5c4033', backgroundColor: 'white' }}
            onMouseEnter={(e) => {
              e.currentTarget.style.borderColor = '#c41e3a';
              e.currentTarget.style.color = '#c41e3a';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.borderColor = 'rgba(196, 30, 58, 0.1)';
              e.currentTarget.style.color = '#5c4033';
            }}
          >
            取消
          </button>
          <button
            onClick={activeTab === 'single' ? handleSingleSubmit : handleBatchSubmit}
            disabled={isLoading || (activeTab === 'batch' && batchData.length === 0)}
            className="px-5 py-2.5 rounded-full text-sm font-medium transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
            style={{
              background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)',
              color: 'white',
              boxShadow: '0 4px 12px rgba(196, 30, 58, 0.3)'
            }}
            onMouseEnter={(e) => {
              if (!isLoading && !(activeTab === 'batch' && batchData.length === 0)) {
                e.currentTarget.style.boxShadow = '0 6px 16px rgba(196, 30, 58, 0.4)';
              }
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.boxShadow = '0 4px 12px rgba(196, 30, 58, 0.3)';
            }}
          >
            {isLoading ? (
              <>
                <div className="animate-spin rounded-full h-4 w-4 border-t-2 border-b-2 border-white"></div>
                <span>处理中...</span>
              </>
            ) : (
              <>
                <i className="fas fa-plus"></i>
                <span>{activeTab === 'single' ? '创建账号' : '批量创建'}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

export default AddUserModal;
