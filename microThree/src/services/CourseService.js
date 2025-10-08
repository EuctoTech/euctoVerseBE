import CourseCriteria from "../models/CourseCriteriaModel.js";
import Course from "../models/CourseModel.js";
import User from "../models/UserModel.js";
import CourseRepo from "../repositories/CourseRepo.js";

const CourseService = {
    getMyAvailableCourses: async (userData) => {
        const enrolledCourses = await CourseRepo.getEnrolledCourse(userData);
        const enrolledCourseIds = enrolledCourses.map((course) => course.courseId);
        const courseCriteria = CourseService.buildCourseCriteria(userData);
        const courses = await CourseRepo.getCourseByCourseCriteria(courseCriteria, enrolledCourseIds);
        return courses;
        
        // return the courses
    },
    // getMyRecentCourses: async (userData, mode="recent") => {
    //     const getRecentCourses = await CourseRepo.getRecentCourses(userData);
    //     const recentCourseIds = getRecentCourses.map((course) => course.courseId);
    //     if((recentCourseIds && recentCourseIds.length < 6) || mode === "all") {
    //         const courseCriteria = CourseService.buildCourseCriteria(userData);
    //         const courses = await CourseRepo.getCourseByCourseCriteria(courseCriteria);
    //         console.log(recentCourseIds, courses.map((course) => course.courseId));
    //         for(let i = 0; i < courses.length; i++) {
    //             if(getRecentCourses.length === 6 && mode === "recent") {
    //                 break;
    //             }
    //             if(!recentCourseIds.includes(courses[i].courseId)) {
    //                 getRecentCourses.push({...courses[i], notEnrolled: true});
    //             }
    //         }
    //     }
    //     return getRecentCourses;
    // },

      getMyRecentCourses: async (userData, mode = "recent") => {
    const finalRecentCourses = [];
    const finalSkippedCourses = [];
    const addedCourseIds = new Set(); // To track course IDs already added to prevent duplicates

    // 1. Get courses the user is recently enrolled in
    // Ensure getRecentCourses returns full course documents (including parentCourseId)
    const enrolledCourses = await CourseRepo.getRecentCourses(userData); // Changed from getEnrolledCourse to getRecentCourses as per your old code
    const enrolledCourseIds = enrolledCourses.map((c) => c.courseId);
    console.log("list all courses from repo", enrolledCourses);
    // Populate parentCourseIdsToSkip by identifying parents of enrolled child courses
    const parentCourseIdsToSkip = new Set();
    for (const enrolledCourse of enrolledCourses) {
      if (enrolledCourse.parentCourseId) {
        parentCourseIdsToSkip.add(enrolledCourse.parentCourseId);
        console.log("parentCourseIdsToSkip courses from repo", enrolledCourses);
      }
      // Add all enrolled courses to our final list immediately
      if (!addedCourseIds.has(enrolledCourse.courseId)) {
        console.log("addedCourseIds courses from repo", enrolledCourses);

        finalRecentCourses.push(enrolledCourse);
        addedCourseIds.add(enrolledCourse.courseId);
      }
    }

    console.log("👉 parentCourseIdsToSkip:", Array.from(parentCourseIdsToSkip));
    console.log("👉 enrolled courseIds:", enrolledCourseIds);

    // 2. Get all distinct parent course IDs from the CourseCriteria collection
    // Since CourseCriteria doesn't have userId, we'll get all of them.
    // const criteriaEntries = await CourseCriteria.find({}); // Fetch ALL criteria entries
      const criteriaQuery = CourseService.buildCourseCriteria(userData);
      const criteriaEntries = await CourseCriteria.find({ $and: criteriaQuery });
    const criteriaParentCourseIds = criteriaEntries.map(
      (entry) => entry.courseId
    );

    // 3. Fetch full course details for these criteria parent course IDs
    // This is necessary to get 'parentCourseId' for these courses if they happen to be children themselves (though unlikely for criteria).
    const criteriaCourseDetails = await Course.find({
      courseId: { $in: criteriaParentCourseIds },
      clientId: { $in: userData.clientId },
    });

    console.log(
      "👉 criteriaCourses (parents from criteria):",
      criteriaCourseDetails.map((c) => ({
        courseId: c.courseId,
        parentCourseId: c.parentCourseId,
      }))
    );

    // 4. Process criteria courses, applying the skipping rule and mode limits
    for (const criteriaCourse of criteriaCourseDetails) {
      // Check if this criteria course's ID is one of the parents we should skip
      // (because its child is already enrolled).
      if (parentCourseIdsToSkip.has(criteriaCourse.courseId)) {
        if (!addedCourseIds.has(criteriaCourse.courseId)) {
          // This is a parent course from criteria whose child is enrolled. Skip it.
          finalSkippedCourses.push({
            ...criteriaCourse.toObject(),
            skipped: true,
          });
          addedCourseIds.add(criteriaCourse.courseId); // Mark as added to prevent re-adding elsewhere
          console.log(
            `❌ Course ${criteriaCourse.courseId} (parent from criteria) added to skippedCourses.`
          );
        }
      } else if (!addedCourseIds.has(criteriaCourse.courseId)) {
        // If the mode is "recent" and we already have 6 courses, break (similar to your old logic)
        if (mode === "recent" && finalRecentCourses.length >= 6) {
          console.log(
            `Breaking: ${finalRecentCourses.length} courses reached for 'recent' mode.`
          );
          break;
        }
        // This criteria course is not a skipped parent, and not already processed.
        // Add it to finalRecentCourses and mark as notEnrolled.
        finalRecentCourses.push({
          ...criteriaCourse.toObject(),
          notEnrolled: true,
        });
        addedCourseIds.add(criteriaCourse.courseId);
        console.log(`✅ Adding criteria course: ${criteriaCourse.courseId}`);
      } else {
        // This criteria course was either skipped or already in finalRecentCourses
        console.log(
          `ℹ️ Skipping duplicate or already handled criteria course: ${criteriaCourse.courseId}`
        );
      }
    }

    console.log(
      "✅ Final recentCourses:",
      finalRecentCourses.map((c) => c.courseId)
    );
    console.log(
      "⛔ Final skippedCourses:",
      finalSkippedCourses.map((c) => c.courseId)
    );
    return finalRecentCourses;

    // return {
    //       finalRecentCourses,
    //     skippedCourses: finalSkippedCourses,
    // };
  },
    getMyEnrolledCourse: async (userData) => {
        const enrolledCourses = await CourseRepo.getEnrolledCourse(userData);
    },
    checkValidCourse: async (courseId, userData, toEnroll = false) => {
        const enrolledCourses = await CourseRepo.getEnrolledCourse(userData);
        const enrolledCourseIds = enrolledCourses.map((course) => course.courseId);
        if(toEnroll) {
            if(enrolledCourseIds.includes(parseInt(courseId))) {
                return false;
            }
        }
        let courseCriteria = CourseService.buildCourseCriteria(userData, enrolledCourseIds);
        courseCriteria = [
            ...courseCriteria,
            {courseId: parseInt(courseId)}
        ]
        let courses = await CourseRepo.getCourseByCourseCriteria(courseCriteria);
        if(courses && courses.length > 0) {
            return true;
        }
        return false;
    },
    getCourse: async (courseId, userId) => {
        const course = await CourseRepo.getCourseById(courseId, userId);
        return course;
    },
    getCourse2: async (courseId, userId) => {
        const course = await CourseRepo.getCourseById2(courseId, userId);
        return course;
    },
    getEnrolledModulesByCourseId: async (enrollmentId) => {
        const modules = await CourseRepo.getModulesByEnrolmentId(enrollmentId);
        return modules;
    },
    getEnrolledLessonsByModuleId: async (moduleId) => {
        const lessons = await CourseRepo.getEnrolledLessonsByModuleId(moduleId);
        return lessons;
    },
    getLesson: async (lessonId, userId) => {
        const lesson = await CourseRepo.getLessonById(lessonId, userId);
        return lesson;
    },
    saveLessonProgress: async (lessonId, user, lessonProgress) => {
        const progress = await CourseRepo.saveLessonProgress(lessonId, user, lessonProgress);
        return progress;
    },
  
  
  
    buildCourseCriteria: (userData, enrolledCourseIds) => {
  let courseCriteria = [
    {
      userRole: {
        $elemMatch: {
          $in: ["*", userData.role === "customer" ? "client" : "employee"],
        },
      },
    },
  ];

  if (userData.role === "customer") {
    courseCriteria = [
      ...courseCriteria,
      {
        center: {
          $elemMatch: { $in: ["*", userData.centerId] },
        },
      },
      {
        group: {
          $elemMatch: { $in: ["*", userData.groupId] },
        },
      },
      {
        location: {
          $elemMatch: { $in: ["*", userData.locationId] },
        },
      },
    ];
  } else if (userData.role === "employee") {
    courseCriteria = [
      ...courseCriteria,
      {
        department: {
          $elemMatch: { $in: ["*", userData.departmentId] },
        },
      },
      {
        designation: {
          $elemMatch: { $in: ["*", userData.designationId] },
        },
      },
      {
        branch: {
          $elemMatch: { $in: ["*", userData.branchId] },
        },
      },
    ];
  }

  return courseCriteria;
},
  
    buildCourseCriteriaV2: (userData, enrolledCourseIds) => {
        let courseCriteria = [
            {"courseCriteria.userRole": {$elemMatch: {$in: ["*", userData.role === 'customer' ? 'client' : 'employee']}},}
        ];
        if(userData.role === 'customer') {
            courseCriteria = [
                ...courseCriteria,
                {"courseCriteria.center": {$elemMatch: {$in: ['*',userData.centerId]}}},
                {"courseCriteria.group": {$elemMatch: {$in: ['*',userData.groupId]}}},
                {"courseCriteria.location": {$elemMatch: {$in: ['*',userData.locationId]}}},
                {"courseCriteria.clientId": {$elemMatch: {$in: ['*',userData.clientId]}}},
            ]
        } else if(userData.role === "employee") {
            courseCriteria = [
                ...courseCriteria,
                {"courseCriteria.department": {$elemMatch: {$in: ['*',userData.departmentId]}}},
                {"courseCriteria.designation": {$elemMatch: {$in: ['*',userData.designationId]}}},
                {"courseCriteria.branch": {$elemMatch: {$in: ['*',userData.branchId]}}},
                {"courseCriteria.clientId": {$elemMatch: {$in: ['*',userData.clientId]}}},
            ]
        }
        courseCriteria = [
            ...courseCriteria,
            // startDate: { $lte: new Date() },
            // endDate: { $gte: new Date() }
        ]
        return courseCriteria;
    },
    // getCoursesByUser: async (userId) => {
    //     const userData = await User.findOne({userId});
    //     const courseCriteria = CourseService.buildCourseCriteria(userData);
    //     const courses = await CourseRepo.getCourseAndProgressByCourseCriteria(courseCriteria, userData.userId);
    //     return courses;
    // },
    getCoursesByUser: async (userId) => {
    try {
        console.log(`Fetching user by userId: ${userId}`);

        const userData = await User.findOne({ userId });
        console.log('User data found:', userData);

        if (!userData) {
            console.warn(`No user found with userId: ${userId}`);
            return [];
        }

        const courseCriteria = CourseService.buildCourseCriteria(userData);
        console.log('Course criteria built:', courseCriteria);

        const courses = await CourseRepo.getCourseAndProgressByCourseCriteria(courseCriteria, userData.userId);
        console.log('Courses and progress fetched:', courses);

        return courses;
    } catch (error) {
        console.error('Error in getCoursesByUser:', error);
        throw error;
    }
},
    getUsersByCourse: async (courseId) => {
        const courseCriteria = await CourseCriteria.findOne({courseId});
        const users = await CourseRepo.getUsersByCourseCritria(courseCriteria, courseId);
        return users;
    },
    getMyAchievements: async (userData) => {
        const achievements = await CourseRepo.getAchievements(userData);
        return achievements;
    },
    getMyNotifications: async (userData) => {
        const notifications = await CourseRepo.getNotifications(userData);
        return notifications;
    },
    dirtNotification: async (userData) => {
        const notification = await CourseRepo.dirtNotification(userData);
        return notification;
    }, 
    actionNotification: async (userData, notificationId) => {
        const notification = await CourseRepo.actionNotification(userData, notificationId);
        return notification;
    },
    getCompletedCourse: async (userData) => {
        const courses = await CourseRepo.getCompletedCourse(userData);
        return courses;
    }
};
export default CourseService;