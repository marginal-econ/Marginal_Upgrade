import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

import { getSubjectSpec, isValidSubjectSlug } from "./registry";
import type { SubjectSlug, SubjectSpec } from "./types";

const STORAGE_KEY = "marginal.activeSubject";

type SubjectContextValue = {
  subject: SubjectSlug;
  spec: SubjectSpec;
  setSubject: (next: SubjectSlug) => void;
};

const SubjectContext = createContext<SubjectContextValue | null>(null);

export function SubjectProvider({ children }: { children: React.ReactNode }) {
  const [subject, setSubjectState] = useState<SubjectSlug>(() => {
    if (typeof window === "undefined") return "economics";
    try {
      const urlSubject = new URLSearchParams(window.location.search).get("subject");
      if (isValidSubjectSlug(urlSubject)) return urlSubject;
      const stored = window.localStorage.getItem(STORAGE_KEY);
      if (isValidSubjectSlug(stored)) return stored;
    } catch {
      /* ignore */
    }
    return "economics";
  });

  const setSubject = useCallback((next: SubjectSlug) => {
    setSubjectState(next);
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(STORAGE_KEY, next);
      } catch {
        /* ignore */
      }
      window.dispatchEvent(new CustomEvent("marginal-subject-change", { detail: next }));
    }
  }, []);

  useEffect(() => {
    const onExternalChange = (e: Event) => {
      const detail = (e as CustomEvent<SubjectSlug>).detail;
      if (isValidSubjectSlug(detail)) {
        setSubjectState(detail);
      }
    };
    window.addEventListener("marginal-subject-change", onExternalChange);
    return () => window.removeEventListener("marginal-subject-change", onExternalChange);
  }, []);

  const value = useMemo<SubjectContextValue>(
    () => ({
      subject,
      spec: getSubjectSpec(subject),
      setSubject,
    }),
    [subject, setSubject],
  );

  return <SubjectContext.Provider value={value}>{children}</SubjectContext.Provider>;
}

export function useSubject(): SubjectContextValue {
  const ctx = useContext(SubjectContext);
  if (!ctx) {
    return {
      subject: "economics",
      spec: getSubjectSpec("economics"),
      setSubject: () => {},
    };
  }
  return ctx;
}
