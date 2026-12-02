/**
 * Seeds 7 Nigerian insurance regulatory reference documents for SUNU Assurances Nigeria,
 * all with requiresAttestation = true so test accounts see the attestation banner.
 *
 * Documents seeded:
 *   Common area (all staff):
 *     1. Insurance Act 2003 — Key Provisions for All Staff
 *     2. NAICOM Consumer Protection Regulations 2024
 *   Department area (Policies and Procedures):
 *     3. Claims    — NAICOM Motor Third Party Claims Settlement Guidelines
 *     4. Compliance — NAICOM AML/CFT Guidelines for Insurance Operators
 *     5. Finance   — NAICOM Minimum Capital and Solvency Requirements
 *     6. Underwriting — NAICOM Risk-Based Supervision Framework
 *     7. Legal     — Insurance Act 2003: Enforcement and Penalty Provisions
 *
 * Run from packages/db (Mac Terminal):
 *   MANTLE_PG_SERVER_URL='postgres://mantle:Mantle%40Sunu2026!@localhost:5432/postgres' \
 *   MANTLE_PG_TENANT_DB=mantle_tenant_sunu \
 *   npx tsx src/tenant/seed_sunu_regulatory_docs.ts
 *
 * Safe to re-run: skips items whose title already exists.
 */
import { eq } from "drizzle-orm";
import { commonArea, contentTypeByKey, departmentArea } from "./areas.ts";
import { connectTenant } from "./client.ts";
import { createLibraryItem, publishDraft, setRequiresAttestation } from "./library.ts";
import { departments, libraryItems } from "./schema.ts";

const ACTOR = "system:seed_sunu_regulatory_docs";
const DB_URL = process.env.MANTLE_PG_SERVER_URL ?? "postgres://localhost:5432/postgres";
const DB_NAME = process.env.MANTLE_PG_TENANT_DB ?? "mantle_tenant_sunu";

const { db, close } = connectTenant(DB_URL, DB_NAME);

// ── area and content type IDs ──────────────────────────────────────────────

const commonAreaId = await commonArea(db);
if (!commonAreaId) throw new Error("Common learning area not found");

const complianceTypeId = await contentTypeByKey(db, "common", "compliance");
if (!complianceTypeId) throw new Error("Common/compliance content type not found");

const proceduresTypeId = await contentTypeByKey(db, "department", "procedures");
if (!proceduresTypeId) throw new Error("Department/procedures content type not found");

// ── helper ─────────────────────────────────────────────────────────────────

async function seedDoc(title: string, body: string, areaId: string, contentTypeId: string): Promise<void> {
  const existing = await db.select({ id: libraryItems.id }).from(libraryItems).where(eq(libraryItems.title, title));
  if (existing.length > 0) {
    console.log(`  Already exists, skipping: "${title}"`);
    return;
  }
  const itemId = await createLibraryItem(db, { title, body, ownerUserId: null, reviewDate: null, areaId, contentTypeId }, ACTOR);
  await publishDraft(db, itemId, ACTOR);
  await setRequiresAttestation(db, itemId, true, ACTOR);
  console.log(`  Created: "${title}" (${itemId})`);
}

async function deptAreaId(deptName: string): Promise<string> {
  const [dept] = await db.select({ id: departments.id }).from(departments).where(eq(departments.name, deptName));
  if (!dept) throw new Error(`Department "${deptName}" not found`);
  const areaId = await departmentArea(db, dept.id);
  if (!areaId) throw new Error(`No learning area for department "${deptName}"`);
  return areaId;
}

// ══════════════════════════════════════════════════════════════════════════
// 1. COMMON — Insurance Act 2003: Key Provisions for All Staff
// ══════════════════════════════════════════════════════════════════════════

