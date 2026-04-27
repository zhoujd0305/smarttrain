import fs from 'fs';
import path from 'path';
import File from '../models/File';
import Course from '../models/Course';

/**
 * File Migration Service
 * Handles file migration between task resources and course resources folders
 */
class FileMigrationService {
  /**
   * Migrate files from task resources folder to course resources folder
   * @param taskId - The task ID containing the source files
   * @param courseId - The target course ID
   * @param fileIds - Array of file IDs to migrate
   * @returns Promise<{ success: boolean; migratedFiles: string[]; errors: string[] }>
   */
  static async migrateTaskFilesToCourse(taskId: string, courseId: string, fileIds: string[]): Promise<{ success: boolean; migratedFiles: string[]; errors: string[] }> {
    const result: { success: boolean; migratedFiles: string[]; errors: string[] } = {
      success: true,
      migratedFiles: [],
      errors: []
    };

    try {
      // Get all files to migrate from database
      const files = await File.findAll({ where: { id: fileIds, status: 'active' } });
      
      if (files.length === 0) {
        result.errors.push(`No active files found for migration with IDs: ${fileIds.join(', ')}`);
        result.success = false;
        return result;
      }

      // Source and destination directories
      const sourceDir = path.resolve(__dirname, '../../uploads/task_resources', taskId);
      const destDir = path.resolve(__dirname, '../../uploads/courses', courseId);
      
      // Ensure destination directory exists
      if (!fs.existsSync(destDir)) {
        fs.mkdirSync(destDir, { recursive: true });
        console.log(`Created course directory: ${destDir}`);
      }

      // Migrate each file
      for (const file of files) {
        try {
          // Source file path
          const sourcePath = path.resolve(sourceDir, file.filename);
          
          // Check if source file exists
          if (!fs.existsSync(sourcePath)) {
            result.errors.push(`Source file not found: ${sourcePath}`);
            continue;
          }

          // Destination file path
          const destPath = path.resolve(destDir, file.filename);
          
          // Copy file to destination directory
          fs.copyFileSync(sourcePath, destPath);
          console.log(`Migrated file ${file.filename} from ${sourceDir} to ${destDir}`);

          // Update file path in database
          const newPath = `courses/${courseId}/${file.filename}`;
          const newUrl = `/uploads/courses/${courseId}/${file.filename}`;
          
          await file.update({
            path: newPath,
            url: newUrl,
            courseId: courseId
          });

          // Add to migrated files list
          result.migratedFiles.push(file.id);
          console.log(`Updated file ${file.id} path to: ${newPath}`);
        } catch (fileError) {
          const errorMsg = `Failed to migrate file ${file.id}: ${(fileError as Error).message}`;
          result.errors.push(errorMsg);
          console.error(errorMsg);
        }
      }

      // Check if all files were migrated successfully
      if (result.migratedFiles.length !== fileIds.length) {
        result.success = false;
      }

      return result;
    } catch (error) {
      const errorMsg = `File migration failed: ${(error as Error).message}`;
      result.errors.push(errorMsg);
      result.success = false;
      console.error(errorMsg);
      return result;
    }
  }

  /**
   * Clean up task resources folder after successful migration
   * @param taskId - The task ID to clean up
   * @returns Promise<boolean>
   */
  static async cleanupTaskResources(taskId: string): Promise<boolean> {
    try {
      const taskDir = path.resolve(__dirname, '../../uploads/task_resources', taskId);
      
      // Check if directory exists
      if (fs.existsSync(taskDir)) {
        // Delete all files in the directory
        const files = fs.readdirSync(taskDir);
        for (const file of files) {
          const filePath = path.resolve(taskDir, file);
          fs.unlinkSync(filePath);
          console.log(`Cleaned up file: ${filePath}`);
        }
        
        // Remove the directory itself
        fs.rmdirSync(taskDir);
        console.log(`Cleaned up task directory: ${taskDir}`);
        
        return true;
      }
      
      return true; // Directory doesn't exist, cleanup considered successful
    } catch (error) {
      console.error(`Failed to cleanup task resources: ${(error as Error).message}`);
      return false;
    }
  }

  /**
   * Create a copy of course files for backup purposes
   * @param courseId - The course ID to backup
   * @returns Promise<string | null> - Backup directory path or null if failed
   */
  static async backupCourseFiles(courseId: string): Promise<string | null> {
    try {
      const sourceDir = path.resolve(__dirname, '../../uploads/courses', courseId);
      const backupDir = path.resolve(__dirname, '../../uploads/backups/courses', `${courseId}_${Date.now()}`);
      
      // Check if source directory exists
      if (!fs.existsSync(sourceDir)) {
        console.error(`Course directory not found for backup: ${sourceDir}`);
        return null;
      }
      
      // Create backup directory
      fs.mkdirSync(backupDir, { recursive: true });
      
      // Copy all files to backup directory
      const files = fs.readdirSync(sourceDir);
      for (const file of files) {
        const sourcePath = path.resolve(sourceDir, file);
        const destPath = path.resolve(backupDir, file);
        fs.copyFileSync(sourcePath, destPath);
      }
      
      console.log(`Created backup for course ${courseId} at: ${backupDir}`);
      return backupDir;
    } catch (error) {
      console.error(`Failed to backup course files: ${(error as Error).message}`);
      return null;
    }
  }
}

export default FileMigrationService;
