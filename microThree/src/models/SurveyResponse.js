import mongoose from "mongoose";

const SurveyResponseSchema = new mongoose.Schema(
  {
    surveyLessonId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "SurveyLesson",
      required: true,
    },
    userId: { type: Number, ref: "User", required: true },
    courseId: { type: Number, ref: "Course", required: true },
    clientId: { type: Number, required: true },
    responses: [
      {
        questionId: mongoose.Schema.Types.ObjectId,
        answer: [String], // can be one or multiple answers
      },
    ],
  },
  {
    timestamps: true,
  }
);

export default mongoose.model("SurveyResponse", SurveyResponseSchema);
