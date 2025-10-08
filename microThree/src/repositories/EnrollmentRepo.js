import Enrollment from "../models/EnrollmentModel.js";

const EnrollmentRepo = {
    create: (courseId, userId,clientId) => {
        const data = {
            course: parseInt(courseId),
            student: userId,
            selectedFromGroup: parseInt(courseId),
            clientId: clientId??userId
        };
        return Enrollment.create([data]);
    },
    
};
export default EnrollmentRepo;