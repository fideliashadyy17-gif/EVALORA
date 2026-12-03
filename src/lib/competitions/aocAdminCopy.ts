import type { AocLang } from "./aocCopy";

/**
 * Copy for the organization-level Areas of Concentration console, in both
 * languages.
 *
 * It lives in its own module rather than inside `aocCopy.ts` because that file
 * is the TEACHER-facing wording — what an invitee reads on the portal — and
 * keeping the organizer's vocabulary separate makes it obvious which strings a
 * teacher can ever see. Nothing here is rendered to a teacher.
 *
 * The French is written as French, not as translated English: "séance",
 * "clôturer", "rouvrir", "relance" are the words a school administrator uses.
 */
export interface AocAdminCopy {
  lang: AocLang;
  htmlLang: string;
  language: { label: string; en: string; fr: string; switchTo: string };
  header: {
    eyebrow: string;
    title: string;
    subtitle: string;
    globalSubtitle: string;
    backToCompetitions: string;
  };
  list: {
    title: string;
    subtitle: string;
    caption: string;
    globalTitle: string;
    globalSubtitle: string;
    globalCaption: string;
    create: string;
    emptyTitle: string;
    emptyBody: string;
    columns: {
      round: string;
      year: string;
      window: string;
      status: string;
      links: string;
      submissions: string;
      actions: string;
    };
    open: string;
    manage: string;
    statsTitle: string;
    stats: {
      rounds: string;
      links: string;
      submitted: string;
      missing: string;
    };
  };
  status: {
    draft: string;
    open: string;
    closed: string;
    archived: string;
    opensOn: string;
    closesOn: string;
    noDates: string;
  };
  create: {
    title: string;
    subtitle: string;
    sections: {
      identity: string;
      window: string;
      scope: string;
      brief: string;
    };
    fields: {
      title: string;
      titleHint: string;
      year: string;
      yearHint: string;
      key: string;
      keyHint: string;
      opens: string;
      closes: string;
      grades: string;
      gradesHint: string;
      subjects: string;
      subjectsHint: string;
      lifetime: string;
      lifetimeHint: string;
      description: string;
      descriptionHint: string;
      instructions: string;
      instructionsHint: string;
      status: string;
      statusHint: string;
      organization: string;
      organizationHint: string;
      organizationPlaceholder: string;
    };
    selectAll: string;
    selectNone: string;
    submit: string;
    submitHint: string;
    cancel: string;
  };
  detail: {
    title: string;
    overview: string;
    window: string;
    scope: string;
    links: string;
    submissions: string;
    close: string;
    reopen: string;
    archive: string;
    publish: string;
    generate: string;
    regenerate: string;
    statistics: {
      seats: string;
      issued: string;
      revoked: string;
      opened: string;
      submitted: string;
      approved: string;
      missing: string;
    };
    missingTitle: string;
    missingBody: string;
    missingEmpty: string;
    filters: {
      grade: string;
      subject: string;
      status: string;
      all: string;
      apply: string;
      clear: string;
    };
    submissionsEmpty: string;
    exportExcel: string;
    exportCsv: string;
    review: string;
    copyLink: string;
    copyLinkHint: string;
    copied: string;
    inviteColumns: {
      seat: string;
      teacher: string;
      token: string;
      state: string;
      expires: string;
      actions: string;
    };
    inviteStates: {
      live: string;
      revoked: string;
      expired: string;
      opened: string;
      idle: string;
    };
    revoke: string;
    restore: string;
    rotate: string;
    bind: string;
    bindHint: string;
    save: string;
  };
  review: {
    title: string;
    back: string;
    author: string;
    status: string;
    topics: string;
    noTopics: string;
    history: string;
    note: string;
    noteHint: string;
    underReview: string;
    requestChanges: string;
    approve: string;
    reopen: string;
    emptyTopics: string;
  };
  result: {
    created: string;
    createdWithLinks: string;
    generated: string;
    generatedNone: string;
    scopeUpdated: string;
    closed: string;
    reopened: string;
    archived: string;
    published: string;
    reviewed: string;
    inviteRevoked: string;
    inviteRestored: string;
    inviteRotated: string;
    inviteBound: string;
  };
  errors: {
    title: string;
    year: string;
    key: string;
    dates: string;
    grade: string;
    subject: string;
    lifetime: string;
    description: string;
    instructions: string;
    duplicate: string;
    failed: string;
    forbidden: string;
    notFound: string;
    note: string;
    empty: string;
    action: string;
    missing: string;
    organization: string;
  };
}

