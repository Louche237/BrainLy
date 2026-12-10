import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import StudentHome from '@/components/student-home';

export default async function HomePage() {
  const cookieStore = await cookies();
  if (!cookieStore.has('brainly_session')) redirect('/compte');

  return <StudentHome />;
}