console.log("\n── 1. Insurance Act 2003: Key Provisions for All Staff ──────");
await seedDoc(
  "Insurance Act 2003 — Key Provisions for All Staff",
  `INSURANCE ACT 2003 — KEY PROVISIONS FOR SUNU ASSURANCES NIGERIA STAFF
Issued by: Legal and Compliance Department
Effective date: 1 January 2004 (Cap I17 LFN 2004)
Attestation required: All staff must read and confirm understanding.

PURPOSE
The Insurance Act 2003 is the principal legislation governing the business of insurance in Nigeria. It establishes the legal framework within which every insurer, reinsurer, insurance broker and loss adjuster must operate. All SUNU Assurances Nigeria staff are required to understand the provisions that affect their daily work.

PART I — ESTABLISHMENT AND LICENSING OF INSURERS
Section 2 of the Act prohibits any person or company from carrying on the business of insurance in Nigeria without a valid licence issued by the National Insurance Commission (NAICOM). SUNU Assurances Nigeria holds a composite licence authorising it to transact both life and non-life insurance business.

Licence renewal: Licences must be renewed annually. Operating without a current licence is a criminal offence under Section 2(5), carrying a fine of not less than N500,000 or imprisonment of two years, or both.

Minimum capital requirements: Insurers are required to maintain minimum paid-up capital at all times as directed by NAICOM. Failure to maintain capital adequacy may result in licence suspension.

PART II — CONDUCT OF INSURANCE BUSINESS
Section 50 requires that all insurance policies be issued in writing and that a copy be delivered to the policyholder. Staff involved in policy issuance must ensure every policy document is accurate, complete and promptly delivered.

Section 55 prohibits misrepresentation. No staff member may make a false or misleading statement to induce a person to enter into an insurance contract. Violation exposes both the individual and the company to civil and criminal liability.

Premium collection: Section 71 requires that premiums be remitted to the insurer within a specified period. Brokers and agents must not hold client premiums beyond the statutory period.

PART III — CLAIMS SETTLEMENT
Section 55(3) requires that claims be settled promptly and in accordance with policy terms. NAICOM's guideline sets a maximum of 14 days for settlement of undisputed claims after all required documents are submitted.

Disputed claims must be communicated to the claimant in writing within 7 days, with reasons clearly stated.

PART IV — PROTECTION OF POLICYHOLDERS
The Act establishes a Nigeria Insurance Industry Rescue Fund (NIIF) to protect policyholders in the event of insurer insolvency. Contributions to the fund are compulsory for all licensed insurers.

Section 72 prohibits any arrangement that disadvantages the policyholder, including requiring the policyholder to waive rights conferred by the Act.

PART V — REGULATORY OVERSIGHT
NAICOM has power under Section 5 to issue directives, circulars and guidelines that are binding on all insurers. Non-compliance with NAICOM directives is treated as a breach of the Act and may result in sanctions including suspension or revocation of licence.

Inspection and audit: NAICOM may at any time inspect the books, records and operations of any insurer. All staff must cooperate fully with NAICOM inspectors and must not obstruct, mislead or withhold information from them.

STAFF OBLIGATIONS
Every member of staff is personally responsible for acting within the law. You must:
1. Never issue a policy, process a claim or give advice that contradicts the Act.
2. Report to your line manager or the Compliance department any practice you believe may breach the Act.
3. Cooperate fully with any NAICOM inspection or regulatory enquiry.
4. Complete this attestation to confirm you have read and understood these key provisions.

Failure to comply with the Insurance Act 2003 may result in disciplinary action up to and including dismissal, in addition to personal criminal or civil liability.`,
  commonAreaId,
  complianceTypeId,
);

// ══════════════════════════════════════════════════════════════════════════
// 2. COMMON — NAICOM Consumer Protection Regulations 2024
// ══════════════════════════════════════════════════════════════════════════

