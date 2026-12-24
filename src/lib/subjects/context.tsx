import React, { createContext, useCallback, useContext, useMemo } from "react";

import { getSubjectSpec } from "./registry";
import type { SubjectSlug, SubjectSpec } from "./types";

type SubjectContextValue = {
  subject: SubjectSlug;
  spec: SubjectSpec;
  setSubject: (next: SubjectSlug) => void;
};

const SubjectContext = createContext<SubjectContextValue | null>(null);

/**
 * Marginal is strictly locked to Cambridge International AS & A Level Economics (9708).
 */
export function SubjectProvider({ children }: { children: React.ReactNode }) {
  const setSubject = useCallback((_next: SubjectSlug) => {
    // Intentionally locked to Economics (9708)
  }, []);

  const value = useMemo<SubjectContextValue>(
    () => ({
      subject: "economics",
      spec: getSubjectSpec("economics"),
      setSubject,
    }),
    [setSubject],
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
