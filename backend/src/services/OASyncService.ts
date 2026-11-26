import axios from 'axios';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import dayjs from 'dayjs';
import { OA_CONFIG } from '../config/oaConfig';
import User from '../models/User';
import Department from '../models/Department';
import sequelize from '../models';
import { Op } from 'sequelize';
import { generateAvatarUrl } from '../utils/nameProcessor';

class OASyncService {
  // 生成MD5签名
  private generateMd5Header() {
    // 使用服务器本地时间（服务器应设置为东八区时间）
    const currentDateTime = dayjs().format('YYYYMMDDHHmmss');
    const md5Source = `${OA_CONFIG.SYSTEM_ID}${OA_CONFIG.D_PASSWORD}${currentDateTime}`;
    const Md5 = crypto.createHash('md5').update(md5Source).digest('hex').toLowerCase();

    console.log(`[OA SYNC] 生成签名: SYSTEM_ID=${OA_CONFIG.SYSTEM_ID}, TIMESTAMP=${currentDateTime}, SIGN=${Md5}`);

    return { currentDateTime, Md5 };
  }

  // 从OA系统拉取所有部门数据（支持分页）
  async fetchAllOADepartments() {
    console.log('[OA SYNC] 开始获取部门数据...');
    const departmentList: any[] = [];
    let pageNo = 1;
    const pageSize = 1000;

    while (true) {
      const { currentDateTime, Md5 } = this.generateMd5Header();
      
      try {
        // 根据示例调整请求格式
        const requestData = {
          header: {
            systemid: OA_CONFIG.SYSTEM_ID,
            currentDateTime: currentDateTime,
            Md5: Md5
          },
          operationinfo: {
            operator: "148",
            type: 'search',
            model: 'bm'
          },
          mainTable: {
            id: ""
          },
          pageInfo: {
            pageNo: pageNo.toString(),
            pageSize: pageSize.toString()
          }
        };

        const response = await axios.post(
          OA_CONFIG.DEPARTMENT_API_URL,
          `datajson=${encodeURIComponent(JSON.stringify(requestData))}`,
          { headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }
        );

        console.log(`[OA SYNC] 部门API响应状态: ${response.status}`);
        console.log(`[OA SYNC] 部门API响应数据: ${JSON.stringify(response.data)}`);

        // OA系统返回的数据可能只有result字段，没有status字段
        if (response.data.result) {
          let resultData: any[] = [];
          try {
            resultData = JSON.parse(response.data.result);
            console.log(`[OA SYNC] 解析部门数据成功，共 ${resultData.length} 条`);
          } catch (parseError) {
            console.error(`[OA SYNC] 解析部门数据失败: ${parseError}`);
            console.error(`[OA SYNC] 原始result数据: ${response.data.result}`);
            pageNo++;
            continue;
          }

          if (resultData.length === 0) {
            break; // 没有更多数据
          }

          // 提取mainTable数据
          const deptData = resultData.map(item => item.mainTable);
          departmentList.push(...deptData);
          console.log(`[OA SYNC] 获取部门数据 - 第 ${pageNo} 页: ${deptData.length} 条`);

          if (deptData.length < pageSize) {
            break; // 已获取所有数据
          }
          pageNo++;
        } else {
          console.error(`[OA SYNC] 获取部门数据失败: 没有result字段`);
          break;
        }
      } catch (error) {
        console.error(`[OA SYNC] 请求部门API失败: ${error}`);
        break;
      }
    }

    console.log(`[OA SYNC] 部门数据获取完成，共 ${departmentList.length} 条`);
    return departmentList;
  }

