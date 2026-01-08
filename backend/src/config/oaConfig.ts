// OA同步配置
export const OA_CONFIG = {
  // OA系统用户API地址
  API_URL: 'http://oa.newbund31.com/api/cube/restful/interface/getModeDataPageList/ry',
  
  // OA系统部门API地址（固定）
  DEPARTMENT_API_URL: 'http://oa.newbund31.com/api/cube/restful/interface/getModeDataPageList/bm',
  
  // 系统标识，用于身份验证
  SYSTEM_ID: 'AI',
  
  // 授权密码，用于生成签名
  D_PASSWORD: 'weaver_oa_31',
  
  // 同步执行频率，cron表达式：每天凌晨1:00执行
  SYNC_INTERVAL: '0 1 * * *',
  
  // 默认密码
  DEFAULT_PASSWORD: 'default_password'
};