const EN: AocAdminCopy = {
  lang: "en",
  htmlLang: "en",
  language: { label: "Interface language", en: "English", fr: "Français", switchTo: "Language" },
  header: {
    eyebrow: "Competitions · Academic preparation",
    title: "Areas of Concentration",
    subtitle:
      "Collect the chapters and topics your mathematics teachers want examined. Each teacher receives a personal link and needs no account.",
    globalSubtitle:
      "Manage the chapters and topics mathematics teachers want examined in every organization. Each teacher receives a personal link and needs no account.",
    backToCompetitions: "Back to competitions",
  },
  list: {
    title: "Your collections",
    subtitle: "Every Areas of Concentration collection this organization runs.",
    caption:
      "Links shown for each collection count live invitations only. Missing submissions compare contributions received against the classes and subjects the collection covers.",
    globalTitle: "All collections",
    globalSubtitle: "Every Areas of Concentration collection on the platform, grouped by organization.",
    globalCaption:
      "Each collection belongs to one organization. Open it to manage its links, submissions and review decisions with that organization's own scope.",
    create: "Create Area of Concentration",
    emptyTitle: "No collection yet",
    emptyBody:
      "Create your first Areas of Concentration collection to issue submission links to your mathematics teachers.",
    columns: {
      round: "Collection",
      year: "Academic year",
      window: "Submission window",
      status: "Status",
      links: "Links",
      submissions: "Submissions",
      actions: "Actions",
    },
    open: "Open",
    manage: "Manage",
    statsTitle: "At a glance",
    stats: { rounds: "Collections", links: "Links issued", submitted: "Submitted", missing: "Awaiting a submission" },
  },
  status: {
    draft: "Draft",
    open: "Open",
    closed: "Closed",
    archived: "Archived",
    opensOn: "Opens",
    closesOn: "Closes",
    noDates: "No dates set",
  },
  create: {
    title: "Create Area of Concentration",
    subtitle:
      "Define the collection, then issue one personal link per class and mathematics subject. No teacher account is ever required.",
    sections: {
      identity: "Identity",
      window: "Submission window",
      scope: "Classes and subjects",
      brief: "Brief for teachers",
    },
    fields: {
      title: "Competition title",
      titleHint: "Shown at the top of every teacher's page.",
      year: "Academic year",
      yearHint: "For example 2026–2027. Links and the exported file carry it.",
      key: "Internal reference",
      keyHint: "Lowercase letters, digits and dashes. Cannot be changed later.",
      opens: "Opening date and time",
      closes: "Submission deadline",
      grades: "Applicable classes",
      gradesHint: "One link is issued per selected class and subject.",
      subjects: "Applicable mathematics subjects",
      subjectsHint: "English Mathematics and French Mathematics are separate curricula.",
      lifetime: "Link validity (days)",
      lifetimeHint: "How long an issued link keeps working before it expires.",
      description: "Description",
      descriptionHint: "What this collection is for. Read by teachers on their page.",
      instructions: "Instructions for teachers",
      instructionsHint: "What you expect them to enter. Free text; no predefined topics.",
      status: "Initial status",
      statusHint: "A draft accepts nothing. Open starts accepting inside the window.",
      organization: "Organization",
      organizationHint: "The school or institution this collection belongs to.",
      organizationPlaceholder: "Select an organization",
    },
    selectAll: "Select all",
    selectNone: "Clear",
    submit: "Create and issue links",
    submitHint: "One personal, revocable link per selected class and subject.",
    cancel: "Cancel",
  },
  detail: {
    title: "Manage collection",
    overview: "Overview",
    window: "Window",
    scope: "Scope",
    links: "Invitation links",
    submissions: "Submissions",
    close: "Close submissions",
    reopen: "Reopen submissions",
    archive: "Archive",
    publish: "Open for submissions",
    generate: "Issue missing links",
    regenerate: "Issue missing links",
    statistics: {
      seats: "Seats",
      issued: "Links issued",
      revoked: "Revoked",
      opened: "Opened by teacher",
      submitted: "Submitted",
      approved: "Approved",
      missing: "Missing submissions",
    },
    missingTitle: "Missing submissions",
    missingBody: "Classes and subjects that have not received a contribution yet.",
    missingEmpty: "Every seat has received a contribution.",
    filters: { grade: "Class", subject: "Subject", status: "Status", all: "All", apply: "Apply", clear: "Clear" },
    submissionsEmpty: "No submission matches these filters.",
    exportExcel: "Export to Excel",
    exportCsv: "Export to CSV",
    review: "Review",
    copyLink: "Copy",
    copyLinkHint: "Personal link. No account or sign-in is needed.",
    copied: "Copied",
    inviteColumns: {
      seat: "Class / subject",
      teacher: "Teacher",
      token: "Link",
      state: "State",
      expires: "Expires",
      actions: "Actions",
    },
    inviteStates: {
      live: "Live",
      revoked: "Revoked",
      expired: "Expired",
      opened: "Opened",
      idle: "Not opened",
    },
    revoke: "Revoke",
    restore: "Restore",
    rotate: "New link",
    bind: "Name the teacher",
    bindHint: "Optional. A named link prints the teacher's name and locks it.",
    save: "Save",
  },
  review: {
    title: "Review contribution",
    back: "Back to the collection",
    author: "Author",
    status: "Status",
    topics: "Proposed topics",
    noTopics: "No topics proposed.",
    history: "Revision history",
    note: "Message for the teacher",
    noteHint: "Required when you request a correction. Shown on the teacher's page.",
    underReview: "Mark under review",
    requestChanges: "Request corrections",
    approve: "Approve",
    reopen: "Reopen for correction",
    emptyTopics: "Approve",
  },
  result: {
    created: "The collection was created.",
    createdWithLinks: "The collection was created and its invitation links issued.",
    generated: "Missing links issued.",
    generatedNone: "Every seat already has a link. Nothing was generated.",
    scopeUpdated: "Scope updated and any new links issued.",
    closed: "Submissions are closed. Links now open read-only and the record is preserved.",
    reopened: "Submissions are open again.",
    archived: "The collection was archived.",
    published: "The collection is open for submissions.",
    reviewed: "The contribution was updated.",
    inviteRevoked: "The link was revoked. It no longer accepts submissions.",
    inviteRestored: "The link was restored.",
    inviteRotated: "A new link was issued and the previous one no longer works.",
    inviteBound: "The link is now addressed.",
  },
  errors: {
    title: "Enter a title between 3 and 160 characters.",
    year: "Enter the academic year, for example 2026–2027.",
    key: "The internal reference must be lowercase letters, digits and dashes.",
    dates: "The deadline must come after the opening date.",
    grade: "Select at least one class from the list.",
    subject: "Select at least one mathematics subject.",
    lifetime: "Link validity must be between 1 and 730 days.",
    description: "The description is too long (8 000 characters maximum).",
    instructions: "The instructions are too long (8 000 characters maximum).",
    duplicate: "A collection with this reference already exists for your organization.",
    failed: "The operation could not be completed. Nothing was changed.",
    forbidden: "Your role does not allow managing competition collections.",
    notFound: "This collection does not exist, or it belongs to another organization.",
    note: "Write a message before requesting a correction.",
    empty: "A contribution with no topics cannot be approved.",
    action: "Unknown action.",
    missing: "That record could not be found.",
    organization: "Select an active organization for this collection.",
  },
};

