/**
 * Seeds 5 fictional test staff accounts for SUNU production, one per
 * department, each assigned to their department's existing learning path.
 *
 * Run from packages/platform on the production server:
 *   npx tsx src/identity/seed_sunu_test_staff.ts
 *
 * Credentials (share with testers; change or remove after testing):
 *   amara.okafor@sunu.test   / SunuTest@2026
 *   bolu.adeyemi@sunu.test   / SunuTest@2026
 *   chidi.nwosu@sunu.test    / SunuTest@2026
 *   damilola.eze@sunu.test   / SunuTest@2026
 *   emeka.obi@sunu.test      / SunuTest@2026
 *
 * Safe to re-run: skips any email that already exists.
 */
import { eq } from "drizzle-orm";
import { connectTenant } from "@mantle/db/tenant";
import { tenantSchema } from "@mantle/db/tenant";
import { seedTestPerson } from "./seed.ts";

const ACTOR = "system:seed_sunu_test_staff";
const DB_URL = process.env.MANTLE_PG_SERVER_URL ?? "postgres://localhost:5432/postgres";
const DB_NAME = process.env.MANTLE_PG_TENANT_DB ?? "mantle_tenant_sunu";
const TEST_PASSWORD = "SunuTest@2026";

const { db, close } = connectTenant(DB_URL, DB_NAME);

const { assignments, departments, paths, people, users } = tenantSchema;

interface StaffSpec {
  fullName: string;
  email: string;
  employeeId: string;
  deptName: string;
  pathName: string;
}

const STAFF: StaffSpec[] = [
  {
    fullName: "Amara Okafor (test)",
    email: "amara.okafor@sunu.test",
    employeeId: "TST001",
    deptName: "Claims",
    pathName: "Claims Learning Path",
  },
  {
    fullName: "Bolu Adeyemi (test)",
    email: "bolu.adeyemi@sunu.test",
    employeeId: "TST002",
    deptName: "Compliance",
    pathName: "Compliance Learning Path",
  },
  {
    fullName: "Chidi Nwosu (test)",
    email: "chidi.nwosu@sunu.test",
    employeeId: "TST003",
    deptName: "Customer Service",
    pathName: "Customer Service Learning Path",
  },
  {
    fullName: "Damilola Eze (test)",
    email: "damilola.eze@sunu.test",
    employeeId: "TST004",
    deptName: "Finance",
    pathName: "Finance Learning Path",
  },
  {
    fullName: "Emeka Obi (test)",
    email: "emeka.obi@sunu.test",
    employeeId: "TST005",
    deptName: "Underwriting",
    pathName: "Underwriting Learning Path",
  },
];

for (const spec of STAFF) {
  console.log(`\n── ${spec.fullName} ─────────────────────────────────────`);

  // 1. Create user account (skips if already exists)
  const userId = await seedTestPerson(db, {
    name: spec.fullName,
    email: spec.email,
    password: TEST_PASSWORD,
    roles: "learner",
  });
  console.log(`  User: ${userId}`);

  // 2. Create person record if not already there
  const existing = await db
    .select({ id: people.id })
    .from(people)
    .where(eq(people.workEmail, spec.email));

  let personId: string;
  if (existing.length > 0) {
    personId = existing[0]!.id;
    console.log(`  Person already exists: ${personId}`);
  } else {
    // Find department
    const [dept] = await db
      .select({ id: departments.id })
      .from(departments)
      .where(eq(departments.name, spec.deptName));
    if (!dept) {
      console.warn(`  Department "${spec.deptName}" not found, skipping person creation.`);
      continue;
    }

    const [inserted] = await db
      .insert(people)
      .values({
        employeeId: spec.employeeId,
        fullName: spec.fullName,
        workEmail: spec.email,
        departmentId: dept.id,
        userId,
        status: "active",
        changedBy: ACTOR,
      })
      .returning({ id: people.id });
    personId = inserted!.id;
    console.log(`  Created person: ${personId}`);
  }

  // 3. Find the department path
  const [path] = await db
    .select({ id: paths.id })
    .from(paths)
    .where(eq(paths.name, spec.pathName));
  if (!path) {
    console.warn(`  Path "${spec.pathName}" not found, skipping assignment.`);
    continue;
  }
  console.log(`  Path: ${path.id}`);

  // 4. Assign to path (skip if already assigned)
  const existingAssignment = await db
    .select({ id: assignments.id })
    .from(assignments)
    .where(eq(assignments.personId, personId));

  if (existingAssignment.length > 0) {
    console.log(`  Already has ${existingAssignment.length} assignment(s), skipping.`);
    continue;
  }

  await db.insert(assignments).values({
    pathId: path.id,
    personId,
    startDate: new Date().toISOString().slice(0, 10),
    changedBy: ACTOR,
  });
  console.log(`  Assigned to path.`);
}

await close();
console.log("\nDone. Test staff accounts ready.");
console.log("\nCredentials (all share the same password):");
for (const s of STAFF) {
  console.log(`  ${s.email}  /  ${TEST_PASSWORD}`);
}
