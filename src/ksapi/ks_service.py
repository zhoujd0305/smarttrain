from fastapi import FastAPI, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
from knowledge_stack import (
    Configuration,
    ApiClient,
    JobStatusInput,
    ReqSearchChunks,
    SearchApi,
    FoldersApi,
    DocumentsApi,
    JobsApi,
)
import uvicorn
import asyncio

# KnowledgeStack configuration
KNOWLEDGE_STACK_BASE_URL = "https://ks-api.newbund31.com:18000"
API_KEY = "sk-tenant-QIGGiiESIGDThvRz2VKdjdk33ApxllICtKh4ySj0-X5Qx6EXxAhzbNEwIJ91lgGD"
TENANT_ID = "e74ec3cb-7fd9-433c-9b11-30fde537601b"
TARGET_FOLDER_ID = "7eb6007e-41f5-4b9d-b359-1ae5d620c938"  # 培训系统文件夹ID

# Create FastAPI app
app = FastAPI(title="KnowledgeStack Service", version="1.0.0")

# Add CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Allow all origins for development
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Create KnowledgeStack client
@asyncio.coroutine
def create_client():
    configuration = Configuration(host=KNOWLEDGE_STACK_BASE_URL)
    configuration.access_token = API_KEY

    return ApiClient(
        configuration=configuration,
        header_name="Authorization",
        header_value=f"Bearer {API_KEY}",
    )

# Initialize API clients
async def init_clients():
    client = await create_client()
    app.state.search_api = SearchApi(client)
    app.state.documents_api = DocumentsApi(client)
    app.state.jobs_api = JobsApi(client)

# Search chunks endpoint
@app.post("/search-chunks")
async def search_chunks(query: str, top_k: int = 10, score_threshold: float = 0.01):
    try:
        chunks = app.state.search_api.search_chunks(
            tenant_id=TENANT_ID,
            req_search_chunks=ReqSearchChunks(
                query=query,
                top_k=top_k,
                score_threshold=score_threshold,
                folder_ids=[TARGET_FOLDER_ID],
                search_mode="hybrid",
                oversampling_factor=2.0,
            )
        )
        return {"results": chunks.results}
    except Exception as e:
        return {"error": str(e)}

# Upload document endpoint
@app.post("/upload-document")
async def upload_document(file: UploadFile = File(...)):
    try:
        file_bytes = await file.read()
        ingestion_result = app.state.documents_api.ingest_document(
            tenant_id=TENANT_ID,
            folder_id=TARGET_FOLDER_ID,
            input_file=(file.filename, file_bytes),
        )
        return {"job_id": ingestion_result.job_id}
    except Exception as e:
        return {"error": str(e)}

# Check job status endpoint
@app.get("/job-status/{job_id}")
async def get_job_status(job_id: str):
    try:
        job = app.state.jobs_api.get_job(
            tenant_id=TENANT_ID,
            job_id=job_id,
        )
        return {"status": job.status}
    except Exception as e:
        return {"error": str(e)}

# Wait for job completion endpoint
@app.get("/wait-job/{job_id}")
async def wait_for_job(job_id: str, timeout: int = 300):
    try:
        job_status = JobStatusInput.QUEUED
        start_time = asyncio.get_event_loop().time()
        while job_status not in {JobStatusInput.FAILED, JobStatusInput.COMPLETED}:
            if asyncio.get_event_loop().time() - start_time > timeout:
                return {"status": "timeout"}
            
            job = app.state.jobs_api.get_job(
                tenant_id=TENANT_ID,
                job_id=job_id,
            )
            job_status = job.status
            await asyncio.sleep(5)  # Wait for 5 seconds
        
        # Get document ID from job result if completed
        document_id = None
        if job_status == JobStatusInput.COMPLETED:
            # Get job result which contains document ID
            job_result = app.state.jobs_api.get_job_result(
                tenant_id=TENANT_ID,
                job_id=job_id,
            )
            # Extract document ID from job result
            if hasattr(job_result, 'document_id'):
                document_id = job_result.document_id
        
        return {"status": job_status, "document_id": document_id}
    except Exception as e:
        return {"error": str(e)}

# Delete document endpoint
@app.delete("/delete-document/{document_id}")
async def delete_document(document_id: str):
    try:
        # Delete document from KnowledgeStack
        app.state.documents_api.delete_document(
            tenant_id=TENANT_ID,
            document_id=document_id
        )
        return {"success": True}
    except Exception as e:
        return {"error": str(e), "success": False}

# Startup event
@app.on_event("startup")
async def startup_event():
    await init_clients()

if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8001)