  // 从OA系统拉取所有用户数据（支持分页）
  async fetchAllOAUsers() {
    console.log('[OA SYNC] 开始获取用户数据...');
    const userList: any[] = [];
    let pageNo = 1;
    const pageSize = 1000;

    while (true) {
      const { currentDateTime, Md5 } = this.generateMd5Header();
      
      try {
        // 根据示例调整请求格式
        const requestData = {
          header: {
            systemid: OA_CONFIG.SYSTEM_ID,
            currentDateTime: currentDateTime,
            Md5: Md5
          },
          operationinfo: {
            operator: "148",
            type: 'search',
            model: 'ry'
          },
          mainTable: {
            id: ""
          },
          pageInfo: {
            pageNo: pageNo.toString(),
            pageSize: pageSize.toString()
          }
        };

        const response = await axios.post(
          OA_CONFIG.API_URL,
          `datajson=${encodeURIComponent(JSON.stringify(requestData))}`,
          { headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }
        );

        console.log(`[OA SYNC] 用户API响应状态: ${response.status}`);
        console.log(`[OA SYNC] 用户API响应数据: ${JSON.stringify(response.data)}`);

        // OA系统返回的数据可能只有result字段，没有status字段
        if (response.data.result) {
          let resultData: any[] = [];
          try {
            resultData = JSON.parse(response.data.result);
            console.log(`[OA SYNC] 解析用户数据成功，共 ${resultData.length} 条`);
          } catch (parseError) {
            console.error(`[OA SYNC] 解析用户数据失败: ${parseError}`);
            console.error(`[OA SYNC] 原始result数据: ${response.data.result}`);
            pageNo++;
            continue;
          }

          if (resultData.length === 0) {
            break; // 没有更多数据
          }

          // 提取mainTable数据
          const userData = resultData.map(item => item.mainTable);
          userList.push(...userData);
          console.log(`[OA SYNC] 获取用户数据 - 第 ${pageNo} 页: ${userData.length} 条`);

          if (userData.length < pageSize) {
            break; // 已获取所有数据
          }
          pageNo++;
        } else {
          console.error(`[OA SYNC] 获取用户数据失败: 没有result字段`);
          break;
        }
      } catch (error) {
        console.error(`[OA SYNC] 请求用户API失败: ${error}`);
        break;
      }
    }

    console.log(`[OA SYNC] 用户数据获取完成，共 ${userList.length} 条`);
    return userList;
  }

  // 同步OA部门数据到数据库
  async syncDepartmentsToDatabase(oaDepartmentList: any[]) {
    console.log('[OA SYNC] 开始同步部门数据到数据库...');

    const transaction = await sequelize.transaction();

    try {
      const normalizedDepartments = oaDepartmentList
        .map((department: any) => ({
          oaId: String(department.id || '').trim(),
          name: String(department.departmentname || '').trim(),
          parentOaId: String(department.supdepid || '').trim(),
        }))
        .filter((department) => department.oaId && department.name);

      const seenOaIds = new Set<string>();
      const seenNames = new Set<string>();

      for (const department of normalizedDepartments) {
        if (seenOaIds.has(department.oaId)) {
          throw new Error(`OA部门ID重复: ${department.oaId}`);
        }

        if (seenNames.has(department.name)) {
          throw new Error(`OA部门名称重复: ${department.name}`);
        }

        seenOaIds.add(department.oaId);
        seenNames.add(department.name);
      }

      const existingDepartments = await Department.findAll({ transaction });
      const departmentsByOaId = new Map<string, Department>();
      const departmentsByName = new Map<string, Department>();

      for (const department of existingDepartments) {
        if (department.oaId) {
          departmentsByOaId.set(department.oaId, department);
        }
        departmentsByName.set(department.name, department);
      }

      let createdCount = 0;
      let updatedCount = 0;

      for (const department of normalizedDepartments) {
        let localDepartment =
          departmentsByOaId.get(department.oaId) ||
          departmentsByName.get(department.name);

        if (!localDepartment) {
          localDepartment = await Department.create(
            {
              name: department.name,
              oaId: department.oaId,
              parent_id: null,
              description: null,
            },
            { transaction }
          );
          createdCount++;
        } else {
          const basicChanged =
            localDepartment.name !== department.name ||
            localDepartment.oaId !== department.oaId;

          if (basicChanged) {
            await localDepartment.update(
              {
                name: department.name,
                oaId: department.oaId,
              },
              { transaction }
            );
            updatedCount++;
          }
        }

        departmentsByOaId.set(department.oaId, localDepartment);
        departmentsByName.set(department.name, localDepartment);
      }

      for (const department of normalizedDepartments) {
        const localDepartment = departmentsByOaId.get(department.oaId);

        if (!localDepartment) {
          throw new Error(`无法找到本地部门: ${department.name}`);
        }

        let parentId: string | null = null;

        if (department.parentOaId && department.parentOaId !== '0') {
          const parentDepartment = departmentsByOaId.get(department.parentOaId);

          if (!parentDepartment) {
            throw new Error(
              `部门 ${department.name} 的父部门不存在: ${department.parentOaId}`
            );
          }

          parentId = parentDepartment.id;
        }

        if (localDepartment.parent_id !== parentId) {
          await localDepartment.update(
            { parent_id: parentId },
            { transaction }
          );
          updatedCount++;
        }
      }

      await transaction.commit();

      console.log(
        `[OA SYNC] 部门同步完成: 新增 ${createdCount} 个，更新 ${updatedCount} 个`
      );

      return {
        createdCount,
        updatedCount,
        totalProcessed: normalizedDepartments.length,
      };
    } catch (error) {
      await transaction.rollback();
      console.error('[OA SYNC] 部门同步失败，已回滚:', error);
      throw error;
    }
  }

