import { Navigate, useParams, useSearchParams } from 'react-router-dom';

export default function LessonPracticeUnitsPage() {
  const { subjectId } = useParams();
  const [searchParams] = useSearchParams();
  const unitId = searchParams.get('unitId') || '';
  const courseId = searchParams.get('courseId') || '';
  const section = searchParams.get('section') || '';
  const qs = new URLSearchParams();
  if (subjectId) qs.set('subjectId', subjectId);
  if (courseId) qs.set('courseId', courseId);
  if (unitId) qs.set('unitId', unitId);
  if (section) qs.set('section', section);
  const query = qs.toString();
  return <Navigate to={`/student/daily-practice${query ? `?${query}` : ''}`} replace />;
}
