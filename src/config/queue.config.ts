import { registerAs } from '@nestjs/config';

export default registerAs('queue', () => ({
  redis: {
    host: process.env['REDIS_HOST'] ?? 'localhost',
    port: parseInt(process.env['REDIS_PORT'] ?? '6379', 10),
    password: process.env['REDIS_PASSWORD'] ?? undefined,
    db: parseInt(process.env['REDIS_QUEUE_DB'] ?? '1', 10), // Separate DB from cache
    maxRetriesPerRequest: null, // Required for Bull
    enableReadyCheck: false,
    enableOfflineQueue: false,
  },
  // Default job options
  defaultJobOptions: {
    attempts: 3, // Retry up to 3 times
    backoff: {
      type: 'exponential',
      delay: 2000, // Start with 2s, exponentially increase
    },
    removeOnComplete: {
      age: 3600, // Remove completed jobs after 1 hour
    },
    removeOnFail: {
      age: 86400, // Keep failed jobs for 24 hours for debugging
    },
  },
}));
