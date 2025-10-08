import ExcelJS from 'exceljs';
import Course from '../models/CourseModel.js';
import Enrollment from '../models/EnrollmentModel.js';
import User from '../models/UserModel.js';

export const downloadAllUserProgress = async (req, res) => {
  try {
    const clientId = req.params.clientId;

    //  Step 1: Find enrollments directly using clientId
    const enrollments = await Enrollment.find({ clientId }).lean();

    const courseIds = enrollments.map(e => e.course);
    const studentIds = enrollments.map(e => e.student);

    //  Step 2: Fetch related courses and users
    const courses = await Course.find({ courseId: { $in: courseIds } }).lean();
    const users = await User.find({ userId: { $in: studentIds } }).lean();

    //  Step 3: Prepare lookup maps
    const courseMap = Object.fromEntries(courses.map(c => [c.courseId, c]));
    const userMap = Object.fromEntries(users.map(u => [u.userId, u]));

    //  Step 4: Prepare Excel workbook
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Progress Report');

    sheet.columns = [
      { header: 'Course Name', key: 'courseTitle', width: 30 },
      { header: 'Staff/Client Name', key: 'userName', width: 30 },
      { header: 'Role', key: 'role', width: 15 },
      { header: 'Completed %', key: 'completed', width: 15 },
    ];

    for (const enr of enrollments) {
      const course = courseMap[enr.course];
      const user = userMap[enr.student];
      if (!course || !user) continue;

      const userName = `${user.firstName || ''} ${user.lastName || ''}`.trim();

      sheet.addRow({
        courseTitle: course.title,
        userName,
        role: user.role,
        completed: `${enr.completedPercentage || 0}%`,
      });
    }

    //  Step 5: Send the Excel file
    const buffer = await workbook.xlsx.writeBuffer();
    const today = new Date().toLocaleDateString('en-GB').split('/').join('-'); // dd-mm-yyyy

    res.setHeader(
      'Content-Disposition',
      `attachment; filename="progress-report-${today}.xlsx"`
    );
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.send(buffer);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Error generating progress report' });
  }
};

