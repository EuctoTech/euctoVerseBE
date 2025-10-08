import EnrollmentService from "../services/EnrollmentService.js";
import catcher from "../utils/catcher.js";
import Course from "../models/CourseModel.js";
import Enrollment from "../models/EnrollmentModel.js";

const EnrollmentController = {
  enorll: catcher(async (req, res) => {
    console.log("Starting Enrolllllllllllllll");
    
    const userData = req.user;
    const clickedCourseId = parseInt(req.params.courseId);

    // 1. Get clicked course details
    const selectedCourse = await Course.findOne({ courseId: clickedCourseId });
    if (!selectedCourse) {
      return res.status(404).json({ message: "Course not found" });
    }

    // 2. Determine the group (parent + all children)
    const parentId = selectedCourse.parentCourseId || selectedCourse.courseId;

    // 3. Find all related course IDs
    const allRelatedCourses = await Course.find({
      $or: [{ courseId: parentId }, { parentCourseId: parentId }],
    });

    const relatedCourseIds = allRelatedCourses.map((c) => c.courseId);

    // 4. Check if the user already enrolled in one of the related courses
    const alreadyEnrolled = await Enrollment.findOne({
      student: userData.userId,
      course: { $in: relatedCourseIds },
    });

    if (alreadyEnrolled) {
      return res
        .status(303) //see  other
        .json({ message: "Already enrolled in this course group." });
    }

    // 5. Proceed to enroll
    const enrollment = await EnrollmentService.enrollUser(
      clickedCourseId,
      userData
    );
    return res
      .status(200)
      .json({ data: enrollment, message: "Enrolled successfully" });
  }),
};
export default EnrollmentController;
