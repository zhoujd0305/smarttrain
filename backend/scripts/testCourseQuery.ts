import Course from '../src/models/Course';

async function testCourseQuery() {
  const courseId = 'cf37f907-4f06-43d3-aae5-9604ecd767a7';
  
  console.log('Testing Course.findByPk...\n');
  
  const course = await Course.findByPk(courseId);
  
  if (course) {
    console.log('Course found:');
    console.log('  - course.id:', course.id);
    console.log('  - course.title:', course.title);
    console.log('  - course.ksFolderId:', course.ksFolderId);
    console.log('  - course.get("title"):', course.get('title'));
    console.log('  - course.dataValues:', JSON.stringify(course.dataValues, null, 2));
  } else {
    console.log('Course not found!');
  }
}

testCourseQuery().catch(console.error);
