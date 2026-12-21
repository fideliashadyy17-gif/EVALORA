/**
 * Deterministic routing for the operational tools.
 *
 * Why this module exists
 * ----------------------
 * `intent.ts` grew up around examinations. Its rules covered 22 of the 47 tools
 * — create/validate/publish an examination, generate a question, mark a
 * response, analyse results, manage agents — and nothing else. Every other
 * capability the platform has (students, teachers, classes, subjects,
 * attendance, assessments, diagnostics) was registered, permissioned, handled
 * and unreachable from the visible assistant, because with no model credential
 * configured the deterministic router is the only planner that runs.
 *
 * The symptom was reported verbatim: asking the dashboard assistant for an
 * ordinary school-management operation answered
 *
 *     "I could not turn that into an action EVALORA can perform ... phrase it as
 *      one of: create an examination, generate a question, validate a paper,
 *      analyse results, mark a response."
 *
 * That list was not a description of the assistant's abilities. It was a
 * description of `INTENT_RULES`, printed as though it were the whole product.
 *
 * Design rules
 * ------------
 * 1. A rule never invents an identifier. When a request needs a record the
 *    instruction does not name, the rule defers with a question rather than
 *    guessing — silently defaulting to "the first class" is how a teacher marks
 *    the wrong register.
 * 2. Resolution order is: what the instruction says, then what the page already
 *    knows. A teacher looking at a class who says "take the register" should not
 *    have to name the class again.
 * 3. Rules only propose. `planner.ts` still filters by the caller's permissions
 *    and the engine still refuses anything the permission check rejects, so a
 *    rule that fires for the wrong role produces a refusal, never a write.
 * 4. This module is pure — no database, no model. Facts it needs (which class is
 *    called JSS 2B) are supplied by the caller, so it stays exhaustively
 *    testable.
 */

import type { IntentRule, PageFacts, PlanStep, TopicResolver } from "./intent";
import { countFrom, text, UUID_RE } from "./intent";

const uuidIn = (value: string): string | null => UUID_RE.exec(value)?.[0] ?? null;

/**
 * Questions raised while building a plan.
 *
 * A rule returns a step or null, so it cannot also return a question. The
 * planner passes a collector in; a rule that needs a fact it must not invent
 * pushes onto it and returns null.
 */
export type DeferralSink = { question: string; why: string }[];

/** A day written as YYYY-MM-DD, which the page supplies and people rarely type. */
const dateIn = (value: string): string | null => {
  const match = /\b(\d{4}-\d{2}-\d{2})\b/.exec(value);
  return match ? match[1] : null;
};

/** "morning" / "afternoon", defaulting to the page's slot. */
const slotIn = (value: string, facts?: PageFacts): "morning" | "afternoon" => {
  if (/\bafternoon\b/i.test(value)) return "afternoon";
  if (/\bmorning\b/i.test(value)) return "morning";
  return facts?.sessionSlot === "afternoon" ? "afternoon" : "morning";
};

/**
 * The class a request refers to, or undefined when it names none.
 *
 * Deliberately does not fall back to "any class": a rule that cannot tell which
 * class is meant must ask. The page's own selection is used only when the
 * instruction does not contradict it.
 */
const classFrom = (value: string, facts?: PageFacts): string | undefined => {
  const explicit = uuidIn(value);
  if (explicit) return explicit;
  return facts?.classId ?? undefined;
};

const subjectFrom = (value: string, facts?: PageFacts): string | undefined => {
  const explicit = uuidIn(value);
  if (explicit) return explicit;
  return facts?.subjectId ?? undefined;
};

const dayFrom = (value: string, facts?: PageFacts): string | undefined => {
  const explicit = dateIn(value);
  if (explicit) return explicit;
  return facts?.sessionDate ?? undefined;
};

/**
 * Builds the operational rules with a bound question sink.
 *
 * A factory rather than a module-level constant: the sink must belong to one
 * planning call, so two teachers planning at once cannot read each other's
 * questions. `need` returns null so a rule can `return need(...)` directly.
 */
