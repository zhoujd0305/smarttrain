#!/usr/bin/env python3
"""
创建培训课程文件夹脚本
在根目录下创建一个名为"培训课程"的文件夹，并记录其文件夹ID
"""

from functools import lru_cache
from pathlib import Path
from knowledge_stack import (
    Configuration,
    ApiClient,
    FoldersApi,
)

# 配置参数
KNOWLEDGE_STACK_BASE_URL = "https://ks-api.newbund31.com:18000"
API_KEY = "sk-tenant-QIGGiiESIGDThvRz2VKdjdk33ApxllICtKh4ySj0-X5Qx6EXxAhzbNEwIJ91lgGD"
TENANT_ID = "e74ec3cb-7fd9-433c-9b11-30fde537601b"

@lru_cache(maxsize=1)
def create_client() -> ApiClient:
    """创建知识库客户端"""
    configuration = Configuration(host=KNOWLEDGE_STACK_BASE_URL)
    configuration.access_token = API_KEY

    return ApiClient(
        configuration=configuration,
        header_name="Authorization",
        header_value=f"Bearer {API_KEY}",
    )

def main():
    """主函数"""
    ks_client = create_client()
    folder_api = FoldersApi(ks_client)
    
    # Step 1: List root folders to find Documents folder
    print("Listing root folders...")
    root_contents = folder_api.list_folder_contents(
        tenant_id=TENANT_ID,
        folder_id=None,  # Root level
        recursive=False  # Only check direct children
    )
    
    documents_folder_id = None
    for folder in root_contents.folders:
        print(f"Found folder: {folder.name} (ID: {folder.id})")
        if folder.name == "Documents":
            documents_folder_id = folder.id
            print(f"Found Documents folder with ID: {documents_folder_id}")
            break
    
    if not documents_folder_id:
        print("Documents folder not found in root directory")
        return
    
    # Step 2: Check if 培训课程 folder already exists under Documents
    print(f"\nListing contents of Documents folder (ID: {documents_folder_id})...")
    documents_contents = folder_api.list_folder_contents(
        tenant_id=TENANT_ID,
        folder_id=documents_folder_id,
        recursive=False  # Only check direct children
    )
    
    training_course_folder_id = None
    for folder in documents_contents.folders:
        print(f"Found subfolder: {folder.name} (ID: {folder.id})")
        if folder.name == "培训课程":
            training_course_folder_id = folder.id
            print(f"培训课程 folder already exists under Documents with ID: {training_course_folder_id}")
            break
    
    # Step 3: Create 培训课程 folder under Documents if it doesn't exist
    if not training_course_folder_id:
        print("\nCreating 培训课程 folder under Documents...")
        from knowledge_stack.models.req_create_folder import ReqCreateFolder
        
        create_folder_req = ReqCreateFolder(
            name="培训课程",
            parent_id=documents_folder_id  # Create under Documents folder
        )
        
        created_folder = folder_api.create_folder(
            tenant_id=TENANT_ID,
            req_create_folder=create_folder_req
        )
        
        training_course_folder_id = created_folder.id
        print(f"Created 培训课程 folder under Documents with ID: {training_course_folder_id}")
    
    print(f"\nFinal 培训课程 folder ID: {training_course_folder_id}")
    print("Please use this ID in your configuration for future use.")
    
    # 保存文件夹ID到文件
    output_file = Path("training_course_folder_id.txt")
    output_file.write_text(str(training_course_folder_id))
    print(f"\nFolder ID saved to {output_file}")

if __name__ == "__main__":
    main()
