import Module from "../models/ModuleModel.js";
import ModuleProgress from "../models/ModuleProgressModel.js";
import logger from "../configs/loggers.js";

const ModuleService = {
  getModules: async (courseId) => {
    logger.info(`🎯 Fetching modules for course: ${courseId}`);
    const modules = await Module.find({ course: courseId });
    logger.info(`📦 Modules fetched: ${modules.length}`);
    return modules;
  },

  enrollUser: async (enrollmentId, modules, clientId) => {
    const moduleData = modules.map((module) => ({
      enrollmentId: enrollmentId,
      moduleId: module.moduleId,
      clientId: clientId,
    }));

    logger.info("📤 ModuleData to insert:", moduleData);

    try {
      const result = await ModuleProgress.insertMany(moduleData, { ordered: true });
      logger.info(`✅ Inserted ${result.length} ModuleProgress records.`);
      return result;
    } catch (error) {
      logger.error("❌ Error inserting module progress:", error);
      throw error;
    }
  },
};

export default ModuleService;






// import Module from "../models/ModuleModel.js";
// import ModuleProgress from "../models/ModuleProgressModel.js";

// const ModuleService = {
//     getModules: async (courseId) => {
//         const modules = await Module.find({ course: courseId });
//         console.log("course ID from moduleserice ", courseId);
//         console.log("modules from moduleserice ", modules);
//         return modules;
//     },
//     enrollUser: async (enrollmentId, modules, clientId, session) => {
//         const moduleData = modules.map((module) => ({
//             enrollmentId: enrollmentId,
//             moduleId: module.moduleId,
//             clientId: clientId
//         }));
//         console.log("📦 ModuleData:", moduleData);

//         // ✅ Corrected line below
//         // return ModuleProgress.create(moduleData, { session, ordered: true });
//         return ModuleProgress.insertMany(moduleData, { session, ordered: true });

//     }
// };

// export default ModuleService;