const FR: AocAdminCopy = {
  lang: "fr",
  htmlLang: "fr",
  language: { label: "Langue de l’interface", en: "English", fr: "Français", switchTo: "Langue" },
  header: {
    eyebrow: "Compétitions · Préparation académique",
    title: "Axes de concentration",
    subtitle:
      "Recueillez les chapitres et notions que vos enseignants de mathématiques souhaitent voir évalués. Chaque enseignant reçoit un lien personnel et n’a besoin d’aucun compte.",
    globalSubtitle:
      "Gérez les chapitres et notions que les enseignants de mathématiques souhaitent voir évalués dans chaque établissement. Chaque enseignant reçoit un lien personnel et n’a besoin d’aucun compte.",
    backToCompetitions: "Retour aux compétitions",
  },
  list: {
    title: "Vos collectes",
    subtitle: "Toutes les collectes d’axes de concentration menées par cet établissement.",
    caption:
      "Les liens indiqués pour chaque collecte ne comptent que les invitations actives. Les soumissions manquantes comparent les contributions reçues aux classes et matières couvertes.",
    globalTitle: "Toutes les collectes",
    globalSubtitle: "Toutes les collectes d’axes de concentration de la plateforme, regroupées par établissement.",
    globalCaption:
      "Chaque collecte appartient à un établissement. Ouvrez-la pour gérer ses liens, ses soumissions et ses décisions dans le périmètre de cet établissement.",
    create: "Créer une collecte d’axes de concentration",
    emptyTitle: "Aucune collecte pour l’instant",
    emptyBody:
      "Créez votre première collecte d’axes de concentration pour émettre les liens de soumission à vos enseignants de mathématiques.",
    columns: {
      round: "Collecte",
      year: "Année scolaire",
      window: "Période de soumission",
      status: "Statut",
      links: "Liens",
      submissions: "Soumissions",
      actions: "Actions",
    },
    open: "Ouvrir",
    manage: "Gérer",
    statsTitle: "En un coup d’œil",
    stats: {
      rounds: "Collectes",
      links: "Liens émis",
      submitted: "Soumises",
      missing: "En attente de soumission",
    },
  },
  status: {
    draft: "Brouillon",
    open: "Ouverte",
    closed: "Clôturée",
    archived: "Archivée",
    opensOn: "Ouvre le",
    closesOn: "Clôture le",
    noDates: "Aucune date fixée",
  },
  create: {
    title: "Créer une collecte d’axes de concentration",
    subtitle:
      "Définissez la collecte, puis émettez un lien personnel par classe et par matière mathématique. Aucun compte enseignant n’est jamais requis.",
    sections: {
      identity: "Identité",
      window: "Période de soumission",
      scope: "Classes et matières",
      brief: "Consignes aux enseignants",
    },
    fields: {
      title: "Titre de la compétition",
      titleHint: "Affiché en haut de la page de chaque enseignant.",
      year: "Année scolaire",
      yearHint: "Par exemple 2026–2027. Les liens et le fichier exporté la portent.",
      key: "Référence interne",
      keyHint: "Lettres minuscules, chiffres et tirets. Non modifiable ensuite.",
      opens: "Date et heure d’ouverture",
      closes: "Date limite de soumission",
      grades: "Classes concernées",
      gradesHint: "Un lien est émis par classe et par matière sélectionnées.",
      subjects: "Matières mathématiques concernées",
      subjectsHint: "Mathématiques en anglais et Mathématiques en français sont deux programmes distincts.",
      lifetime: "Validité du lien (jours)",
      lifetimeHint: "Durée pendant laquelle un lien émis reste utilisable.",
      description: "Description",
      descriptionHint: "À quoi sert cette collecte. Lue par les enseignants sur leur page.",
      instructions: "Consignes aux enseignants",
      instructionsHint: "Ce que vous attendez d’eux. Texte libre ; aucun sujet prédéfini.",
      status: "Statut initial",
      statusHint: "Un brouillon n’accepte rien. Ouverte accepte les soumissions dans la période.",
      organization: "Établissement",
      organizationHint: "L’école ou l’institution à laquelle cette collecte appartient.",
      organizationPlaceholder: "Choisir un établissement",
    },
    selectAll: "Tout sélectionner",
    selectNone: "Effacer",
    submit: "Créer et émettre les liens",
    submitHint: "Un lien personnel et révocable par classe et par matière sélectionnées.",
    cancel: "Annuler",
  },
  detail: {
    title: "Gérer la collecte",
    overview: "Vue d’ensemble",
    window: "Période",
    scope: "Périmètre",
    links: "Liens d’invitation",
    submissions: "Soumissions",
    close: "Clôturer les soumissions",
    reopen: "Rouvrir les soumissions",
    archive: "Archiver",
    publish: "Ouvrir aux soumissions",
    generate: "Émettre les liens manquants",
    regenerate: "Émettre les liens manquants",
    statistics: {
      seats: "Sièges",
      issued: "Liens émis",
      revoked: "Révoqués",
      opened: "Ouverts par l’enseignant",
      submitted: "Soumises",
      approved: "Approuvées",
      missing: "Soumissions manquantes",
    },
    missingTitle: "Soumissions manquantes",
    missingBody: "Classes et matières qui n’ont pas encore reçu de contribution.",
    missingEmpty: "Chaque siège a reçu une contribution.",
    filters: { grade: "Classe", subject: "Matière", status: "Statut", all: "Toutes", apply: "Appliquer", clear: "Effacer" },
    submissionsEmpty: "Aucune soumission ne correspond à ces filtres.",
    exportExcel: "Exporter en Excel",
    exportCsv: "Exporter en CSV",
    review: "Examiner",
    copyLink: "Copier",
    copyLinkHint: "Lien personnel. Aucun compte ni connexion n’est nécessaire.",
    copied: "Copié",
    inviteColumns: {
      seat: "Classe / matière",
      teacher: "Enseignant",
      token: "Lien",
      state: "État",
      expires: "Expire le",
      actions: "Actions",
    },
    inviteStates: {
      live: "Actif",
      revoked: "Révoqué",
      expired: "Expiré",
      opened: "Ouvert",
      idle: "Non ouvert",
    },
    revoke: "Révoquer",
    restore: "Rétablir",
    rotate: "Nouveau lien",
    bind: "Nommer l’enseignant",
    bindHint: "Facultatif. Un lien nommé affiche le nom de l’enseignant et le verrouille.",
    save: "Enregistrer",
  },
  review: {
    title: "Examiner la contribution",
    back: "Retour à la collecte",
    author: "Auteur",
    status: "Statut",
    topics: "Notions proposées",
    noTopics: "Aucune notion proposée.",
    history: "Historique des révisions",
    note: "Message à l’enseignant",
    noteHint: "Obligatoire pour demander une correction. Affiché sur la page de l’enseignant.",
    underReview: "Marquer en cours d’examen",
    requestChanges: "Demander des corrections",
    approve: "Approuver",
    reopen: "Rouvrir pour correction",
    emptyTopics: "Approuver",
  },
  result: {
    created: "La collecte a été créée.",
    createdWithLinks: "La collecte a été créée et ses liens d’invitation émis.",
    generated: "Les liens manquants ont été émis.",
    generatedNone: "Chaque siège dispose déjà d’un lien. Rien n’a été généré.",
    scopeUpdated: "Périmètre mis à jour et nouveaux liens émis.",
    closed: "Les soumissions sont clôturées. Les liens s’ouvrent en lecture seule et le dossier est conservé.",
    reopened: "Les soumissions sont de nouveau ouvertes.",
    archived: "La collecte a été archivée.",
    published: "La collecte est ouverte aux soumissions.",
    reviewed: "La contribution a été mise à jour.",
    inviteRevoked: "Le lien a été révoqué. Il n’accepte plus de soumissions.",
    inviteRestored: "Le lien a été rétabli.",
    inviteRotated: "Un nouveau lien a été émis ; le précédent ne fonctionne plus.",
    inviteBound: "Le lien est désormais nominatif.",
  },
  errors: {
    title: "Saisissez un titre de 3 à 160 caractères.",
    year: "Indiquez l’année scolaire, par exemple 2026–2027.",
    key: "La référence interne doit être en minuscules, chiffres et tirets.",
    dates: "La date limite doit suivre la date d’ouverture.",
    grade: "Sélectionnez au moins une classe de la liste.",
    subject: "Sélectionnez au moins une matière mathématique.",
    lifetime: "La validité du lien doit être comprise entre 1 et 730 jours.",
    description: "La description est trop longue (8 000 caractères maximum).",
    instructions: "Les consignes sont trop longues (8 000 caractères maximum).",
    duplicate: "Une collecte portant cette référence existe déjà pour votre établissement.",
    failed: "L’opération n’a pas pu aboutir. Rien n’a été modifié.",
    forbidden: "Votre rôle ne permet pas de gérer les collectes de compétition.",
    notFound: "Cette collecte n’existe pas, ou appartient à un autre établissement.",
    note: "Rédigez un message avant de demander une correction.",
    empty: "Une contribution sans aucune notion ne peut pas être approuvée.",
    action: "Action inconnue.",
    missing: "Cet enregistrement est introuvable.",
    organization: "Choisissez un établissement actif pour cette collecte.",
  },
};

export const AOC_ADMIN_COPY: Record<AocLang, AocAdminCopy> = { en: EN, fr: FR };

/** Every message code the console can report, so a page never prints a raw code. */
export const AOC_ADMIN_RESULT_CODES = Object.keys(EN.result) as (keyof AocAdminCopy["result"])[];
export const AOC_ADMIN_ERROR_CODES = Object.keys(EN.errors) as (keyof AocAdminCopy["errors"])[];
