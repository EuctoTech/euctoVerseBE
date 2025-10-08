import Lesson from "../models/LessonModel.js";
import LessonProgress from "../models/LessonProgressModel.js";
import logger from "../configs/loggers.js";

const LessonService = {
  getLessons: async (courseId) => {
    logger.info(`🎯 Fetching lessons for course: ${courseId}`);
    const lessons = await Lesson.find({ course: courseId });
    logger.info(`📦 Lessons fetched: ${lessons.length}`);
    return lessons;
  },

  enrollUser: async (enrollmentId, lessons, clientId) => {
    const lessonData = lessons.map((lesson) => ({
      enrollmentId: enrollmentId,
      lessonId: parseInt(lesson.lessonId),
      clientId: clientId,
    }));

    logger.info("📤 LessonData to insert:", lessonData);

    try {
      const result = await LessonProgress.insertMany(lessonData, { ordered: true });
      logger.info(`✅ Inserted ${result.length} LessonProgress records.`);
      return result;
    } catch (error) {
      logger.error("❌ Error inserting lesson progress:", error);
      throw error;
    }
  },
};

export default LessonService;






// import Lesson from "../models/LessonModel.js";
// import LessonProgress from "../models/LessonProgressModel.js";

// const LessonService = {
//   getLessons: async (courseId) => {
//     const lessons = await Lesson.find({ course: courseId });
//     return lessons;
//   },

//   enrollUser: async (enrollmentId, lessons, clientId, session) => {
//     const lessonData = lessons.map((lesson) => ({
//       enrollmentId: enrollmentId,
//       lessonId: parseInt(lesson.lessonId),
//       clientId: clientId,
//     }));

//     console.log("🧪 lessonData:", lessonData);
//     console.log("📏 lessonData length:", lessonData.length);
//     console.log("📋 session type:", session.constructor.name);
//         // return LessonProgress.create(lessonData, { session });
// return LessonProgress.insertMany(lessonData, { session, ordered: true });

//     // return LessonProgress.insertMany(lessonData, {
//     //   session,
//     //   ordered: true,
//     // });
//   },
// };

// export default LessonService;
