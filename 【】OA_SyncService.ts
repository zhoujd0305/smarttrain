import axios from 'axios';
import * as crypto from 'crypto';
import dayjs from 'dayjs';
import User from '../models/User';
import bcrypt from 'bcryptjs';
import { OA_CONFIG } from '../config/oaConfig';
import { getAvatarText } from '../utils/avatarUtils';

export class OASyncService {
  // 生成MD5签名
  private generateMd5Header() {
    // 将UTC时间转换为北京时间（UTC+8）
    const currentDateTime = dayjs().add(8, 'hour').format('YYYYMMDDHHmmss');
    
    console.log(`[OA SYNC] Current UTC Time: ${new Date().toISOString()}, Beijing Time: ${dayjs().add(8, 'hour').toISOString()}, Formatted: ${currentDateTime}`);
    
    // MD5 源字符串：系统标识 + 授权密码 + 当前时间
    const md5Source = `${OA_CONFIG.SYSTEM_ID}${OA_CONFIG.D_PASSWORD}${currentDateTime}`;
    
    // 计算 MD5 并转为小写
    const Md5 = crypto
      .createHash('md5')
      .update(md5Source)
      .digest('hex')
      .toLowerCase(); // 结果必须是小写
      
    console.log(`[OA SYNC] MD5 Generation: source=${md5Source}, result=${Md5}, datetime=${currentDateTime}`);
    
    return { currentDateTime, Md5 };
  }
  
  // 从OA系统拉取所有用户数据（支持分页）
  async fetchAllOAUsers() {
    const allUsers: any[] = []; // 存储所有页的用户数据
    let currentPage = 1;
    const PAGE_SIZE = 1000; // 每次请求拉取 1000 条，效率更高
    let hasMoreData = true;
    
    while (hasMoreData) {
      // 重新生成带有新时间的 MD5 头部
      const { currentDateTime, Md5 } = this.generateMd5Header();
      
      // 构造请求体：包含 header, operationinfo, mainTable 和查询参数
      const requestData = {
          header: {
              systemid: OA_CONFIG.SYSTEM_ID,
              currentDateTime: currentDateTime,
              Md5: Md5,
              feedbackLanguage: '1' 
          },
          operationinfo: {
              operator: '148',  // 使用用户提供的正确操作人ID
              operationDate: dayjs().add(8, 'hour').format('YYYY-MM-DD'),
              operationTime: dayjs().add(8, 'hour').format('HH:mm:ss')
          },
          // 添加mainTable节点，这是OA API必需的
          mainTable: {
              tableName: 'ry', // 人员表
              fields: '*' // 查询所有字段
          },
          // 业务查询参数
          query: {},
          // 分页参数：使用OA系统要求的pageInfo节点，参数名pageNo和pageSize
          pageInfo: {
              pageNo: currentPage.toString(), // 查询页码，确保参数是字符串
              pageSize: PAGE_SIZE.toString() // 每页数据数量，确保参数是字符串
          }
      };
      
      try {
          console.log(`[OA SYNC] --- 开始同步第 ${currentPage} 页数据 (pageSize: ${PAGE_SIZE}) ---`);
          
          // 请求体需要包装在 datajson 键值对中，且 Content-Type 为 x-www-form-urlencoded
          const response = await axios.post(
              OA_CONFIG.API_URL,
              `datajson=${encodeURIComponent(JSON.stringify(requestData))}`,
              {
                  headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
              }
          );
          
          const responseData = response.data;
          
          // 输出完整的响应数据，以便调试
          console.log(`[OA SYNC] OA API Response (Page ${currentPage}): Status=${response.status}, Data=${JSON.stringify(responseData, null, 2)}`);
          
          // 获取当前页的用户列表
          let currentPageUsers: any[] = [];
          
          if (responseData?.result) {
            try {
              // 解析result字段，因为它是一个JSON字符串
              const parsedResult = JSON.parse(responseData.result);
              console.log(`[OA SYNC] Parsed Result: ${JSON.stringify(parsedResult, null, 2)}`);
              
              // 从解析后的结果中提取用户数据
              if (Array.isArray(parsedResult)) {
                currentPageUsers = parsedResult.map(item => item.mainTable);
              }
            } catch (parseError) {
              console.error(`[OA SYNC] Failed to parse OA API result:`, parseError);
            }
          }
          
          console.log(`[OA SYNC] 成功获取第 ${currentPage} 页数据 ${currentPageUsers.length} 条。`);
          
          // 将当前页用户添加到总列表
          allUsers.push(...currentPageUsers);
          
          // 检查是否还有更多数据
          // 如果当前页用户数量小于PAGE_SIZE，说明已经是最后一页
          hasMoreData = currentPageUsers.length === PAGE_SIZE;
          
          // 进入下一页
          currentPage++;
          
      } catch (error) {
          console.error(`[OA SYNC] 拉取第 ${currentPage} 页数据失败，终止同步:`, error);
          // 如果某一页获取失败，停止循环，返回已获取的数据
          hasMoreData = false;
      }
    }
    
    console.log(`[OA SYNC] 所有分页数据拉取完成，总计用户 ${allUsers.length} 条。`);
    return allUsers;
  }
  
