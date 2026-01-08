-- Add indexes to exam_results table for better query performance
USE smarttrain;

-- Index for querying by examId (used in getExamParticipants, getExamStatistics)
CREATE INDEX idx_exam_results_exam_id ON exam_results(examId);

-- Index for querying by userId (used in getExamResult)
CREATE INDEX idx_exam_results_user_id ON exam_results(userId);

-- Composite index for querying by examId and userId (used in submitExam)
CREATE INDEX idx_exam_results_exam_user ON exam_results(examId, userId);

-- Index for querying by status (used in filtering)
CREATE INDEX idx_exam_results_status ON exam_results(status);

-- Index for querying by dateCompleted (used in statistics)
CREATE INDEX idx_exam_results_date_completed ON exam_results(dateCompleted);

-- Index for querying by attemptsUsed (used in resetExamAttempts)
CREATE INDEX idx_exam_results_attempts_used ON exam_results(attemptsUsed);

-- Index for querying by score (used in statistics and filtering)
CREATE INDEX idx_exam_results_score ON exam_results(score);
