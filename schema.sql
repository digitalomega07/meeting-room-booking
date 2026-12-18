-- MySQL / MariaDB Schema (also auto-created on server startup if missing)
CREATE TABLE IF NOT EXISTS `bookings` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `room_id` VARCHAR(32) NOT NULL,
  `room_name` VARCHAR(64) NOT NULL,
  `booking_date` DATE NOT NULL,
  `start_time` TIME NOT NULL,
  `end_time` TIME NOT NULL,
  `title` VARCHAR(200) NOT NULL,
  `booked_by` VARCHAR(120) NOT NULL,
  `requester_email` VARCHAR(190) NOT NULL,
  `status` ENUM('pending', 'approved', 'rejected', 'cancelled') NOT NULL DEFAULT 'approved',
  `action_token` CHAR(64) DEFAULT NULL,
  `token_expires_at` DATETIME DEFAULT NULL,
  `approver_email` VARCHAR(190) DEFAULT NULL,
  `decision_note` VARCHAR(255) DEFAULT NULL,
  `decided_at` DATETIME DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_room_date_status` (`room_id`, `booking_date`, `status`),
  KEY `idx_action_token` (`action_token`),
  KEY `idx_status_created` (`status`, `created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