console.log("\n── 2. NAICOM Consumer Protection Regulations 2024 ───────────");
await seedDoc(
  "NAICOM Consumer Protection Regulations 2024",
  `NAICOM CONSUMER PROTECTION REGULATIONS 2024
Issued by: Compliance Department, SUNU Assurances Nigeria
Based on: National Insurance Commission (Consumer Protection) Regulations 2024
Attestation required: All client-facing and operations staff.

BACKGROUND
In 2024 NAICOM issued revised Consumer Protection Regulations to strengthen the rights of policyholders and claimants across the Nigerian insurance market. These regulations are binding on all licensed insurers, including SUNU Assurances Nigeria. This document summarises your obligations under the regulations.

SECTION 1 — FAIR TREATMENT OF CUSTOMERS
All customers must be treated fairly at every stage of their interaction with SUNU, from the point of enquiry through to claims settlement. Fair treatment means:

a) Products and services are designed to meet the genuine needs of the customers they are sold to.
b) Customers receive clear information and are kept appropriately informed before, during and after the point of sale.
c) Advice given to customers is suitable for their circumstances.
d) Products and services perform as promised and service standards are maintained.
e) Customers do not face unreasonable barriers when they wish to make a claim, switch products or make a complaint.

SECTION 2 — DISCLOSURE OBLIGATIONS
Before entering into any insurance contract, staff must ensure the customer receives full written disclosure of:
- The scope of cover, including all material exclusions and limitations, clearly explained in plain language.
- The total premium, the payment schedule and any additional charges or fees.
- The complaints procedure and how to escalate unresolved complaints to NAICOM.
- The cooling-off period: customers have 30 days from inception to cancel a new policy and receive a full refund of premium, less any claims paid.

Failure to provide adequate disclosure before sale is an offence under the Regulations and may void the policy at the customer's option, leaving the company liable.

SECTION 3 — CLAIMS HANDLING STANDARDS
Regulation 12 sets mandatory timelines:
- Acknowledge receipt of a claim: within 72 hours.
- Request any missing documents: within 5 working days.
- Make a coverage decision: within 14 working days of receiving all required documents.
- Pay an approved claim: within 5 working days of approval.
- Notify the claimant of a declined claim: in writing, with full reasons, within 14 working days.

Any breach of these timelines must be escalated immediately to the head of Claims and the Compliance department.

SECTION 4 — COMPLAINTS MANAGEMENT
Every complaint received must be logged in the company's complaints register on the same day it is received. Complaints must be:
- Acknowledged in writing within 24 hours.
- Investigated and resolved within 7 working days for simple complaints; 21 working days for complex matters.
- Escalated to NAICOM's Consumer Protection Department if unresolved after 21 working days.

Staff must never attempt to discourage a customer from making a complaint, nor request that a complaint be withdrawn.

SECTION 5 — PROHIBITION ON UNFAIR TERMS
No policy document or endorsement may contain a term that:
- Significantly limits or restricts the customer's rights without being clearly and prominently disclosed before purchase.
- Requires the customer to bear costs or losses that are properly the insurer's risk under the policy.
- Provides for unilateral alteration of the contract terms to the customer's detriment without adequate notice.

SECTION 6 — DATA PROTECTION
Customer data collected during underwriting or claims must be:
- Used only for the purpose for which it was collected.
- Stored securely in accordance with the Nigeria Data Protection Act 2023.
- Not shared with third parties without the customer's consent, except where required by law or regulation.

YOUR PERSONAL OBLIGATIONS
By attesting to this document you confirm that you:
1. Understand SUNU's obligations under the NAICOM Consumer Protection Regulations 2024.
2. Will treat every customer fairly and in accordance with these standards.
3. Will immediately report any suspected breach of these regulations to your line manager or the Compliance department.
4. Know how to handle customer complaints and are aware of the escalation procedure.`,
  commonAreaId,
  complianceTypeId,
);

// ══════════════════════════════════════════════════════════════════════════
// 3. CLAIMS — NAICOM Motor Third Party Claims Settlement Guidelines
// ══════════════════════════════════════════════════════════════════════════

