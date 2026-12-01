/**
 * Seeds comprehensive demo data for SUNU stakeholder testing:
 *   - Line manager account: jennifer.oke@sunu.test (TST000)
 *   - Admin account: admin.sunu@sunu.test (TST099)
 *   - 4 new learner accounts for HR, IT, Internal Control, Legal (TST006-TST009)
 *   - Sets managerEmployeeId = TST000 on all test staff (TST001-TST009)
 *   - Adds common stage content (Leadership Foundations + Communication) to all 9 dept paths
 *   - Seeds partial progress for Amara Okafor (TST001): common stage complete, dept in progress
 *
 * Run from packages/platform (Mac Terminal):
 *   MANTLE_PG_SERVER_URL='postgres://mantle:Mantle%40Sunu2026!@localhost:5432/postgres' \
 *   MANTLE_PG_TENANT_DB=mantle_tenant_sunu \
 *   npx tsx src/identity/seed_sunu_demo_data.ts
 *
 * Safe to re-run: skips accounts and assignments that already exist.
 */
import { and, eq } from "drizzle-orm";
import {
  addItemToModule,
  addModuleToStage,
  connectTenant,
  createModule,
  getPathBuilder,
  tenantSchema,
} from "@mantle/db/tenant";
import { seedTestPerson } from "./seed.ts";

const ACTOR = "system:seed_sunu_demo_data";
const DB_URL = process.env.MANTLE_PG_SERVER_URL ?? "postgres://localhost:5432/postgres";
const DB_NAME = process.env.MANTLE_PG_TENANT_DB ?? "mantle_tenant_sunu";
const TEST_PASSWORD = "SunuTest@2026";

const { db, close } = connectTenant(DB_URL, DB_NAME);

const {
  assignments,
  departments,
  paths,
  people,
  libraryItems,
  modules,
  moduleItems,
  moduleProgress,
  itemViews,
} = tenantSchema;

// ── 1. Line manager account ────────────────────────────────────────────────

console.log("\n── Jennifer Oke (line manager) ──────────────────────────────");
const jenniferUserId = await seedTestPerson(db, {
  name: "Jennifer Oke (test)",
  email: "jennifer.oke@sunu.test",
  password: TEST_PASSWORD,
  roles: "learner,line_manager",
});
console.log(`  User: ${jenniferUserId}`);

const jenniferExisting = await db
  .select({ id: people.id })
  .from(people)
  .where(eq(people.workEmail, "jennifer.oke@sunu.test"));

let jenniferPersonId: string;
if (jenniferExisting.length > 0) {
  jenniferPersonId = jenniferExisting[0]!.id;
  console.log(`  Person already exists: ${jenniferPersonId}`);
} else {
  const [inserted] = await db
    .insert(people)
    .values({
      employeeId: "TST000",
      fullName: "Jennifer Oke (test)",
      workEmail: "jennifer.oke@sunu.test",
      userId: jenniferUserId,
      status: "active",
      changedBy: ACTOR,
    })
    .returning({ id: people.id });
  jenniferPersonId = inserted!.id;
  console.log(`  Created person: ${jenniferPersonId}`);
}

// ── 2. Learning administrator account ──────────────────────────────────────

console.log("\n── Admin Sunu (learning administrator) ─────────────────────");
const adminUserId = await seedTestPerson(db, {
  name: "Admin Sunu (test)",
  email: "admin.sunu@sunu.test",
  password: TEST_PASSWORD,
  roles: "learning_administrator",
});
console.log(`  User: ${adminUserId}`);

// ── 3. New learner accounts (TST006-TST009) ────────────────────────────────

interface StaffSpec {
  fullName: string;
  email: string;
  employeeId: string;
  deptName: string;
  pathName: string;
}

const NEW_STAFF: StaffSpec[] = [
  {
    fullName: "Femi Hassan (test)",
    email: "femi.hassan@sunu.test",
    employeeId: "TST006",
    deptName: "Human Resources",
    pathName: "Human Resources Learning Path",
  },
  {
    fullName: "Grace Ibrahim (test)",
    email: "grace.ibrahim@sunu.test",
    employeeId: "TST007",
    deptName: "Information Technology",
    pathName: "Information Technology Learning Path",
  },
  {
    fullName: "Helen James (test)",
    email: "helen.james@sunu.test",
    employeeId: "TST008",
    deptName: "Internal Control",
    pathName: "Internal Control Learning Path",
  },
  {
    fullName: "Ibrahim Lawal (test)",
    email: "ibrahim.lawal@sunu.test",
    employeeId: "TST009",
    deptName: "Legal",
    pathName: "Legal Learning Path",
  },
];

