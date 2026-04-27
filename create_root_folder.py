#!/usr/bin/env python3
"""
使用Python SDK在根目录下创建培训课程测试文件夹
"""

from knowledge_stack import Configuration, ApiClient, FoldersApi
from knowledge_stack.models.req_create_folder import ReqCreateFolder

# 配置参数
KNOWLEDGE_STACK_BASE_URL = "https://ks-api.newbund31.com:18000"
API_KEY = "sk-tenant-QIGGiiESIGDThvRz2VKdjdk33ApxllICtKh4ySj0-X5Qx6EXxAhzbNEwIJ91lgGD"
TENANT_ID = "e74ec3cb-7fd9-433c-9b11-30fde537601b"

def main():
    """主函数"""
    print("=== 在Knowledge Stack根目录创建文件夹测试 ===")
    print(f"Base URL: {KNOWLEDGE_STACK_BASE_URL}")
    print(f"Tenant ID: {TENANT_ID}")
    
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
        
        # Step 1: 获取根目录内容，找到Documents文件夹
        print("\n1. 获取根目录内容，寻找Documents文件夹...")
        root_contents = folder_api.list_folder_contents(
            tenant_id=TENANT_ID,
            folder_id=None,  # Root level
            recursive=False
        )
        
        documents_folder_id = None
        for folder in root_contents.folders:
            print(f"   找到文件夹: {folder.name} (ID: {folder.id})")
            if folder.name == "Documents":
                documents_folder_id = folder.id
                print(f"   找到Documents文件夹，ID: {documents_folder_id}")
                break
        
        if not documents_folder_id:
            print("   错误: 未找到Documents文件夹")
            return None
        
        # Step 2: 在Documents文件夹下创建测试文件夹
        print(f"\n2. 在Documents文件夹下创建\"培训课程测试\"文件夹...")
        req_create_folder = ReqCreateFolder(
            name="培训课程测试",
            parent_id=documents_folder_id
        )
        
        # 调用创建文件夹API
        created_folder = folder_api.create_folder(
            tenant_id=TENANT_ID,
            req_create_folder=req_create_folder
        )
        
        print(f"\n✅ 成功创建文件夹！")
        print(f"   文件夹名称: {created_folder.name}")
        print(f"   文件夹ID: {created_folder.id}")
        print(f"   父文件夹ID: {created_folder.parent_id}")
        print(f"   父文件夹名称: Documents")
        
        return created_folder.id
        
    except Exception as e:
        print(f"\n❌ 创建文件夹失败: {e}")
        return None

if __name__ == "__main__":
    main()
