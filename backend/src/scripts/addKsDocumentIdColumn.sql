-- Add ks_document_id column to files table
ALTER TABLE files
ADD COLUMN ks_document_id VARCHAR(255) NULL;

-- Add comment for the new column
COMMENT ON COLUMN files.ks_document_id IS 'KnowledgeStack document ID associated with this file';
