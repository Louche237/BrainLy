import type { Course, Score, User } from '@/types';

const userCacheKey = 'brainly:offline-user';
const courseCacheKey = 'brainly:offline-courses';
const snapshotPrefix = 'brainly:offline-snapshot:';

type OfflineSnapshot = { courses: Course[]; scores: Score[]; savedAt: number };

function readJson<T>(key: string): T | null {
  try {
    const value = localStorage.getItem(key);
    return value ? JSON.parse(value) as T : null;
  } catch {
    return null;
  }
}

export function cacheOfflineUser(user: User): void {
  try { localStorage.setItem(userCacheKey, JSON.stringify(user)); } catch { /* storage can be disabled */ }
}

export function getOfflineUser(): User | null {
  return readJson<User>(userCacheKey);
}

export function cacheOfflineHome(userId: string, courses: Course[], scores: Score[]): void {
  const snapshot: OfflineSnapshot = { courses, scores, savedAt: Date.now() };
  try {
    localStorage.setItem(courseCacheKey, JSON.stringify(courses));
    localStorage.setItem(`${snapshotPrefix}${userId}`, JSON.stringify(snapshot));
  } catch { /* storage can be full on small devices */ }
}

export function getOfflineHome(userId?: string): OfflineSnapshot | null {
  if (userId) {
    const snapshot = readJson<OfflineSnapshot>(`${snapshotPrefix}${userId}`);
    if (snapshot) return snapshot;
  }
  const courses = readJson<Course[]>(courseCacheKey) ?? [];
  return courses.length ? { courses, scores: [], savedAt: 0 } : null;
}

export function clearOfflineUser(userId?: string): void {
  try {
    localStorage.removeItem(userCacheKey);
    if (userId) localStorage.removeItem(`${snapshotPrefix}${userId}`);
  } catch { /* storage can be disabled */ }
  if (userId && 'serviceWorker' in navigator) {
    navigator.serviceWorker.controller?.postMessage({ type: 'CLEAR_STUDENT_CACHE', studentId: userId });
  }
}
