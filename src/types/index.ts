export type UserRole = 'admin' | 'student';

export interface User {
  id: string;
  firstName: string;
  lastName: string;
  name: string;
  email: string;
  className: string;
  role: UserRole;
  avatarUrl?: string;
}

export interface Question {
  id: string;
  text: string;
  options: string[];
  correctOption: number;
}

export interface Evaluation {
  id: string;
  title: string;
  subject: string;
  notions: string[];
  duration: number; // in minutes
  startTime?: string;
  questions: Question[];
  status: 'pending' | 'active' | 'completed';
  linkId: string;
}

export interface Score {
  id: string;
  evaluationId: string;
  evaluationTitle: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
  studentClass: string;
  score: number;
  totalQuestions: number;
  completedAt: string;
}

export interface AccessRequest {
  id: string;
  studentId: string;
  studentName: string;
  evaluationId: string;
  status: 'pending' | 'approved' | 'rejected';
  reason?: string;
}

export interface Course {
  id: string;
  title: string;
  subject: string;
  content: string;
  notions: string[];
  resourceUrl?: string;
  resourceName?: string;
  resourceType?: 'pdf' | 'image';
}

export interface StudentQuestion {
  id: string;
  text: string;
  options: string[];
}

export type StudentEvaluation = Omit<Evaluation, 'questions'> & {
  questions: StudentQuestion[];
};
