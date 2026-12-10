CREATE DATABASE IF NOT EXISTS brainly
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_0900_ai_ci;

USE brainly;

CREATE TABLE IF NOT EXISTS students (
  id CHAR(36) PRIMARY KEY,
  first_name VARCHAR(100) NOT NULL,
  last_name VARCHAR(100) NOT NULL,
  email VARCHAR(254) NOT NULL UNIQUE,
  class_name VARCHAR(120) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  avatar_url VARCHAR(500) NULL,
  role ENUM('student', 'admin') NOT NULL DEFAULT 'student',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS courses (
  id CHAR(36) PRIMARY KEY,
  title VARCHAR(180) NOT NULL,
  subject VARCHAR(120) NOT NULL,
  description TEXT NOT NULL,
  notions JSON NOT NULL,
  resource_url VARCHAR(500) NULL,
  resource_name VARCHAR(180) NULL,
  resource_type ENUM('pdf', 'image') NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX courses_created_at_idx (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS evaluations (
  id CHAR(36) PRIMARY KEY,
  link_id CHAR(36) NOT NULL UNIQUE,
  title VARCHAR(180) NOT NULL,
  subject VARCHAR(120) NOT NULL,
  notions JSON NOT NULL,
  duration SMALLINT UNSIGNED NOT NULL,
  status ENUM('pending', 'active', 'completed') NOT NULL DEFAULT 'active',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS questions (
  id CHAR(36) PRIMARY KEY,
  evaluation_id CHAR(36) NOT NULL,
  position SMALLINT UNSIGNED NOT NULL,
  question_text TEXT NOT NULL,
  options JSON NOT NULL,
  correct_option TINYINT UNSIGNED NOT NULL,
  CONSTRAINT questions_evaluation_fk FOREIGN KEY (evaluation_id)
    REFERENCES evaluations(id) ON DELETE CASCADE,
  UNIQUE KEY questions_order_idx (evaluation_id, position)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS scores (
  id CHAR(36) PRIMARY KEY,
  evaluation_id CHAR(36) NOT NULL,
  student_id CHAR(36) NOT NULL,
  student_name VARCHAR(201) NOT NULL,
  student_email VARCHAR(254) NOT NULL,
  student_class VARCHAR(120) NOT NULL,
  score SMALLINT UNSIGNED NOT NULL,
  total_questions SMALLINT UNSIGNED NOT NULL,
  answers JSON NULL,
  completed_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT scores_evaluation_fk FOREIGN KEY (evaluation_id)
    REFERENCES evaluations(id) ON DELETE CASCADE,
  CONSTRAINT scores_student_fk FOREIGN KEY (student_id)
    REFERENCES students(id) ON DELETE CASCADE,
  UNIQUE KEY scores_once_per_evaluation_idx (evaluation_id, student_id),
  INDEX scores_student_date_idx (student_id, completed_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

INSERT IGNORE INTO courses (id, title, subject, description, notions)
VALUES
  ('course-algorithmes', 'Introduction aux algorithmes', 'Informatique',
   'Les bases pour concevoir une suite d’instructions claire et résoudre un problème.',
   JSON_ARRAY('Complexité', 'Tri', 'Récursivité')),
  ('course-structures', 'Structures de données : listes et piles', 'Informatique',
   'Comprendre les listes chaînées et les piles à travers leurs opérations fondamentales.',
   JSON_ARRAY('Pointeur', 'LIFO', 'Chaînage'));
