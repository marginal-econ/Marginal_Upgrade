import { describe, it, expect, vi } from "vitest";
import { getUserSubscriptionDetails } from "./subscription.server";
import { TIER_LIMITS } from "./usage-limits";

describe("Subscription Details & Entitlements", () => {
  function createMockSupabase(definitionsRows: any[] = [], userRolesRows: any[] = []) {
    return {
      from: vi.fn((table: string) => ({
        select: vi.fn(() => ({
          eq: vi.fn((col: string, val: any) => ({
            maybeSingle: vi.fn(async () => {
              if (table === "definitions") {
                const row = definitionsRows.find(r => r.term === val);
                return { data: row ?? null, error: null };
              }
              return { data: null, error: null };
            }),
            ilike: vi.fn(() => ({
              limit: vi.fn(async () => ({ data: [], error: null })),
            })),
            limit: vi.fn(async () => ({ data: [], error: null })),
          })),
        })),
      })) as any,
    };
  }

  it("grants admin full unlimited access", async () => {
    const mockDb = createMockSupabase();
    const details = await getUserSubscriptionDetails(
      mockDb,
      "00296414-0221-4d5b-aa1c-04dc9366a218",
      "marginal.econ.ai@gmail.com"
    );

    expect(details.isAdmin).toBe(true);
    expect(details.isPaid).toBe(true);
    expect(details.tier).toBe("elite");
    expect(details.essaysLimit).toBe(9999);
    expect(details.liveExaminerCredits).toBe(999);
    expect(details.canUseLiveExaminer).toBe(true);
    expect(details.canGradeEssay).toBe(true);
  });

  it("resolves foundation tier correctly with 8 essays and 2 Live Examiner credits", async () => {
    const mockDb = createMockSupabase([
      {
        term: "__USER_SUB_user-foundation-123",
        definition_text: JSON.stringify({ tier: "foundation" }),
      },
    ]);

    const details = await getUserSubscriptionDetails(
      mockDb,
      "user-foundation-123",
      "student@example.com"
    );

    expect(details.isAdmin).toBe(false);
    expect(details.isPaid).toBe(true);
    expect(details.tier).toBe("foundation");
    expect(details.tierName).toBe("Foundation Scholar");
    expect(details.essaysLimit).toBe(8);
    expect(details.essaysRemaining).toBe(8);
    expect(details.liveExaminerCredits).toBe(2);
    expect(details.canUseLiveExaminer).toBe(true);
    expect(details.canGradeEssay).toBe(true);
  });

  it("resolves scholar_plus tier correctly with 15 essays and 4 Live Examiner credits", async () => {
    const mockDb = createMockSupabase([
      {
        term: "__USER_SUB_user-scholar-plus-123",
        definition_text: JSON.stringify({ tier: "scholar_plus" }),
      },
    ]);

    const details = await getUserSubscriptionDetails(
      mockDb,
      "user-scholar-plus-123",
      "scholar@example.com"
    );

    expect(details.isAdmin).toBe(false);
    expect(details.isPaid).toBe(true);
    expect(details.tier).toBe("scholar_plus");
    expect(details.tierName).toBe("Scholar Plus");
    expect(details.essaysLimit).toBe(15);
    expect(details.essaysRemaining).toBe(15);
    expect(details.liveExaminerCredits).toBe(4);
    expect(details.canUseLiveExaminer).toBe(true);
    expect(details.canGradeEssay).toBe(true);
  });

  it("grants free tier user unlimited essays and 0 Live Examiner credits", async () => {
    const mockDb = createMockSupabase([]);

    const details = await getUserSubscriptionDetails(
      mockDb,
      "user-free-456",
      "freestudent@example.com"
    );

    expect(details.isAdmin).toBe(false);
    expect(details.isPaid).toBe(false);
    expect(details.tier).toBe("free");
    expect(details.tierName).toBe("Free Community Edition");
    expect(details.essaysLimit).toBe(999999);
    expect(details.liveExaminerCredits).toBe(0);
    expect(details.canUseLiveExaminer).toBe(false);
  });

  it("correctly identifies teachers with evaluation desk access and grading privileges", async () => {
    const mockDb = {
      from: vi.fn((table: string) => ({
        select: vi.fn(() => ({
          eq: vi.fn((col: string, val: any) => ({
            maybeSingle: vi.fn(async () => ({ data: null, error: null })),
            ilike: vi.fn(() => ({
              limit: vi.fn(async () => ({ data: [], error: null })),
            })),
          })),
        })),
      })) as any,
    };

    const details = await getUserSubscriptionDetails(
      mockDb,
      "user-teacher-789",
      "teacher@school.org",
      { user_metadata: { role: "teacher" } }
    );

    expect(details.isTeacher).toBe(true);
    expect(details.isPaid).toBe(false);
    expect(details.essaysLimit).toBe(999999);
    expect(details.canGradeEssay).toBe(true);
    expect(details.liveExaminerCredits).toBe(0);
    expect(details.canUseLiveExaminer).toBe(false);
  });

  it("enforces free community edition unlimited access for students", async () => {
    function createMockWithEssayCount(essayCount: number) {
      return {
        from: vi.fn((table: string) => {
          if (table === "essays") {
            return {
              select: vi.fn(() => ({
                eq: vi.fn(() => Promise.resolve({ count: essayCount, error: null })),
              })),
            };
          }
          return {
            select: vi.fn(() => ({
              eq: vi.fn(() => ({
                maybeSingle: vi.fn(async () => ({ data: null, error: null })),
                ilike: vi.fn(() => ({ limit: vi.fn(async () => ({ data: [], error: null })) })),
                limit: vi.fn(async () => ({ data: [], error: null })),
              })),
            })),
          };
        }),
      } as any;
    }

    const freeStudentFresh = await getUserSubscriptionDetails(
      createMockWithEssayCount(0),
      "student-0",
      "student0@test.com"
    );
    expect(freeStudentFresh.essaysLimit).toBe(999999);
    expect(freeStudentFresh.canGradeEssay).toBe(true);

    const freeStudentUsed = await getUserSubscriptionDetails(
      createMockWithEssayCount(10),
      "student-1",
      "student1@test.com"
    );
    expect(freeStudentUsed.canGradeEssay).toBe(true);
  });

  it("enforces free community edition unlimited access for educators", async () => {
    function createTeacherMockWithEssayCount(essayCount: number) {
      return {
        from: vi.fn((table: string) => {
          if (table === "essays") {
            return {
              select: vi.fn(() => ({
                eq: vi.fn(() => Promise.resolve({ count: essayCount, error: null })),
              })),
            };
          }
          return {
            select: vi.fn(() => ({
              eq: vi.fn(() => ({
                maybeSingle: vi.fn(async () => ({ data: null, error: null })),
                ilike: vi.fn(() => ({ limit: vi.fn(async () => ({ data: [], error: null })) })),
                limit: vi.fn(async () => ({ data: [], error: null })),
              })),
            })),
          };
        }),
      } as any;
    }

    const teacherFresh = await getUserSubscriptionDetails(
      createTeacherMockWithEssayCount(0),
      "teacher-0",
      "teacher@test.com",
      { user_metadata: { role: "teacher" } }
    );
    expect(teacherFresh.isTeacher).toBe(true);
    expect(teacherFresh.essaysLimit).toBe(999999);
    expect(teacherFresh.canGradeEssay).toBe(true);

    const teacherUsed = await getUserSubscriptionDetails(
      createTeacherMockWithEssayCount(25),
      "teacher-3",
      "teacher@test.com",
      { user_metadata: { role: "teacher" } }
    );
    expect(teacherUsed.canGradeEssay).toBe(true);
  });

  it("reverts expired or revoked subscriptions cleanly to Free tier", async () => {
    const expiredIso = new Date(Date.now() - 60_000).toISOString();
    const expiredDb = createMockSupabase([
      {
        term: "__USER_SUB_user-expired",
        definition_text: JSON.stringify({ tier: "pro", expiresAt: expiredIso }),
      },
    ]);
    const expiredRes = await getUserSubscriptionDetails(expiredDb, "user-expired", "exp@example.com");
    expect(expiredRes.isPaid).toBe(false);
    expect(expiredRes.tier).toBe("free");
    expect(expiredRes.canUseLiveExaminer).toBe(false);

    const revokedDb = createMockSupabase([
      {
        term: "__USER_SUB_user-revoked",
        definition_text: JSON.stringify({ tier: "elite", revoked: true }),
      },
    ]);
    const revokedRes = await getUserSubscriptionDetails(revokedDb, "user-revoked", "rev@example.com");
    expect(revokedRes.isPaid).toBe(false);
    expect(revokedRes.tier).toBe("free");
    expect(revokedRes.canUseLiveExaminer).toBe(false);
  });

  it("ignores client-writable user_metadata.tier while honoring admin app_metadata.tier", async () => {
    const spoofedDb = createMockSupabase([]);
    const spoofedRes = await getUserSubscriptionDetails(
      spoofedDb,
      "user-spoof",
      "spoof@example.com",
      { user_metadata: { tier: "elite" } },
    );
    expect(spoofedRes.isPaid).toBe(false);
    expect(spoofedRes.tier).toBe("free");

    const adminClaimRes = await getUserSubscriptionDetails(
      spoofedDb,
      "user-appmeta",
      "paid@example.com",
      { app_metadata: { tier: "pro" } },
    );
    expect(adminClaimRes.isPaid).toBe(true);
    expect(adminClaimRes.tier).toBe("pro");
  });
});