  // 同步用户数据到数据库
  async syncUsersToDatabase(oaUserList: any[], departmentMap: Map<string, string>) {
    console.log(`[OA SYNC] 开始同步 ${oaUserList.length} 条用户数据到数据库...`);
    
    let successCount = 0;
    let skippedCount = 0;
    let failedCount = 0;
    
    for (const oaUser of oaUserList) {
      // 提取用户数据，注意字段名与OA系统返回的一致
      const { id: oaId, loginid: oaLoginid, lastname, email, departmentid, sex, status } = oaUser;
      
      // 只同步状态为0、1、2、3的人员，其他状态的不同步
      const validStatuses = ['0', '1', '2', '3'];
      if (!validStatuses.includes(status)) {
          console.log(`[OA SYNC] Skipping user ${oaLoginid || oaId} with status ${status} (无效状态)`);
          skippedCount++;
          continue;
      }
      
      // 关键修改：OA系统的id=用户登录培训系统的loginid
      // 优先使用OA系统的id作为培训系统的loginid
      const actualLoginId = oaId;
      if (!actualLoginId) {
          console.log(`[OA SYNC] Skipping user with no OA id`);
          skippedCount++;
          continue;
      }

      // 状态转换
      const mappedStatus = status === '1' ? 'active' : 'active'; // 状态0和1都转为active

      try {
          // 使用部门映射表将departmentid转换为部门名称
          // 如果映射表中没有该departmentid，使用原始departmentid作为备用
          const departmentName = departmentMap.get(departmentid) || departmentid;
          
          // 1. 首先通过loginId查找用户
          let user = await User.findOne({ where: { loginId: actualLoginId } });
          
          // 2. 如果通过loginId找不到，尝试通过email查找（用于更新现有用户的loginId）
          if (!user && email) {
              user = await User.findOne({ where: { email } });
          }
          
          // 3. 如果用户存在，更新信息（但不修改email字段，避免重复）
          if (user) {
              // 更新用户信息，确保loginId始终是OA系统的id
              // 关键：不修改email字段，避免重复email错误
              await user.update({
                  name: lastname || user.name,
                  department: departmentName, // 使用映射后的部门名称
                  status: mappedStatus,
                  loginId: actualLoginId // 关键：更新现有用户的loginId为OA系统的id
                  // 不更新email字段，避免重复email错误
              });
              console.log(`[OA SYNC] Updated existing user: ${actualLoginId} (${lastname}), Department: ${departmentName}`);
              successCount++;
          } else {
              // 4. 用户不存在，创建新用户，确保email唯一性
              let uniqueEmail;
              
              // 如果OA提供了email，先检查是否已存在
              if (email) {
                  const existingUserWithEmail = await User.findOne({ where: { email } });
                  if (existingUserWithEmail) {
                      // 如果email已存在，生成带时间戳的唯一email
                      uniqueEmail = `user_${actualLoginId}_${Date.now()}@example.com`;
                  } else {
                      // 如果email不存在，直接使用
                      uniqueEmail = email;
                  }
              } else {
                  // 如果OA没有提供email，生成带时间戳的唯一email
                  uniqueEmail = `user_${actualLoginId}_${Date.now()}@example.com`;
              }
              
              // 使用create创建新用户
              const newUser = await User.create({
                  name: lastname || `user_${actualLoginId}`,
                  email: uniqueEmail,
                  department: departmentName, // 使用映射后的部门名称
                  loginId: actualLoginId, // 使用OA系统的id作为loginId
                  role: 'EMPLOYEE',
                  status: mappedStatus,
                  password: await bcrypt.hash('default_password', 10), // 默认密码
                  avatar: `https://ui-avatars.com/api/?name=${encodeURIComponent(getAvatarText(lastname || `user_${actualLoginId}`))}&background=random`
              });
              
              console.log(`[OA SYNC] Created new user: ${actualLoginId} (${lastname}) with email: ${uniqueEmail}, Department: ${departmentName}`);
              successCount++;
          }
      } catch (dbError) {
          console.error(`[OA SYNC] Failed to sync user ${actualLoginId}:`, dbError);
          
          // 处理重复email错误
          const sequelizeError = dbError as any;
          if (sequelizeError.name === 'SequelizeUniqueConstraintError' && 
              sequelizeError.fields && sequelizeError.fields.email) {
              console.log(`[OA SYNC] Duplicate email error for user ${actualLoginId}, generating unique email with timestamp...`);
              
              // 生成带时间戳和随机字符串的唯一email
              const timestamp = Date.now();
              const randomString = Math.random().toString(36).substring(2, 10);
              const uniqueEmail = `user_${actualLoginId}_${timestamp}_${randomString}@example.com`;
              
              // 使用部门映射表将departmentid转换为部门名称
              const departmentName = departmentMap.get(departmentid) || departmentid;
              
              try {
                  // 再次尝试创建新用户
                  const newUser = await User.create({
                      name: lastname || `user_${actualLoginId}`,
                      email: uniqueEmail,
                      department: departmentName, // 使用映射后的部门名称
                      loginId: actualLoginId,
                      role: 'EMPLOYEE',
                      status: mappedStatus,
                      password: await bcrypt.hash('default_password', 10),
                      avatar: `https://ui-avatars.com/api/?name=${encodeURIComponent(getAvatarText(lastname || `user_${actualLoginId}`))}&background=random`
                  });
                  
                  console.log(`[OA SYNC] Created new user with unique email: ${actualLoginId} (${lastname}), Department: ${departmentName}`);
                  successCount++;
              } catch (finalError) {
                  console.error(`[OA SYNC] Final attempt failed for user ${actualLoginId}:`, finalError);
                  failedCount++;
              }
          } else {
              failedCount++;
          }
      }
    }
    
    console.log(`[OA SYNC] 同步完成：成功 ${successCount} 条，跳过 ${skippedCount} 条，失败 ${failedCount} 条`);
  }
  