console.log("\n── 3. Claims: NAICOM Motor Third Party Claims Settlement Guidelines ──");
await seedDoc(
  "NAICOM Motor Third Party Claims Settlement Guidelines",
  `NAICOM MOTOR THIRD PARTY CLAIMS SETTLEMENT GUIDELINES
Department: Claims
Based on: NAICOM Circular on Motor Third Party Claims (Ref: NAICOM/DPR/CIR/023/2022)
Attestation required: All Claims department staff.

OVERVIEW
Motor third party insurance is compulsory for all vehicle owners in Nigeria under Section 68 of the Insurance Act 2003. As one of the highest-volume lines of business at SUNU Assurances Nigeria, the proper handling of motor third party (MTP) claims is a critical compliance and customer service obligation. This document sets out the mandatory procedures based on NAICOM's settlement guidelines.

PART A — WHAT IS COVERED UNDER MOTOR THIRD PARTY
A standard MTP policy covers:
- Death or bodily injury to a third party (not the insured driver) caused by the insured vehicle.
- Property damage to a third party, up to the policy limit.
- Legal costs and expenses incurred with the insurer's written consent.

It does NOT cover damage to the insured vehicle, theft, or the insured driver's own injury.

PART B — NOTIFICATION AND REGISTRATION
Every MTP claim must be:
1. Registered in the claims management system on the day of notification — no exceptions.
2. Assigned a unique claim reference number and communicated to the claimant within 24 hours.
3. Reported to NAICOM's motor claims portal within 48 hours where the claim involves death or grievous bodily harm.

PART C — DOCUMENTATION REQUIRED
For bodily injury or death claims:
- Police report (original or certified copy).
- Medical report from a registered hospital confirming the nature and extent of injury.
- Death certificate and letter of administration where the claimant is the estate of a deceased.
- Proof of identity of the claimant.
- Driver's licence and vehicle licence for the insured vehicle at the time of the accident.

For property damage claims:
- Police report or statement of accident.
- Photographs of the damaged property.
- Repair estimate from a registered workshop (at least two estimates for claims above N500,000).
- Proof of ownership of the damaged property.

PART D — INVESTIGATION PROCEDURES
An independent loss adjuster must be appointed for any bodily injury claim above N1,000,000 or any death claim. The adjuster's report must be on file before a settlement offer is made.

For property damage claims above N500,000, a physical inspection of the damaged property is mandatory before repair authorisation.

Fraud indicators to watch for: Multiple claims arising from the same incident, unusually high medical bills without supporting clinical notes, claims filed more than 90 days after the incident without explanation, inconsistencies between the police report and the claimant's account.

PART E — SETTLEMENT TIMELINES
These are NAICOM-mandated deadlines:

| Milestone | Maximum time from claim notification |
|---|---|
| Acknowledge claim | 72 hours |
| Complete investigation | 15 working days |
| Make settlement offer | 21 working days (simple claims) / 45 days (complex/fatal) |
| Pay approved settlement | 5 working days from acceptance |
| Decline with reasons | 14 working days from investigation conclusion |

Breaching these timelines without documented justification is a regulatory violation reportable to NAICOM.

PART F — THIRD PARTY BODILY INJURY SCALE
NAICOM has issued a recommended scale of compensation for bodily injury. While the scale is not legally binding, significant departures from it without justification may attract regulatory scrutiny. Claims staff must reference the current NAICOM scale when making settlement offers for bodily injury.

PART G — SUBROGATION
Where a third party has caused the accident, SUNU retains the right of subrogation to recover the amount paid from the responsible party. Flag subrogation opportunities at registration and refer to the Legal department within 10 working days of settlement.

STAFF OBLIGATIONS
I confirm that I have read and understood these guidelines and will apply them in the handling of all motor third party claims. I understand that failure to comply may result in regulatory action against SUNU and disciplinary action against me personally.`,
  await deptAreaId("Claims"),
  proceduresTypeId,
);

// ══════════════════════════════════════════════════════════════════════════
// 4. COMPLIANCE — NAICOM AML/CFT Guidelines for Insurance Operators
// ══════════════════════════════════════════════════════════════════════════

