import mongoose from 'mongoose';

const QuestionSchema = new mongoose.Schema({
  questionText: { type: String, required: true },
  type: { type: String, enum: ['single-select', 'multi-select'], required: true },
  options: [{ type: String, required: true }],
  correctAnswers: {
    type: [String],
    default: undefined
  },
  isMandatory: { type: Boolean, required: false } 
});


const SurveyLessonSchema = new mongoose.Schema({
  title: { type: String, required: true },
  surveyType: { type: String, enum: ['pre', 'post'], required: true },
  questions: [QuestionSchema],
  courseId: { type: Number, ref: 'Course', required: true },
  moduleId: { type: Number, ref: 'Module' },
  createdBy: { type: Number, ref: 'User' }
}, {
  timestamps: true
});



export default mongoose.model('SurveyLesson', SurveyLessonSchema);
