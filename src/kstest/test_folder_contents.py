#!/usr/bin/env python3
"""
测试文件夹内容查询 - 检查培训系统文件夹下有哪些文档
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))

from knowledge_stack import (
    Configuration,
    ApiClient,
    FoldersApi,
)

KNOWLEDGE_STACK_BASE_URL = "https://ks-api.newbund31.com:18000"
API_KEY = "sk-tenant-QIGGiiESIGDThvRz2VKdjdk33ApxllICtKh4ySj0-X5Qx6EXxAhzbNEwIJ91lgGD"
TENANT_ID = "e74ec3cb-7fd9-433c-9b11-30fde537601b"
TARGET_FOLDER_ID = "7eb6007e-41f5-4b9d-b359-1ae5d620c938"


def create_client() -> ApiClient:
    configuration = Configuration(host=KNOWLEDGE_STACK_BASE_URL)
    configuration.access_token = API_KEY
    return ApiClient(
        configuration=configuration,
        header_name="Authorization",
        header_value=f"Bearer {API_KEY}",
    )


def main():
    print("=" * 60)
    print("查询培训系统文件夹内容")
    print("=" * 60)
    
    ks_client = create_client()
    folder_api = FoldersApi(ks_client)
    
    try:
        # 查询文件夹内容
        result = folder_api.list_folder_contents(
            tenant_id=TENANT_ID,
            folder_id=TARGET_FOLDER_ID,
            recursive=True,
        )
        
        print(f"\n文件夹数量: {len(result.folders) if hasattr(result, 'folders') else 0}")
        print(f"文档数量: {len(result.documents) if hasattr(result, 'documents') else 0}")
        
        if hasattr(result, 'folders') and result.folders:
            print("\n子文件夹列表:")
            for folder in result.folders:
                print(f"  - {folder.name} (ID: {folder.id})")
        
        if hasattr(result, 'documents') and result.documents:
            print("\n文档列表:")
            for doc in result.documents:
                print(f"  - {doc.name} (ID: {doc.id})")
                if hasattr(doc, 'active_version') and doc.active_version:
                    print(f"    版本: {doc.active_version.name}")
        else:
            print("\n⚠️ 该文件夹下没有文档")
            
    except Exception as e:
        print(f"❌ 查询失败: {e}")
        import traceback
        traceback.print_exc()


if __name__ == "__main__":
    main()
