import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const supabaseMigration = readFileSync(
  "supabase/migrations/20261216000000_account_onboarding_and_bola_id.sql",
  "utf8",
);
const drizzleMigration = readFileSync(
  "drizzle/migrations/0053_account_onboarding_and_bola_id.sql",
  "utf8",
);
const roleStatusSupabaseMigration = readFileSync(
  "supabase/migrations/20261217000000_role_application_status.sql",
  "utf8",
);
const roleStatusDrizzleMigration = readFileSync(
  "drizzle/migrations/0054_role_application_status.sql",
  "utf8",
);
const entityLinkGateSupabaseMigration = readFileSync(
  "supabase/migrations/20261218000000_account_entity_link_verification_gate.sql",
  "utf8",
);
const entityLinkGateDrizzleMigration = readFileSync(
  "drizzle/migrations/0055_account_entity_link_verification_gate.sql",
  "utf8",
);
const onboardingAuthoritySupabaseMigration = readFileSync(
  "supabase/migrations/20261219000000_role_intent_onboarding_authority_gates.sql",
  "utf8",
);
const onboardingAuthorityDrizzleMigration = readFileSync(
  "drizzle/migrations/0056_role_intent_onboarding_authority_gates.sql",
  "utf8",
);

describe("account onboarding migration", () => {
  it("keeps the Supabase and Drizzle migrations synchronized", () => {
    expect(drizzleMigration.replaceAll(/\s+/g, " ").trim()).toBe(
      supabaseMigration.replaceAll(/\s+/g, " ").trim(),
    );
  });

  it("synchronizes role application status migrations", () => {
    expect(roleStatusDrizzleMigration.replaceAll(/\s+/g, " ").trim()).toBe(
      roleStatusSupabaseMigration.replaceAll(/\s+/g, " ").trim(),
    );
  });

  it("synchronizes and protects account entity-link verification", () => {
    expect(entityLinkGateDrizzleMigration.replaceAll(/\s+/g, " ").trim()).toBe(
      entityLinkGateSupabaseMigration.replaceAll(/\s+/g, " ").trim(),
    );
    expect(entityLinkGateSupabaseMigration).toContain("application.status = 'verified'");
    expect(entityLinkGateSupabaseMigration).toContain("public.get_user_active_roles");
    expect(entityLinkGateSupabaseMigration).toContain("parent_link_claim_requires_verified_account");
    expect(entityLinkGateSupabaseMigration).toContain("FROM PUBLIC, anon");
  });

  it("keeps account activation separate from authority-approved role access", () => {
    expect(onboardingAuthorityDrizzleMigration.replaceAll(/\s+/g, " ").trim()).toBe(
      onboardingAuthoritySupabaseMigration.replaceAll(/\s+/g, " ").trim(),
    );
    expect(onboardingAuthoritySupabaseMigration).toContain("'account_status', 'active'");
    expect(onboardingAuthoritySupabaseMigration).not.toContain("INSERT INTO public.account_role_applications");
    expect(onboardingAuthoritySupabaseMigration).toContain("email_confirmed_at IS NOT NULL");
    expect(onboardingAuthoritySupabaseMigration).toContain("onboarding.completed_at IS NOT NULL");
    expect(onboardingAuthoritySupabaseMigration).toContain("ALTER COLUMN verification_status SET DEFAULT 'pending'");
    expect(onboardingAuthoritySupabaseMigration).not.toContain("VALUES (v_user_id, 'organizer')");
  });

  it("creates protected account IDs and verified-email onboarding", () => {
    expect(supabaseMigration).toContain("CREATE UNIQUE INDEX IF NOT EXISTS profiles_bola_id_uidx");
    expect(supabaseMigration).toContain("profiles_assign_and_protect_bola_id");
    expect(supabaseMigration).toContain("CREATE TABLE public.account_onboarding");
    expect(supabaseMigration).toContain("USING ((SELECT auth.uid()) = user_id)");
    expect(supabaseMigration).toContain("auth_user.email_confirmed_at");
    expect(supabaseMigration).toContain("GRANT EXECUTE ON FUNCTION public.complete_account_onboarding(text) TO authenticated");
  });

  it("adds RLS-protected role application status and locks the selected intent", () => {
    expect(roleStatusSupabaseMigration).toContain("CREATE TABLE IF NOT EXISTS public.account_role_applications");
    expect(roleStatusSupabaseMigration).toContain("USING ((SELECT auth.uid()) = user_id)");
    expect(roleStatusSupabaseMigration).toContain("Pilihan peran sudah dikunci setelah onboarding");
    expect(roleStatusSupabaseMigration).toContain("get_account_role_status(uuid)");
  });
});