console.log("\n── 4. Compliance: NAICOM AML/CFT Guidelines ─────────────────");
await seedDoc(
  "NAICOM AML/CFT Guidelines for Insurance Operators",
  `NAICOM AML/CFT GUIDELINES FOR INSURANCE OPERATORS
Department: AML/CFT Compliance
Based on: NAICOM Anti-Money Laundering and Combating the Financing of Terrorism Guidelines 2023
Reference: NAICOM/DPR/CIR/AML/001/2023
Attestation required: All Compliance department staff and designated AML officers.

PART 1 — LEGAL FRAMEWORK
Anti-money laundering and counter-financing of terrorism (AML/CFT) obligations for the Nigerian insurance sector arise from:
- The Money Laundering (Prevention and Prohibition) Act 2022
- The Terrorism (Prevention and Prohibition) Act 2022
- NAICOM AML/CFT Guidelines 2023
- The Financial Action Task Force (FATF) Recommendations, adopted by Nigeria

SUNU Assurances Nigeria is classified as a Designated Non-Financial Institution (DNFI) under Nigerian AML legislation and must maintain a comprehensive AML/CFT compliance programme.

PART 2 — RISK-BASED APPROACH
The company must assess money laundering and terrorism financing risks associated with:
- Customers (including politically exposed persons, PEPs)
- Products and services (particularly single-premium life policies and investment-linked products)
- Distribution channels (especially third-party intermediaries)
- Geographic risk (customers or counterparties in high-risk jurisdictions as listed by FATF)

A formal risk assessment must be reviewed annually and after any material change to the business.

PART 3 — CUSTOMER DUE DILIGENCE (CDD)
Standard CDD is required for all new customers and when existing customer information changes materially.

For individual customers, collect and verify:
- Full legal name (as on government-issued ID)
- Date of birth
- Residential address (not a PO Box)
- One of: NIN, BVN, international passport, driver's licence or national ID card
- Source of funds for single premiums above N5,000,000

For corporate customers, additionally obtain:
- Certificate of incorporation and memorandum and articles of association
- List of directors and beneficial owners (persons controlling 10% or more of shares)
- Board resolution authorising the insurance transaction

Enhanced CDD is required for PEPs, high-risk jurisdictions and products identified as high-risk. Enhanced CDD includes senior management approval, source of wealth verification and ongoing enhanced monitoring.

PART 4 — SUSPICIOUS TRANSACTION REPORTING
Any staff member who suspects money laundering or terrorism financing must report it immediately to the company's Money Laundering Reporting Officer (MLRO). Making the report is a legal obligation; failing to report is a criminal offence.

The MLRO will assess the report and, where warranted, file a Suspicious Transaction Report (STR) with the Nigerian Financial Intelligence Unit (NFIU) within 24 hours of determining a report is required.

Staff must NOT:
- Tip off the customer or any third party that a report has been or may be made.
- Assist with or facilitate a transaction they suspect is linked to crime or terrorism.
- Allow the investigation to be obstructed in any way.

PART 5 — RECORD KEEPING
All CDD records, transaction records and STRs must be retained for a minimum of 5 years from the date the business relationship ends or the transaction is completed.

Records must be stored securely and must be retrievable promptly for NAICOM or law enforcement inspection.

PART 6 — TRAINING
Every new staff member in the Compliance department must complete AML/CFT training within 30 days of joining. Refresher training is mandatory annually for all Compliance staff and all staff with customer-facing or financial responsibilities.

Completion of this attestation forms part of your annual AML/CFT awareness record.

PART 7 — SANCTIONS SCREENING
All new customers and counterparties must be screened against:
- OFAC (US Office of Foreign Assets Control) sanctions list
- UN Security Council consolidated sanctions list
- NAICOM/CBN watch lists

Screening must be performed at onboarding and whenever a sanctions list is updated. Any match must be escalated to the MLRO immediately.

I confirm I have read, understood and will apply these AML/CFT guidelines in my work.`,
  await deptAreaId("Compliance"),
  proceduresTypeId,
);

// ══════════════════════════════════════════════════════════════════════════
// 5. FINANCE — NAICOM Minimum Capital and Solvency Requirements
// ══════════════════════════════════════════════════════════════════════════

