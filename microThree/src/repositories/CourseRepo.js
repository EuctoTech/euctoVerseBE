import Course from "../models/CourseModel.js";
import Enrollment from "../models/EnrollmentModel.js";
import Lesson from "../models/LessonModel.js";
import LessonProgress from "../models/LessonProgressModel.js";
import ModuleProgress from "../models/ModuleProgressModel.js";
import CourseCriteria from "../models/CourseCriteriaModel.js";
import Module from "../models/ModuleModel.js";
import runWithTransaction from "../utils/rollbackCommit.js";
import logger from "../configs/loggers.js";
import User from "../models/UserModel.js";
import moment from "moment-timezone";
import Notification from "../models/NotificationModel.js";
import generateCertificate from "../helpers/genCert.js";
import uploadBufferToS3 from "../utils/saveBufferToS3.js";
import fetchByRole from "../services/fetchByRole.js";
import SurveyLesson from "../models/SurveyLesson.js";
import SurveyResponse from "../models/SurveyResponse.js";
import mongoose from 'mongoose';
const ObjectId = mongoose.Types.ObjectId;

const CourseRepo = {
  getCourseByCourseCriteria: async (criteria) => {
    const todayDate = new Date();
    todayDate.setHours(todayDate.getHours() + 5);
    todayDate.setMinutes(todayDate.getMinutes() + 30);
    const course = await Course.aggregate([
      {
        $lookup: {
          from: "coursecriterias",
          localField: "courseId",
          foreignField: "courseId",
          as: "courseCriteria",
        },
      },
      {
        $unwind: {
          path: "$courseCriteria",
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $lookup: {
          from: "modules",
          localField: "courseId",
          foreignField: "course",
          as: "modules",
        },
      },
      {
        $unwind: {
          path: "$modules",
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $match: {
          $and: [
            ...criteria,
            { isActive: true },
            { startDate: { $lte: todayDate } },
            { endDate: { $gte: todayDate } },
          ],
        },
      },
      {
        $project: {
          _id: 0,
          courseId: 1,
          title: 1,
          image: 1,
          description: 1,
          startDate: 1,
          endDate: 1,
          courseCriteria: 1,
          modules: {
            moduleId: "$modules.moduleId",
            title: "$modules.title",
          },
        },
      },
      {
        $group: {
          _id: "$courseId",
          courseId: { $first: "$courseId" },
          title: { $first: "$title" },
          image: { $first: "$image" },
          description: { $first: "$description" },
          startDate: { $first: "$startDate" },
          endDate: { $first: "$endDate" },
          enrolledAt: { $first: "$enrolledAt" },
          startedAt: { $first: "$startedAt" },
          completedAt: { $first: "$completedAt" },
          isCompleted: { $first: "$isCompleted" },
          completedPercentage: { $first: "$completedPercentage" },
          createdAt: { $first: "$createdAt" },
          updatedAt: { $first: "$updatedAt" },
          modules: { $push: "$modules" },
        },
      },
    ]);
    return course;
  },
  getCourseById: async (courseId, userId) => {
    console.log("getting course", courseId, userId);

    // Step 1: Find course and related enrollment for the user
    const course = await Course.findOne({
      courseId: parseInt(courseId),
    }).lean();
    if (!course) return null;

    const enrollment = await Enrollment.findOne({
      course: parseInt(courseId),
      student: userId,
    }).lean();
    if (!enrollment) return null;

    course.enrollment = enrollment;

    // Step 2: Find all modules for the course
    let modules = await Module.find({ course: parseInt(courseId) }).lean();

    // Step 3: For each module, attach progress, lessons and their progress
    modules = await Promise.all(
      modules.map(async (module) => {
        // Module progress
        const progress = await ModuleProgress.findOne({
          moduleId: module.moduleId,
          enrollmentId: enrollment.enrollmentId,
        }).lean();

        module.progress = progress || null;

        // Lessons for the module
        const lessons = await Lesson.find({ module: module.moduleId }).lean();

        // Attach lesson progress
        const lessonsWithProgress = await Promise.all(
          lessons.map(async (lesson) => {
            const lessonProgress = await LessonProgress.findOne({
              lessonId: lesson.lessonId,
              enrollmentId: enrollment.enrollmentId,
            }).lean();

            return {
              ...lesson,
              progress: lessonProgress || null,
            };
          })
        );

        // Surveys
        const preSurveysRaw = await SurveyLesson.find({
          moduleId: module.moduleId,
          surveyType: "pre",
        }).sort({ createdAt: 1 });

        const postSurveysRaw = await SurveyLesson.find({
          moduleId: module.moduleId,
          surveyType: "post",
        }).sort({ createdAt: 1 });

        const presurveys = await Promise.all(
          preSurveysRaw.map(async (survey) => {
            const completed = await SurveyResponse.exists({
              surveyLessonId: survey._id,
              userId,
            });
            return {
              ...survey.toObject(),
              completed: !!completed,
            };
          })
        );

        const postsurveys = await Promise.all(
          postSurveysRaw.map(async (survey) => {
            const completed = await SurveyResponse.exists({
              surveyLessonId: survey._id,
              userId,
            });
            return {
              ...survey.toObject(),
              completed: !!completed,
            };
          })
        );

        return {
          presurveys,
          moduleId: module.moduleId,
          title: module.title,
          progress: module.progress,
          lessons: lessonsWithProgress,
          postsurveys,
        };
      })
    );

    return {
      ...course,
      modules,
    };
  },
  getCourseById2: async (courseId, userId) => {
    let course = await Course.findOne({ courseId });
    let enrollment = await Enrollment.findOne({
      student: userId,
      course: courseId,
    });
    if (course && enrollment) {
      const modules = await Module.aggregate([
        { $match: { course: course.courseId } },
        {
          $lookup: {
            from: "moduleprogresses",
            localField: "moduleId",
            foreignField: "moduleId",
            as: "progress",
          },
        },
        {
          $unwind: {
            path: "$progress",
            preserveNullAndEmptyArrays: true,
          },
        },
        {
          $match: { "progress.enrollmentId": enrollment.enrollmentId },
        },
        {
          $lookup: {
            from: "lessons",
            localField: "moduleId",
            foreignField: "module",
            as: "lessons",
          },
        },
        {
          $unwind: {
            path: "$lessons",
            preserveNullAndEmptyArrays: true,
          },
        },
        {
          $lookup: {
            from: "lessonprogresses",
            localField: "lessons.lessonId",
            foreignField: "lessonId",
            as: "lessons.progress",
          },
        },
        {
          $unwind: {
            path: "$lessons.progress",
            preserveNullAndEmptyArrays: true,
          },
        },
        {
          $match: { "lessons.progress.enrollmentId": enrollment.enrollmentId },
        },
        {
          $group: {
            _id: "$moduleId",
            moduleId: { $first: "$moduleId" },
            title: { $first: "$title" },
            progress: { $first: "$progress" },
            lessons: { $push: "$lessons" },
          },
        },
        {
          $project: {
            _id: 0,
            moduleId: 1,
            title: 1,
            progress: {
              isCompleted: 1,
              completedAt: 1,
              completedPercentage: 1,
              enrollmentId: 1,
            },
            lessons: {
              lessonId: 1,
              title: 1,
              type: 1,
              source: 1,
              totalGrade: 1,
              questions: 1,
              progress: {
                isCompleted: 1,
                completedAt: 1,
                completedPercentage: 1,
                completedTime: 1,
                isLessonCompleted: 1,
                score: 1,
                completedPercentage: 1,
                enrollmentId: 1,
                questions: 1,
              },
            },
          },
        },
      ]);
      course = { ...course._doc, modules, enrollment };
    }
    return course;
  },
  getLessonById: async (lessonId, userId) => {
    const lessonDoc = await Lesson.findOne({ lessonId: parseInt(lessonId) });
    const enrollment = await Enrollment.findOne({
      student: userId,
      course: lessonDoc.course,
    });
    const lesson = await LessonProgress.aggregate([
      {
        $match: {
          enrollmentId: enrollment.enrollmentId,
          lessonId: parseInt(lessonId),
        },
      },
      {
        $lookup: {
          from: "lessons",
          localField: "lessonId",
          foreignField: "lessonId",
          as: "lesson",
        },
      },
      {
        $unwind: "$lesson",
      },
      {
        $lookup: {
          from: "modules",
          localField: "moduleId",
          foreignField: "module",
          as: "modules",
        },
      },
      {
        $unwind: "$modules",
      },
      {
        $project: {
          _id: 0,
          lessonId: "$lesson.lessonId",
          title: "$lesson.title",
          type: "$lesson.type",
          source: "$lesson.source",
          totalGrade: "$lesson.totalGrade",
          questions: "$lesson.questions",
          answeredQuestion: "$questions",
          activity: "$lesson.activity",
          isCompleted: 1,
          completedAt: 1,
          completedPercentage: 1,
          completedTime: 1,
          isLessonCompleted: 1,
          score: 1,
          enrollmentId: 1,
          lmId: "$lesson.module",
          courseId: "$lesson.course",
          module: "$modules",
        },
      },
    ]);
    const modules = await Module.find({ course: lessonDoc.course }).sort({
      moduleId: -1,
    });
    return {
      ...lesson[0],
      isLastModule: modules[0].moduleId === lesson[0].lmId,
    };
  },
  getEnrolledCourse: async (userData) => {
    const enrolledCourses = await Enrollment.aggregate([
      {
        $match: {
          student: userData.userId,
        },
      },
      {
        $lookup: {
          from: "courses",
          localField: "course",
          foreignField: "courseId",
          as: "course",
        },
      },
      {
        $unwind: "$course",
      },
      {
        $project: {
          _id: 0,
          courseId: "$course.courseId",
          title: "$course.title",
          image: "$course.image",
          description: "$course.description",
          enrolledAt: 1,
          startedAt: 1,
          completedAt: 1,
          isCompleted: 1,
          completedPercentage: 1,
          createdAt: 1,
          updatedAt: 1,
        },
      },
    ]);
    return enrolledCourses;
  },
  getRecentCourses: async (userData) => {
    const filters = {student:userData?.userId}
    const filterBy = fetchByRole({user:userData,filters})
    const courses = await Enrollment.aggregate([
      {
        $match: filterBy,
      },
      {
        $lookup: {
          from: "courses",
          localField: "course",
          foreignField: "courseId",
          as: "course",
        },
      },
      {
        $unwind: "$course",
      },
      {
        $lookup: {
          from: "modules",
          localField: "course.courseId",
          foreignField: "course",
          as: "modules",
        },
      },
      {
        $unwind: {
          path: "$modules",
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $project: {
          _id: 0,
          courseId: "$course.courseId",
          title: "$course.title",
          image: "$course.image",
          description: "$course.description",
          startDate: "$course.startDate",
          endDate: "$course.endDate",
          parentCourseId: "$course.parentCourseId",
          enrolledAt: 1,
          startedAt: 1,
          completedAt: 1,
          isCompleted: 1,
          completedPercentage: 1,
          createdAt: 1,
          updatedAt: 1,
          modules: {
            moduleId: "$modules.moduleId",
            title: "$modules.title",
          },
        },
      },
      {
        $group: {
          _id: "$courseId",
          courseId: { $first: "$courseId" },
          title: { $first: "$title" },
          image: { $first: "$image" },
          description: { $first: "$description" },
          startDate: { $first: "$startDate" },
          endDate: { $first: "$endDate" },
          parentCourseId: { $first: "$parentCourseId" },
          enrolledAt: { $first: "$enrolledAt" },
          startedAt: { $first: "$startedAt" },
          completedAt: { $first: "$completedAt" },
          isCompleted: { $first: "$isCompleted" },
          completedPercentage: { $first: "$completedPercentage" },
          createdAt: { $first: "$createdAt" },
          updatedAt: { $first: "$updatedAt" },
          modules: { $push: "$modules" },
        },
      },
      {
        $sort: {
          updatedAt: -1,
        },
      },
    ]);
    return courses;
  },
  getModulesByEnrolmentId: async (enrollmentId) => {
    const modules = await ModuleProgress.aggregate([
      {
        $match: {
          enrollment: enrollmentId,
        },
      },
      {
        $lookup: {
          from: "modules",
          localField: "module",
          foreignField: "moduleId",
          as: "module",
        },
      },
      {
        $unwind: "$module",
      },
      {
        $project: {
          _id: 0,
          moduleId: "$module.moduleId",
          title: "$module.title",
          isCompleted: 1,
          completedAt: 1,
          completedPercentage: 1,
        },
      },
    ]);
    return modules;
  },
  getEnrolledLessonsByModuleId: async (moduleId, enrollmentId) => {
    const lessons = await LessonProgress.aggregate([
      {
        $match: {
          enrollment: enrollmentId,
          module: moduleId,
        },
      },
      {
        $lookup: {
          from: "lessons",
          localField: "lesson",
          foreignField: "lessonId",
          as: "lesson",
        },
      },
      {
        $unwind: "$lesson",
      },
      {
        $project: {
          _id: 0,
          lessonId: "$lesson.lessonId",
          title: "$lesson.title",
          isCompleted: 1,
          completedAt: 1,
          completedPercentage: 1,
        },
      },
    ]);
    return lessons;
  },
  saveLessonProgress: async (lessonId, userData, data) => {
    console.log("---- saveLessonProgress LOG ----");
    console.log("Lesson ID:", lessonId);
    console.log("User Data:", JSON.stringify(userData, null, 2));
    console.log("Progress Data:", JSON.stringify(data, null, 2));
    console.log("--------------------------------");

    const userId = userData.userId;
    const lessonDoc = await Lesson.findOne({ lessonId: parseInt(lessonId) });
    console.log("Fetched Lesson Document:", lessonDoc);

    const enrollment = await Enrollment.findOne({
      student: userId,
      course: lessonDoc.course,
    });
    console.log("Fetched Enrollment:", enrollment);

    let lessonProgress = await LessonProgress.findOne({
      lessonId: lessonDoc.lessonId,
      enrollmentId: enrollment.enrollmentId,
    });
    console.log("Fetched LessonProgress (before creation):", lessonProgress);

    if (!lessonProgress) {
      lessonProgress = new LessonProgress({
        lessonId: lessonDoc.lessonId,
        enrollmentId: enrollment.enrollmentId,
        score: 0,
        questions: [],
        completedPercentage: 0,
        isLessonCompleted: false,
        startedAt: new Date(),
      });
      console.log("Created new LessonProgress:", lessonProgress);
    }

    if (lessonDoc.type === "assessment") {
      console.log("Lesson Type: assessment");
      const questionExists = lessonDoc.questions.some(
        (q) => q._id.toString() === data.questionId
      );
      if (!questionExists) {
        console.error("Question not found in lesson:", data.questionId);
        return;
      }

      const existingIndex = lessonProgress.questions.findIndex(
        (q) => q.sourceQuestionId.toString() === data.questionId
      );
      const question = lessonDoc.questions.find(
        (q) => q._id.toString() === data.questionId
      );

      if (existingIndex !== -1) {
        const prevAnswer = lessonProgress.questions[existingIndex].answer;
        const wasCorrect = prevAnswer === question.correctAnswer;
        const isNowCorrect = data.selectedOption === question.correctAnswer;

        if (wasCorrect && !isNowCorrect) {
          lessonProgress.score = Math.max(
            0,
            lessonProgress.score - question.points
          );
        } else if (!wasCorrect && isNowCorrect) {
          lessonProgress.score += question.points;
        }

        lessonProgress.questions[existingIndex].answer = data.selectedOption;
      } else {
        const isCorrect = question.correctAnswer === data.selectedOption;
        if (isCorrect) {
          lessonProgress.score += question.points;
        }

        lessonProgress.questions.push({
          sourceQuestionId: data.questionId,
          answer: data.selectedOption,
        });
      }

      const totalQuestions = lessonDoc.questions.length;
      const answeredQuestions = lessonProgress.questions.length;

      lessonProgress.completedPercentage = Math.round(
        (answeredQuestions / totalQuestions) * 100
      );
      lessonProgress.isLessonCompleted =
        lessonProgress.completedPercentage === 100;
    } else if (lessonDoc.type === "video") {
      console.log("Lesson Type: video");

      // If already 100%, skip updating
      if (
        lessonProgress.completedPercentage === 100 &&
        lessonProgress.isLessonCompleted
      ) {
        console.log("Video already completed. Skipping update.");
      } else {
        lessonProgress.completedPercentage = data.completedPercentage;
        lessonProgress.isLessonCompleted = data.isCompleted;
        lessonProgress.completedTime = data.completedTime;
      }
    }

    // else if (lessonDoc.type === "video") {
    //     console.log("Lesson Type: video");
    //     lessonProgress.completedPercentage = data.completedPercentage;
    //     lessonProgress.isLessonCompleted = data.isCompleted;
    //     lessonProgress.completedTime = data.completedTime;
    //   }

    await lessonProgress.save();
    console.log("LessonProgress saved:", lessonProgress);

    let moduleProgress = await ModuleProgress.findOne({
      moduleId: lessonDoc.module,
      enrollmentId: enrollment.enrollmentId,
    });

    if (!moduleProgress) {
      moduleProgress = new ModuleProgress({
        moduleId: lessonDoc.module,
        enrollmentId: enrollment.enrollmentId,
        completedPercentage: 0,
        isCompleted: false,
        startedAt: new Date(),
      });
    }

    const lessonsInModule = await Lesson.find({
      module: lessonDoc.module,
      type: { $in: ["assessment", "video"] },
    });

    let completedLessonsInModule = await LessonProgress.find({
      lessonId: { $in: lessonsInModule.map((item) => item.lessonId) },
      enrollmentId: enrollment.enrollmentId,
    });

    completedLessonsInModule = completedLessonsInModule.map((item) =>
      item.lessonProgressId === lessonProgress.lessonProgressId
        ? lessonProgress
        : item
    );

    moduleProgress.completedPercentage = Math.round(
      completedLessonsInModule.reduce(
        (sum, item) => sum + item.completedPercentage,
        0
      ) / completedLessonsInModule.length
    );
    moduleProgress.isCompleted = moduleProgress.completedPercentage === 100;

    await moduleProgress.save();

    const modulesInCourse = await Module.find({ course: lessonDoc.course });

    let completedModulesInCourse = await ModuleProgress.find({
      moduleId: { $in: modulesInCourse.map((item) => item.moduleId) },
      enrollmentId: enrollment.enrollmentId,
    });

    completedModulesInCourse = completedModulesInCourse.map((item) =>
      item.moduleProgressId === moduleProgress.moduleProgressId
        ? moduleProgress
        : item
    );

    enrollment.completedPercentage = Math.round(
      completedModulesInCourse.reduce(
        (sum, item) => sum + item.completedPercentage,
        0
      ) / completedModulesInCourse.length
    );
    enrollment.isCompleted = enrollment.completedPercentage === 100;
    enrollment.completedAt = enrollment.isCompleted ? new Date() : null;

    if (enrollment.isCompleted) {
      const course = await Course.findOne({ courseId: lessonDoc.course });
      console.log("📘 Course fetched:", course?.title);

      let program;
      let clientId;

      if (course?.parentCourseId) {
        console.log("🔗 Parent course ID found:", course.parentCourseId);

        const parentCourse = await Course.findOne({
          courseId: course.parentCourseId,
        });
        console.log("📘 Parent course fetched:", parentCourse?.title);

        program = parentCourse?.title || course.title;
        clientId = parentCourse?.clientId || course.clientId;

        console.log("📚 Program title (from parent):", program);
        console.log("🏢 Client ID (from parent):", clientId);
      } else {
        program = course.title;
        clientId = course.clientId;

        console.log("📚 Program title (no parent):", program);
        console.log("🏢 Client ID (no parent):", clientId);
      }

      const formattedDate = new Date(
        enrollment.completedAt || course.endDate
      ).toLocaleDateString("en-GB");

      const certData = {
        name: `${userData.firstName} ${userData.lastName}`,
        program: program,
        date: formattedDate,
        clientId: clientId,
      };

      console.log("📝 Certificate data prepared:", certData);

      const imageBuffer = await generateCertificate(certData);
      console.log("🖼️ Certificate image buffer generated");

      const result = await uploadBufferToS3(
        imageBuffer,
        `certificate-${userData.userId}-${course.courseId}.png`,
        clientId
      );
      console.log("☁️ Certificate uploaded to S3:", result.Location);

      enrollment.certificate = result.Location;
    }

    await enrollment.save();
    console.log("Enrollment saved:", enrollment);
    console.log("---- saveLessonProgress COMPLETED ----");
    return;
  },
getCourseAndProgressByCourseCriteria: async (criteria, userId) => {
  try {
    console.log("➡️ Starting getCourseAndProgressByCourseCriteria...");
    console.log("📥 Criteria received:", JSON.stringify(criteria, null, 2));
    console.log("👤 User ID received:", userId);

    // Step 1: Get matching CourseCriteria
    console.log("🔍 Fetching CourseCriteria...");
    const courseCriterias = await CourseCriteria.find({ $and: criteria });
    const courseIds = courseCriterias.map(c => c.courseId);

    console.log("🆔 Matched Course IDs from criteria:", courseIds);

    if (!courseIds.length) {
      console.log("⚠️ No course criterias found. Returning empty list.");
      return [];
    }

    // Step 2: Fetch Courses
    console.log("📚 Fetching Courses...");
    const courses = await Course.find({ courseId: { $in: courseIds } }).lean();

    // Step 3: Fetch Enrollment Progress for this user
    console.log("📊 Fetching Enrollments for user...");
    const enrollments = await Enrollment.find({
      student: userId,
      course: { $in: courseIds }
    }).lean();

    // Step 4: Construct result with merge logic
    const results = [];

    for (const course of courses) {
      const matchingCriteria = courseCriterias.find(c => c.courseId === course.courseId);
      const matchingEnrollment = enrollments.find(e => e.course === course.courseId);

      // Match must exist in both criteria and enrollment
      if (!matchingEnrollment || !matchingCriteria) continue;

      const progress = {
        enrollmentId: matchingEnrollment.enrollmentId,
        completedPercentage: matchingEnrollment.completedPercentage,
        student: matchingEnrollment.student,
      };

      results.push({
        _id: course.courseId, // keeping _id for grouping if needed
        courseId: course.courseId,
        title: course.title,
        image: course.image,
        description: course.description,
        startDate: course.startDate,
        endDate: course.endDate,
        enrolledAt: matchingEnrollment.enrolledAt,
        startedAt: matchingEnrollment.startedAt,
        completedAt: matchingEnrollment.completedAt,
        isCompleted: matchingEnrollment.isCompleted,
        completedPercentage: matchingEnrollment.completedPercentage,
        createdAt: course.createdAt,
        updatedAt: matchingEnrollment.updatedAt || null,
        isActive: course.isActive,
        courseCriteria: matchingCriteria,
        progress: [progress],
      });
    }

    console.log("✅ Final Result Prepared:", JSON.stringify(results, null, 2));
    return results;
  } catch (error) {
    console.error("❌ Error in getCourseAndProgressByCourseCriteria:", error);
    throw error;
  }
},


getCourseAndProgressByCourseCriteriaV23: async (criteria, userId) => {
  try {
    console.log("Starting getCourseAndProgressByCourseCriteria...");
    console.log("Criteria received:", JSON.stringify(criteria, null, 2));
    console.log("User ID received:", userId);

    const course = await Course.aggregate([
      {
        $lookup: {
          from: "coursecriterias",
          localField: "courseId",
          foreignField: "courseId",
          as: "courseCriteria",
        },
      },
      {
        $unwind: "$courseCriteria",
      },
      {
        $lookup: {
          from: "enrollments",
          localField: "courseId",
          foreignField: "course",
          as: "progress",
        },
      },
      {
        $unwind: {
          path: "$progress",
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $match: {
          $and: [...criteria, { "progress.student": userId }],
        },
      },
      {
        $project: {
          _id: 0,
          courseId: 1,
          title: 1,
          image: 1,
          description: 1,
          startDate: 1,
          endDate: 1,
          createdAt: 1,
          courseCriteria: 1,
          isActive: 1,
          progress: {
            enrollmentId: "$progress.enrollmentId",
            completedPercentage: "$progress.completedPercentage",
            student: "$progress.student",
          },
        },
      },
      {
        $group: {
          _id: "$courseId",
          courseId: { $first: "$courseId" },
          title: { $first: "$title" },
          image: { $first: "$image" },
          description: { $first: "$description" },
          startDate: { $first: "$startDate" },
          endDate: { $first: "$endDate" },
          enrolledAt: { $first: "$enrolledAt" },
          startedAt: { $first: "$startedAt" },
          completedAt: { $first: "$completedAt" },
          isCompleted: { $first: "$isCompleted" },
          completedPercentage: { $first: "$completedPercentage" },
          createdAt: { $first: "$createdAt" },
          updatedAt: { $first: "$updatedAt" },
          isActive: { $first: "$isActive" },
          progress: { $push: "$progress" },
        },
      },
    ]);

    console.log("Aggregation complete. Courses fetched:", JSON.stringify(course, null, 2));

    return course;
  } catch (error) {
    console.error("Error in getCourseAndProgressByCourseCriteria:", error);
    throw error;
  }
},
  getUsersByCourseCritria: async (courseCriteria, courseId) => {
    let critera = [];
    if (!courseCriteria.userRole.includes("*")) {
      critera.push({
        role: courseCriteria.userRole[0] === "client" ? "customer" : "employee",
      });
    }
    if (
      !courseCriteria.center.includes("*") &&
      courseCriteria.center.length > 0
    ) {
      critera.push({ centerId: { $in: courseCriteria.center } });
    }
    if (
      !courseCriteria.group.includes("*") &&
      courseCriteria.group.length > 0
    ) {
      critera.push({ groupId: { $in: courseCriteria.group } });
    }
    if (
      !courseCriteria.location.includes("*") &&
      courseCriteria.location.length > 0
    ) {
      critera.push({ locationId: { $in: courseCriteria.location } });
    }
    if (
      !courseCriteria.department.includes("*") &&
      courseCriteria.department.length > 0
    ) {
      critera.push({ departmentId: { $in: courseCriteria.department } });
    }
    if (
      !courseCriteria.designation.includes("*") &&
      courseCriteria.designation.length > 0
    ) {
      critera.push({ designationId: { $in: courseCriteria.designation } });
    }
    if (
      !courseCriteria.branch.includes("*") &&
      courseCriteria.branch.length > 0
    ) {
      critera.push({ branchId: { $in: courseCriteria.branch } });
    }
    const users = await User.aggregate([
      {
        $lookup: {
          from: "enrollments",
          localField: "userId",
          foreignField: "student",
          as: "enrollment",
        },
      },
      {
        $unwind: {
          path: "$enrollment",
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $match: {
          $and: [
            ...critera,
            { isActive: true },
            {
              $or: [
                { "enrollment.course": courseId },
                { enrollment: { $eq: null } },
              ],
            },
          ],
        },
      },
      {
        $project: {
          _id: 0,
          userId: 1,
          firstName: 1,
          lastName: 1,
          name: 1,
          email: 1,
          phone: 1,
          enrollment: {
            id: "$enrollment.enrollmentId",
            completedPercentage: "$enrollment.completedPercentage",
          },
        },
      },
    ]);
    return users;
  },
  //  getAchievements: async (userData) => {
  //   console.log("📌 Incoming userData:", userData);

  //   // Step 1: Fetch completed enrollments
  //   const achievements = await Enrollment.find({
  //     student: userData.userId,
  //     isCompleted: true,
  //   });
  //   console.log("✅ Completed Enrollments:", achievements);

  //   // Step 2: Get lessons of those courses (excluding video type)
  //   const courseIds = achievements.map((item) => item.course);
  //   console.log("🎯 Course IDs for completed enrollments:", courseIds);

  //   const lessons = await Lesson.find({
  //     course: { $in: courseIds },
  //     type: { $ne: "video" },
  //   });
  //   console.log("📚 Lessons (non-video):", lessons);

  //   const lessonIds = lessons.map((item) => item.lessonId);
  //   console.log("📘 Lesson IDs (non-video):", lessonIds);

  //   // Step 3: Aggregate lesson progresses with detailed lookups
  //   const lessonProgresses = await LessonProgress.aggregate([
  //     {
  //       $lookup: {
  //         from: "enrollments",
  //         localField: "enrollmentId",
  //         foreignField: "enrollmentId",
  //         as: "enrollment",
  //       },
  //     },
  //     {
  //       $unwind: "$enrollment",
  //     },
  //     {
  //       $lookup: {
  //         from: "lessons",
  //         localField: "lessonId",
  //         foreignField: "lessonId",
  //         as: "lesson",
  //       },
  //     },
  //     {
  //       $unwind: "$lesson",
  //     },
  //     {
  //       $lookup: {
  //         from: "courses",
  //         localField: "enrollment.course",
  //         foreignField: "courseId",
  //         as: "course",
  //       },
  //     },
  //     {
  //       $unwind: "$course",
  //     },
  //     {
  //       $match: {
  //         lessonId: { $in: lessonIds },
  //       },
  //     },
  //     {
  //       $group: {
  //         _id: "$enrollmentId",
  //         totalGrade: { $sum: "$lesson.totalGrade" },
  //         totalScore: { $sum: "$score" },
  //         courseTitle: { $first: "$course.title" },
  //         courseImage: { $first: "$course.image" },
  //         description: { $first: "$course.description" },
  //         startDate: { $first: "$course.startDate" },
  //         endDate: { $first: "$course.endDate" },
  //       },
  //     },
  //   ]);

  //   console.log("🏆 Aggregated Achievements:", lessonProgresses);

  //   return lessonProgresses;
  // },
//   getAchievements: async (userData) => {
//     console.log("📌 Incoming userData:", userData);

//     // Step 1: Get completed enrollments
//     const enrollments = await Enrollment.find({
//       student: userData.userId,
//       isCompleted: true,
//     });
//     console.log("✅ Completed Enrollments:", enrollments);

//     if (!enrollments.length) {
//       console.log("⚠️ No completed enrollments found.");
//       return [];
//     }

//     // Step 2: Extract courseIds and enrollmentIds
//     const courseIds = enrollments.map((e) => e.course);
//     const enrollmentIds = enrollments.map((e) => e.enrollmentId);
//     console.log("🎯 Course IDs:", courseIds);
//     console.log("🆔 Enrollment IDs:", enrollmentIds);

//     // Step 3: Get lessons (excluding video type)
//     const lessons = await Lesson.find({
//       course: { $in: courseIds },
//       type: { $ne: "video" },
//     });
//     console.log("📚 Lessons (non-video):", lessons);

//     const lessonIdSet = new Set(lessons.map((l) => l.lessonId));

//     // Step 4: Get lesson progresses for those enrollments
//     const lessonProgresses = await LessonProgress.find({
//       enrollmentId: { $in: enrollmentIds },
//       lessonId: { $in: Array.from(lessonIdSet) },
//     });
//     console.log("📝 Lesson Progresses:", lessonProgresses);

//     // Step 5: Map courseId to course info
//     const courseMap = {};
//     const courses = await Course.find({ courseId: { $in: courseIds } });
//     courses.forEach((c) => {
//       courseMap[c.courseId] = c;
//     });
//     console.log("📘 Courses:", courseMap);

//     // Step 6: Map lessonId to lesson
//     const lessonMap = {};
//     lessons.forEach((l) => {
//       lessonMap[l.lessonId] = l;
//     });

//     // Step 7: Group results by enrollmentId
//     const resultMap = {};

//     for (const progress of lessonProgresses) {
//       const enrollmentId = progress.enrollmentId;
//       const lesson = lessonMap[progress.lessonId];
//       const enrollment = enrollments.find(
//         (e) => e.enrollmentId === enrollmentId
//       );
//       const course = courseMap[enrollment?.course];

//       // if (!resultMap[enrollmentId]) {
//       //   resultMap[enrollmentId] = {
//       //     enrollmentId,
//       //     totalGrade: 0,
//       //     totalScore: 0,
//       //     courseTitle: course?.title,
//       //     courseImage: course?.image,
//       //     description: course?.description,
//       //     startDate: course?.startDate,
//       //     endDate: course?.endDate,
//       //   };
//       // }
// if (!resultMap[enrollmentId]) {
//   resultMap[enrollmentId] = {
//     _id: enrollmentId, // ✅ match old format for mobile compatibility
//     totalGrade: 0,
//     totalScore: 0,
//     courseTitle: course?.title || '',
//     // courseImage: course?.image || '',
//      courseImage: (course?.image && !course.image.includes("undefined"))
//       ? course.image
//       : 'https://eucto.com/eucto-verse/wp-content/uploads/2025/01/Eucto-verse-png-1.png',
//     description: course?.description || '',
//     startDate: course?.startDate || null,
//     endDate: course?.endDate || null,
//   };
// }

//       resultMap[enrollmentId].totalGrade += lesson?.totalGrade || 0;
//       resultMap[enrollmentId].totalScore += progress?.score || 0;
//     }

//     const finalResults = Object.values(resultMap);
//     console.log("🏆 Final Achievements:", finalResults);

//     return finalResults;
//   },
// getAchievements: async (userData) => {
//   console.log("📌 Incoming userData:", userData);

//   // Step 1: Get completed enrollments
//   const enrollments = await Enrollment.find({
//     student: userData.userId,
//     isCompleted: true,
//   });
//   console.log("✅ Completed Enrollments:", enrollments);

//   if (!enrollments.length) {
//     console.log("⚠️ No completed enrollments found.");
//     return [];
//   }

//   // Step 2: Extract courseIds and enrollmentIds
//   const courseIds = enrollments.map((e) => e.course);
//   const enrollmentIds = enrollments.map((e) => e.enrollmentId);
//   console.log("🎯 Course IDs:", courseIds);
//   console.log("🆔 Enrollment IDs:", enrollmentIds);

//   // Step 3: Get lessons (excluding video type)
//   const lessons = await Lesson.find({
//     course: { $in: courseIds },
//     type: { $ne: "video" },
//   });
//   console.log("📚 Lessons (non-video):", lessons);

//   const lessonIdSet = new Set(lessons.map((l) => l.lessonId));

//   // Step 4: Get lesson progresses for those enrollments
//   const lessonProgresses = await LessonProgress.find({
//     enrollmentId: { $in: enrollmentIds },
//     lessonId: { $in: Array.from(lessonIdSet) },
//   });
//   console.log("📝 Lesson Progresses:", lessonProgresses);

//   // Step 5: Map courseId to course info
//   const courses = await Course.find({ courseId: { $in: courseIds } });
//   const courseMap = {};
//   const parentIds = [];

//   courses.forEach((c) => {
//     courseMap[c.courseId] = c;
//     if (c.parentId) parentIds.push(c.parentId);
//   });

//   // Step 5.1: Fetch parent courses if any
//   const parentCourses = await Course.find({ courseId: { $in: parentIds } });
//   const parentMap = {};
//   parentCourses.forEach((p) => {
//     parentMap[p.courseId] = p;
//   });
//   console.log("📘 Courses:", courseMap);
//   console.log("👪 Parent Courses:", parentMap);

//   // Step 6: Map lessonId to lesson
//   const lessonMap = {};
//   lessons.forEach((l) => {
//     lessonMap[l.lessonId] = l;
//   });

//   // Step 7: Group results by enrollmentId
//   const resultMap = {};

//   for (const progress of lessonProgresses) {
//     const enrollmentId = progress.enrollmentId;
//     const lesson = lessonMap[progress.lessonId];
//     const enrollment = enrollments.find(
//       (e) => e.enrollmentId === enrollmentId
//     );
//     const course = courseMap[enrollment?.course];
//     const parent = course?.parentId ? parentMap[course.parentId] : null;

//     // if (!resultMap[enrollmentId]) {
//     //   resultMap[enrollmentId] = {
//     //     _id: enrollmentId, // mobile-compatible field
//     //     totalGrade: 0,
//     //     totalScore: 0,
//     //     courseTitle: "sxxxxxxxxx",
//     //     courseImage:
//     //       (parent?.image && !parent.image.includes("undefined")) ? parent.image :
//     //       (course?.image && !course.image.includes("undefined")) ? course.image :
//     //       'https://eucto.com/eucto-verse/wp-content/uploads/2025/01/Eucto-verse-png-1.png',
//     //     description:"sxxxxxxxxx",
//     //     startDate: course?.startDate || null,
//     //     endDate: course?.endDate || null,
//     //   };
//     // }
//  if (!resultMap[enrollmentId]) {
//       resultMap[enrollmentId] = {
//         _id: enrollmentId, // mobile-compatible field
//         totalGrade: 0,
//         totalScore: 0,
//         courseTitle: "parent?.title || course?.title || ''",
//         courseImage:
//           (parent?.image && !parent.image.includes("undefined")) ? parent.image :
//           (course?.image && !course.image.includes("undefined")) ? course.image :
//           'https://eucto.com/eucto-verse/wp-content/uploads/2025/01/Eucto-verse-png-1.png',
//         description: parent?.description || course?.description || '',
//         startDate: course?.startDate || null,
//         endDate: course?.endDate || null,
//       };
//     }
//     resultMap[enrollmentId].totalGrade += lesson?.totalGrade || 0;
//     resultMap[enrollmentId].totalScore += progress?.score || 0;
//   }

//   const finalResults = Object.values(resultMap);
//   console.log("🏆 Final Achievements:", finalResults);

//   return finalResults;
// },
  getAchievements: async (userData) => {
    console.log("📌 Incoming userData:", userData);

    // Step 1: Get completed enrollments
    const enrollments = await Enrollment.find({
      student: userData.userId,
      isCompleted: true,
    });
    console.log("✅ Completed Enrollments:", enrollments);

    if (!enrollments.length) {
      console.log("⚠️ No completed enrollments found.");
      return [];
    }

    // Step 2: Extract courseIds and enrollmentIds
    const courseIds = enrollments.map((e) => e.course);
    const enrollmentIds = enrollments.map((e) => e.enrollmentId);
    console.log("🎯 Course IDs:", courseIds);
    console.log("🆔 Enrollment IDs:", enrollmentIds);

    // Step 3: Get lessons (excluding video type)
    const lessons = await Lesson.find({
      course: { $in: courseIds },
      type: { $ne: "video" },
    });
    console.log("📚 Lessons (non-video):", lessons);

    const lessonIdSet = new Set(lessons.map((l) => l.lessonId));

    // Step 4: Get lesson progresses for those enrollments
    const lessonProgresses = await LessonProgress.find({
      enrollmentId: { $in: enrollmentIds },
      lessonId: { $in: Array.from(lessonIdSet) },
    });
    console.log("📝 Lesson Progresses:", lessonProgresses);

    // Step 5: Map courseId to course info
    const courseMap = {};
    const courses = await Course.find({ courseId: { $in: courseIds } });
    courses.forEach((c) => {
      courseMap[c.courseId] = c;
    });
    console.log("📘 Courses:", courseMap);

    // Step 6: Map lessonId to lesson
    const lessonMap = {};
    lessons.forEach((l) => {
      lessonMap[l.lessonId] = l;
    });

    // Step 7: Group results by enrollmentId
    const resultMap = {};

    for (const progress of lessonProgresses) {
      const enrollmentId = progress.enrollmentId;
      const lesson = lessonMap[progress.lessonId];
      const enrollment = enrollments.find(
        (e) => e.enrollmentId === enrollmentId
      );
      const course = courseMap[enrollment?.course];

      // if (!resultMap[enrollmentId]) {
      //   resultMap[enrollmentId] = {
      //     enrollmentId,
      //     totalGrade: 0,
      //     totalScore: 0,
      //     courseTitle: course?.title,
      //     courseImage: course?.image,
      //     description: course?.description,
      //     startDate: course?.startDate,
      //     endDate: course?.endDate,
      //   };
      // }
if (!resultMap[enrollmentId]) {
  resultMap[enrollmentId] = {
    _id: enrollmentId, // ✅ match old format for mobile compatibility
    totalGrade: 0,
    totalScore: 0,
    courseTitle: course?.title || '',
    // courseImage: course?.image || '',
     courseImage: (course?.image && !course.image.includes("undefined"))
      ? course.image
      : 'https://eucto.com/eucto-verse/wp-content/uploads/2025/01/Eucto-verse-png-1.png',
    description: course?.description || '',
    startDate: course?.startDate || null,
    endDate: course?.endDate || null,
  };
}

      resultMap[enrollmentId].totalGrade += lesson?.totalGrade || 0;
      resultMap[enrollmentId].totalScore += progress?.score || 0;
    }

    const finalResults = Object.values(resultMap);
    console.log("🏆 Final Achievements:", finalResults);

    return finalResults;
  },
  getNotifications: async (userData) => {
    const todayDate = new Date();
    todayDate.setHours(todayDate.getHours() + 5);
    todayDate.setMinutes(todayDate.getMinutes() + 30);
    const notifications = await Notification.find({
      userId: userData.userId,
      actioned: false,
      availableAt: { $lte: todayDate },
      expireAt: { $gte: todayDate },
    }).sort({ createdAt: -1 });
    return notifications;
  },
  dirtNotification: async (userData) => {
    const todayDate = new Date();
    todayDate.setHours(todayDate.getHours() + 5);
    todayDate.setMinutes(todayDate.getMinutes() + 30);
    const notifications = await Notification.updateMany(
      {
        userId: userData.userId,
        actioned: false,
        availableAt: { $lte: todayDate },
        expireAt: { $gte: todayDate },
        dirty: false,
      },
      { dirty: true }
    );
    return notifications;
  },
  actionNotification: async (userData, notificationId) => {
    const notification = await Notification.findOne({
      userId: userData.userId,
      notificationId,
    });
    notification.actioned = true;
    await notification.save();
    return notification;
  },
  getCompletedCourse: async (userData) => {
    const completedCourses = await Enrollment.aggregate([
      {
        $match: {
          student: userData.userId,
          isCompleted: true,
        },
      },
      {
        $lookup: {
          from: "courses",
          localField: "course",
          foreignField: "courseId",
          as: "course",
        },
      },
      {
        $unwind: "$course",
      },
      {
        $project: {
          _id: 0,
          courseId: "$course.courseId",
          title: "$course.title",
          image: "$course.image",
          description: "$course.description",
          enrolledAt: 1,
          certificate: 1,
          startedAt: 1,
          completedAt: 1,
          isCompleted: 1,
          completedPercentage: 1,
          createdAt: 1,
          updatedAt: 1,
        },
      },
    ]);
    return completedCourses;
  },
};

export default CourseRepo;
