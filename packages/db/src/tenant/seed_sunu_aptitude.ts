/**
 * Seeds the SUNU Assurances Nigeria Aptitude Test 2026 for demo purposes.
 *
 * Creates:
 *   - 1 aptitude test (idempotent: skipped if name already exists)
 *   - 10 General Aptitude + 10 Company Knowledge questions in the bank
 *   - 6 demo candidates (idempotent: skipped if email already exists)
 *   - All 6 candidates assigned to the test
 *   - Access PINs for all 6 (logged to stdout)
 *   - 3 simulated attempts: 1 passed, 1 failed, 1 in progress
 *
 * Run from packages/db (Production SSH):
 *   MANTLE_PG_SERVER_URL='postgres://mantle:Mantle%40Sunu2026!@localhost:5432/postgres' \
 *   MANTLE_PG_TENANT_DB=mantle_tenant_sunu \
 *   npx tsx src/tenant/seed_sunu_aptitude.ts
 */
import { and, eq } from "drizzle-orm";
import {
  assignCandidateToTest,
  createAptitudeTest,
  generatePin,
  getTestForCandidate,
  getTestSections,
  registerCandidate,
  startAttempt,
  submitAttempt,
  upsertQuestion,
} from "./aptitude.ts";
import { connectTenant } from "./client.ts";
import { aptitudeTests, candidates } from "./schema.ts";

const ACTOR = "system:seed_sunu_aptitude";
const DB_URL = process.env.MANTLE_PG_SERVER_URL ?? "postgres://localhost:5432/postgres";
const DB_NAME = process.env.MANTLE_PG_TENANT_DB ?? "mantle_tenant_sunu";

const { db, close } = connectTenant(DB_URL, DB_NAME);

// ── 1. Create the test (idempotent) ───────────────────────────────────────

const TEST_NAME = "SUNU Assurances Nigeria Aptitude Test 2026";
const existing = await db.select({ id: aptitudeTests.id }).from(aptitudeTests).where(eq(aptitudeTests.name, TEST_NAME));
let testId: string;
if (existing[0]) {
  testId = existing[0].id;
  console.log(`Test already exists (${testId}), skipping creation.`);
} else {
  const test = await createAptitudeTest(db, {
    name: TEST_NAME,
    instructions: `Welcome to the SUNU Assurances Nigeria Aptitude Assessment.

This test consists of two sections:
  Section A — General Aptitude (40% of total score)
  Section B — Company Knowledge (60% of total score)

You will be presented with 10 questions selected randomly from the question bank. Each question carries 10 marks. The pass mark is 50 out of 100.

Instructions:
  - Read each question carefully before selecting your answer.
  - Each question has exactly one correct answer.
  - You may not go back to a previous question once you have moved on.
  - Do not refresh the page or navigate away during the test.
  - You have 30 minutes to complete the assessment.

Good luck!`,
    durationMinutes: 30,
    numQuestions: 10,
    totalMarks: 100,
    passMark: 50,
  }, ACTOR);
  testId = test.id;
  console.log(`Created test: ${testId}`);
}

// ── 2. Load section IDs ──────────────────────────────────────────────────

const sections = await getTestSections(db, testId);
const gaSection = sections.find((s) => s.sectionKey === "general_aptitude");
const ckSection = sections.find((s) => s.sectionKey === "company_knowledge");
if (!gaSection || !ckSection) throw new Error("Sections not found — test may be corrupted");

// ── 3. General Aptitude questions (10 in bank; 4 shown per attempt) ───────