console.log("\n── 5. Finance: NAICOM Minimum Capital and Solvency Requirements ──");
await seedDoc(
  "NAICOM Minimum Capital and Solvency Requirements",
  `NAICOM MINIMUM CAPITAL AND SOLVENCY REQUIREMENTS
Department: Finance
Based on: NAICOM Revised Minimum Paid-Up Capital Requirements 2021 and Risk-Based Solvency Framework
Reference: NAICOM/DPR/CIR/CAP/002/2021
Attestation required: All Finance department staff.

SECTION 1 — MINIMUM PAID-UP CAPITAL
NAICOM's 2021 recapitalisation directive established the following minimum paid-up capital requirements for licensed Nigerian insurers:

| Class of business | Minimum paid-up capital |
|---|---|
| Life insurance | N8 billion |
| General (non-life) insurance | N10 billion |
| Composite (life and non-life) | N18 billion |
| Reinsurance | N20 billion |

SUNU Assurances Nigeria holds a composite licence. The Finance department must monitor capital adequacy monthly and report to the Board Risk and Audit Committee on a quarterly basis.

Capital must be fully paid up in cash; no bonus issues, scrip dividends or non-cash contributions may be counted toward the minimum requirement.

SECTION 2 — SOLVENCY MARGIN REQUIREMENTS
In addition to minimum capital, every insurer must maintain a solvency margin as directed by NAICOM's risk-based supervision framework:

Minimum solvency margin = greater of:
(a) The minimum paid-up capital as stated above, OR
(b) The capital requirement computed under the NAICOM risk-based solvency model

The risk-based model assesses:
- Underwriting risk (the risk that claims exceed premium income)
- Asset risk (the risk of losses in the investment portfolio)
- Operational risk (the risk of losses from people, systems or processes)
- Credit risk (the risk that reinsurers or debtors default)

The Finance department is responsible for running and validating the solvency model on a quarterly basis and submitting results to NAICOM within 30 days after each quarter-end.

SECTION 3 — INVESTMENT GUIDELINES
NAICOM's investment guidelines prescribe the minimum and maximum proportions of technical reserves and shareholders' funds that may be invested in each asset class. Key limits as at 2024:

| Asset class | Minimum | Maximum |
|---|---|---|
| Federal Government securities | 30% | No cap |
| Equities (listed on NGX) | 0% | 25% |
| Real estate | 0% | 25% |
| Corporate bonds (investment grade) | 0% | 20% |
| Cash and near-cash | 10% | No cap |
| Foreign assets | 0% | 10% |

No investment may be made in assets of the insurer's related parties without NAICOM's prior written approval.

SECTION 4 — TECHNICAL RESERVES
The Finance department must calculate and maintain adequate technical reserves for all classes of business:

Claims reserves: The best estimate of the company's liability for claims reported but not yet settled (RBNS) and claims incurred but not yet reported (IBNR). These must be calculated by a qualified actuary at least annually.

Unearned premium reserve (UPR): The portion of premium income attributable to unexpired risk must be held in reserve.

Unexpired risk reserve (URR): Where the UPR is insufficient to meet expected losses from unexpired policies, an additional URR must be established.

SECTION 5 — FINANCIAL REPORTING TO NAICOM
The following must be submitted to NAICOM:

| Report | Frequency | Due date |
|---|---|---|
| Quarterly financial returns | Quarterly | 30 days after quarter-end |
| Annual audited accounts | Annual | 4 months after year-end |
| Solvency and capital adequacy report | Quarterly | 30 days after quarter-end |
| Investment report | Monthly | 15 days after month-end |

Late submission is subject to a fine of N100,000 per day for the first 30 days and N200,000 per day thereafter under Section 29 of the Insurance Act.

SECTION 6 — DIVIDEND RESTRICTION
NAICOM prohibits payment of dividends in any year in which the insurer:
- Fails to meet the minimum capital requirement
- Breaches the solvency margin
- Has an outstanding regulatory directive or sanction

Any proposed dividend must be approved by the Board and notified to NAICOM at least 21 days before payment.

I confirm I have read and understood these capital and solvency requirements and my obligations as a Finance department staff member in maintaining SUNU's regulatory compliance.`,
  await deptAreaId("Finance"),
  proceduresTypeId,
);

// ══════════════════════════════════════════════════════════════════════════
// 6. UNDERWRITING — NAICOM Risk-Based Supervision Framework
// ══════════════════════════════════════════════════════════════════════════

