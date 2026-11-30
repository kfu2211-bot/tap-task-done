-- Select the intended application database before running.
-- Widen existing event names without deleting or rewriting task history.
-- Safe to rerun; a column that is already wider is never narrowed.
SET @progress_status_sql = IF(
    EXISTS(SELECT 1 FROM information_schema.COLUMNS
           WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'task_progress_events'
             AND COLUMN_NAME = 'Status' AND DATA_TYPE = 'varchar'
             AND CHARACTER_MAXIMUM_LENGTH < 64),
    'ALTER TABLE task_progress_events MODIFY COLUMN Status VARCHAR(64) NOT NULL',
    'SELECT ''Status already supports 64 characters, or inspect the schema before changing it'' AS Result');
PREPARE progress_status_stmt FROM @progress_status_sql;
EXECUTE progress_status_stmt;
DEALLOCATE PREPARE progress_status_stmt;

SELECT TABLE_SCHEMA, TABLE_NAME, COLUMN_NAME, COLUMN_TYPE
FROM information_schema.COLUMNS
WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'task_progress_events' AND COLUMN_NAME = 'Status';
