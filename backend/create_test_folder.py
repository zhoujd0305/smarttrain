#!/usr/bin/env python3
"""
使用Python SDK创建文件夹测试
"""

from knowledge_stack import Configuration, ApiClient, FoldersApi
from knowledge_stack.models.req_create_folder import ReqCreateFolder

# 配置参数
KNOWLEDGE_STACK_BASE_URL = "https://ks-api.newbund31.com:18000"
API_KEY = "sk-tenant-QIGGiiESIGDThvRz2VKdjdk33ApxllICtKh4ySj0-X5Qx6EXxAhzbNEwIJ91lgGD"
TENANT_ID = "e74ec3cb-7fd9-433c-9b11-30fde537601b"
TARGET_FOLDER_ID = "7eb6007e-41f5-4b9d-b359-1ae5d620c938"  # 从test_ingestion.py获取

def main():
    """主函数"""
    print("=== 创建Knowledge Stack文件夹测试 ===")
    print(f"Base URL: {KNOWLEDGE_STACK_BASE_URL}")
    print(f"Tenant ID: {TENANT_ID}")
    print(f"Parent Folder ID: {TARGET_FOLDER_ID}")
    
    try:
        # 初始化配置
        configuration = Configuration(host=KNOWLEDGE_STACK_BASE_URL)
        configuration.access_token = API_KEY
        
        # 创建API客户端
        api_client = ApiClient(
            configuration=configuration,
            header_name="Authorization",
            header_value=f"Bearer {API_KEY}",
        )
        
        # 创建FoldersApi实例
        folder_api = FoldersApi(api_client)
        
        # 构造创建文件夹请求
        req_create_folder = ReqCreateFolder(
            name="培训课程测试",
            parent_id=TARGET_FOLDER_ID
        )
        
        # 调用创建文件夹API
        created_folder = folder_api.create_folder(
            tenant_id=TENANT_ID,
            req_create_folder=req_create_folder
        )
        
        print(f"\n✅ 成功创建文件夹！")
        print(f"文件夹名称: {created_folder.name}")
        print(f"文件夹ID: {created_folder.id}")
        print(f"父文件夹ID: {created_folder.parent_id}")
        
        return created_folder.id
        
    except Exception as e:
        print(f"\n❌ 创建文件夹失败: {e}")
        return None

if __name__ == "__main__":
    main()