for (const spec of NEW_STAFF) {
  console.log(`\n── ${spec.fullName} ──────────────────────────────────────────`);

  const userId = await seedTestPerson(db, {
    name: spec.fullName,
    email: spec.email,
    password: TEST_PASSWORD,
    roles: "learner",
  });
  console.log(`  User: ${userId}`);

  const existing = await db
    .select({ id: people.id })
    .from(people)
    .where(eq(people.workEmail, spec.email));

  let personId: string;
  if (existing.length > 0) {
    personId = existing[0]!.id;
    console.log(`  Person already exists: ${personId}`);
  } else {
    const [dept] = await db
      .select({ id: departments.id })
      .from(departments)
      .where(eq(departments.name, spec.deptName));
    if (!dept) {
      console.warn(`  Department "${spec.deptName}" not found, skipping.`);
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

  const [path] = await db
    .select({ id: paths.id })
    .from(paths)
    .where(eq(paths.name, spec.pathName));
  if (!path) {
    console.warn(`  Path "${spec.pathName}" not found, skipping assignment.`);
    continue;
  }

  const existingAssignment = await db
    .select({ id: assignments.id })
    .from(assignments)
    .where(eq(assignments.personId, personId));

  if (existingAssignment.length > 0) {
    console.log(`  Already has ${existingAssignment.length} assignment(s), skipping.`);
  } else {
    await db.insert(assignments).values({
      pathId: path.id,
      personId,
      startDate: new Date().toISOString().slice(0, 10),
      changedBy: ACTOR,
    });
    console.log(`  Assigned to path.`);
  }
}

// ── 4. Set managerEmployeeId on all test staff (TST001-TST009) ─────────────

console.log("\n── Setting managerEmployeeId = TST000 on all test staff ─────");
const TEST_EMPLOYEE_IDS = [
  "TST001", "TST002", "TST003", "TST004", "TST005",
  "TST006", "TST007", "TST008", "TST009",
];

for (const empId of TEST_EMPLOYEE_IDS) {
  const result = await db
    .update(people)
    .set({ managerEmployeeId: "TST000", updatedAt: new Date(), changedBy: ACTOR })
    .where(eq(people.employeeId, empId))
    .returning({ id: people.id });
  if (result.length > 0) {
    console.log(`  ${empId}: set manager`);
  } else {
    console.log(`  ${empId}: not found (run seed_sunu_test_staff.ts first)`);
  }
}

// ── 5. Create shared common module with Leadership + Communication items ────

console.log("\n── Creating shared common foundations module ─────────────────");

const LEADERSHIP_TITLE = "Leadership Foundations";
const COMMUNICATION_TITLE = "Communication & Business Etiquette";
const COMMON_MODULE_TITLE = "SUNU Common Foundations";

const [leadershipItem] = await db
  .select({ id: libraryItems.id })
  .from(libraryItems)
  .where(eq(libraryItems.title, LEADERSHIP_TITLE));

const [communicationItem] = await db
  .select({ id: libraryItems.id })
  .from(libraryItems)
  .where(eq(libraryItems.title, COMMUNICATION_TITLE));

if (!leadershipItem) {
  console.warn(`  "${LEADERSHIP_TITLE}" not found. Run seed_sunu_elearning.ts first.`);
  await close();
  process.exit(1);
}
if (!communicationItem) {
  console.warn(`  "${COMMUNICATION_TITLE}" not found. Run seed_sunu_elearning.ts first.`);
  await close();
  process.exit(1);
}

console.log(`  Leadership item: ${leadershipItem.id}`);
console.log(`  Communication item: ${communicationItem.id}`);

// Find or create the shared common module
const [existingModule] = await db
  .select({ id: modules.id })
  .from(modules)
  .where(eq(modules.title, COMMON_MODULE_TITLE));

let commonModuleId: string;
if (existingModule) {
  commonModuleId = existingModule.id;
  console.log(`  Common module already exists: ${commonModuleId}`);
} else {
  commonModuleId = await createModule(db, COMMON_MODULE_TITLE, ACTOR);
  console.log(`  Created common module: ${commonModuleId}`);
}

await addItemToModule(db, commonModuleId, leadershipItem.id, ACTOR);
await addItemToModule(db, commonModuleId, communicationItem.id, ACTOR);
console.log(`  Items linked to module.`);

// ── 6. Add common module to all 9 dept paths ──────────────────────────────

const DEPT_PATHS = [
  "Claims Learning Path",
  "Compliance Learning Path",
  "Customer Service Learning Path",
  "Finance Learning Path",
  "Underwriting Learning Path",
  "Human Resources Learning Path",
  "Information Technology Learning Path",
  "Internal Control Learning Path",
  "Legal Learning Path",
];

console.log("\n── Adding common module to all dept path common stages ───────");

for (const pathName of DEPT_PATHS) {
  const [path] = await db
    .select({ id: paths.id })
    .from(paths)
    .where(eq(paths.name, pathName));

  if (!path) {
    console.warn(`  Path "${pathName}" not found, skipping.`);
    continue;
  }

  const builder = await getPathBuilder(db, path.id);
  if (!builder) {
    console.warn(`  No path builder for "${pathName}", skipping.`);
    continue;
  }

  const commonStage = builder.stages.find((s) => s.kind === "common");
  if (!commonStage) {
    console.warn(`  No common stage on "${pathName}", skipping.`);
    continue;
  }

  await addModuleToStage(db, commonStage.stageId, commonModuleId, ACTOR);
  console.log(`  ${pathName}: common module added.`);
}

// ── 7. Partial progress for Amara Okafor (TST001) ─────────────────────────

console.log("\n── Seeding partial progress for Amara Okafor (TST001) ───────");

const [amaraPerson] = await db
  .select({ id: people.id })
  .from(people)
  .where(eq(people.employeeId, "TST001"));

if (!amaraPerson) {
  console.warn("  Amara Okafor (TST001) not found. Run seed_sunu_test_staff.ts first.");
} else {
  console.log(`  Amara person: ${amaraPerson.id}`);

  // Mark common module complete (common stage done)
  await db
    .insert(moduleProgress)
    .values({
      personId: amaraPerson.id,
      moduleId: commonModuleId,
      completedAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000), // 3 days ago
      changedBy: ACTOR,
    })
    .onConflictDoNothing();
  console.log("  Common module marked complete.");

  // Insert itemViews for both common items (shows what she completed)
  for (const itemId of [leadershipItem.id, communicationItem.id]) {
    await db
      .insert(itemViews)
      .values({
        personId: amaraPerson.id,
        moduleId: commonModuleId,
        itemId,
        viewedAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000),
        changedBy: ACTOR,
      })
      .onConflictDoNothing();
  }
  console.log("  Common item views recorded.");

  // Find Amara's Claims dept module and course item for mid-way dept progress
  const [claimsPath] = await db
    .select({ id: paths.id })
    .from(paths)
    .where(eq(paths.name, "Claims Learning Path"));

  if (claimsPath) {
    const builder = await getPathBuilder(db, claimsPath.id);
    const deptStage = builder?.stages.find((s) => s.kind === "department");
    if (deptStage && deptStage.modules.length > 0) {
      const deptModule = deptStage.modules[0]!;
      // Find the first non-assessmentOnly item in the dept module
      const deptItems = await db
        .select({ id: libraryItems.id, title: libraryItems.title, assessmentOnly: libraryItems.assessmentOnly })
        .from(moduleItems)
        .innerJoin(libraryItems, eq(moduleItems.itemId, libraryItems.id))
        .where(and(eq(moduleItems.moduleId, deptModule.id), eq(libraryItems.assessmentOnly, false)));
      const deptItem = deptItems[0];
      if (deptItem) {
        await db
          .insert(itemViews)
          .values({
            personId: amaraPerson.id,
            moduleId: deptModule.id,
            itemId: deptItem.id,
            viewedAt: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000), // 1 day ago
            changedBy: ACTOR,
          })
          .onConflictDoNothing();
        console.log(`  Dept course item "${deptItem.title}" viewed (Gate 1 partial).`);
      }
    }
  }
}

await close();

console.log("\n── Done ─────────────────────────────────────────────────────");
console.log("\nAll accounts use password: " + TEST_PASSWORD);
console.log("\nAccounts created:");
console.log("  jennifer.oke@sunu.test   (learner, line_manager) — TST000");
console.log("  admin.sunu@sunu.test     (learning_administrator) — TST099");
console.log("  femi.hassan@sunu.test    (learner, HR) — TST006");
console.log("  grace.ibrahim@sunu.test  (learner, IT) — TST007");
console.log("  helen.james@sunu.test    (learner, Internal Control) — TST008");
console.log("  ibrahim.lawal@sunu.test  (learner, Legal) — TST009");
