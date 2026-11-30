/**
 * EVALORA — centralized brand configuration.
 * Change brand values HERE only; every surface reads from this file.
 */
export const BRAND = {
  name: "EVALORA",
  tagline: "Interactive quizzes, examinations & online proctoring",
  description:
    "EVALORA is the integrated platform for interactive quizzes, academic assessments, examinations and live video proctoring — built for schools, universities, training centers and examination organizations.",
  supportEmail: "support@evalora.app",
  logo: {
    icon: "/brand/evalora-icon.svg",
    horizontalLight: "/brand/evalora-logo-light.svg",
    horizontalDark: "/brand/evalora-logo-dark.svg",
    stacked: "/brand/evalora-logo.svg",
    favicon: "/brand/favicon.svg",
  },
  colors: {
    primary: "#0a5c36",
    primaryDeep: "#06351f",
    accent: "#c9a227",
    /**
     * Canvas colour behind cards. Matches --color-cream in globals.css @theme
     * and branding.color_cream in the configuration schema — three surfaces,
     * one value. An administrator can override it in the Platform Control
     * Center; this constant is the shipped default it falls back to.
     */
    cream: "#f5f3ec",
    ink: "#16241c",
  },
} as const;

export const ORG_ROLES = [
  { value: "owner", label: "Organization Owner" },
  { value: "admin", label: "Administrator" },
  { value: "teacher", label: "Teacher / Quiz Creator" },
  { value: "organizer", label: "Quiz Organizer" },
  { value: "supervisor", label: "Supervisor / Proctor" },
  { value: "corrector", label: "Corrector / Examiner" },
  { value: "participant", label: "Participant" },
  { value: "candidate", label: "Examination Candidate" },
  { value: "school_founder", label: "School Founder / Institutional Supervisor" },
  { value: "parent", label: "Parent / Guardian" },
  { value: "student", label: "Student" },
] as const;

export const ORG_TYPES = [
  { value: "school", label: "School" },
  { value: "university", label: "University" },
  { value: "exam_board", label: "Examination center / board" },
  { value: "training_center", label: "Training center" },
  { value: "educational_institution", label: "Educational institution" },
  { value: "independent", label: "Independent organization" },
  { value: "other", label: "Other" },
] as const;

export const COMPETITION_FORMATS = [
  { value: "live_synchronous", label: "Live synchronous competition" },
  { value: "scheduled_individual", label: "Scheduled individual competition" },
  { value: "online_examination", label: "Online examination competition" },
  { value: "school_vs_school", label: "School-versus-school competition" },
  { value: "individual_ranking", label: "Individual ranking competition" },
  { value: "team", label: "Team competition" },
] as const;

export const COMPETITION_STATUSES = [
  "draft", "published", "scheduled", "live", "paused", "ended", "cancelled", "archived",
] as const;

export type OrgRole = (typeof ORG_ROLES)[number]["value"];

export const QUESTION_TYPES = [
  { value: "single_choice", label: "Multiple choice (single answer)", auto: true },
  { value: "multiple_select", label: "Multiple select", auto: true },
  { value: "true_false", label: "True / False", auto: true },
  { value: "short_answer", label: "Short answer", auto: true },
  { value: "numeric", label: "Numerical answer", auto: true },
  { value: "ordering", label: "Ordering", auto: true },
  { value: "matching", label: "Matching", auto: true },
  { value: "drag_and_drop", label: "Drag and drop", auto: true },
  { value: "image_labeling", label: "Image labeling", auto: true },
  { value: "hotspot", label: "Hotspot (click the image)", auto: true },
  { value: "table_completion", label: "Table completion", auto: true },
  { value: "graph_based", label: "Graph-based (construct on the axes)", auto: true },
  { value: "document_based", label: "Document-based (source comprehension)", auto: false },
  { value: "poll", label: "Poll (no correct answer)", auto: false },
  { value: "open_ended", label: "Extended response (constructed, manually marked)", auto: false },
  { value: "assess_parts", label: "Assess Prep multi-part (typed answers)", auto: true },
  { value: "slide", label: "Presentation slide", auto: false },
] as const;

export type QuestionType = (typeof QUESTION_TYPES)[number]["value"];
