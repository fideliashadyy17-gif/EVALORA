"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { BankBrowseResult } from "@/lib/questionBankBrowse";

export interface SubjectBankFilters {
  subjectId: string;
  classId: string;
  chapter: string;
  type: string;
  difficulty: string;
  language: string;
  q: string;
  status: string;
}

export function useSubjectBank({
  initial,
  scope,
  organizationId,
  defaultSubjectId = "",
  defaultStatus = "",
  pageSize = 20,
  includeIds,
  refreshToken = 0,
}: {
  initial: BankBrowseResult;
  scope: "org" | "platform";
  organizationId?: string;
  defaultSubjectId?: string;
  defaultStatus?: string;
  pageSize?: number;
  includeIds?: string[];
  refreshToken?: number;
}) {
  const [filters, setFilters] = useState<SubjectBankFilters>({
    subjectId: defaultSubjectId,
    classId: "",
    chapter: "",
    type: "",
    difficulty: "",
    language: "",
    q: "",
    status: defaultStatus,
  });
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<BankBrowseResult>(initial);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const firstRun = useRef(true);
  const includeKey = (includeIds ?? []).join(",");

  const load = useCallback(async (f: SubjectBankFilters, targetPage: number) => {
    const params = new URLSearchParams({ scope, page: String(targetPage), pageSize: String(pageSize) });
    if (scope === "platform" && organizationId) params.set("org", organizationId);
    if (f.subjectId) params.set("subject", f.subjectId);
    if (f.classId) params.set("class", f.classId);
    if (f.chapter) params.set("chapter", f.chapter);
    if (f.type) params.set("type", f.type);
    if (f.difficulty) params.set("difficulty", f.difficulty);
    if (f.language) params.set("language", f.language);
    if (f.status) params.set("status", f.status);
    if (f.q) params.set("q", f.q);
    if (includeKey) params.set("include_ids", includeKey);
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/question-bank/browse?${params.toString()}`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Could not load questions.");
      setResult(data as BankBrowseResult);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load questions.");
    } finally {
      setLoading(false);
    }
  }, [scope, organizationId, pageSize, includeKey]);

  useEffect(() => {
    // Initial server-rendered payload is already correct for the first render.
    if (firstRun.current) {
      firstRun.current = false;
      return;
    }
    const timer = setTimeout(() => void load(filters, page), filters.q ? 250 : 0);
    return () => clearTimeout(timer);
  }, [filters, page, load, refreshToken]);

  const setFilter = useCallback(<K extends keyof SubjectBankFilters>(key: K, value: SubjectBankFilters[K]) => {
    setFilters((prev) => {
      const next = { ...prev, [key]: value };
      if (key === "subjectId") {
        next.classId = "";
        next.chapter = "";
      }
      return next;
    });
    setPage(1);
  }, []);

  const resetFilters = useCallback(() => {
    setFilters({
      subjectId: defaultSubjectId,
      classId: "",
      chapter: "",
      type: "",
      difficulty: "",
      language: "",
      q: "",
      status: defaultStatus,
    });
    setPage(1);
  }, [defaultSubjectId, defaultStatus]);

  const setSubject = useCallback((id: string) => setFilter("subjectId", id), [setFilter]);
  const goToPage = useCallback((p: number) => setPage(Math.max(1, p)), []);
  const refresh = useCallback(() => void load(filters, page), [filters, page, load]);

  const totalPages = Math.max(1, Math.ceil(result.total / result.pageSize));
  const activeFilterCount = [filters.classId, filters.chapter, filters.type, filters.difficulty, filters.language, filters.q, filters.status]
    .filter(Boolean).length;

  return {
    filters, result, loading, error, page, totalPages, activeFilterCount,
    setFilter, setSubject, goToPage, resetFilters, refresh, setResult,
  };
}
