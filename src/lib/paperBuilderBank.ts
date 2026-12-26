import type { SupabaseClient } from "@supabase/supabase-js";
import { browseQuestionBank, loadBankSubjects, matchSubjectByName } from "./questionBankBrowse";

/** Initial server-rendered page for the QPB subject-first right panel. */
export async function loadPaperBuilderBank(
  supabase: SupabaseClient,
  organizationId: string,
  selectedIds: string[] = [],
  paperSubject?: string,
) {
  const [subjects, initialBank] = await Promise.all([
    loadBankSubjects(supabase, organizationId),
    browseQuestionBank(supabase, {
      scope: "org",
      organizationId,
      status: "published",
      page: 1,
      pageSize: 12,
      includeIds: selectedIds,
    }),
  ]);
  return {
    initialBank: { ...initialBank, subjects },
    defaultSubjectId: matchSubjectByName(subjects, paperSubject) ?? "",
    subjects,
  };
}