console.log("\nSeeding General Aptitude questions...");
const gaQuestions = [
  {
    sortOrder: 1,
    questionText: "If 15 workers can complete a task in 12 days, how many days will 9 workers take to complete the same task?",
    marks: 10,
    options: [
      { optionText: "18 days", isCorrect: false, sortOrder: 1 },
      { optionText: "20 days", isCorrect: true,  sortOrder: 2 },
      { optionText: "25 days", isCorrect: false, sortOrder: 3 },
      { optionText: "16 days", isCorrect: false, sortOrder: 4 },
    ],
  },
  {
    sortOrder: 2,
    questionText: "A car travels 240 km at a speed of 80 km/h. How long does the journey take?",
    marks: 10,
    options: [
      { optionText: "2 hours",         isCorrect: false, sortOrder: 1 },
      { optionText: "3 hours",         isCorrect: true,  sortOrder: 2 },
      { optionText: "2 hours 30 minutes", isCorrect: false, sortOrder: 3 },
      { optionText: "4 hours",         isCorrect: false, sortOrder: 4 },
    ],
  },
  {
    sortOrder: 3,
    questionText: "What is the next number in the sequence: 2, 6, 18, 54, ___?",
    marks: 10,
    options: [
      { optionText: "108", isCorrect: false, sortOrder: 1 },
      { optionText: "162", isCorrect: true,  sortOrder: 2 },
      { optionText: "72",  isCorrect: false, sortOrder: 3 },
      { optionText: "180", isCorrect: false, sortOrder: 4 },
    ],
  },
  {
    sortOrder: 4,
    questionText: "A shop sells an item at a 15% profit. If the cost price is ₦20,000, what is the selling price?",
    marks: 10,
    options: [
      { optionText: "₦22,000", isCorrect: false, sortOrder: 1 },
      { optionText: "₦23,000", isCorrect: true,  sortOrder: 2 },
      { optionText: "₦24,000", isCorrect: false, sortOrder: 3 },
      { optionText: "₦21,500", isCorrect: false, sortOrder: 4 },
    ],
  },
  {
    sortOrder: 5,
    questionText: "Find the odd one out: Hawk, Eagle, Bat, Vulture, Owl.",
    marks: 10,
    options: [
      { optionText: "Hawk",    isCorrect: false, sortOrder: 1 },
      { optionText: "Eagle",   isCorrect: false, sortOrder: 2 },
      { optionText: "Bat",     isCorrect: true,  sortOrder: 3 },
      { optionText: "Vulture", isCorrect: false, sortOrder: 4 },
    ],
  },
  {
    sortOrder: 6,
    questionText: "What is the next number in the sequence: 1, 4, 9, 16, 25, ___?",
    marks: 10,
    options: [
      { optionText: "30", isCorrect: false, sortOrder: 1 },
      { optionText: "36", isCorrect: true,  sortOrder: 2 },
      { optionText: "32", isCorrect: false, sortOrder: 3 },
      { optionText: "49", isCorrect: false, sortOrder: 4 },
    ],
  },
  {
    sortOrder: 7,
    questionText: "A man walks 3 km north, then 4 km east. How far is he from his starting point?",
    marks: 10,
    options: [
      { optionText: "7 km",   isCorrect: false, sortOrder: 1 },
      { optionText: "5 km",   isCorrect: true,  sortOrder: 2 },
      { optionText: "6 km",   isCorrect: false, sortOrder: 3 },
      { optionText: "3.5 km", isCorrect: false, sortOrder: 4 },
    ],
  },
  {
    sortOrder: 8,
    questionText: "If 12 is 25% of a number, what is that number?",
    marks: 10,
    options: [
      { optionText: "36", isCorrect: false, sortOrder: 1 },
      { optionText: "48", isCorrect: true,  sortOrder: 2 },
      { optionText: "60", isCorrect: false, sortOrder: 3 },
      { optionText: "3",  isCorrect: false, sortOrder: 4 },
    ],
  },
  {
    sortOrder: 9,
    questionText: "A train departs at 09:30 and arrives at 14:15. How long is the journey?",
    marks: 10,
    options: [
      { optionText: "4 hours 15 minutes", isCorrect: false, sortOrder: 1 },
      { optionText: "4 hours 45 minutes", isCorrect: true,  sortOrder: 2 },
      { optionText: "5 hours",            isCorrect: false, sortOrder: 3 },
      { optionText: "5 hours 15 minutes", isCorrect: false, sortOrder: 4 },
    ],
  },
  {
    sortOrder: 10,
    questionText: "A shop offers a 20% discount on an item priced at ₦5,000. How much does the customer pay?",
    marks: 10,
    options: [
      { optionText: "₦4,500", isCorrect: false, sortOrder: 1 },
      { optionText: "₦4,000", isCorrect: true,  sortOrder: 2 },
      { optionText: "₦3,500", isCorrect: false, sortOrder: 3 },
      { optionText: "₦1,000", isCorrect: false, sortOrder: 4 },
    ],
  },
];