export function operationRules(sink?: DeferralSink): IntentRule[] {
  const need = (question: string, why: string): null => {
    sink?.push({ question, why });
    return null;
  };

/* ── Question review (read-only inspection of existing questions) ───── */

// "Inspect my questions and identify errors" used to fall through to the
// generic "could not map it to a specific action" refusal: the rule list
// predated `review_questions`. The rule fires only for INSPECTION verbs next
// to a question noun, so creation ("create ten questions"), plain display
// ("show my questions") and homework help ("answer these questions") keep
// their existing routes, and an ordinary educational question never reaches
// an operational tool. Read-only: the step it plans never writes.
const questionReviewRules: IntentRule[] = [
  {
    name: "review_questions",
    test: (t) =>
      /\bquestions?\b/i.test(t) &&
      (/\b(?:inspect|review|analyse|analyze|examine|screen|proofread)\w*\b/i.test(t) ||
        /\b(?:check|verify|scan)\w*\b/i.test(t) ||
        /(?:v[eé]rifi\w*|passe[r]? en revue|revue|contr[oô]l\w*|examin\w*|analys\w*|inspect\w*)/i.test(t) ||
        (/\b(?:find|identify|detect|rep[eè]re|trouve|identifie|d[eè]cte)\w*\b/i.test(t) &&
          /(?:error|mistake|defect|problem|issue|faute|erreur|probl[eè]me|defaut)/i.test(t))),
    build: (t) => {
      // A named question is the precise target; otherwise the tool scans the
      // most recent questions with its own default limit — never an invented
      // filter.
      const id = uuidIn(t);
      return {
        tool: "review_questions",
        args: id ? { question_ids: [id] } : {},
        why: "Scanning the stored questions for confirmed structural errors (read-only).",
      };
    },
  },
];

/* ── Students ───────────────────────────────────────────────────────── */

const studentRules: IntentRule[] = [
  {
    name: "list_students",
    test: (t) =>
      /\b(list|show|who|find|search|consult|see|display|look at|get)\b/i.test(t) &&
      /\b(student|students|pupil|pupils|learner|learners)\b/i.test(t) &&
      !/\b(create|add|register|enrol|enroll|transfer|move|delete|remove)\b/i.test(t) &&
      // "the student record" is one student, handled by get_student below.
      !/\b(?:the|this|their|his|her)\s+(?:student\s+)?(?:record|file|profile|details)\b/i.test(t),
    build: (t) => {
      // A name filter is what "find Amara" means; a bare "list students" is not
      // a name. Strip the verbs and keep whatever looks like a proper noun.
      const query = /\b(?:named|called)\s+([^.,;]{2,60})/i.exec(t)?.[1]?.trim()
        ?? /\b(?:find|search for|look up|consult)\s+([^.,;]{2,60})/i.exec(t)?.[1]?.trim();
      return {
        tool: "list_students",
        args: query ? { query: query.slice(0, 80) } : {},
        why: query ? `Looking for the student "${query}".` : "Listing the students in this school.",
      };
    },
  },
  {
    name: "get_student",
    test: (t) =>
      /\b(student|pupil|learner)\b/i.test(t) &&
      /\b(record|file|profile|details|information|results?)\b/i.test(t) &&
      !/\b(list|all|create|add)\b/i.test(t),
    build: (t, _resolveTopic, facts) => {
      const id = uuidIn(t) ?? facts?.studentId ?? null;
      if (!id) return need("Which student do you mean?", "A student record needs a student.");
      return { tool: "get_student", args: { student_id: id }, why: "Opening that student's record." };
    },
  },
  {
    name: "create_student",
    test: (t) =>
      /\b(create|add|register|enrol|enroll|admit|new)\b/i.test(t) &&
      /\b(student|pupil|learner)\b/i.test(t) &&
      !/\b(enrol|enroll) (?:them |him |her |this student )?in(?:to)? a class\b/i.test(t),
    build: (t, _resolveTopic, facts) => {
      const fullName =
        /(?:named|called)\s+["“']?([^"”'.,;]{2,80})/i.exec(t)?.[1]?.trim() ??
        /\b(?:create|add|register|admit)\s+(?:a\s+|an\s+|the\s+)?(?:new\s+)?(?:student|pupil|learner)\s+["“']?([A-Z][^"”'.,;]{2,80})/i.exec(t)?.[1]?.trim();
      if (!fullName) {
        return need("What is the student's full name?", "A student cannot be created without a name.");
      }
      // The class is optional: a student may be registered before placement.
      const classId = classFrom(t, facts);
      return {
        tool: "create_student",
        args: {
          full_name: fullName,
          ...(classId ? { class_id: classId } : {}),
        },
        why: `Registering ${fullName}${classId ? " in the selected class" : ""}.`,
      };
    },
  },
  {
    name: "transfer_student",
    test: (t) =>
      /\b(transfer|move|shift|reassign)\b/i.test(t) &&
      /\b(student|pupil|learner)\b/i.test(t),
    build: (t, _resolveTopic, facts) => {
      const studentId = uuidIn(t) ?? facts?.studentId ?? null;
      const classId = classFrom(t, facts);
      if (!studentId) return need("Which student should be moved?", "A transfer needs a student.");
      if (!classId) return need("Which class should they move to?", "A transfer needs a destination class.");
      // A transfer changes a student's placement: the engine treats it as
      // sensitive and requires confirmation, so no confirm flag is fabricated.
      return {
        tool: "transfer_student",
        args: { student_id: studentId, class_id: classId },
        why: "Moving the student; the previous placement is recorded as transferred.",
      };
    },
  },
];

/* ── Teachers and assignments ───────────────────────────────────────── */

const teacherRules: IntentRule[] = [
  {
    name: "list_teachers",
    test: (t) =>
      /\b(list|show|who|find|search|consult|see|display|get)\b/i.test(t) &&
      /\b(teacher|teachers|staff|tutor|instructor)\b/i.test(t) &&
      !/\b(create|add|assign|assignments?|responsibilit)/i.test(t),
    build: () => ({ tool: "list_teachers", args: {}, why: "Listing the teaching staff in this school." }),
  },
  {
    name: "get_teacher_responsibilities",
    test: (t) =>
      /\b(teacher|teachers|staff)\b/i.test(t) &&
      /\b(assignment|assignments|responsibilit|teaches|teaching|timetable|load)\b/i.test(t) &&
      !/\b(assign|add|give|set)\b/i.test(t),
    build: (t, _resolveTopic, facts) => {
      const teacherId = uuidIn(t) ?? facts?.teacherId ?? null;
      if (!teacherId) return need("Which teacher's responsibilities should I show?", "Responsibilities are per teacher.");
      return {
        tool: "get_teacher_responsibilities",
        args: { teacher_id: teacherId },
        why: "Reading that teacher's class and subject responsibilities.",
      };
    },
  },
  {
    name: "manage_teaching_assignment",
    test: (t) =>
      /\b(assign|give|set|make|add|appoint)\b/i.test(t) &&
      /\b(teacher|tutor|instructor)\b/i.test(t) &&
      /\b(class|subject|homeroom|teach|teaches)\b/i.test(t),
    build: (t, _resolveTopic, facts) => {
      const teacherId = uuidIn(t) ?? facts?.teacherId ?? null;
      if (!teacherId) return need("Which teacher should receive this assignment?", "An assignment names a teacher.");
      const subjectId = subjectFrom(t, facts);
      const classId = classFrom(t, facts);
      // "to this class" with no subject named is a homeroom appointment: there
      // is nothing else it could mean. Naming a subject makes it a teaching
      // assignment for that subject instead.
      const wantsHomeroom =
        /\b(homeroom|class teacher|form teacher|tutor group)\b/i.test(t) ||
        (Boolean(classId) && !subjectId);
      const role = wantsHomeroom ? "class_teacher" : "subject_teacher";
      if (role === "class_teacher" && !classId) {
        return need("Which class should they be homeroom teacher of?", "A homeroom assignment names a class.");
      }
      if (role === "subject_teacher" && !subjectId) {
        return need("Which subject should they teach?", "A subject assignment names a subject.");
      }
      return {
        tool: "manage_teaching_assignment",
        args: {
          action: "add",
          teacher_id: teacherId,
          role,
          ...(classId ? { class_id: classId } : {}),
          ...(subjectId ? { subject_id: subjectId } : {}),
        },
        why: "Creating the teaching assignment; it is a sensitive change and needs confirmation.",
      };
    },
  },
  {
    name: "get_effective_permissions",
    test: (t) =>
      /\b(permission|permissions|rights|access|can i|is allowed)\b/i.test(t) &&
      /\b(what|which|show|check|do i|does|list)\b/i.test(t),
    build: (t, _resolveTopic, facts) => {
      const teacherId = uuidIn(t) ?? facts?.teacherId ?? null;
      return {
        tool: "get_effective_permissions",
        args: teacherId ? { user_id: teacherId } : {},
        why: "Resolving the effective permissions rather than guessing them.",
      };
    },
  },
];

/* ── Academic structure ─────────────────────────────────────────────── */

const structureRules: IntentRule[] = [
  {
    name: "list_classes",
    test: (t) =>
      /\b(list|show|which|what|find|see|display|get)\b/i.test(t) &&
      /\b(classes|class list|classrooms?)\b/i.test(t) &&
      !/\b(create|add|new|delete|archive)\b/i.test(t),
    build: () => ({ tool: "list_classes", args: {}, why: "Listing this school's classes." }),
  },
  {
    name: "list_subjects",
    test: (t) =>
      /\b(list|show|which|what|find|see|display|get)\b/i.test(t) &&
      /\b(subjects?|curriculum)\b/i.test(t) &&
      !/\b(create|add|new|delete)\b/i.test(t),
    build: () => ({ tool: "list_subjects", args: {}, why: "Listing this school's subjects." }),
  },
  {
    name: "create_class",
    test: (t) => /\b(create|add|make|open|set up|setup|new)\b/i.test(t) && /\bclass\b/i.test(t) && !/\b(subject|teacher|student)\b/i.test(t),
    build: (t) => {
      const name =
        /(?:named|called)\s+["“']?([^"”'.,;]{2,60})/i.exec(t)?.[1]?.trim() ??
        /\b(?:create|add|make|open|set up|setup)\s+(?:a\s+|an\s+|the\s+)?(?:new\s+)?class\s+["“']?([^"”'.,;]{2,60})/i.exec(t)?.[1]?.trim();
      if (!name) return need("What should the class be called?", "A class needs a name.");
      return { tool: "create_class", args: { name }, why: `Creating the class ${name}.` };
    },
  },
  {
    name: "create_subject",
    test: (t) => /\b(create|add|make|open|set up|setup|new|register)\b/i.test(t) && /\bsubject\b/i.test(t),
    build: (t) => {
      const name =
        /(?:named|called)\s+["“']?([^"”'.,;]{2,60})/i.exec(t)?.[1]?.trim() ??
        /\b(?:create|add|make|open|set up|setup|register)\s+(?:a\s+|an\s+|the\s+)?(?:new\s+)?subject\s+["“']?([^"”'.,;]{2,60})/i.exec(t)?.[1]?.trim();
      if (!name) return need("What should the subject be called?", "A subject needs a name.");
      return { tool: "create_subject", args: { name }, why: `Adding ${name} to the subject catalogue.` };
    },
  },
  {
    name: "get_school_structure",
    test: (t) =>
      /\b(school|academic)\s+(structure|set ?up|overview|years?)\b/i.test(t) ||
      /\b(academic years?|levels?|terms?)\b/i.test(t) && /\b(list|show|which|what|see)\b/i.test(t),
    build: () => ({ tool: "get_school_structure", args: {}, why: "Reading the school's academic structure." }),
  },
];

/* ── Attendance ─────────────────────────────────────────────────────── */

const attendanceRules: IntentRule[] = [
  {
    name: "read_attendance_register",
    test: (t) =>
      // "who was absent?" is an attendance question even though it never says
      // the word, so the nouns that imply a register count too.
      /\battendance\b|\bregisters?\b|\babsent(?:ee)?s?\b|\babsence\b|\blate\b|\blateness\b|\bmissing\b/i.test(t) &&
      /\b(who|which|show|list|see|read|check|consult|open|view|absent|absence|late|lateness|missing|present)\b/i.test(t) &&
      // "take the register" is a recording request; it is handled below by
      // opening the roster, which is the only honest first step.
      !/\b(record|mark|take|save|lock|unlock)\b/i.test(t),
    build: (t, _resolveTopic, facts) => {
      const classId = classFrom(t, facts);
      const sessionDate = dayFrom(t, facts);
      if (!classId) return need("Which class's register should I read?", "A register belongs to a class.");
      if (!sessionDate) return need("Which day's register?", "A register belongs to a day.");
      return {
        tool: "read_attendance_register",
        args: { class_id: classId, session_date: sessionDate, session_slot: slotIn(t, facts) },
        why: "Reading the register for the class and day in view.",
      };
    },
  },
  {
    name: "record_attendance",
    test: (t) =>
      /\battendance\b|\bregister\b/i.test(t) &&
      /\b(record|mark|take|save|set)\b/i.test(t),
    build: (t, _resolveTopic, facts) => {
      const classId = classFrom(t, facts);
      const sessionDate = dayFrom(t, facts);
      if (!classId) return need("Which class is this register for?", "A register belongs to a class.");
      if (!sessionDate) return need("Which day is this register for?", "A register belongs to a day.");
      // Recording needs one entry per student, and every entry needs a real
      // student id. Rather than ask "who was absent?" into the void, read the
      // roster: the teacher sees exactly who is enrolled and what is already
      // marked, then can say "Ama was absent" against real names. Nothing is
      // written and nothing is inferred — an unmarked student stays unmarked.
      return {
        tool: "read_attendance_register",
        args: { class_id: classId, session_date: sessionDate, session_slot: slotIn(t, facts) },
        why: "Opening the enrolled roster for that class and day so the marks can be given against real students; nothing is recorded until you say who was absent or late.",
      };
    },
  },
  {
    name: "lock_attendance_register",
    test: (t) => /\b(lock|unlock|finali[sz]e|close)\b/i.test(t) && /\b(attendance|register)\b/i.test(t),
    build: (t, _resolveTopic, facts) => {
      const classId = classFrom(t, facts);
      const sessionDate = dayFrom(t, facts);
      if (!classId) return need("Which class's register?", "A register belongs to a class.");
      if (!sessionDate) return need("Which day's register?", "A register belongs to a day.");
      return {
        tool: "lock_attendance_register",
        args: {
          class_id: classId,
          session_date: sessionDate,
          session_slot: slotIn(t, facts),
          locked: !/\bunlock\b/i.test(t),
        },
        why: "Locking is a sensitive change, so it needs confirmation.",
      };
    },
  },
];

/* ── Assessment and homework ────────────────────────────────────────── */

const assessmentRules: IntentRule[] = [
  {
    name: "create_assessment",
    test: (t) =>
      /\b(create|add|set|give|assign|new|make|cr[ée]er?|fais|faire|donner?|assigner?)\b/i.test(t) &&
      /\b(homework|assignment|assessment|test|quiz|project|coursework|classwork|exercise|devoirs?|travaux)\b/i.test(t) &&
      !/\b(exam|examination|paper|examens?|(?:[ée]preuve|epreuve)s?)\b/i.test(t) &&
      // A plain quiz request ("Crée un quiz", "create a quiz") is the quiz tool,
      // not a classroom assessment: "quiz" stays an assessment noun only when
      // the sentence names another assessment kind ("a class test named Algebra
      // Quiz"). Without this, English "create a quiz for my class" was captured
      // here and asked what the assignment was about.
      (!/\bquiz\b/i.test(t) ||
        /\b(homework|assignment|assessment|test|project|coursework|classwork|exercise|devoirs?)\b/i.test(t)),
    build: (t, _resolveTopic, facts) => {
      const title =
        /(?:named|called|titled|appel[ée]e?|nomm[ée]e?)\s+[«"'“]?([^»"'”.,;]{2,120})/i.exec(t)?.[1]?.trim() ??
        /\b(?:sur|on|about)\s+([^.,;]{3,120})/i.exec(t)?.[1]?.trim();
      if (!title) return need("What is the assignment about?", "An assessment needs a title.");
      const categoryKey =
        /\b(homework|devoirs?)\b/i.test(t) ? "homework"
        : /\b(project|projet)s?\b/i.test(t) ? "project"
        : /\bquiz\b/i.test(t) ? "quiz"
        : /\bclasswork\b/i.test(t) ? "classwork"
        : /\bpractical\b/i.test(t) ? "practical"
        : /\bformative\b/i.test(t) ? "formative"
        : /\bsummative\b/i.test(t) ? "summative"
        : "class_test";
      const classId = classFrom(t, facts);
      const subjectId = subjectFrom(t, facts);
      return {
        tool: "create_assessment",
        args: {
          title: title.slice(0, 160),
          category_key: categoryKey,
          assessed_on: dayFrom(t, facts) ?? new Date().toISOString().slice(0, 10),
          max_score: countFrom(t, "marks?") ?? 20,
          ...(classId ? { class_id: classId } : {}),
          ...(subjectId ? { subject_id: subjectId } : {}),
        },
        why: "Creating the assessment as a draft; publishing stays a human decision.",
      };
    },
  },
  {
    name: "record_assessment_scores",
    test: (t) =>
      /\b(marks?|scores?|grades?|results?)\b/i.test(t) &&
      /\b(enter|record|save|put|input|upload|key in|fill)\b/i.test(t) &&
      !/\b(exam|examination)\b/i.test(t),
    build: (t, _resolveTopic, facts) => {
      // A mark needs a student id. Naming one student in the sentence is enough
      // to act; naming none means the marks belong to a whole class, and the
      // honest first step is to open that class's assessments.
      if (!facts?.classId && !uuidIn(t)) {
        return need("Which class's marks are these?", "Marks belong to an assessment in a class.");
      }
      return {
        tool: "list_students",
        args: facts?.classId ? { class_id: facts.classId } : {},
        why: "Listing the students whose marks are being entered, so each mark is tied to a real enrolment rather than a guess.",
      };
    },
  },
  {
    name: "diagnose_school",
    test: (t) =>
      /\b(diagnos\w*|health|integrity|what(?:'s| is) (?:wrong|broken)|inconsisten\w*|problems?|check (?:the )?(?:school|data)|audit)\b/i.test(t),
    build: () => ({
      tool: "diagnose_school",
      args: {},
      why: "Running the read-only integrity checks and reporting evidence with a probable cause.",
    }),
  },
];

/**
 * The operational rules, in priority order.
 *
 * Ordered so that the specific beats the generic: "create a class test" must not
 * be captured by `create_class`, and "transfer student" must not be captured by
 * `create_student`.
 */
  return [
    ...questionReviewRules,
    ...studentRules,
    ...teacherRules,
    ...attendanceRules,
    ...assessmentRules,
    ...structureRules,
  ];
}

export type { TopicResolver };
