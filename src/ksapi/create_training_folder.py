from functools import lru_cache
from pathlib import Path
from knowledge_stack import (
    Configuration,
    ApiClient,
    FoldersApi,
)

KNOWLEDGE_STACK_BASE_URL = "https://ks-api.newbund31.com:18000"
API_KEY = "sk-tenant-QIGGiiESIGDThvRz2VKdjdk33ApxllICtKh4ySj0-X5Qx6EXxAhzbNEwIJ91lgGD"
TENANT_ID = "e74ec3cb-7fd9-433c-9b11-30fde537601b"
ORGANIZATION_ID = "e74ec3cb-7fd9-433c-9b11-30fde537601b"  # Assuming same as tenant ID

@lru_cache(maxsize=1)
def create_client() -> ApiClient:
    configuration = Configuration(host=KNOWLEDGE_STACK_BASE_URL)
    configuration.access_token = API_KEY

    return ApiClient(
        configuration=configuration,
        header_name="Authorization",
        header_value=f"Bearer {API_KEY}",
    )

def main():
    ks_client = create_client()
    folder_api = FoldersApi(ks_client)
    
    # Step 1: List root folders to find 营销智能体 folder
    print("Listing root folders...")
    root_contents = folder_api.list_folder_contents(
        tenant_id=TENANT_ID,
        folder_id=None,  # Root level
        recursive=True
    )
    
    marketing_agent_folder_id = None
    for folder in root_contents.folders:
        print(f"Found folder: {folder.name} (ID: {folder.id})")
        if "营销智能体" in folder.name:
            marketing_agent_folder_id = folder.id
            print(f"Found 营销智能体 folder with ID: {marketing_agent_folder_id}")
            break
    
    if not marketing_agent_folder_id:
        print("营销智能体 folder not found in root directory")
        return
    
    # Step 2: Check if 培训系统 folder already exists under 营销智能体
    print(f"\nListing contents of 营销智能体 folder (ID: {marketing_agent_folder_id})...")
    marketing_contents = folder_api.list_folder_contents(
        tenant_id=TENANT_ID,
        folder_id=marketing_agent_folder_id,
        recursive=True
    )
    
    training_system_folder_id = None
    for folder in marketing_contents.folders:
        print(f"Found subfolder: {folder.name} (ID: {folder.id})")
        if folder.name == "培训系统":
            training_system_folder_id = folder.id
            print(f"培训系统 folder already exists with ID: {training_system_folder_id}")
            break
    
    # Step 3: Create 培训系统 folder if it doesn't exist
    if not training_system_folder_id:
        print("\nCreating 培训系统 folder...")
        from knowledge_stack.models.req_create_folder import ReqCreateFolder
        
        create_folder_req = ReqCreateFolder(
            name="培训系统",
            parent_id=marketing_agent_folder_id
        )
        
        created_folder = folder_api.create_folder(
            tenant_id=TENANT_ID,
            req_create_folder=create_folder_req
        )
        
        training_system_folder_id = created_folder.id
        print(f"Created 培训系统 folder with ID: {training_system_folder_id}")
    
    print(f"\nFinal 培训系统 folder ID: {training_system_folder_id}")
    print("Please update this ID in your configuration for future use.")

if __name__ == "__main__":
    main()