  // 同步用户数据到数据库
  async syncUsersToDatabase(oaUserList: any[], departmentMap: Map<string, string>) {
    console.log('[OA SYNC] 开始同步用户数据到数据库...');
    let createdCount = 0;
    let updatedCount = 0;
    let deactivatedCount = 0;
    let skippedCount = 0;

    // 有效的状态值
    const validStatuses = ['0', '1', '2', '3'];

    for (const oaUser of oaUserList) {
      const oaId = oaUser.id || '';
      const oaLoginid = oaUser.loginid || '';
      const oaName = oaUser.lastname || '';
      const oaEmail = oaUser.email || '';
      const departmentid = oaUser.departmentid || '';
      const status = oaUser.status || '';

      // 使用部门映射表将departmentid转换为部门名称
      // 如果映射表中没有该departmentid，使用原始departmentid作为备用
      const departmentName = departmentMap.get(departmentid) || departmentid;

      try {
        // 查找现有用户，只使用loginId字段（OA的id作为唯一标识）
        let existingUser = await User.findOne({
          where: {
            loginId: oaId
          }
        });

        // 生成头像（仅用于新用户，现有用户不更新头像）
        const avatar = generateAvatarUrl(oaName);
        
        // 处理邮箱，确保格式正确且唯一
        let processedEmail = oaEmail;
        
        // 验证邮箱格式
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        const isValidEmail = processedEmail && emailRegex.test(processedEmail);
        
        if (!isValidEmail) {
          // 为邮箱格式错误的用户创建指定格式的默认邮箱：user_<loginid>@newbund31.com
          processedEmail = `user_${oaId}@newbund31.com`;
        } else {
          // 检查邮箱是否已存在
          const emailExists = await User.findOne({
            where: {
              email: processedEmail,
              loginId: { [Op.ne]: oaId } // 排除当前用户
            }
          });
          
          if (emailExists) {
            // 如果邮箱已被其他用户使用，生成带时间戳的唯一邮箱
            const timestamp = Date.now();
            const emailParts = processedEmail.split('@');
            processedEmail = `${emailParts[0]}_${timestamp}@${emailParts[1]}`;
          }
        }
        
        // 准备用户数据
        const isActive = validStatuses.includes(status);
        const newStatus = isActive ? 'active' : 'suspended';

        if (existingUser) {
          // 更新现有用户
          // 注意：不更新 isFrozen 字段，冻结状态不受OA同步影响
          // 注意：不更新 avatar 字段，保留用户自定义头像
          await existingUser.update({
            name: oaName,
            email: processedEmail,
            department: departmentName,
            status: newStatus as 'active' | 'suspended',
            loginId: oaId // 确保loginId字段被更新
            // isFrozen 字段不在这里更新，保持原有值
            // avatar 字段不在这里更新，保留用户自定义头像
          });
          
          if (isActive) {
            updatedCount++;
            console.log(`[OA SYNC] Updated user: ${oaLoginid || oaId} (${oaName})`);
          } else {
            deactivatedCount++;
            console.log(`[OA SYNC] Deactivated user: ${oaLoginid || oaId} (${oaName}) with status ${status}`);
          }
        } else {
          // 只有有效状态的用户才创建新账号
          if (validStatuses.includes(status)) {
            // 哈希密码 - 使用指定的默认密码
            const hashedPassword = await bcrypt.hash('qiantan31@666', 10);

            // 创建新用户，使用UUID自动生成id，将OA返回的id存储为loginId
            await User.create({
              name: oaName,
              email: processedEmail,
              password: hashedPassword,
              avatar: avatar,
              department: departmentName,
              role: 'EMPLOYEE' as const,
              status: 'active' as const,
              loginId: oaId
            });
            createdCount++;
            console.log(`[OA SYNC] Created user: ${oaLoginid || oaId} (${oaName})`);
          } else {
            // 跳过无效状态的新用户
            console.log(`[OA SYNC] Skipping new user ${oaLoginid || oaId} with status ${status} (无效状态)`);
            skippedCount++;
          }
        }
      } catch (error) {
        console.error(`[OA SYNC] Error processing user ${oaLoginid || oaId}: ${error}`);
        skippedCount++;
      }
    }

    console.log(`[OA SYNC] 用户数据同步完成:`);
    console.log(`[OA SYNC] - 创建用户: ${createdCount} 个`);
    console.log(`[OA SYNC] - 更新用户: ${updatedCount} 个`);
    console.log(`[OA SYNC] - 停用用户: ${deactivatedCount} 个`);
    console.log(`[OA SYNC] - 跳过用户: ${skippedCount} 个`);
    console.log(`[OA SYNC] - 总处理用户: ${oaUserList.length} 个`);
    
    // 返回同步结果
    return {
      createdCount,
      updatedCount,
      deactivatedCount,
      skippedCount,
      totalProcessed: oaUserList.length
    };
  }

