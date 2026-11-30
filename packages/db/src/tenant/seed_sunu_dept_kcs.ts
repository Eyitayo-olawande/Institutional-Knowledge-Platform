/**
 * Seeds an assessmentOnly knowledge check item for each SUNU department module.
 * Covers: AML/CFT Compliance, Customer Service, Finance, HR, IT,
 *         Internal Control, Legal, Underwriting
 *
 * Run from packages/db on the production server:
 *   npx tsx src/tenant/seed_sunu_dept_kcs.ts
 *
 * What it does for each department:
 *  1. Looks up the existing module by its course title
 *  2. Gets areaId and contentTypeId from the existing course library item
 *  3. Creates an assessmentOnly library item (direct insert + publishDraft)
 *  4. Seeds 15 knowledge check questions
 *  5. Adds the KC item to the module
 *
 * Safe to re-run: skips departments whose KC item title already exists.
 */
import { eq } from "drizzle-orm";
import { addOption, addQuestion, createAssessment } from "./assessments.ts";
import { connectTenant } from "./client.ts";
import { addItemToModule } from "./paths.ts";
import { publishDraft } from "./library.ts";
import { libraryItems, libraryItemVersions, modules } from "./schema.ts";

const ACTOR = "system:seed_sunu_dept_kcs";
const DB_URL = process.env.MANTLE_PG_SERVER_URL ?? "postgres://localhost:5432/postgres";
const DB_NAME = process.env.MANTLE_PG_TENANT_DB ?? "mantle_tenant_sunu";
const PASSING_SCORE = 70;

const { db, close } = connectTenant(DB_URL, DB_NAME);

type Option = { text: string; correct: boolean };
type Question = { text: string; options: Option[] };
interface DeptKcSpec {
  moduleTitle: string;
  kcTitle: string;
  questions: Question[];
}

async function seedKc(spec: DeptKcSpec): Promise<void> {
  console.log(`\n── ${spec.kcTitle} ─────────────────────────────────────`);

  // Skip if already seeded
  const existing = await db
    .select({ id: libraryItems.id })
    .from(libraryItems)
    .where(eq(libraryItems.title, spec.kcTitle));
  if (existing.length > 0) {
    console.log(`  Already seeded: ${existing[0]!.id}`);
    return;
  }

  // Find the module by its title
  const [mod] = await db
    .select({ id: modules.id })
    .from(modules)
    .where(eq(modules.title, spec.moduleTitle));
  if (!mod) {
    console.warn(`  Module "${spec.moduleTitle}" not found, skipping.`);
    return;
  }
  console.log(`  Module: ${mod.id}`);

  // Get areaId and contentTypeId from the existing course item
  const [courseItem] = await db
    .select({ areaId: libraryItems.areaId, contentTypeId: libraryItems.contentTypeId })
    .from(libraryItems)
    .where(eq(libraryItems.title, spec.moduleTitle));
  if (!courseItem) {
    console.warn(`  Course item "${spec.moduleTitle}" not found, skipping.`);
    return;
  }

  // Insert KC library item with assessmentOnly = true
  const [kcRow] = await db
    .insert(libraryItems)
    .values({
      title: spec.kcTitle,
      areaId: courseItem.areaId,
      contentTypeId: courseItem.contentTypeId,
      assessmentOnly: true,
      changedBy: ACTOR,
    })
    .returning({ id: libraryItems.id });
  if (!kcRow) throw new Error(`Failed to insert KC item for ${spec.kcTitle}`);
  const kcItemId = kcRow.id;
  console.log(`  Created KC item: ${kcItemId}`);

  // Insert draft version (body not needed for assessmentOnly items)
  await db.insert(libraryItemVersions).values({
    itemId: kcItemId,
    version: 1,
    body: spec.kcTitle,
    changedBy: ACTOR,
  });

  // Publish
  await publishDraft(db, kcItemId, ACTOR);
  console.log(`  Published KC item`);

  // Create assessment and seed questions
  const assessmentId = await createAssessment(db, kcItemId, PASSING_SCORE, ACTOR);
  for (let qi = 0; qi < spec.questions.length; qi++) {
    const q = spec.questions[qi]!;
    const questionId = await addQuestion(db, assessmentId, q.text, qi + 1, ACTOR);
    for (let oi = 0; oi < q.options.length; oi++) {
      const o = q.options[oi]!;
      await addOption(db, questionId, o.text, o.correct, oi + 1, ACTOR);
    }
  }
  console.log(`  Seeded ${spec.questions.length} questions`);

  // Add KC item to the module
  await addItemToModule(db, mod.id, kcItemId, ACTOR);
  console.log(`  Added to module`);
}

// ═══════════════════════════════════════════════════════════════════════════
// KNOWLEDGE CHECK SPECS
// ═══════════════════════════════════════════════════════════════════════════

