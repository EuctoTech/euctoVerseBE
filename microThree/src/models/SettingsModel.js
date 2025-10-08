import mongoose from "mongoose";
import Counter from "./CounterModel.js";

const SettingSchema = new mongoose.Schema({
  settingsId: {
    type: Number,
    unique: true,
  },
  primaryThemeColor: {
    type: String,
    nullable: true,
    default: null,
  },
  secondaryThemeColor: {
    type: String,
    nullable: true,
    default: null,
  },
  certificateImage: {
    type: String,
    default: "",
  },
  privacyPolicy: {
    type: String,
    default: "",
  },
  termsAndConditions: {
    type: String,
    default: "",
  },
  faqs: {
    type: String,
    default: "",
  },
  helpAndSupport: {
    type: String,
    default: "",
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
  clientId: {
    type: Number,
    required: true,
  },
  zoomMeetingSdkKey: {
    type: String,
    default: "",
  },
  zoomMeetingSdkSecret: {
    type: String,
    default: "",
  },
  zoomAccountId: {
    type: String,
    default: "",
  },
  companyName: {
    type: String,
    default: "",
  },
  certificateType: {
    type: String,
    default: "",
  },
  certificateDesc: {
    type: String,
    default: "",
  },
});

SettingSchema.pre("save", async function (next) {
  if (this.isNew) {
    const counter = await Counter.findOneAndUpdate(
      { model: "settings" },
      { $inc: { sequence_value: 1 } },
      { new: true, upsert: true }
    );

    this.settingsId = counter.sequence_value;
  }
  next();
});

const Settings = mongoose.model("Settings", SettingSchema);

export default Settings;