for (const q of gaQuestions) {
  await upsertQuestion(db, testId, gaSection.id, q, ACTOR);
  console.log(`  GA Q${q.sortOrder}: ${q.questionText.slice(0, 55)}...`);
}

// ── 4. Company Knowledge questions (10 in bank; 6 shown per attempt) ──────

console.log("\nSeeding Company Knowledge questions...");
const ckQuestions = [
  {
    sortOrder: 1,
    questionText: "SUNU Assurances Nigeria Plc is regulated by which government body?",
    marks: 10,
    options: [
      { optionText: "Central Bank of Nigeria (CBN)",         isCorrect: false, sortOrder: 1 },
      { optionText: "National Insurance Commission (NAICOM)", isCorrect: true,  sortOrder: 2 },
      { optionText: "Securities and Exchange Commission (SEC)", isCorrect: false, sortOrder: 3 },
      { optionText: "Federal Inland Revenue Service (FIRS)", isCorrect: false, sortOrder: 4 },
    ],
  },
  {
    sortOrder: 2,
    questionText: "SUNU Group, the parent company, was originally founded in which country?",
    marks: 10,
    options: [
      { optionText: "Nigeria",  isCorrect: false, sortOrder: 1 },
      { optionText: "Senegal",  isCorrect: true,  sortOrder: 2 },
      { optionText: "Ivory Coast", isCorrect: false, sortOrder: 3 },
      { optionText: "Ghana",    isCorrect: false, sortOrder: 4 },
    ],
  },
  {
    sortOrder: 3,
    questionText: "SUNU Assurances Nigeria primarily provides which type of insurance?",
    marks: 10,
    options: [
      { optionText: "Life insurance exclusively",         isCorrect: false, sortOrder: 1 },
      { optionText: "General (non-life) insurance",      isCorrect: true,  sortOrder: 2 },
      { optionText: "Health management organisation (HMO)", isCorrect: false, sortOrder: 3 },
      { optionText: "Pension fund administration",       isCorrect: false, sortOrder: 4 },
    ],
  },
  {
    sortOrder: 4,
    questionText: "The principal legislation governing insurance in Nigeria is the:",
    marks: 10,
    options: [
      { optionText: "Companies and Allied Matters Act 2020",  isCorrect: false, sortOrder: 1 },
      { optionText: "Insurance Act 2003",                     isCorrect: true,  sortOrder: 2 },
      { optionText: "Financial Institutions Act 1991",        isCorrect: false, sortOrder: 3 },
      { optionText: "NAICOM Enabling Act 1997",               isCorrect: false, sortOrder: 4 },
    ],
  },
  {
    sortOrder: 5,
    questionText: "Which of the following is a compulsory insurance product in Nigeria under the Insurance Act?",
    marks: 10,
    options: [
      { optionText: "Home contents insurance",             isCorrect: false, sortOrder: 1 },
      { optionText: "Motor third party insurance",         isCorrect: true,  sortOrder: 2 },
      { optionText: "Travel insurance",                   isCorrect: false, sortOrder: 3 },
      { optionText: "Personal accident insurance",        isCorrect: false, sortOrder: 4 },
    ],
  },
  {
    sortOrder: 6,
    questionText: "What does the abbreviation NAICOM stand for?",
    marks: 10,
    options: [
      { optionText: "National Agency for Insurance Companies in Nigeria",        isCorrect: false, sortOrder: 1 },
      { optionText: "National Insurance Commission",                            isCorrect: true,  sortOrder: 2 },
      { optionText: "Nigerian Association of Insurance Companies and Markets",   isCorrect: false, sortOrder: 3 },
      { optionText: "National Insurance Committee of Nigeria",                  isCorrect: false, sortOrder: 4 },
    ],
  },
  {
    sortOrder: 7,
    questionText: "SUNU Assurances Nigeria Plc shares are traded on which stock exchange?",
    marks: 10,
    options: [
      { optionText: "London Stock Exchange",         isCorrect: false, sortOrder: 1 },
      { optionText: "Ghana Stock Exchange",          isCorrect: false, sortOrder: 2 },
      { optionText: "Nigerian Exchange Group (NGX)", isCorrect: true,  sortOrder: 3 },
      { optionText: "Johannesburg Stock Exchange",   isCorrect: false, sortOrder: 4 },
    ],
  },
  {
    sortOrder: 8,
    questionText: "In which city is the SUNU Group's pan-African headquarters located?",
    marks: 10,
    options: [
      { optionText: "Lagos",   isCorrect: false, sortOrder: 1 },
      { optionText: "Accra",   isCorrect: false, sortOrder: 2 },
      { optionText: "Dakar",   isCorrect: true,  sortOrder: 3 },
      { optionText: "Abidjan", isCorrect: false, sortOrder: 4 },
    ],
  },
  {
    sortOrder: 9,
    questionText: "SUNU Group operates insurance businesses in approximately how many African countries?",
    marks: 10,
    options: [
      { optionText: "5",  isCorrect: false, sortOrder: 1 },
      { optionText: "14", isCorrect: true,  sortOrder: 2 },
      { optionText: "20", isCorrect: false, sortOrder: 3 },
      { optionText: "8",  isCorrect: false, sortOrder: 4 },
    ],
  },
  {
    sortOrder: 10,
    questionText: "SUNU Assurances Nigeria Plc rebranded from its previous name in which year?",
    marks: 10,
    options: [
      { optionText: "2015", isCorrect: false, sortOrder: 1 },
      { optionText: "2018", isCorrect: true,  sortOrder: 2 },
      { optionText: "2020", isCorrect: false, sortOrder: 3 },
      { optionText: "2010", isCorrect: false, sortOrder: 4 },
    ],
  },
];