console.log("\n── 6. Underwriting: NAICOM Risk-Based Supervision Framework ──");
await seedDoc(
  "NAICOM Risk-Based Supervision Framework for Underwriters",
  `NAICOM RISK-BASED SUPERVISION FRAMEWORK FOR UNDERWRITERS
Department: Underwriting
Based on: NAICOM Risk-Based Supervision Framework (RBS) Guidelines 2019 and subsequent updates
Attestation required: All Underwriting department staff.

INTRODUCTION
NAICOM transitioned from a compliance-based supervision model to a risk-based supervision (RBS) framework in 2019. Under RBS, NAICOM directs the most intensive regulatory scrutiny toward the areas of highest risk in each insurer's business. Underwriting decisions are at the core of NAICOM's risk assessment of SUNU Assurances Nigeria.

PART 1 — RISK ASSESSMENT CATEGORIES
NAICOM assesses each insurer across five risk categories, all of which are substantially influenced by underwriting practices:

Insurance risk: The risk that claims experience is worse than expected due to poor risk selection, inadequate pricing or accumulation of correlated risks.

Credit risk: The risk of loss from reinsurer default or failure of debtors (policyholders or brokers) to pay premiums.

Market risk: The risk that investment returns fail to meet the return assumptions embedded in long-term insurance pricing.

Operational risk: The risk of loss from inadequate or failed internal processes, systems or people in the underwriting function.

Liquidity risk: The risk that the company cannot meet its obligations as they fall due, particularly during a surge in claims following a catastrophe.

PART 2 — UNDERWRITING STANDARDS
To manage insurance risk within acceptable bounds, the following underwriting standards are mandatory:

a) Risk selection: Every risk must be evaluated against the company's current underwriting guidelines before acceptance. Risks outside guideline appetite require prior approval from the Chief Underwriting Officer (CUO).

b) Pricing integrity: Premium rates must be based on actuarially sound data and must not be discounted below the technical minimum rate without the CUO's written approval and documentation of the commercial rationale.

c) Accumulation control: Before binding any single risk or any group of related risks above the company's accumulation limit (reviewed annually by the Board), confirmation must be obtained from the reinsurance team that adequate treaty or facultative capacity is in place.

d) Policy wording accuracy: Every policy must be issued on an approved standard wording. Manuscript endorsements that extend cover beyond the standard wording must be cleared by Legal and Compliance before issuance.

PART 3 — REINSURANCE OBLIGATIONS
NAICOM requires that reinsurance arrangements are adequate to protect the company's solvency at all times.

Nigerian local content retention: Section 72 of the Insurance Act requires that a minimum percentage of all insurance and reinsurance business in Nigeria be ceded to Nigerian reinsurers before placement offshore. The current retention threshold set by NAICOM is 20% of every reinsurance cession retained with a licensed Nigerian reinsurer.

Reinsurer security: No reinsurer may be used unless it appears on NAICOM's approved list of international reinsurers or is licensed to operate in Nigeria. Using an unapproved reinsurer voids the reinsurance contract as a matter of NAICOM policy.

Treaty documentation: Reinsurance treaties must be documented in writing and signed by both parties before the commencement of the period of cover. Facultative placements must have written confirmation of acceptance before the original policy is bound.

PART 4 — REGULATORY RETURNS SPECIFIC TO UNDERWRITING
The Underwriting department contributes to the following NAICOM returns:

| Return | Content | Due date |
|---|---|---|
| Quarterly premium and claims statistics | Premium written, ceded and net; claims incurred | 30 days after quarter-end |
| Annual NAICOM market returns | Detailed class-of-business breakdown | 4 months after year-end |
| Catastrophe exposure report | Estimated maximum loss from earthquake, flood, terror | As requested by NAICOM |
| New product notification | For any product not previously filed with NAICOM | At least 30 days before launch |

PART 5 — CONDUCT OBLIGATIONS IN UNDERWRITING
Underwriters must at all times:
- Decline risks that would expose the company to sanctions or reputational damage (including risks linked to sanctioned persons or entities).
- Document every underwriting decision, including any deviation from standard guidelines, in the underwriting file.
- Maintain confidentiality of all prospective client information obtained during the underwriting process.
- Refer any potential conflict of interest (for example, a risk introduced by a connected party) to the CUO and Compliance before binding.

I confirm I have read and understood the NAICOM Risk-Based Supervision Framework as it applies to my role in the Underwriting department.`,
  await deptAreaId("Underwriting"),
  proceduresTypeId,
);

// ══════════════════════════════════════════════════════════════════════════
// 7. LEGAL — Insurance Act 2003: Enforcement and Penalty Provisions
// ══════════════════════════════════════════════════════════════════════════

