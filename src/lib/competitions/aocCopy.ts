/**
 * Areas of Concentration — the portal's own bilingual copy.
 *
 * WHY THIS IS NOT IN src/lib/i18n/dictionaries
 *
 * Those dictionaries translate the platform SHELL, and a test enforces that
 * they carry no content namespace at all. The wording below is not interface
 * chrome: it is the official institutional text of one competition, authored
 * by Oak International School, and it must read as an issued document in both
 * languages. Keeping it here also lets the portal switch language entirely in
 * the browser — no server round trip, therefore no way for a switch to lose a
 * teacher's typed topics or reset the subject they picked.
 *
 * Both languages carry the SAME shape (enforced by the `AocCopy` type), so a
 * string added to one and forgotten in the other fails the type check rather
 * than rendering an empty label to a French-speaking teacher.
 */

export type AocLang = "en" | "fr";

export function isAocLang(value: unknown): value is AocLang {
  return value === "en" || value === "fr";
}

interface SubjectCopy {
  label: string;
  short: string;
  description: string;
  curriculumNote: string;
}

interface AocCopy {
  lang: AocLang;
  htmlLang: string;
  language: {
    label: string;
    en: string;
    fr: string;
    switchTo: string;
  };
  header: {
    institution: string;
    competition: string;
    portalName: string;
    academicYearLabel: string;
    academicYear: string;
    issuedBy: string;
    reference: string;
    secureLink: string;
  };
  intro: {
    salutation: string;
    paragraphs: string[];
    importantLabel: string;
    importantBody: string;
    closingThanks: string;
  };
  teacher: {
    title: string;
    hint: string;
    fullName: string;
    email: string;
    fromProfile: string;
    subjectTaught: string;
    classTaught: string;
    notProvided: string;
    emailNotIssued: string;
    emailNotIssuedHint: string;
    locked: string;
  };
  subject: {
    title: string;
    hint: string;
    choose: string;
    options: {
      english_maths: SubjectCopy;
      french_maths: SubjectCopy;
    };
    selected: string;
    separate: string;
  };
  grade: {
    title: string;
    hint: string;
    placeholder: string;
    fromSchool: string;
    allGrades: string;
  };
  topics: {
    title: string;
    hint: string;
    addAnother: string;
    empty: string;
    emptyHint: string;
    topicNumber: string;
    titleLabel: string;
    titlePlaceholder: string;
    descriptionLabel: string;
    descriptionPlaceholder: string;
    optional: string;
    remove: string;
    moveUp: string;
    moveDown: string;
    reorderHint: string;
    countOne: string;
    countOther: string;
    noLimit: string;
    preserveWording: string;
  };
  comment: {
    title: string;
    hint: string;
    placeholder: string;
  };
  progress: {
    title: string;
    of: string;
    complete: string;
    steps: {
      identity: string;
      subject: string;
      grade: string;
      topics: string;
    };
  };
  actions: {
    saveDraft: string;
    savingDraft: string;
    submit: string;
    submitting: string;
    savedLocally: string;
    unsaved: string;
    reopen: string;
    discard: string;
  };
  status: {
    title: string;
    draft: string;
    submitted: string;
    under_review: string;
    changes_requested: string;
    approved: string;
    descriptions: {
      draft: string;
      submitted: string;
      under_review: string;
      changes_requested: string;
      approved: string;
    };
  };
  validation: {
    required: string;
    nameRequired: string;
    subjectRequired: string;
    gradeRequired: string;
    topicTitleRequired: string;
    topicTooLong: string;
    commentTooLong: string;
    atLeastOneTopic: string;
    signInRequired: string;
    summary: string;
  };
  messages: {
    draftSaved: string;
    submitted: string;
    submissionUpdated: string;
    changesRequestedBanner: string;
    approvedBanner: string;
    readOnly: string;
  };
  review: {
    title: string;
    note: string;
    requestedBy: string;
    requestedOn: string;
    noNote: string;
    approvedBy: string;
  };
  history: {
    title: string;
    hint: string;
    revision: string;
    empty: string;
    kinds: {
      draft_saved: string;
      submitted: string;
      changes_requested: string;
      approved: string;
      reopened: string;
      clarification: string;
    };
    topicCountOne: string;
    topicCountOther: string;
  };
  closing: {
    committee: string;
    competition: string;
    school: string;
    supervisedBy: string;
    confidentiality: string;
  };
  signIn: {
    title: string;
    body: string;
    cta: string;
    why: string;
    reasons: string[];
  };
  success: {
    title: string;
    body: string;
    reference: string;
    submittedOn: string;
    next: string;
    nextSteps: string[];
    editAgain: string;
    viewSubmission: string;
  };
  invite: {
    expiredTitle: string;
    expiredBody: string;
    revokedTitle: string;
    revokedBody: string;
    invalidTitle: string;
    invalidBody: string;
    closedTitle: string;
    closedBody: string;
    contact: string;
    wrongSchoolTitle: string;
    wrongSchoolBody: string;
    boundToOtherTitle: string;
    boundToOtherBody: string;
    subjectLocked: string;
    gradeLocked: string;
  };
  common: {
    back: string;
    close: string;
    error: string;
    loading: string;
    save: string;
    cancel: string;
    yes: string;
    no: string;
  };
}