for (const q of ckQuestions) {
  await upsertQuestion(db, testId, ckSection.id, q, ACTOR);
  console.log(`  CK Q${q.sortOrder}: ${q.questionText.slice(0, 55)}...`);
}

// ── 5. Demo candidates (idempotent by email) ──────────────────────────────

console.log("\nSeeding demo candidates...");

type DemoCandidate = {
  firstName: string; surname: string; middleName?: string; email: string;
  phone: string; positionAppliedFor: string; department: string;
  highestQualification: string; institution: string;
  simulateResult?: "pass" | "fail" | "inprogress";
};

const demoCandidates: DemoCandidate[] = [
  {
    firstName: "Chidi", surname: "Obi", middleName: "Emmanuel",
    email: "chidi.obi@demo.sunu.test",
    phone: "08021234567",
    positionAppliedFor: "Claims Analyst",
    department: "Claims",
    highestQualification: "B.Sc. Insurance and Actuarial Science",
    institution: "University of Lagos",
    simulateResult: "pass",
  },
  {
    firstName: "Ngozi", surname: "Eze",
    email: "ngozi.eze@demo.sunu.test",
    phone: "08037654321",
    positionAppliedFor: "Underwriter",
    department: "Underwriting",
    highestQualification: "B.Sc. Economics",
    institution: "University of Nigeria, Nsukka",
    simulateResult: "fail",
  },
  {
    firstName: "Emeka", surname: "Nwosu", middleName: "John",
    email: "emeka.nwosu@demo.sunu.test",
    phone: "07065432109",
    positionAppliedFor: "Customer Service Officer",
    department: "Customer Service",
    highestQualification: "B.A. Mass Communication",
    institution: "Covenant University",
    simulateResult: "inprogress",
  },
  {
    firstName: "Fatima", surname: "Ibrahim",
    email: "fatima.ibrahim@demo.sunu.test",
    phone: "09098765432",
    positionAppliedFor: "Finance Analyst",
    department: "Finance",
    highestQualification: "B.Sc. Accounting",
    institution: "Ahmadu Bello University",
  },
  {
    firstName: "Dare", surname: "Olawale",
    email: "dare.olawale@demo.sunu.test",
    phone: "08112345678",
    positionAppliedFor: "IT Support Officer",
    department: "Information Technology",
    highestQualification: "B.Sc. Computer Science",
    institution: "Obafemi Awolowo University",
  },
  {
    firstName: "Amira", surname: "Sule",
    email: "amira.sule@demo.sunu.test",
    phone: "08154321098",
    positionAppliedFor: "Legal Officer",
    department: "Legal",
    highestQualification: "LL.B",
    institution: "Bayero University, Kano",
  },
];