  // 从OA系统拉取所有部门数据（支持分页）
  async fetchAllOADepartments() {
    const allDepartments: any[] = []; // 存储所有页的部门数据
    let currentPage = 1;
    const PAGE_SIZE = 1000; // 每次请求拉取 1000 条，效率更高
    let hasMoreData = true;
    
    while (hasMoreData) {
      // 重新生成带有新时间的 MD5 头部
      const { currentDateTime, Md5 } = this.generateMd5Header();
      
      // 构造请求体：包含 header, operationinfo, mainTable 和分页参数
      const requestData = {
          header: {
              systemid: OA_CONFIG.SYSTEM_ID,
              currentDateTime: currentDateTime,
              Md5: Md5,
              feedbackLanguage: '1' 
          },
          operationinfo: {
              operator: '148',  // 使用用户提供的正确操作人ID
              operationDate: dayjs().add(8, 'hour').format('YYYY-MM-DD'),
              operationTime: dayjs().add(8, 'hour').format('HH:mm:ss')
          },
          // 添加mainTable节点，这是OA API必需的
          mainTable: {
              tableName: 'bm', // 部门表
              fields: '*' // 查询所有字段
          },
          // 业务查询参数
          query: {},
          // 分页参数：使用OA系统要求的pageInfo节点，参数名pageNo和pageSize
          pageInfo: {
              pageNo: currentPage.toString(), // 查询页码，确保参数是字符串
              pageSize: PAGE_SIZE.toString() // 每页数据数量，确保参数是字符串
          }
      };
      
      try {
          console.log(`[OA SYNC] --- 开始同步第 ${currentPage} 页部门数据 (pageSize: ${PAGE_SIZE}) ---`);
          
          // 请求体需要包装在 datajson 键值对中，且 Content-Type 为 x-www-form-urlencoded
          // 使用部门信息表的接口地址
          const response = await axios.post(
              'http://oa.newbund31.com/api/cube/restful/interface/getModeDataPageList/bm',
              `datajson=${encodeURIComponent(JSON.stringify(requestData))}`,
              {
                  headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
              }
          );
          
          const responseData = response.data;
          
          // 输出完整的响应数据，以便调试
          console.log(`[OA SYNC] OA Department API Response (Page ${currentPage}): Status=${response.status}, Data=${JSON.stringify(responseData, null, 2)}`);
          
          // 获取当前页的部门列表
          let currentPageDepartments: any[] = [];
          
          if (responseData?.result) {
            try {
              // 解析result字段，因为它是一个JSON字符串
              const parsedResult = JSON.parse(responseData.result);
              console.log(`[OA SYNC] Parsed Department Result: ${JSON.stringify(parsedResult, null, 2)}`);
              
              // 从解析后的结果中提取部门数据
              if (Array.isArray(parsedResult)) {
                currentPageDepartments = parsedResult.map(item => item.mainTable);
              }
            } catch (parseError) {
              console.error(`[OA SYNC] Failed to parse OA Department API result:`, parseError);
            }
          }
          
          console.log(`[OA SYNC] 成功获取第 ${currentPage} 页部门数据 ${currentPageDepartments.length} 条。`);
          
          // 将当前页部门添加到总列表
          allDepartments.push(...currentPageDepartments);
          
          // 检查是否还有更多数据
          // 如果当前页部门数量小于PAGE_SIZE，说明已经是最后一页
          hasMoreData = currentPageDepartments.length === PAGE_SIZE;
          
          // 进入下一页
          currentPage++;
          
      } catch (error) {
          console.error(`[OA SYNC] 拉取第 ${currentPage} 页部门数据失败，终止同步:`, error);
          // 如果某一页获取失败，停止循环，返回已获取的数据
          hasMoreData = false;
      }
    }
    
    console.log(`[OA SYNC] 所有部门分页数据拉取完成，总计部门 ${allDepartments.length} 条。`);
    return allDepartments;
  }

  // 主同步任务
  async mainSyncTask() {
    console.log('开始执行OA用户数据同步...');
    try {
        // 1. 先获取所有部门数据，建立departmentid到departmentname的映射
        console.log('[OA SYNC] 开始获取部门数据...');
        const departmentList = await this.fetchAllOADepartments();
        
        // 建立部门映射表：departmentid -> departmentname
        const departmentMap = new Map<string, string>();
        for (const dept of departmentList) {
          if (dept.id && dept.departmentname) {
            departmentMap.set(dept.id, dept.departmentname);
          }
        }
        console.log(`[OA SYNC] 建立部门映射表成功，共 ${departmentMap.size} 个部门`);
        
        // 2. 获取所有用户数据
        const userList = await this.fetchAllOAUsers();
        console.log(`从OA系统获取到 ${userList.length} 条用户数据`);
        
        // 3. 同步用户数据到数据库，传入部门映射表
        await this.syncUsersToDatabase(userList, departmentMap);
        console.log('OA用户数据同步完成！');
    } catch (error) {
        console.error('同步主任务失败:', error);
    }
  }
}