const DEPT_KCS: DeptKcSpec[] = [
  // ── 1. AML/CFT COMPLIANCE ─────────────────────────────────────────────────
  {
    moduleTitle: "AML/CFT & Regulatory Compliance Fundamentals",
    kcTitle: "AML/CFT Compliance - Knowledge Check",
    questions: [
      { text: "The three stages of money laundering are:", options: [{ text: "Detection, investigation, prosecution", correct: false }, { text: "Placement, layering, integration", correct: true }, { text: "Receipt, transfer, withdrawal", correct: false }, { text: "Opening, processing, closing", correct: false }] },
      { text: "Why is the insurance sector subject to AML/CFT rules?", options: [{ text: "Because all financial sector employees handle cash", correct: false }, { text: "Because insurance products can be misused to introduce and clean illicit funds", correct: true }, { text: "Only banks are subject to AML/CFT rules", correct: false }, { text: "Because insurance premiums are always paid in cash", correct: false }] },
      { text: "KYC stands for:", options: [{ text: "Keep Your Customers", correct: false }, { text: "Know Your Client's business", correct: false }, { text: "Know Your Customer", correct: true }, { text: "Key Year-end Compliance", correct: false }] },
      { text: "Enhanced due diligence (EDD) is required for:", options: [{ text: "Every customer regardless of risk", correct: false }, { text: "Only customers who have previously been investigated", correct: false }, { text: "Higher-risk customers such as PEPs and cash-intensive businesses", correct: true }, { text: "Customers making claims over a certain threshold", correct: false }] },
      { text: "Which of the following is a red flag for money laundering?", options: [{ text: "A customer who provides all required identity documents promptly", correct: false }, { text: "Early policy cancellation with a request to refund to a different account", correct: true }, { text: "A premium that matches the customer's known income level", correct: false }, { text: "A beneficiary who is the customer's immediate family member", correct: false }] },
      { text: "A politically exposed person (PEP) is:", options: [{ text: "Any customer with a government job", correct: false }, { text: "A person who holds or has held a prominent public position, carrying higher corruption risk", correct: true }, { text: "A person who has been investigated by regulators", correct: false }, { text: "A customer with political views that differ from company policy", correct: false }] },
      { text: "An internal suspicious activity report (SAR) should be filed when:", options: [{ text: "A customer complains about the service", correct: false }, { text: "You suspect a transaction involves proceeds of crime or terrorism financing", correct: true }, { text: "A customer requests an unusually early claim settlement", correct: false }, { text: "A transaction is processed outside normal business hours", correct: false }] },
      { text: "\"Tipping off\" means:", options: [{ text: "Giving a customer advance notice of a premium increase", correct: false }, { text: "Informing a customer or third party that a SAR has been or will be filed, a criminal offence", correct: true }, { text: "Alerting your manager to a large transaction", correct: false }, { text: "Advising a customer to seek independent financial advice", correct: false }] },
      { text: "AML/CFT records must be retained for a minimum of:", options: [{ text: "One year", correct: false }, { text: "Three years", correct: false }, { text: "Five years", correct: true }, { text: "Ten years", correct: false }] },
      { text: "If you fail to report suspicious activity, you:", options: [{ text: "May receive a verbal warning from your manager", correct: false }, { text: "Are personally committing a criminal offence", correct: true }, { text: "Will only face consequences if the transaction turns out to be criminal", correct: false }, { text: "Are not at risk as long as your manager is aware", correct: false }] },
      { text: "\"Layering\" in money laundering refers to:", options: [{ text: "Introducing cash into the financial system", correct: false }, { text: "Disguising the trail of illicit funds through complex transactions", correct: true }, { text: "Returning cleaned money to the legitimate economy", correct: false }, { text: "Opening multiple accounts at the same institution", correct: false }] },
      { text: "Which Nigerian body regulates insurance sector compliance?", options: [{ text: "FIRS only", correct: false }, { text: "NAICOM, the CBN and the EFCC", correct: true }, { text: "The Stock Exchange", correct: false }, { text: "The Ministry of Finance exclusively", correct: false }] },
      { text: "Customer due diligence (CDD) requires collecting:", options: [{ text: "Only the customer's name and phone number", correct: false }, { text: "Full name, date of birth, address, occupation, source of funds and nature of the transaction", correct: true }, { text: "Policy details only, as personal data is not required", correct: false }, { text: "Information only for transactions above a certain monetary threshold", correct: false }] },
      { text: "After submitting a SAR, you should:", options: [{ text: "Tell the customer a report has been made so they can respond", correct: false }, { text: "Immediately freeze the customer's policy", correct: false }, { text: "Continue handling the customer normally and keep the report confidential", correct: true }, { text: "Refer the customer to the police directly", correct: false }] },
      { text: "\"Ignorance is not a defence\" means:", options: [{ text: "Customers cannot claim ignorance of policy terms", correct: false }, { text: "Every employee is responsible for understanding the AML rules that apply to their role", correct: true }, { text: "Regulators will not investigate if an employee was untrained", correct: false }, { text: "Only compliance officers need to understand AML obligations", correct: false }] },
    ],
  },

  // ── 2. CUSTOMER SERVICE ───────────────────────────────────────────────────
  {
    moduleTitle: "Customer Service Excellence in Financial Services",
    kcTitle: "Customer Service Excellence - Knowledge Check",
    questions: [
      { text: "Who is responsible for customer service at SUNU Assurances Nigeria?", options: [{ text: "The Customer Service department only", correct: false }, { text: "Front-line staff only", correct: false }, { text: "Everyone in the organisation", correct: true }, { text: "The complaints team only", correct: false }] },
      { text: "What do customers in financial services primarily expect?", options: [{ text: "Gifts and rewards for loyalty", correct: false }, { text: "To be heard, receive accurate information quickly, and feel that their business matters", correct: true }, { text: "The lowest possible price at all times", correct: false }, { text: "A personal relationship with senior management", correct: false }] },
      { text: "Active listening means:", options: [{ text: "Listening while preparing your response at the same time", correct: false }, { text: "Giving your full attention, not interrupting, and paraphrasing what the customer said", correct: true }, { text: "Repeating the customer's words back word-for-word", correct: false }, { text: "Listening only to the customer's initial complaint", correct: false }] },
      { text: "The correct order of the complaints recovery sequence is:", options: [{ text: "Act, Apologise, Acknowledge", correct: false }, { text: "Apologise, Acknowledge, Act", correct: false }, { text: "Acknowledge, Apologise, Act", correct: true }, { text: "Act, Acknowledge, Apologise", correct: false }] },
      { text: "\"I am sorry you experienced this\" is:", options: [{ text: "An admission of liability that should be avoided", correct: false }, { text: "An expression of empathy that is not an admission of liability", correct: true }, { text: "Only appropriate when the fault was clearly yours", correct: false }, { text: "Too informal for a professional setting", correct: false }] },
      { text: "When a customer is angry, the best approach is to:", options: [{ text: "Match their energy to show confidence", correct: false }, { text: "Lower your own voice, use their name, and focus on what you can do", correct: true }, { text: "Transfer them to a supervisor immediately", correct: false }, { text: "Cite company policy to establish the boundary", correct: false }] },
      { text: "Why is a complaint described as a gift?", options: [{ text: "Because it generates revenue for the complaints team", correct: false }, { text: "Because it tells you exactly where service has fallen short and gives you a recovery opportunity", correct: true }, { text: "Because customers rarely complain, so each one is rare", correct: false }, { text: "Because complaints are usually resolved in the company's favour", correct: false }] },
      { text: "Following through on a promised callback even with no new information is important because:", options: [{ text: "It is required by the complaints policy", correct: false }, { text: "Customers who feel forgotten escalate and churn", correct: true }, { text: "It demonstrates that the company has time to spare", correct: false }, { text: "Callbacks are always billed to the customer", correct: false }] },
      { text: "Personalising a customer interaction means:", options: [{ text: "Sharing personal details about yourself", correct: false }, { text: "Using the customer's name and referencing their specific policy or previous interaction", correct: true }, { text: "Customising the product at no extra cost", correct: false }, { text: "Sending handwritten notes after every call", correct: false }] },
      { text: "First impressions in customer service are:", options: [{ text: "Formed after the third interaction", correct: false }, { text: "Not important if the product is good", correct: false }, { text: "Formed within seconds and are very difficult to reverse", correct: true }, { text: "Primarily shaped by the company's advertising", correct: false }] },
      { text: "Defensive language like \"our policy says...\" should be replaced with:", options: [{ text: "Legal jargon to establish authority", correct: false }, { text: "\"Here is what I can do for you\"", correct: true }, { text: "\"Our policy is very clear on this\"", correct: false }, { text: "A direct reference to the customer's contract", correct: false }] },
      { text: "An escalation path should be provided to a customer when:", options: [{ text: "The customer raises their voice", correct: false }, { text: "The issue cannot be resolved on the first contact", correct: true }, { text: "The claim is above a certain monetary threshold", correct: false }, { text: "The customer has previously complained", correct: false }] },
      { text: "Negative feedback from customers should be treated as:", options: [{ text: "A personal attack on the service team", correct: false }, { text: "Useful data to improve service quality", correct: true }, { text: "Information to share only with senior management", correct: false }, { text: "An exception, since most customers are satisfied", correct: false }] },
      { text: "Being a brand ambassador means:", options: [{ text: "Attending official company events only", correct: false }, { text: "Ensuring your language, tone and response time reflect the company in every interaction", correct: true }, { text: "Promoting the company on personal social media", correct: false }, { text: "Wearing the company uniform at all times", correct: false }] },
      { text: "When greeting a customer, you should:", options: [{ text: "Wait for the customer to introduce themselves first", correct: false }, { text: "Greet professionally and promptly, state your name and role, and set a confident tone", correct: true }, { text: "Skip formalities to save time", correct: false }, { text: "Only greet customers you recognise by name", correct: false }] },
    ],
  },

  // ── 3. FINANCE ────────────────────────────────────────────────────────────
  {
    moduleTitle: "Financial Management & Budgeting Basics",
    kcTitle: "Financial Management - Knowledge Check",
    questions: [
      { text: "The income statement shows:", options: [{ text: "What the company owns and owes at a point in time", correct: false }, { text: "Revenues earned and expenses incurred over a period", correct: true }, { text: "The company's investment portfolio", correct: false }, { text: "Only the company's claims payments", correct: false }] },
      { text: "For an insurer, technical reserves represent:", options: [{ text: "Cash held in the bank for daily operations", correct: false }, { text: "Funds set aside to pay future claims, the dominant liability on the balance sheet", correct: true }, { text: "Investments in shares and bonds", correct: false }, { text: "The company's retained profit", correct: false }] },
      { text: "Liquidity in an insurance context means:", options: [{ text: "How profitable the company is", correct: false }, { text: "The company's ability to meet obligations (pay claims) as they fall due", correct: true }, { text: "The ratio of equity to debt", correct: false }, { text: "The speed at which premiums are collected", correct: false }] },
      { text: "The time value of money states that:", options: [{ text: "Money loses value over time due to inflation only", correct: false }, { text: "A naira today is worth more than a naira in the future because today's naira can be invested", correct: true }, { text: "Future money is worth more because interest has been added", correct: false }, { text: "Time has no effect on the value of money", correct: false }] },
      { text: "A budget is best described as:", options: [{ text: "A historical record of past performance", correct: false }, { text: "A financial plan that converts strategy into numbers", correct: true }, { text: "A tool used only by the Finance department", correct: false }, { text: "A list of company assets and liabilities", correct: false }] },
      { text: "Variance analysis involves:", options: [{ text: "Calculating the probability of future losses", correct: false }, { text: "Comparing actual results to budget to understand performance", correct: true }, { text: "Analysing differences between employees' salaries", correct: false }, { text: "Reviewing the statistical variation in claims data", correct: false }] },
      { text: "An adverse variance means:", options: [{ text: "Revenue is better than budget", correct: false }, { text: "The result is worse than budget, revenue below plan or expenses above plan", correct: true }, { text: "The budget was set incorrectly", correct: false }, { text: "The company made a loss", correct: false }] },
      { text: "Segregation of duties means:", options: [{ text: "Separating finance from other departments", correct: false }, { text: "No single person should both authorise and process the same transaction", correct: true }, { text: "Keeping financial records confidential from non-finance staff", correct: false }, { text: "Rotating staff between departments annually", correct: false }] },
      { text: "Delegation of authority limits exist to:", options: [{ text: "Slow down decision-making to prevent errors", correct: false }, { text: "Restrict financial authority to qualified accountants", correct: false }, { text: "Ensure significant financial commitments receive appropriate senior approval", correct: true }, { text: "Comply with IFRS standards", correct: false }] },
      { text: "Inflating an expense claim is:", options: [{ text: "Acceptable if the total is below the company policy limit", correct: false }, { text: "Theft and grounds for dismissal", correct: true }, { text: "A minor procedural infraction", correct: false }, { text: "Only a problem if the company is making a loss", correct: false }] },
      { text: "Cost drivers are:", options: [{ text: "Senior managers who control the budget", correct: false }, { text: "The activities or volumes that cause costs to increase", correct: true }, { text: "Variable costs that cannot be controlled", correct: false }, { text: "Fixed costs that remain constant regardless of volume", correct: false }] },
      { text: "The balance sheet shows:", options: [{ text: "Revenue and expenses for the year", correct: false }, { text: "A snapshot of assets, liabilities and equity at a point in time", correct: true }, { text: "Cash flows into and out of the business", correct: false }, { text: "The budget for the next financial year", correct: false }] },
      { text: "The internal audit function provides:", options: [{ text: "Legal advice to the board", correct: false }, { text: "Independent assurance that financial controls are working", correct: true }, { text: "External compliance certification", correct: false }, { text: "Tax planning services", correct: false }] },
      { text: "Which of the following is an example of sound cost control?", options: [{ text: "Approving all expenditure requests to avoid delays", correct: false }, { text: "Challenging discretionary spend and respecting delegated authority limits", correct: true }, { text: "Reducing claims payments to cut costs", correct: false }, { text: "Deferring expense claims to future periods", correct: false }] },
      { text: "An insurer holds too much liquidity in cash because:", options: [{ text: "It is a regulatory requirement", correct: false }, { text: "Claims must be paid the same day they are received", correct: false }, { text: "Excessive cash is inefficient, it forgoes investment returns", correct: true }, { text: "Cash earns the highest return in a stable economy", correct: false }] },
    ],
  },

  // ── 4. HUMAN RESOURCES ────────────────────────────────────────────────────
  {
    moduleTitle: "HR Fundamentals: People, Policy & Performance",
    kcTitle: "HR Fundamentals - Knowledge Check",
    questions: [
      { text: "A good job description should focus on:", options: [{ text: "A detailed list of daily tasks", correct: false }, { text: "Outcomes and the competencies needed to achieve them", correct: true }, { text: "The salary range and benefits", correct: false }, { text: "The reporting line only", correct: false }] },
      { text: "Structured selection interviews require:", options: [{ text: "Different questions for each candidate based on their CV", correct: false }, { text: "The same questions asked to every candidate for the same role", correct: true }, { text: "Panel interviews for all positions", correct: false }, { text: "Only technical questions relevant to the job", correct: false }] },
      { text: "The first 90 days of employment are critical because:", options: [{ text: "Probationary period performance determines final pay", correct: false }, { text: "A well-oriented new hire becomes productive faster and is less likely to leave", correct: true }, { text: "All skills training must be completed within 90 days", correct: false }, { text: "The employment contract is not binding during this period", correct: false }] },
      { text: "SMART goals are:", options: [{ text: "Strategic, Manageable, Ambitious, Reviewed, Timed", correct: false }, { text: "Specific, Measurable, Achievable, Relevant, Time-bound", correct: true }, { text: "Simple, Monitored, Actionable, Realistic, Thorough", correct: false }, { text: "Shared, Motivated, Agreed, Realistic, Tracked", correct: false }] },
      { text: "Which feedback is most useful?", options: [{ text: "\"You're a great communicator.\"", correct: false }, { text: "\"You handled that client call well because you stayed calm and found a solution.\"", correct: true }, { text: "\"Your communication skills need work.\"", correct: false }, { text: "\"You should communicate more like your colleague.\"", correct: false }] },
      { text: "When an employee is underperforming, you should:", options: [{ text: "Wait until the annual review to address it", correct: false }, { text: "Immediately issue a formal warning", correct: false }, { text: "Address it early, understand the root cause and respond with the right intervention", correct: true }, { text: "Reassign the employee to a different team", correct: false }] },
      { text: "The standard disciplinary process order is:", options: [{ text: "Written warning, Verbal warning, Final written warning, Dismissal", correct: false }, { text: "Verbal warning, Written warning, Final written warning, Dismissal", correct: true }, { text: "Investigation, Warning, Dismissal, Appeal", correct: false }, { text: "Dismissal, Appeal, Reinstatement", correct: false }] },
      { text: "The purpose of the disciplinary process is to:", options: [{ text: "Punish the employee for wrongdoing", correct: false }, { text: "Correct behaviour and give the employee the opportunity to improve", correct: true }, { text: "Create a legal record for future termination", correct: false }, { text: "Warn colleagues about the employee's behaviour", correct: false }] },
      { text: "When investigating a grievance, the investigating manager should:", options: [{ text: "Be the most senior person in the department", correct: false }, { text: "Not be the subject of the grievance", correct: true }, { text: "Be a member of the HR department only", correct: false }, { text: "Be appointed by the employee raising the grievance", correct: false }] },
      { text: "Decisions about hiring and promotion must be based on:", options: [{ text: "Seniority and years of service", correct: false }, { text: "Merit and conduct, never on protected characteristics such as gender or ethnicity", correct: true }, { text: "The manager's assessment of cultural fit", correct: false }, { text: "Recommendations from existing employees", correct: false }] },
      { text: "HR information such as salaries and disciplinary records must be:", options: [{ text: "Available to all employees on request", correct: false }, { text: "Shared with direct line managers only", correct: false }, { text: "Strictly confidential, accessible only to those with a legitimate need", correct: true }, { text: "Published in the company's annual report", correct: false }] },
      { text: "The root causes of underperformance can be categorised as:", options: [{ text: "Attitude, effort and results", correct: false }, { text: "Skill (training), will (motivation), or circumstance (personal issue)", correct: true }, { text: "Manager, process and tools", correct: false }, { text: "Experience, qualifications and department culture", correct: false }] },
      { text: "Performance management is best described as:", options: [{ text: "An annual performance review process", correct: false }, { text: "A continuous conversation between manager and employee", correct: true }, { text: "The HR department's responsibility to monitor staff", correct: false }, { text: "A tool used only when performance is below standard", correct: false }] },
      { text: "An onboarding buddy is assigned to:", options: [{ text: "Monitor the new employee's performance for the first 90 days", correct: false }, { text: "Complete mandatory training on behalf of the new employee", correct: false }, { text: "Help the new employee feel oriented and connected during their initial period", correct: true }, { text: "Approve the new employee's expense claims", correct: false }] },
      { text: "Skipping steps in the disciplinary process:", options: [{ text: "Speeds up the resolution of serious misconduct cases", correct: false }, { text: "Is acceptable when the manager is confident in the outcome", correct: false }, { text: "Exposes the company to legal challenge for inconsistent application", correct: true }, { text: "Is permitted if the employee has previously been warned", correct: false }] },
    ],
  },

  // ── 5. INFORMATION TECHNOLOGY ─────────────────────────────────────────────
  {
    moduleTitle: "Cybersecurity Awareness & Digital Safety",
    kcTitle: "Cybersecurity Awareness - Knowledge Check",
    questions: [
      { text: "What is phishing?", options: [{ text: "A type of malware that encrypts your files", correct: false }, { text: "An attack using deceptive emails to trick you into revealing credentials or clicking malicious links", correct: true }, { text: "A tool used by IT to test network security", correct: false }, { text: "A method of stealing data via USB drives", correct: false }] },
      { text: "Which of the following is a sign of a phishing email?", options: [{ text: "An email from a known sender that you expected", correct: false }, { text: "A link in the email that matches the display text", correct: false }, { text: "Urgent language and a sender domain that is slightly misspelled", correct: true }, { text: "A message without any attachments", correct: false }] },
      { text: "Ransomware:", options: [{ text: "Monitors your keystrokes and sends them to an attacker", correct: false }, { text: "Encrypts your files and demands payment to restore access", correct: true }, { text: "Sends spam emails from your account", correct: false }, { text: "Slows down your computer without causing data loss", correct: false }] },
      { text: "Social engineering attacks target:", options: [{ text: "Firewalls and network infrastructure", correct: false }, { text: "People, exploiting trust, urgency or authority to bypass security", correct: true }, { text: "Outdated operating systems only", correct: false }, { text: "Database servers", correct: false }] },
      { text: "The best password strategy is:", options: [{ text: "A single complex password for all accounts so it is easy to remember", correct: false }, { text: "A unique passphrase for each account, with multi-factor authentication enabled", correct: true }, { text: "Changing your password every week to confuse attackers", correct: false }, { text: "Using your name and date of birth as the basis for all passwords", correct: false }] },
      { text: "If you receive a suspicious email attachment, you should:", options: [{ text: "Open it to check if it is harmless", correct: false }, { text: "Forward it to colleagues to see if they received it too", correct: false }, { text: "Report it to IT before clicking or opening anything", correct: true }, { text: "Delete it and not report it", correct: false }] },
      { text: "Multi-factor authentication (MFA) means:", options: [{ text: "Using a different password for each system", correct: false }, { text: "Verifying identity through a second factor (such as an SMS code) in addition to a password", correct: true }, { text: "Having multiple people approve access to sensitive systems", correct: false }, { text: "Logging in with a fingerprint instead of a password", correct: false }] },
      { text: "An insider threat refers to:", options: [{ text: "An external hacker who has infiltrated the company network", correct: false }, { text: "A risk arising from employees or others with authorised access, through carelessness or malice", correct: true }, { text: "Threats originating from partner companies", correct: false }, { text: "A type of phishing attack targeting senior management", correct: false }] },
      { text: "When you receive an unusual financial transfer request by email, you should:", options: [{ text: "Process it quickly to meet the sender's deadline", correct: false }, { text: "Reply to the email to confirm the details", correct: false }, { text: "Call the apparent sender directly to verify the request independently", correct: true }, { text: "Forward it to Finance for processing", correct: false }] },
      { text: "Customer data should be stored:", options: [{ text: "In any convenient location including personal email", correct: false }, { text: "Only in approved company systems", correct: true }, { text: "On personal USB drives for backup purposes", correct: false }, { text: "In spreadsheets shared by email for easy access", correct: false }] },
      { text: "When you notice your computer is behaving unusually, you should:", options: [{ text: "Restart the computer and continue working", correct: false }, { text: "Try to fix the issue yourself first", correct: false }, { text: "Stop using the device immediately and report to IT", correct: true }, { text: "Save all open documents before doing anything else", correct: false }] },
      { text: "Software updates should be applied because:", options: [{ text: "They add new features that improve productivity", correct: false }, { text: "They contain security patches that fix known vulnerabilities", correct: true }, { text: "IT policy requires updates only once a year", correct: false }, { text: "Updates improve network speed", correct: false }] },
      { text: "Physical document security means:", options: [{ text: "Storing documents in a locked drawer at all times", correct: false }, { text: "Shredding sensitive physical documents rather than putting them in the bin", correct: true }, { text: "Printing only the documents you need each day", correct: false }, { text: "Keeping printed documents on your desk so they are visible", correct: false }] },
      { text: "Delay in reporting a cyber incident:", options: [{ text: "Allows IT time to investigate before escalating", correct: false }, { text: "Is acceptable if you are unsure whether it is a real incident", correct: false }, { text: "Can turn a manageable problem into a large-scale data breach with regulatory consequences", correct: true }, { text: "Is only harmful if the incident involves customer data", correct: false }] },
      { text: "Locking your screen whenever you leave your workstation protects against:", options: [{ text: "Phishing attacks", correct: false }, { text: "Ransomware via email", correct: false }, { text: "Unauthorised access by someone physically present at your desk", correct: true }, { text: "Malware installed via USB drives", correct: false }] },
    ],
  },

  // ── 6. INTERNAL CONTROL ───────────────────────────────────────────────────
  {
    moduleTitle: "Internal Controls & Risk Management",
    kcTitle: "Internal Controls & Risk Management - Knowledge Check",
    questions: [
      { text: "Internal controls are designed to:", options: [{ text: "Restrict employee autonomy", correct: false }, { text: "Achieve objectives reliably, protect assets and ensure accurate reporting", correct: true }, { text: "Satisfy regulatory requirements only", correct: false }, { text: "Replace the need for external audit", correct: false }] },
      { text: "The five components of the COSO framework include:", options: [{ text: "Planning, Organising, Leading, Controlling, Reporting", correct: false }, { text: "Control Environment, Risk Assessment, Control Activities, Information & Communication, Monitoring", correct: true }, { text: "Prevention, Detection, Correction, Oversight, Reporting", correct: false }, { text: "Strategy, Operations, Compliance, Reporting, Technology", correct: false }] },
      { text: "A preventive control:", options: [{ text: "Identifies errors after they have occurred", correct: false }, { text: "Corrects errors once they are found", correct: false }, { text: "Stops errors or fraud before they occur", correct: true }, { text: "Reports issues to management on a monthly basis", correct: false }] },
      { text: "A detective control is best illustrated by:", options: [{ text: "Requiring two signatures before a payment is made", correct: false }, { text: "Monthly bank reconciliations that identify unmatched transactions", correct: true }, { text: "Restricting system access to authorised users only", correct: false }, { text: "Mandatory anti-fraud training for all staff", correct: false }] },
      { text: "The risk register records:", options: [{ text: "Claims paid in the current period", correct: false }, { text: "Identified risks, their likelihood and impact, controls in place, and residual risk", correct: true }, { text: "Past incidents only", correct: false }, { text: "The company's insurance policies", correct: false }] },
      { text: "Risk appetite refers to:", options: [{ text: "The level of risk the company will never accept", correct: false }, { text: "The level of risk an organisation is prepared to accept in pursuit of its objectives", correct: true }, { text: "The maximum claim amount the company will pay", correct: false }, { text: "The number of risk events expected in a year", correct: false }] },
      { text: "The first line of defence is:", options: [{ text: "Internal Audit", correct: false }, { text: "The Risk and Compliance function", correct: false }, { text: "Business operations, every employee managing risks in their daily work", correct: true }, { text: "The board of directors", correct: false }] },
      { text: "The third line of defence is:", options: [{ text: "Business operations", correct: false }, { text: "Risk and Compliance oversight", correct: false }, { text: "Internal Audit providing independent assurance", correct: true }, { text: "External regulators", correct: false }] },
      { text: "Control testing verifies that:", options: [{ text: "Employees understand the company's risk appetite", correct: false }, { text: "A control operates as it was designed to operate", correct: true }, { text: "The risk register is up to date", correct: false }, { text: "Regulatory reports have been submitted on time", correct: false }] },
      { text: "Key control indicators (KCIs) are:", options: [{ text: "Annual targets set during the budgeting process", correct: false }, { text: "Metrics that signal whether controls are working and may flag early deterioration", correct: true }, { text: "Legal requirements issued by regulators", correct: false }, { text: "Scores given to employees after a control audit", correct: false }] },
      { text: "If you identify a control that is not working, you should:", options: [{ text: "Fix it yourself without informing anyone", correct: false }, { text: "Ignore it if it has not caused a problem yet", correct: false }, { text: "Escalate it to your manager or the Internal Control team", correct: true }, { text: "Document it in your personal notes for future reference", correct: false }] },
      { text: "An undetected control failure in an insurance company can result in:", options: [{ text: "Faster claims processing", correct: false }, { text: "Regulatory sanctions, financial loss and reputational damage", correct: true }, { text: "Improved profitability due to reduced compliance costs", correct: false }, { text: "Stronger relationships with policyholders", correct: false }] },
      { text: "Why do controls degrade over time if not monitored?", options: [{ text: "Regulations change and old controls become irrelevant", correct: false }, { text: "People find workarounds, volumes change, and new risks emerge", correct: true }, { text: "Controls become more expensive to maintain over time", correct: false }, { text: "Technology upgrades automatically replace manual controls", correct: false }] },
      { text: "The Control Environment component of COSO refers to:", options: [{ text: "The specific procedures that address individual risks", correct: false }, { text: "The systems used to record financial transactions", correct: false }, { text: "The tone set by management, the foundation on which other controls rest", correct: true }, { text: "The process for identifying and assessing risks", correct: false }] },
      { text: "\"Residual risk\" is:", options: [{ text: "The total risk before any controls are applied", correct: false }, { text: "Risk that has already resulted in a loss", correct: false }, { text: "The risk that remains after controls have been applied", correct: true }, { text: "The risk that cannot be insured", correct: false }] },
    ],
  },

  // ── 7. LEGAL ──────────────────────────────────────────────────────────────
  {
    moduleTitle: "Legal Compliance & Contract Essentials",
    kcTitle: "Legal Compliance & Contracts - Knowledge Check",
    questions: [
      { text: "Which elements are required to form a valid contract?", options: [{ text: "Offer, rejection, payment and signature", correct: false }, { text: "Offer, acceptance, consideration, intention and capacity", correct: true }, { text: "Terms, conditions, duration and parties", correct: false }, { text: "Agreement, witnesses, stamp duty and registration", correct: false }] },
      { text: "The principle of utmost good faith in insurance means:", options: [{ text: "The insurer must always pay claims promptly", correct: false }, { text: "Both parties must disclose all material facts to each other", correct: true }, { text: "The insured must behave honestly only when filing a claim", correct: false }, { text: "The insurer must offer the best available premium", correct: false }] },
      { text: "A material breach of contract:", options: [{ text: "Entitles the injured party only to claim damages", correct: false }, { text: "Goes to the heart of the contract and entitles the injured party to treat the contract as ended", correct: true }, { text: "Is always accidental and cannot form the basis of a legal claim", correct: false }, { text: "Occurs only when a payment is missed", correct: false }] },
      { text: "NAICOM is responsible for:", options: [{ text: "Tax collection from insurance companies", correct: false }, { text: "Licensing and regulating all insurance companies in Nigeria", correct: true }, { text: "Setting monetary policy for the financial sector", correct: false }, { text: "Adjudicating disputes between policyholders only", correct: false }] },
      { text: "Failing to disclose a prior criminal conviction on an insurance application may:", options: [{ text: "Increase the premium retrospectively", correct: false }, { text: "Be overlooked if the conviction is old", correct: false }, { text: "Void the policy on the grounds of non-disclosure of a material fact", correct: true }, { text: "Result in a formal warning but not affect cover", correct: false }] },
      { text: "Under the NDPR, customer data may only be used:", options: [{ text: "For any purpose that benefits the company", correct: false }, { text: "For the purpose for which it was collected, with the data held securely", correct: true }, { text: "By the Sales and Marketing team for promotional campaigns", correct: false }, { text: "Without restriction, as the customer provided it voluntarily", correct: false }] },
      { text: "Consumer protection in insurance requires the insurer to:", options: [{ text: "Offer the lowest possible premium to all customers", correct: false }, { text: "Explain products clearly, disclose exclusions and not unreasonably delay claims", correct: true }, { text: "Guarantee that all claims will be paid", correct: false }, { text: "Provide a free review every year", correct: false }] },
      { text: "The Labour Act in Nigeria sets:", options: [{ text: "Tax rates for employee salaries", correct: false }, { text: "Minimum standards for notice periods, termination, leave entitlements and working hours", correct: true }, { text: "The maximum number of employees a company may hire", correct: false }, { text: "Rules for collective bargaining by trade unions only", correct: false }] },
      { text: "An employment contract may:", options: [{ text: "Remove statutory rights provided by the Labour Act", correct: false }, { text: "Only provide rights that are more generous than the Labour Act minimum", correct: true }, { text: "Override health and safety legislation", correct: false }, { text: "Set terms that are binding only if witnessed by a lawyer", correct: false }] },
      { text: "Intellectual property created by an employee during employment generally:", options: [{ text: "Belongs to the employee who created it", correct: false }, { text: "Is jointly owned by the employee and the employer", correct: false }, { text: "Belongs to the employer", correct: true }, { text: "Enters the public domain after five years", correct: false }] },
      { text: "An insurer who misrepresents the scope of cover may be:", options: [{ text: "Protected by the policy exclusion clauses", correct: false }, { text: "Liable beyond the policy terms", correct: true }, { text: "Required only to refund the premium", correct: false }, { text: "Exempt if the misrepresentation was unintentional", correct: false }] },
      { text: "Late regulatory returns to NAICOM can result in:", options: [{ text: "An informal reminder from the regulator", correct: false }, { text: "Sanctions including fines and in serious cases, licence revocation", correct: true }, { text: "A reduction in the company's solvency margin requirement", correct: false }, { text: "No consequences for the first offence", correct: false }] },
      { text: "\"Consideration\" in a contract means:", options: [{ text: "Thinking carefully before signing", correct: false }, { text: "Something of value exchanged by each party, what each gives and receives", correct: true }, { text: "The duration of the contract period", correct: false }, { text: "The legal costs of enforcing the contract", correct: false }] },
      { text: "Post-employment obligations regarding confidential information mean:", options: [{ text: "An employee must delete all company data before leaving", correct: false }, { text: "Confidentiality obligations end on the last day of employment", correct: false }, { text: "An employee may not use confidential business information with a competitor even after leaving", correct: true }, { text: "Client lists belong to the employee if they developed the relationships personally", correct: false }] },
      { text: "Fair dismissal requires:", options: [{ text: "A valid reason for dismissal only", correct: false }, { text: "A valid reason AND a fair procedure", correct: true }, { text: "Board approval for every dismissal", correct: false }, { text: "Written notice from Legal before any termination discussion", correct: false }] },
    ],
  },

  // ── 8. UNDERWRITING ───────────────────────────────────────────────────────
  {
    moduleTitle: "Insurance Underwriting Principles",
    kcTitle: "Insurance Underwriting - Knowledge Check",
    questions: [
      { text: "Underwriting is best defined as:", options: [{ text: "The process of collecting premiums from policyholders", correct: false }, { text: "Evaluating a risk, deciding whether to accept it, and setting the terms and premium", correct: true }, { text: "Investigating and paying insurance claims", correct: false }, { text: "Selling insurance products to customers", correct: false }] },
      { text: "The law of large numbers enables insurance because:", options: [{ text: "More policies mean higher total revenue", correct: false }, { text: "With many similar risks, the insurer can predict with reasonable accuracy the proportion that will claim", correct: true }, { text: "Large groups of policyholders negotiate better reinsurance rates", correct: false }, { text: "Large insurers are exempt from some regulatory requirements", correct: false }] },
      { text: "Adverse selection describes:", options: [{ text: "The tendency for policyholders to over-claim", correct: false }, { text: "The risk of a claims manager making a bad decision", correct: false }, { text: "The tendency for higher-risk individuals to seek insurance more than lower-risk ones", correct: true }, { text: "An insurer that accepts all risks without assessment", correct: false }] },
      { text: "Moral hazard means:", options: [{ text: "An insured who has committed fraud", correct: false }, { text: "The risk that insurance reduces the insured's incentive to manage the insured risk carefully", correct: true }, { text: "An underwriter who accepts a risk they should decline", correct: false }, { text: "A policyholder who does not disclose material facts", correct: false }] },
      { text: "An excess in a policy is partly designed to:", options: [{ text: "Increase the insurer's premium income", correct: false }, { text: "Maintain the insured's financial interest in managing the risk", correct: true }, { text: "Reduce the amount of documentation required", correct: false }, { text: "Limit the insurer's total liability", correct: false }] },
      { text: "Rating factors must be:", options: [{ text: "Applied equally to all policyholders regardless of their risk profile", correct: false }, { text: "Predictive of claims and justifiable", correct: true }, { text: "Set only by the reinsurer", correct: false }, { text: "Kept confidential from the policyholder", correct: false }] },
      { text: "An underwriting authority limit means:", options: [{ text: "The maximum premium that can be charged", correct: false }, { text: "Risks above a defined size or complexity must be referred to a senior underwriter or reinsurer", correct: true }, { text: "The underwriter's right to decline any risk", correct: false }, { text: "A limit on the number of policies that can be issued per day", correct: false }] },
      { text: "Reinsurance is:", options: [{ text: "Insurance sold to private individuals rather than businesses", correct: false }, { text: "Insurance purchased by an insurer to limit its exposure to individual large losses", correct: true }, { text: "A second insurance policy taken out by the same policyholder", correct: false }, { text: "A type of investment product offered to high-net-worth clients", correct: false }] },
      { text: "An underwriter may respond to a submitted risk by:", options: [{ text: "Accepting, modifying terms, or declining based on the risk and company guidelines", correct: true }, { text: "Only accepting or declining, no modifications are permitted", correct: false }, { text: "Accepting any risk as long as a premium is offered", correct: false }, { text: "Deferring to the broker's recommendation in all cases", correct: false }] },
      { text: "Why must underwriting decisions be documented?", options: [{ text: "To comply with NAICOM's annual filing requirements", correct: false }, { text: "To show that acceptance of a risk was made on a sound, informed basis if a large claim arises", correct: true }, { text: "Documentation is required only for declined risks", correct: false }, { text: "To measure the underwriter's productivity", correct: false }] },
      { text: "A warranty in an insurance policy is:", options: [{ text: "A guarantee by the insurer to pay all claims within a set period", correct: false }, { text: "A promise by the insured that a certain state of affairs is or will remain true", correct: true }, { text: "A special discount given to long-standing customers", correct: false }, { text: "The legal name for the policy document", correct: false }] },
      { text: "Breach of a warranty:", options: [{ text: "Automatically increases the premium for the next period", correct: false }, { text: "Is only relevant if the breach caused the claim", correct: false }, { text: "May discharge the insurer's liability even if unrelated to the claim", correct: true }, { text: "Requires the policyholder to notify the insurer within 30 days", correct: false }] },
      { text: "Concentration risk in an underwriting portfolio means:", options: [{ text: "A single underwriter handling too many risks at once", correct: false }, { text: "Too many similar risks in one geographic area or industry, increasing overall exposure", correct: true }, { text: "A risk where the insured holds too many policies", correct: false }, { text: "A portfolio that is too diverse to manage effectively", correct: false }] },
      { text: "The proposal form in underwriting provides:", options: [{ text: "The legal basis for a reinsurance treaty", correct: false }, { text: "Complete, accurate information about the risk on which the underwriting decision is based", correct: true }, { text: "A binding offer of cover from the insurer", correct: false }, { text: "The standard terms and conditions of the policy", correct: false }] },
      { text: "Poor underwriting (accepting bad risks at inadequate premiums) leads to:", options: [{ text: "Short-term revenue growth with no long-term consequences", correct: false }, { text: "Adverse claims experience and potentially a threat to the insurer's solvency", correct: true }, { text: "Improved customer satisfaction as more risks are covered", correct: false }, { text: "Regulatory praise for inclusive insurance practices", correct: false }] },
    ],
  },
];

// ═══════════════════════════════════════════════════════════════════════════
// RUN
// ═══════════════════════════════════════════════════════════════════════════

for (const spec of DEPT_KCS) {
  await seedKc(spec);
}

await close();
console.log("\nDone. All department knowledge checks seeded.");
