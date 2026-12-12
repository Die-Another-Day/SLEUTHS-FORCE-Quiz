// Drizzle schema for the FORCE website: competitions (quizzes), their
// questions, participant attempts, and the anti-cheating integrity log.

import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const quizzes = sqliteTable("quizzes", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  title: text("title").notNull(),
  description: text("description").notNull().default(""),
  category: text("category").notNull().default("Forensic Science"),
  status: text("status", { enum: ["draft", "live", "closed"] })
    .notNull()
    .default("draft"),
  // 6-character code participants must enter to join; generated server-side.
  accessCode: text("access_code").notNull(),
  durationMinutes: integer("duration_minutes").notNull().default(30),
  // 0 = no per-question limit; otherwise seconds allowed per question.
  perQuestionSeconds: integer("per_question_seconds").notNull().default(0),
  // Marks deducted per wrong answer (0 = no negative marking).
  negativeMarks: integer("negative_marks").notNull().default(0),
  // Integrity strikes tolerated before automatic disqualification.
  maxViolations: integer("max_violations").notNull().default(3),
  shuffleQuestions: integer("shuffle_questions", { mode: "boolean" })
    .notNull()
    .default(true),
  shuffleOptions: integer("shuffle_options", { mode: "boolean" })
    .notNull()
    .default(true),
  opensAt: integer("opens_at", { mode: "timestamp_ms" }),
  closesAt: integer("closes_at", { mode: "timestamp_ms" }),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const questions = sqliteTable("questions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  quizId: integer("quiz_id").notNull(),
  // Exhibit/topic the question belongs to; the flagship paper draws a fixed
  // number per topic from the bank so every attempt is a fresh mix.
  topic: text("topic").notNull().default(""),
  prompt: text("prompt").notNull(),
  // JSON array of option strings (2-6).
  optionsJson: text("options_json").notNull(),
  // Index into the ORIGINAL options array; never sent to the exam client.
  correctIndex: integer("correct_index").notNull(),
  points: integer("points").notNull().default(1),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const attempts = sqliteTable("attempts", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  quizId: integer("quiz_id").notNull(),
  participantName: text("participant_name").notNull(),
  // Free-form ID label the participant enters (roll no / team / college ID).
  idLabel: text("id_label").notNull().default(""),
  status: text("status", { enum: ["active", "submitted", "disqualified"] })
    .notNull()
    .default("active"),
  score: integer("score"),
  totalPoints: integer("total_points").notNull().default(0),
  // JSON number[]: question ids in the order served to this participant.
  questionOrderJson: text("question_order_json").notNull(),
  // JSON object: questionId -> array of original option indices in served order.
  optionOrdersJson: text("option_orders_json").notNull(),
  // JSON object: questionId -> served option index chosen.
  answersJson: text("answers_json").notNull().default("{}"),
  violationCount: integer("violation_count").notNull().default(0),
  startedAt: integer("started_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  submittedAt: integer("submitted_at", { mode: "timestamp_ms" }),
});

export const violations = sqliteTable("violations", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  attemptId: integer("attempt_id").notNull(),
  quizId: integer("quiz_id").notNull(),
  type: text("type").notNull(),
  detail: text("detail").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});
