import mongoose from "mongoose";
import Counter from "./CounterModel.js";

const courseSchema = new mongoose.Schema({
  courseId: {
    type: Number,
  },
  title: {
    type: String,
    required: true,
  },
  description: {
    type: String,
    required: true,
  },
  image: {
    type: String,
    default: null,
  },
  parentCourseId: {
    type: Number,
    default: null, // null means it's a parent course
  },
  language: {
    type: String,
    required: false,
  },
  languageId: {
    type: String,
    required: false,
  },
  startDate: {
    type: Date,
    required: true,
  },
  endDate: {
    type: Date,
    required: true,
  },
  createdBy: {
    type: Number,
    ref: "User",
    nullable: true,
    default: null,
  },
  isActive: {
    type: Boolean,
    default: true,
  },
  cloned: {
    type: Boolean,
    default: false,
  },
  clientId: {
    type: Number,
    required: true,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
  updatedAt: {
    type: Date,
    default: Date.now,
  },
});

courseSchema.pre("save", async function (next) {
  if (this.isNew) {
    const counter = await Counter.findOneAndUpdate(
      { model: "course" },
      { $inc: { sequence_value: 1 } },
      { new: true, upsert: true }
    );

    this.courseId = counter.sequence_value;
  }
  next();
});

const Course = mongoose.model("Course", courseSchema);

export default Course;
