export function publishedWithoutOutline(course) {
  return course?.status === 'published'
    && (!Array.isArray(course.curriculum) || course.curriculum.length === 0);
}
