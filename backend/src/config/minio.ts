import { Client } from 'minio';
import dotenv from 'dotenv';
import path from 'path';

// Load environment variables from the correct path
const envPath = path.resolve(__dirname, '../../.env');
dotenv.config({ path: envPath });

// Create Minio client instance with specified credentials
const minioClient = new Client({
  endPoint: process.env.MINIO_ENDPOINT || 'localhost',
  port: parseInt(process.env.MINIO_PORT || '9000'),
  useSSL: process.env.MINIO_USE_SSL === 'true',
  accessKey: process.env.MINIO_ACCESS_KEY || 'minioadmin',
  secretKey: process.env.MINIO_SECRET_KEY || 'minioadmin',
  region: process.env.MINIO_REGION || 'us-east-1',
  pathStyle: true,
  // Increase timeout for development environment
  partSize: 5 * 1024 * 1024, // 5MB part size for uploads
});

// Check if bucket exists, create if not
const initializeMinio = async () => {
  const bucketName = process.env.MINIO_BUCKET || 'smarttrain';
  try {
    console.log('Attempting to connect to Minio at:', process.env.MINIO_ENDPOINT || 'localhost', ':', process.env.MINIO_PORT || '9000');
    console.log('Using credentials:', process.env.MINIO_ACCESS_KEY || 'minioadmin', ':', process.env.MINIO_SECRET_KEY ? '***SET***' : 'NOT SET');
    
    // Test connection first
    await minioClient.listBuckets();
    console.log('Successfully connected to Minio!');
    
    const exists = await minioClient.bucketExists(bucketName);
    if (!exists) {
      await minioClient.makeBucket(bucketName);
      console.log(`Bucket '${bucketName}' created successfully.`);
      
      // Set public policy for the bucket
      const policy = JSON.stringify({
        Version: '2012-10-17',
        Statement: [
          {
            Effect: 'Allow',
            Principal: '*',
            Action: ['s3:GetObject'],
            Resource: [`arn:aws:s3:::${bucketName}/*`]
          }
        ]
      });
      await minioClient.setBucketPolicy(bucketName, policy);
      console.log(`Public policy set for bucket '${bucketName}'.`);
    } else {
      console.log(`Bucket '${bucketName}' already exists.`);
    }
  } catch (error: any) {
    console.error('Error initializing Minio:', error);
    console.error('Error code:', error.code);
    console.error('Error message:', error.message);
    console.error('Error details:', error.details);
    
    // Continue server startup even if Minio is unavailable
    console.log('Server will continue running without Minio initialization.');
  }
};

export { minioClient, initializeMinio };