console.log("\n── 7. Legal: Insurance Act 2003 Enforcement and Penalty Provisions ──");
await seedDoc(
  "Insurance Act 2003 — Enforcement and Penalty Provisions",
  `INSURANCE ACT 2003 — ENFORCEMENT AND PENALTY PROVISIONS
Department: Legal
Based on: Insurance Act 2003, Part XII (Miscellaneous), and NAICOM Enforcement Guidelines
Attestation required: All Legal department staff.

INTRODUCTION
The Legal department is SUNU Assurances Nigeria's first line of defence against regulatory enforcement action. This document summarises the enforcement powers of NAICOM and the principal penalties under the Insurance Act 2003 that the Legal team must monitor and advise the business on.

SECTION 1 — NAICOM'S ENFORCEMENT POWERS
Under Section 5 of the Act, NAICOM may:
- Issue binding circulars, directives and guidelines to all licensed insurers.
- Conduct on-site inspections and off-site surveillance at any time and without prior notice.
- Require the production of any books, documents or records it considers necessary.
- Interview any officer, director, employee or agent of the insurer.

Under Section 7, NAICOM may appoint an inspector to investigate any insurer where it has reason to believe the company is being operated in a manner prejudicial to policyholders or the public.

SECTION 2 — REGULATORY SANCTIONS

Monetary penalties
NAICOM's penalty framework (updated 2021) provides for the following fines:

| Offence | Penalty |
|---|---|
| Operating without a licence | N5 million + N100,000/day during violation |
| Failure to maintain minimum capital | N2 million + N100,000/day |
| Failure to pay claims within statutory period | N500,000 per claim |
| Submitting false returns to NAICOM | N2 million |
| Late regulatory returns | N100,000/day for first 30 days; N200,000/day thereafter |
| Failure to report suspicious transactions | Up to N5 million |
| Unlicensed reinsurance placement | N1 million |
| Failure to cooperate with NAICOM inspection | N500,000 |

Administrative sanctions
In addition to fines, NAICOM may impose:
- Suspension of one or more lines of business.
- Restriction on the payment of dividends or staff bonuses.
- Mandatory board restructuring or removal of key management.
- Appointment of a supervisor or manager to run company operations.
- Revocation of the company's operating licence.

Criminal liability
Section 69 provides that any director, officer or employee who knowingly participates in an offence under the Act is personally liable to prosecution and, on conviction, to a fine of not less than N500,000 or imprisonment for not less than three years, or both.

SECTION 3 — REGULATORY DISPUTE RESOLUTION
Where SUNU disputes a NAICOM ruling or penalty:
1. File a formal written objection with the Commissioner for Insurance within 21 days of the ruling.
2. If unresolved at NAICOM level, refer to the Insurance Appeals Tribunal established under Section 46 of the Act.
3. Further appeal lies to the Federal High Court.

The Legal department must manage all regulatory disputes and must brief the Board within 48 hours of receiving any enforcement notice.

SECTION 4 — ONGOING MONITORING OBLIGATIONS FOR THE LEGAL TEAM
a) Regulatory horizon scanning: Monitor NAICOM circulars, Federal Government gazette notices and court decisions affecting the insurance sector and brief the business within five working days of any material development.

b) Litigation register: Maintain a live register of all claims, disputes and regulatory matters. Update the CFO monthly with the aggregate contingent liability.

c) Licence compliance: Track renewal dates for all NAICOM, SEC and other regulatory licences held by the company and initiate renewals at least 60 days before expiry.

d) Legal holds: Issue and manage legal holds to preserve documents and electronic records whenever litigation or regulatory investigation is pending or reasonably anticipated.

e) Board reporting: Provide the Board with a quarterly regulatory and litigation update.

SECTION 5 — STAFF OBLIGATIONS
All Legal staff must:
1. Immediately escalate any communication received from NAICOM, a court or any regulatory authority to the Head of Legal.
2. Never respond to a regulatory authority without authorisation from the Head of Legal or General Counsel.
3. Treat all regulatory correspondence as confidential and privileged unless otherwise directed.
4. Maintain current knowledge of Nigerian insurance law and NAICOM's latest circulars.

I confirm I have read, understood and will act in accordance with these enforcement and penalty provisions in my work in the Legal department.`,
  await deptAreaId("Legal"),
  proceduresTypeId,
);

// ── done ───────────────────────────────────────────────────────────────────

await close();
console.log("\n── Done ─────────────────────────────────────────────────────");
console.log("All 7 regulatory documents seeded with requiresAttestation = true.");
console.log("Two are in the Common area (visible to all staff).");
console.log("Five are in department areas: Claims, Compliance, Finance, Underwriting, Legal.");