const EN: AocCopy = {
  lang: "en",
  htmlLang: "en-GB",
  language: {
    label: "Language of this portal",
    en: "EN — English",
    fr: "FR — Français",
    switchTo: "Switch to English",
  },
  header: {
    institution: "OAK INTERNATIONAL SCHOOL",
    competition: "ABACUS MENTAL MATHS COMPETITION",
    portalName: "AREAS OF CONCENTRATION — TEACHER SUBMISSION",
    academicYearLabel: "ACADEMIC YEAR",
    academicYear: "2026–2027",
    issuedBy: "Issued by the Competition Organizing Committee",
    reference: "Submission reference",
    secureLink: "Secure submission link",
  },
  intro: {
    salutation: "Dear Mathematics Teachers,",
    paragraphs: [
      "As part of the preparation for the Oak International School Abacus Mental Maths Competition 2026–2027, the Organizing Committee is inviting all Mathematics teachers to submit their proposed Areas of Concentration for their respective classes.",
      "The purpose of this exercise is to identify the mathematical chapters, topics, concepts and learning areas that should guide the preparation of the competition questions.",
      "Your professional input is essential to ensuring that the competition reflects the content taught in each class, remains appropriate to students’ academic levels and provides a fair and meaningful mathematical challenge.",
      "Please select the mathematics subject you teach, choose your class and enter the chapters or topics you recommend for the competition.",
    ],
    importantLabel: "Important",
    importantBody:
      "You are responsible for selecting and entering the topics. There is no predefined list and no fixed number of chapters. Please provide accurate and relevant information based on the mathematics content taught to your students.",
    closingThanks:
      "Thank you for your cooperation and professional contribution.",
  },
  teacher: {
    title: "Teacher identification",
    hint: "Your name and email identify the author of this submission. They come from the invitation issued to you, so they cannot be edited here.",
    fullName: "Full name",
    email: "Institutional email address",
    fromProfile: "From your invitation",
    subjectTaught: "Mathematics subject taught",
    classTaught: "Class / Grade taught",
    notProvided: "Not recorded on the invitation",
    // A seat invitation is issued to a class and subject, not to a named
    // person, so there is genuinely no address to show. Saying so is honest;
    // inventing one, or asking the teacher to type it, is not.
    emailNotIssued: "Not linked to a teacher email",
    emailNotIssuedHint:
      "This seat was not addressed to a named teacher, so no email is recorded. Ask the Organizing Committee to link your name to this seat if the record matters to you.",
    locked: "This comes from your invitation and cannot be edited here.",
  },
  subject: {
    title: "Mathematics subject",
    hint: "Select the subject you teach. These are two separate curricula with separate expectations.",
    choose: "Choose one subject",
    options: {
      english_maths: {
        label: "ENGLISH MATHEMATICS",
        short: "English Mathematics",
        description:
          "Mathematics taught and assessed in English.",
        curriculumNote:
          "Chapters are submitted in English, against the English-medium mathematics curriculum.",
      },
      french_maths: {
        label: "MATHÉMATIQUES EN FRANÇAIS",
        short: "Mathématiques en français",
        description:
          "Mathématiques enseignées et évaluées en français.",
        curriculumNote:
          "Les chapitres sont soumis en français, selon le programme de mathématiques francophone.",
      },
    },
    selected: "Selected",
    separate:
      "English Mathematics and Mathématiques en français are recorded as two distinct submissions for the same class. Selecting one never affects the other.",
  },
  grade: {
    title: "Class / Grade",
    hint: "The class whose Areas of Concentration you are proposing.",
    placeholder: "Select a class or grade",
    fromSchool: "Classes registered at Oak International School",
    allGrades: "Grades in this competition",
  },
  topics: {
    title: "Areas of concentration",
    hint: "The chapters, topics, concepts and learning areas you recommend for this competition.",
    addAnother: "Add another topic",
    empty: "No topics entered yet",
    emptyHint:
      "Enter the first chapter or topic you recommend. You may add as many as you need.",
    topicNumber: "Topic",
    titleLabel: "Chapter or topic",
    titlePlaceholder: "e.g. Fractions and decimals",
    descriptionLabel: "Clarification",
    descriptionPlaceholder:
      "Optional — what should the competition question cover within this topic?",
    optional: "Optional",
    remove: "Remove this topic",
    moveUp: "Move up",
    moveDown: "Move down",
    reorderHint: "Use the arrows to reorder. The order you set is the order the Committee reads.",
    countOne: "{count} topic",
    countOther: "{count} topics",
    noLimit: "No limit and no fixed number of chapters.",
    preserveWording: "Your wording is kept exactly as you write it.",
  },
  comment: {
    title: "General comment",
    hint: "Anything the Committee should know about this class, its level or its preparation.",
    placeholder: "Optional — general remarks for the Organizing Committee.",
  },
  progress: {
    title: "Submission progress",
    of: "of",
    complete: "complete",
    steps: {
      identity: "Identification",
      subject: "Subject",
      grade: "Class",
      topics: "Topics",
    },
  },
  actions: {
    saveDraft: "Save as draft",
    savingDraft: "Saving draft…",
    submit: "Submit to the Committee",
    submitting: "Submitting…",
    savedLocally: "Unsaved changes are kept on this device.",
    unsaved: "Unsaved changes",
    reopen: "Reopen for editing",
    discard: "Discard unsaved changes",
  },
  status: {
    title: "Status of this submission",
    draft: "Draft",
    submitted: "Submitted",
    under_review: "Under review",
    changes_requested: "Changes requested",
    approved: "Approved",
    descriptions: {
      draft:
        "This contribution is a draft. It is visible to you and to the Organizing Committee; it has not been submitted for review.",
      submitted:
        "Your Areas of Concentration have been submitted and are waiting for the Organizing Committee to begin its review.",
      under_review:
        "The Organizing Committee is currently reviewing this contribution.",
      changes_requested:
        "The Organizing Committee has asked for a clarification or a modification. Please read the note below, update the submission and resubmit it.",
      approved:
        "This contribution has been approved by the Organizing Committee. It now forms part of the academic foundation of the competition.",
    },
  },
  validation: {
    required: "This field is required.",
    nameRequired: "Please enter your full name.",
    subjectRequired: "Please select the mathematics subject you teach.",
    gradeRequired: "Please select your class or grade.",
    topicTitleRequired: "Please enter the chapter or topic.",
    topicTooLong: "This topic is too long (300 characters maximum).",
    commentTooLong: "This comment is too long (2 000 characters maximum).",
    atLeastOneTopic: "Please enter at least one chapter or topic.",
    signInRequired: "Sign in to save your Areas of Concentration.",
    summary: "Please review the highlighted fields before submitting.",
  },
  messages: {
    draftSaved: "Draft saved.",
    submitted: "Your Areas of Concentration have been submitted.",
    submissionUpdated: "Your submission has been updated and resubmitted.",
    changesRequestedBanner:
      "The Organizing Committee has requested a change to this submission.",
    approvedBanner: "This submission has been approved.",
    readOnly: "This submission is no longer open for editing.",
  },
  review: {
    title: "Note from the Organizing Committee",
    note: "Requested change",
    requestedBy: "Requested by",
    requestedOn: "on",
    noNote: "No note was provided.",
    approvedBy: "Approved by",
  },
  history: {
    title: "Revision history",
    hint: "Every change to this submission is recorded and cannot be altered afterwards.",
    revision: "Revision {n}",
    empty: "No revisions recorded yet.",
    kinds: {
      draft_saved: "Draft saved",
      submitted: "Submitted",
      changes_requested: "Changes requested",
      approved: "Approved",
      reopened: "Reopened for editing",
      clarification: "Clarification provided",
    },
    topicCountOne: "{count} topic",
    topicCountOther: "{count} topics",
  },
  closing: {
    committee: "THE COMPETITION ORGANIZING COMMITTEE",
    competition: "Abacus Mental Maths Competition 2026–2027",
    school: "Oak International School",
    supervisedBy: "Supervised by the Founder",
    confidentiality:
      "This submission is confidential to the teacher who made it and to the Competition Organizing Committee.",
  },
  signIn: {
    title: "Sign in to complete your submission",
    body:
      "This link opens the official submission portal for Oak International School mathematics teachers. To record who is submitting — and to keep each teacher’s contribution private — you need to sign in to your school account. The link and your draft stay exactly where they are.",
    cta: "Sign in to continue",
    why: "Why sign in?",
    reasons: [
      "Your name and institutional email are filled in from your account — you do not retype them.",
      "Your draft is saved against your name, not on a shared device.",
      "No other teacher can open or modify your submission.",
    ],
  },
  success: {
    title: "Your Areas of Concentration have been submitted",
    body:
      "The Competition Organizing Committee has received your contribution. You may reopen it and correct it at any time until the Committee approves it.",
    reference: "Submission reference",
    submittedOn: "Submitted on",
    next: "What happens next",
    nextSteps: [
      "The Organizing Committee reviews the chapters and topics you proposed.",
      "If a clarification is needed, the Committee will request it here and you will be asked to resubmit.",
      "Once approved, your contribution becomes part of the academic foundation for the competition questions.",
    ],
    editAgain: "Edit this submission",
    viewSubmission: "View the submission",
  },
  invite: {
    expiredTitle: "This submission link has expired",
    expiredBody:
      "The window for this link has closed. Contact the Competition Organizing Committee at Oak International School for a current link.",
    revokedTitle: "This submission link has been withdrawn",
    revokedBody:
      "The Organizing Committee has withdrawn this link. If you were expecting to submit, please contact the Committee for a replacement.",
    invalidTitle: "This submission link is not valid",
    invalidBody:
      "The link may have been copied incompletely, or replaced by a newer one. Ask the Organizing Committee for the current link.",
    closedTitle: "Submissions are closed",
    closedBody:
      "The submission window for this academic year has closed. Contact the Competition Organizing Committee if you still need to submit.",
    contact: "Competition Organizing Committee · Oak International School",
    wrongSchoolTitle: "This link belongs to another institution",
    wrongSchoolBody:
      "You are signed in to a different school account. Sign out and use the account issued by Oak International School.",
    boundToOtherTitle: "This link was issued to another teacher",
    boundToOtherBody:
      "The Organizing Committee reserved this link for a specific colleague. Ask them for a link issued to your own school address.",
    subjectLocked: "This link is issued for {subject}.",
    gradeLocked: "This link is issued for {grade}.",
  },
  common: {
    back: "Back",
    close: "Close",
    error: "Something went wrong. Please try again.",
    loading: "Loading…",
    save: "Save",
    cancel: "Cancel",
    yes: "Yes",
    no: "No",
  },
};

