import EnrollmentRepo from "../repositories/EnrollmentRepo.js";
import runWithTransaction from "../utils/rollbackCommit.js";
import LessonService from "./LessonService.js";
import ModuleService from "./ModuleService.js";

const EnrollmentService = {
  enrollUser: async (courseId, userData) => {
    console.log("📘 Enrolling user:", userData.userId, "to course:", courseId);
//////////neeed to pass clientid  in next two const  hari
    const modules = await ModuleService.getModules(
      courseId,
    );
    const lessons = await LessonService.getLessons(
      courseId,
    );

    console.log("userData?.clientId", userData?.clientId);

    console.log("📦 Modules fetched:", modules.length);
    console.log("📦 Lessons fetched:", lessons.length);

    // await runWithTransaction(async (session) => {
      console.log("🚀 Starting enrollment transaction...");

      const enrollment = await EnrollmentRepo.create(
        courseId,
        userData.userId,
        userData?.clientId,
        // session,
      );
      console.log("✅ Enrollment created:", enrollment);

      const enrollmentId =
        enrollment?.[0]?.enrollmentId || enrollment?.enrollmentId;
      if (!enrollmentId) {
        console.error("❌ Enrollment ID missing!");
        return;
      }

      console.log("📌 Enrolling user in modules...");
      await ModuleService.enrollUser(enrollmentId, modules,userData?.clientId);
      console.log("✅ Modules enrollment complete");

      console.log("📌 Enrolling user in lessons...");
      await LessonService.enrollUser(enrollmentId, lessons,userData?.clientId);
      console.log("✅ Lessons enrollment complete");

      console.log("🎉 Enrollment process completed successfully");
    // });
  },
};

export default EnrollmentService;