  // 主同步任务
  async mainSyncTask() {
    console.log('\n' + '='.repeat(60));
    console.log('开始执行OA用户数据同步...');
    console.log(new Date().toISOString());
    console.log('='.repeat(60));

    try {
      // 1. 先获取所有部门数据，建立departmentid到departmentname的映射
      console.log('[OA SYNC] 开始获取部门数据...');
      const departmentList = await this.fetchAllOADepartments();

      if (departmentList.length === 0) {
        throw new Error('OA部门数据为空，已停止本次同步');
      }

      const departmentSyncResults =
        await this.syncDepartmentsToDatabase(departmentList);
      
      // 建立部门映射表
      const departmentMap = new Map<string, string>();
      for (const dept of departmentList) {
        if (dept.id && dept.departmentname) {
          departmentMap.set(dept.id, dept.departmentname);
        }
      }
      console.log(`[OA SYNC] 建立部门映射表成功，共 ${departmentMap.size} 个部门`);
      
      // 2. 获取所有用户数据
      const userList = await this.fetchAllOAUsers();
      console.log(`[OA SYNC] 从OA系统获取到 ${userList.length} 条用户数据`);
      
      // 3. 同步用户数据到数据库，传入部门映射表
      const syncResults = await this.syncUsersToDatabase(userList, departmentMap);
      
      console.log('\n' + '='.repeat(60));
      console.log('OA用户数据同步完成！');
      console.log(new Date().toISOString());
      console.log('='.repeat(60));
      
      return {
        ...syncResults,
        departmentSyncResults,
      };
    } catch (error) {
      console.error('\n' + '='.repeat(60));
      console.error('同步主任务失败:', error);
      console.log('='.repeat(60));
      throw error;
    }
  }
}

export default new OASyncService();