const FR: AocCopy = {
  lang: "fr",
  htmlLang: "fr-FR",
  language: {
    label: "Langue de ce portail",
    en: "EN — English",
    fr: "FR — Français",
    switchTo: "Passer en français",
  },
  header: {
    institution: "OAK INTERNATIONAL SCHOOL",
    competition: "CONCOURS D’ABACUS ET DE CALCUL MENTAL",
    portalName: "AXES DE CONCENTRATION — SOUMISSION DES ENSEIGNANTS",
    academicYearLabel: "ANNÉE SCOLAIRE",
    academicYear: "2026–2027",
    issuedBy: "Émis par le Comité d’Organisation du Concours",
    reference: "Référence de la soumission",
    secureLink: "Lien de soumission sécurisé",
  },
  intro: {
    salutation: "Chers enseignants de mathématiques,",
    paragraphs: [
      "Dans le cadre de la préparation du Concours d’Abacus et de Calcul Mental 2026–2027 de l’Oak International School, le Comité d’Organisation invite l’ensemble des enseignants de mathématiques à soumettre les axes de concentration qu’ils proposent pour leurs classes respectives.",
      "L’objectif de cet exercice est d’identifier les chapitres, les notions, les concepts et les domaines d’apprentissage mathématiques qui doivent guider la préparation des questions du concours.",
      "Votre contribution professionnelle est essentielle pour que le concours reflète les contenus enseignés dans chaque classe, reste adapté au niveau académique des élèves et propose une épreuve mathématique juste et exigeante.",
      "Veuillez sélectionner la matière mathématique que vous enseignez, choisir votre classe, puis saisir les chapitres ou les notions que vous recommandez pour le concours.",
    ],
    importantLabel: "Important",
    importantBody:
      "Il vous appartient de choisir et de saisir les notions. Il n’existe aucune liste prédéfinie et aucun nombre fixe de chapitres. Merci de fournir des informations exactes et pertinentes, fondées sur le contenu mathématique effectivement enseigné à vos élèves.",
    closingThanks:
      "Nous vous remercions de votre coopération et de votre contribution professionnelle.",
  },
  teacher: {
    title: "Identification de l’enseignant",
    hint: "Votre nom et votre adresse électronique identifient l’auteur de cette soumission. Ils proviennent de l’invitation qui vous a été adressée et ne peuvent pas être modifiés ici.",
    fullName: "Nom complet",
    email: "Adresse électronique institutionnelle",
    fromProfile: "Depuis votre invitation",
    subjectTaught: "Matière mathématique enseignée",
    classTaught: "Classe / Niveau enseigné",
    notProvided: "Non renseigné sur l’invitation",
    emailNotIssued: "Non rattaché à une adresse enseignante",
    emailNotIssuedHint:
      "Ce siège n’a pas été adressé à un enseignant nommé ; aucune adresse n’est donc enregistrée. Demandez au Comité d’organisation de rattacher votre nom à ce siège si ce rattachement compte pour vous.",
    locked: "Cette information provient de votre invitation et ne peut pas être modifiée ici.",
  },
  subject: {
    title: "Matière mathématique",
    hint: "Sélectionnez la matière que vous enseignez. Il s’agit de deux programmes distincts, avec des attentes distinctes.",
    choose: "Choisissez une matière",
    options: {
      english_maths: {
        label: "ENGLISH MATHEMATICS",
        short: "English Mathematics",
        description: "Mathématiques enseignées et évaluées en anglais.",
        curriculumNote:
          "Les chapitres sont soumis en anglais, selon le programme de mathématiques anglophone.",
      },
      french_maths: {
        label: "MATHÉMATIQUES EN FRANÇAIS",
        short: "Mathématiques en français",
        description: "Mathématiques enseignées et évaluées en français.",
        curriculumNote:
          "Les chapitres sont soumis en français, selon le programme de mathématiques francophone.",
      },
    },
    selected: "Sélectionnée",
    separate:
      "English Mathematics et Mathématiques en français sont enregistrées comme deux soumissions distinctes pour la même classe. Choisir l’une n’affecte jamais l’autre.",
  },
  grade: {
    title: "Classe / Niveau",
    hint: "La classe pour laquelle vous proposez des axes de concentration.",
    placeholder: "Sélectionnez une classe ou un niveau",
    fromSchool: "Classes enregistrées à l’Oak International School",
    allGrades: "Niveaux concernés par ce concours",
  },
  topics: {
    title: "Axes de concentration",
    hint: "Les chapitres, notions, concepts et domaines d’apprentissage que vous recommandez pour ce concours.",
    addAnother: "Ajouter une autre notion",
    empty: "Aucune notion saisie pour l’instant",
    emptyHint:
      "Saisissez le premier chapitre ou la première notion que vous recommandez. Vous pouvez en ajouter autant que nécessaire.",
    topicNumber: "Notion",
    titleLabel: "Chapitre ou notion",
    titlePlaceholder: "ex. Fractions et nombres décimaux",
    descriptionLabel: "Précision",
    descriptionPlaceholder:
      "Facultatif — que doit couvrir la question du concours à l’intérieur de cette notion ?",
    optional: "Facultatif",
    remove: "Supprimer cette notion",
    moveUp: "Déplacer vers le haut",
    moveDown: "Déplacer vers le bas",
    reorderHint:
      "Utilisez les flèches pour réorganiser. L’ordre que vous établissez est celui que lit le Comité.",
    countOne: "{count} notion",
    countOther: "{count} notions",
    noLimit: "Aucune limite et aucun nombre fixe de chapitres.",
    preserveWording: "Votre formulation est conservée exactement telle que vous l’écrivez.",
  },
  comment: {
    title: "Commentaire général",
    hint: "Tout élément que le Comité devrait connaître au sujet de cette classe, de son niveau ou de sa préparation.",
    placeholder: "Facultatif — remarques générales à l’attention du Comité d’Organisation.",
  },
  progress: {
    title: "Avancement de la soumission",
    of: "sur",
    complete: "complété",
    steps: {
      identity: "Identification",
      subject: "Matière",
      grade: "Classe",
      topics: "Notions",
    },
  },
  actions: {
    saveDraft: "Enregistrer comme brouillon",
    savingDraft: "Enregistrement…",
    submit: "Soumettre au Comité",
    submitting: "Envoi en cours…",
    savedLocally: "Les modifications non enregistrées sont conservées sur cet appareil.",
    unsaved: "Modifications non enregistrées",
    reopen: "Rouvrir pour modification",
    discard: "Abandonner les modifications non enregistrées",
  },
  status: {
    title: "Statut de cette soumission",
    draft: "Brouillon",
    submitted: "Soumise",
    under_review: "En cours d’examen",
    changes_requested: "Modification demandée",
    approved: "Approuvée",
    descriptions: {
      draft:
        "Cette contribution est un brouillon. Elle est visible par vous et par le Comité d’Organisation ; elle n’a pas encore été soumise pour examen.",
      submitted:
        "Vos axes de concentration ont été soumis et attendent que le Comité d’Organisation commence son examen.",
      under_review:
        "Le Comité d’Organisation examine actuellement cette contribution.",
      changes_requested:
        "Le Comité d’Organisation demande une précision ou une modification. Veuillez lire la note ci-dessous, mettre la soumission à jour, puis la soumettre de nouveau.",
      approved:
        "Cette contribution a été approuvée par le Comité d’Organisation. Elle fait désormais partie du fondement académique du concours.",
    },
  },
  validation: {
    required: "Ce champ est obligatoire.",
    nameRequired: "Veuillez saisir votre nom complet.",
    subjectRequired: "Veuillez sélectionner la matière mathématique que vous enseignez.",
    gradeRequired: "Veuillez sélectionner votre classe ou votre niveau.",
    topicTitleRequired: "Veuillez saisir le chapitre ou la notion.",
    topicTooLong: "Cette notion est trop longue (300 caractères au maximum).",
    commentTooLong: "Ce commentaire est trop long (2 000 caractères au maximum).",
    atLeastOneTopic: "Veuillez saisir au moins un chapitre ou une notion.",
    signInRequired: "Connectez-vous pour enregistrer vos axes de concentration.",
    summary: "Veuillez vérifier les champs signalés avant de soumettre.",
  },
  messages: {
    draftSaved: "Brouillon enregistré.",
    submitted: "Vos axes de concentration ont été soumis.",
    submissionUpdated: "Votre soumission a été mise à jour et soumise de nouveau.",
    changesRequestedBanner:
      "Le Comité d’Organisation a demandé une modification de cette soumission.",
    approvedBanner: "Cette soumission a été approuvée.",
    readOnly: "Cette soumission n’est plus ouverte à la modification.",
  },
  review: {
    title: "Note du Comité d’Organisation",
    note: "Modification demandée",
    requestedBy: "Demandée par",
    requestedOn: "le",
    noNote: "Aucune note n’a été fournie.",
    approvedBy: "Approuvée par",
  },
  history: {
    title: "Historique des révisions",
    hint: "Chaque modification de cette soumission est enregistrée et ne peut plus être altérée par la suite.",
    revision: "Révision {n}",
    empty: "Aucune révision enregistrée pour l’instant.",
    kinds: {
      draft_saved: "Brouillon enregistré",
      submitted: "Soumise",
      changes_requested: "Modification demandée",
      approved: "Approuvée",
      reopened: "Rouverte pour modification",
      clarification: "Précision apportée",
    },
    topicCountOne: "{count} notion",
    topicCountOther: "{count} notions",
  },
  closing: {
    committee: "LE COMITÉ D’ORGANISATION DU CONCOURS",
    competition: "Concours d’Abacus et de Calcul Mental 2026–2027",
    school: "Oak International School",
    supervisedBy: "Sous la supervision du Fondateur",
    confidentiality:
      "Cette soumission est confidentielle : elle est réservée à l’enseignant qui l’a effectuée et au Comité d’Organisation du Concours.",
  },
  signIn: {
    title: "Connectez-vous pour compléter votre soumission",
    body:
      "Ce lien ouvre le portail officiel de soumission destiné aux enseignants de mathématiques de l’Oak International School. Pour enregistrer qui soumet — et pour que la contribution de chaque enseignant reste privée — vous devez vous connecter à votre compte scolaire. Le lien et votre brouillon restent inchangés.",
    cta: "Se connecter pour continuer",
    why: "Pourquoi se connecter ?",
    reasons: [
      "Votre nom et votre adresse institutionnelle sont repris de votre compte : vous ne les saisissez pas deux fois.",
      "Votre brouillon est enregistré sous votre nom, et non sur un appareil partagé.",
      "Aucun autre enseignant ne peut ouvrir ni modifier votre soumission.",
    ],
  },
  success: {
    title: "Vos axes de concentration ont été soumis",
    body:
      "Le Comité d’Organisation du Concours a bien reçu votre contribution. Vous pouvez la rouvrir et la corriger à tout moment tant que le Comité ne l’a pas approuvée.",
    reference: "Référence de la soumission",
    submittedOn: "Soumise le",
    next: "Étapes suivantes",
    nextSteps: [
      "Le Comité d’Organisation examine les chapitres et les notions que vous avez proposés.",
      "Si une précision est nécessaire, le Comité la demandera ici et vous serez invité à soumettre de nouveau.",
      "Une fois approuvée, votre contribution fait partie du fondement académique des questions du concours.",
    ],
    editAgain: "Modifier cette soumission",
    viewSubmission: "Voir la soumission",
  },
  invite: {
    expiredTitle: "Ce lien de soumission a expiré",
    expiredBody:
      "La période d’utilisation de ce lien est terminée. Contactez le Comité d’Organisation du Concours de l’Oak International School pour obtenir un lien à jour.",
    revokedTitle: "Ce lien de soumission a été retiré",
    revokedBody:
      "Le Comité d’Organisation a retiré ce lien. Si vous deviez soumettre une contribution, veuillez demander un nouveau lien au Comité.",
    invalidTitle: "Ce lien de soumission n’est pas valide",
    invalidBody:
      "Le lien a peut-être été copié de façon incomplète, ou remplacé par un lien plus récent. Demandez le lien actuel au Comité d’Organisation.",
    closedTitle: "Les soumissions sont closes",
    closedBody:
      "La période de soumission pour cette année scolaire est terminée. Contactez le Comité d’Organisation du Concours si vous devez encore soumettre une contribution.",
    contact: "Comité d’Organisation du Concours · Oak International School",
    wrongSchoolTitle: "Ce lien appartient à un autre établissement",
    wrongSchoolBody:
      "Vous êtes connecté à un compte d’un autre établissement. Déconnectez-vous et utilisez le compte délivré par l’Oak International School.",
    boundToOtherTitle: "Ce lien a été délivré à un autre enseignant",
    boundToOtherBody:
      "Le Comité d’Organisation a réservé ce lien à un collègue précis. Demandez-lui un lien délivré à votre propre adresse scolaire.",
    subjectLocked: "Ce lien est délivré pour {subject}.",
    gradeLocked: "Ce lien est délivré pour {grade}.",
  },
  common: {
    back: "Retour",
    close: "Fermer",
    error: "Une erreur est survenue. Veuillez réessayer.",
    loading: "Chargement…",
    save: "Enregistrer",
    cancel: "Annuler",
    yes: "Oui",
    no: "Non",
  },
};