const candidateIds: { id: string; demo: DemoCandidate }[] = [];

for (const demo of demoCandidates) {
  const [existing] = await db.select({ id: candidates.id }).from(candidates).where(eq(candidates.email, demo.email));
  let candidateId: string;
  if (existing) {
    candidateId = existing.id;
    console.log(`  Exists: ${demo.firstName} ${demo.surname} (${candidateId})`);
  } else {
    const c = await registerCandidate(db, {
      firstName: demo.firstName,
      surname: demo.surname,
      middleName: demo.middleName ?? null,
      email: demo.email,
      phone: demo.phone,
      positionAppliedFor: demo.positionAppliedFor,
      department: demo.department,
      highestQualification: demo.highestQualification,
      institution: demo.institution,
    }, ACTOR);
    candidateId = c.id;
    console.log(`  Created: ${demo.firstName} ${demo.surname} → ref ${c.candidateRef}`);
  }
  candidateIds.push({ id: candidateId, demo });
}

// ── 6. Assign all candidates and generate PINs ────────────────────────────

console.log("\nAssigning candidates to test and generating PINs...\n");
console.log("┌──────────────────────────┬──────────────────────────┬──────┐");
console.log("│ Candidate                │ Email                    │ PIN  │");
console.log("├──────────────────────────┼──────────────────────────┼──────┤");

for (const { id: candidateId, demo } of candidateIds) {
  await assignCandidateToTest(db, testId, candidateId, ACTOR);
  const pin = await generatePin(db, testId, candidateId, ACTOR);
  const name = `${demo.firstName} ${demo.surname}`.padEnd(24);
  const email = demo.email.padEnd(24);
  console.log(`│ ${name} │ ${email} │ ${pin} │`);
}

console.log("└──────────────────────────┴──────────────────────────┴──────┘");

// ── 7. Simulate completed and in-progress attempts ────────────────────────

console.log("\nSimulating test attempts...");

for (const { id: candidateId, demo } of candidateIds) {
  if (!demo.simulateResult) continue;

  const { attemptId, alreadySubmitted } = await startAttempt(db, testId, candidateId);
  if (alreadySubmitted) {
    console.log(`  ${demo.firstName} ${demo.surname}: already submitted, skipping.`);
    continue;
  }

  if (demo.simulateResult === "inprogress") {
    console.log(`  ${demo.firstName} ${demo.surname}: started (in progress).`);
    continue;
  }

  // Get the actual questions this attempt sees (deterministic from attemptId)
  const testForCandidate = await getTestForCandidate(db, testId, attemptId);
  if (!testForCandidate) continue;

  const responses: { questionId: string; optionId: string }[] = [];
  const shownQuestionIds: string[] = [];

  for (const section of testForCandidate.sections) {
    for (const question of section.questions) {
      shownQuestionIds.push(question.id);
      const correctOpt = question.options.find((o) => o.isCorrect);
      const wrongOpt   = question.options.find((o) => !o.isCorrect);
      if (demo.simulateResult === "pass") {
        // Answer correctly on all questions
        if (correctOpt) responses.push({ questionId: question.id, optionId: correctOpt.id });
      } else {
        // Answer incorrectly on all questions
        if (wrongOpt) responses.push({ questionId: question.id, optionId: wrongOpt.id });
        else if (correctOpt) responses.push({ questionId: question.id, optionId: correctOpt.id });
      }
    }
  }

  const result = await submitAttempt(db, attemptId, testId, responses, shownQuestionIds);
  const outcome = result.passed ? "PASSED" : "FAILED";
  console.log(`  ${demo.firstName} ${demo.surname}: ${outcome} (score: ${result.totalScore}/${result.totalMarks})`);
}

await close();
console.log("\nAptitude seed complete.");
console.log("Save the PINs above to distribute to demo candidates.");