export const AOC_COPY: Record<AocLang, AocCopy> = { en: EN, fr: FR };

export type { AocCopy };

/** Interpolate `{param}` — used by both the portal and the organizer console. */
export function aocFormat(template: string, params?: Record<string, string | number>): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : match,
  );
}

/** The official grade list of this competition. */
export const AOC_GRADES = [
  "KG",
  "Grade 1",
  "Grade 2",
  "Grade 3",
  "Grade 4",
  "Grade 5",
  "Grade 6",
  "Grade 7",
  "Grade 8",
  "Grade 9",
  "Grade 10",
  "Grade 11",
  "Grade 12",
] as const;

export type AocGrade = (typeof AOC_GRADES)[number];

export const AOC_SUBJECTS = ["english_maths", "french_maths"] as const;
export type AocSubject = (typeof AOC_SUBJECTS)[number];

export function isAocSubject(value: unknown): value is AocSubject {
  return value === "english_maths" || value === "french_maths";
}

export function isAocGrade(value: unknown): value is AocGrade {
  return typeof value === "string" && (AOC_GRADES as readonly string[]).includes(value);
}

export const AOC_STATUSES = [
  "draft",
  "submitted",
  "under_review",
  "changes_requested",
  "approved",
] as const;
export type AocStatus = (typeof AOC_STATUSES)[number];

export function isAocStatus(value: unknown): value is AocStatus {
  return typeof value === "string" && (AOC_STATUSES as readonly string[]).includes(value);
}

/**
 * The 26 submission seats of this competition: 13 grades × 2 subjects.
 * Exported so the organizer console can compute the completeness matrix from
 * the same source the portal uses, and so a missing seat can never be hidden
 * behind a count drift.
 */
export const AOC_REQUIRED_SEATS: { grade: AocGrade; subject: AocSubject }[] = AOC_GRADES.flatMap(
  (grade) => AOC_SUBJECTS.map((subject) => ({ grade, subject })),
);
