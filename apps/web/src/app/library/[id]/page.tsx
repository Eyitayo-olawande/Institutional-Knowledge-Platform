import { canPersonSeeItem, canSeeArea, completeModule, countAttempts, getAssessmentForItem, getAttemptResults, getAttestation, getItemAccessRules, getLatestPassedAttempt, getLibraryItem, getModule, getOutstandingChangeAlertForItem, hasOutstandingChangeAlerts, hasViewedAllModuleItems, itemFiles, listAreas, listLibraryItems, listModuleItems, listStructure, personByUserId, recordItemView } from "@mantle/db/tenant";
import { needsConversion } from "@mantle/documents/convert";
import { ACCEPT_ATTR } from "@mantle/platform/files";
import { can } from "@mantle/platform/identity";
import { Badge, Button, buttonStyle, Card } from "@mantle/ui";
import Link from "next/link";
import { notFound } from "next/navigation";
import { t } from "../../../i18n.ts";
import { requireFeature, requirePermission, viewerAreas } from "../../../server/session.ts";
import { AppShell } from "../../_components/AppShell.tsx";
import { submitAssessmentAction } from "../../actions.ts";
import { acknowledgeChangeAlert, attestItem, deleteItemFile, placeLibraryItem, publishItem, retireLibraryItem, saveItemDraft, setAttestationRequired, setItemAccess, uploadItemFile } from "../actions.ts";
import { areaChoices, areaName } from "../areas.ts";
import { PlacementFields } from "../PlacementFields.tsx";
import { ViewerActionsClient } from "../ViewerActionsClient.tsx";
import { ViewerStageClient } from "../ViewerStageClient.tsx";

const FILE_ERRORS = new Set(["empty", "too_many", "too_large", "type_not_allowed", "content_mismatch", "infected"]);

function youtubeEmbedUrl(url: string): string | null {
  const match = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([A-Za-z0-9_-]{11})/);
  if (match?.[1]) return `https://www.youtube.com/embed/${match[1]}`;
  return null;
}

function fileTypeAbbr(contentType: string): string {
  if (contentType === "application/pdf") return "PDF";
  if (contentType.includes("wordprocessingml") || contentType.includes("msword")) return "DOC";
  if (contentType.includes("spreadsheetml") || contentType.includes("excel")) return "XLS";
  if (contentType.includes("presentationml") || contentType === "application/vnd.ms-powerpoint") return "PPT";
  if (contentType.startsWith("image/")) return "IMG";
  if (contentType === "video/mp4") return "MP4";
  return "FILE";
}

export default async function Item({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string; published?: string; error?: string; placed?: string; file_added?: string; file_error?: string; file_removed?: string; file?: string; moduleId?: string; attempt?: string; completed?: string; cert?: string }>;
}) {
  const ctx = await requirePermission("library.view");
  const { tenant, db, roles } = ctx;
  await requireFeature(tenant, "knowledge_library");
  const { id } = await params;
  const { saved, published, error, placed, file_added: fileAdded, file_error: fileError, file_removed: fileRemoved, file: fileParam, moduleId, attempt: attemptId, completed, cert } = await searchParams;
  const found = /^[0-9a-f-]{36}$/.test(id) ? await getLibraryItem(db, id) : null;
  const editor = can(roles, "library.edit");
  const visible = await viewerAreas(ctx);

  // Module items are fetched early so the area check can be bypassed when a
  // learner arrives via My Learning — the path assignment is their authorisation
  // to view items in areas they don't otherwise have general access to.
  const moduleItems = moduleId && /^[0-9a-f-]{36}$/.test(moduleId)
    ? await listModuleItems(db, moduleId)
    : [];
  const itemIsInModule = moduleItems.some((mi) => mi.id === id);

  // An item in an area the viewer cannot see does not exist for them —
  // unless they arrived via a module that contains the item.
  if (
    !found ||
    (!canSeeArea(visible, found.item.areaId) && !itemIsInModule) ||
    (!editor && !found.published) ||
    (!editor && found.item.status === "retired") ||
    (!editor && found.item.assessmentOnly && !moduleId)
  ) notFound();
  const { item, draft, versions } = found;
  const { areas, types } = await areaChoices(db, visible);
  // If the item is accessible via a module that bypasses area visibility, its area may
  // not be in the filtered list. Fall back to a full lookup so Document Details still render.
  const area = areas.find((a) => a.id === item.areaId)
    ?? (item.areaId && itemIsInModule ? (await listAreas(db)).find((a) => a.id === item.areaId) : undefined);
  const type = types.find((ty) => ty.id === item.contentTypeId);
  const current = draft ?? found.published;
  const attachments = await itemFiles(db, item.id);

  // Item-level visibility check for non-editors. If the item's visibility
  // is narrower than the area, check the person's access rules.
  const { user: ctxUser } = ctx;
  const viewerPersonForAccess = !editor ? await personByUserId(db, ctxUser.id) : null;
  if (!editor && viewerPersonForAccess && item.visibility !== "area") {
    const canSee = await canPersonSeeItem(db, item.id, {
      id: viewerPersonForAccess.id,
      roleLevelId: viewerPersonForAccess.roleLevelId ?? null,
    });
    if (!canSee) notFound();
  }

  // Editor-only: access rules and role levels for the access control panel.
  const accessRules = editor ? await getItemAccessRules(db, item.id) : [];
  const roleLevelOptions = editor ? await listStructure(db, "role_level") : [];

  const relatedItems = item.areaId
    ? (await listLibraryItems(db, { publishedOnly: true, areas: visible, areaId: item.areaId }))
        .filter((r) => r.id !== item.id)
        .slice(0, 4)
    : [];

  const selectedFile = attachments.find((f) => f.id === fileParam) ?? attachments[0] ?? null;
  const lastUpdated = found.published?.publishedAt
    ? new Date(found.published.publishedAt).toISOString().slice(0, 10)
    : null;

  // Module navigation — moduleItems already fetched above for the area bypass.
  const moduleIdx = moduleItems.findIndex((mi) => mi.id === id);
  const prevModuleItem = moduleIdx > 0 ? moduleItems[moduleIdx - 1] ?? null : null;
  const nextModuleItem = moduleIdx >= 0 && moduleIdx < moduleItems.length - 1
    ? moduleItems[moduleIdx + 1] ?? null
    : null;
  const isLastModuleItem = moduleIdx >= 0 && moduleIdx === moduleItems.length - 1;

  // Assessment (Gate 2) — check if this item has a knowledge check attached.
  // Always fetched: editors see the admin panel; learners get the quiz when moduleId is set.
  const assessment = await getAssessmentForItem(db, item.id);
  const isAssessmentItem = item.assessmentOnly && !!assessment && !!moduleId;

  // Compute viewer's person record once; used for view recording, gate checks,
  // and attestation. Always fetched for non-editors.
  const { user: viewer } = ctx;
  const viewerPerson = !editor ? await personByUserId(db, viewer.id) : null;
  const moduleRecord = moduleId && /^[0-9a-f-]{36}$/.test(moduleId) ? await getModule(db, moduleId) : null;

  // For content items (not assessments): record a view so Gate 1 can be evaluated.
  // Assessment items record their own view in submitAssessmentAction on submission.
  if (moduleId && !isAssessmentItem && viewerPerson) {
    await recordItemView(db, viewerPerson.id, moduleId, item.id, `user:${viewer.id}`);
    // Auto-complete the module when the last content item is viewed and all content is seen.
    if (isLastModuleItem) {
      const gate1 = await hasViewedAllModuleItems(db, viewerPerson.id, moduleId);
      if (gate1) await completeModule(db, viewerPerson.id, moduleId, `user:${viewer.id}`);
    }
  }

  // Gate 1 pre-check: has this person viewed all content items in the module?
  // Used to show a warning on the quiz page when earlier items are unread.
  const gate1Met = isAssessmentItem && viewerPerson
    ? await hasViewedAllModuleItems(db, viewerPerson.id, moduleId!)
    : true;

  // Gate 1.5 — change alert banner: shown when a person re-reads a content
  // item that has been updated and they have an unacknowledged alert row.
  const outstandingAlert = moduleId && viewerPerson && !isAssessmentItem
    ? await getOutstandingChangeAlertForItem(db, viewerPerson.id, item.id)
    : null;



  // Attestation — shown when item.requiresAttestation is true and the person
  // has not yet attested to the current published version. Shown for all
  // non-editors with a person record, with or without a module context.
  const attestationOutstanding = !editor && item.requiresAttestation && found.published && viewerPerson
    ? (await getAttestation(db, viewerPerson.id, item.id, found.published.version)) === null
    : false;

  // If ?attempt= is present, load prior results to show the feedback panel.
  const attemptResults =
    attemptId && /^[0-9a-f-]{36}$/.test(attemptId)
      ? await getAttemptResults(db, attemptId)
      : null;

  // Count how many attempts this person has made for this assessment+module.
  // Used to show "Attempt N" in the results banner and intro.
  const attemptNum = isAssessmentItem && viewerPerson && assessment
    ? await countAttempts(db, viewerPerson.id, assessment.id, moduleId!)
    : null;

  // Lock the knowledge check once passed — unless the content item was updated
  // after the pass (new publishedAt > submittedAt), in which case re-attestation
  // is needed and the learner should retake.
  const latestPassedAttempt = isAssessmentItem && viewerPerson && assessment && !attemptResults
    ? await getLatestPassedAttempt(db, viewerPerson.id, assessment.id, moduleId!)
    : null;
  const contentUpdatedSincePass = latestPassedAttempt && found.published?.publishedAt
    ? new Date(found.published.publishedAt) > latestPassedAttempt.submittedAt
    : false;
  const assessmentLocked = !!(latestPassedAttempt && !contentUpdatedSincePass);

  return (
    <AppShell ctx={ctx} active="library">
      <p className="crumb"><Link href="/library">{t("library.back")}</Link></p>
      <div className="page-head">
        <div style={{ flex: 1, minWidth: 0 }}>
          <h1>{item.title}</h1>
          <div className="row">
            {found.published ? (
              <Badge tone="success">{t("library.published_version", { version: found.published.version })}</Badge>
            ) : (
              <Badge tone="neutral">{t("library.statuses.draft")}</Badge>
            )}
            {area ? <Badge tone="brand">{areaName(area)}</Badge> : null}
            {type ? <Badge tone="info">{type.label}</Badge> : null}
            {item.reviewDate ? <span className="muted">{t("library.review_by", { date: item.reviewDate })}</span> : null}
          </div>
        </div>
        <ViewerActionsClient hasFile={!!selectedFile} />
      </div>

      {saved ? <div className="alert alert-success" role="status"><p>{t("library.saved")}</p></div> : null}
      {published ? <div className="alert alert-success" role="status"><p>{t("library.published_now")}</p></div> : null}
      {placed ? <div className="alert alert-success" role="status"><p>{t("library.areas.placed")}</p></div> : null}
      {error ? (
        <div className="alert alert-danger" role="alert"><p>{t(`library.errors.${error === "no_draft" || error === "placement" ? error : "missing"}`)}</p></div>
      ) : null}
      {editor && item.needsAreaReview ? <div className="alert alert-info" role="status"><p>{t("library.areas.review_prompt")}</p></div> : null}
      {fileAdded ? <div className="alert alert-success" role="status"><p>{t("library.files.added", { count: Number(fileAdded) || 1 })}</p></div> : null}
      {fileRemoved ? <div className="alert alert-success" role="status"><p>{t("library.files.removed")}</p></div> : null}
      {fileError && FILE_ERRORS.has(fileError) ? (
        <div className="alert alert-danger" role="alert"><p>{t(`library.files.errors.${fileError}`)}</p></div>
      ) : null}

      {outstandingAlert ? (
        <div className={`change-alert-banner change-alert-banner--${outstandingAlert.classification}`} role="alert">
          <div className="change-alert-banner-body">
            <span className="change-alert-badge">{t(`library.change_alert_badge_${outstandingAlert.classification}`)}</span>
            <p className="change-alert-banner-heading">{t("library.change_alert_banner_heading")}</p>
            {outstandingAlert.description ? (
              <p className="change-alert-banner-desc">{outstandingAlert.description}</p>
            ) : null}
          </div>
          <form action={acknowledgeChangeAlert} className="change-alert-banner-form">
            <input type="hidden" name="acknowledgementId" value={outstandingAlert.acknowledgementId} />
            <input type="hidden" name="itemId" value={item.id} />
            {moduleId ? <input type="hidden" name="moduleId" value={moduleId} /> : null}
            <button type="submit" className="change-alert-ack-btn">{t("library.change_alert_ack_btn")}</button>
          </form>
        </div>
      ) : null}

      {attestationOutstanding && found.published ? (
        <div className="change-alert-banner change-alert-banner--important" role="alert">
          <div className="change-alert-banner-body">
            <span className="change-alert-badge">Attestation Required</span>
            <p className="change-alert-banner-heading">Please read this document carefully and confirm you have understood it.</p>
          </div>
          <form action={attestItem} className="change-alert-banner-form">
            <input type="hidden" name="id" value={item.id} />
            <input type="hidden" name="version" value={found.published.version} />
            {moduleId ? <input type="hidden" name="moduleId" value={moduleId} /> : null}
            <button type="submit" className="change-alert-ack-btn">I confirm I have read and understood this document</button>
          </form>
        </div>
      ) : null}

      <div className="lib-item-viewer">
        {/* Main: document viewer (PDF gets its own thumbs + toolbar; others get the stage wrapper) */}
        <ViewerStageClient
          fileUrl={canSeeArea(visible, item.areaId) && selectedFile ? `/files/${selectedFile.id}` : null}
          contentType={selectedFile?.contentType ?? null}
          fileName={selectedFile?.name ?? ""}
          conversionFailed={!!(selectedFile && needsConversion(selectedFile.contentType) && selectedFile.conversionStatus !== "ready")}
          itemTitle={item.title}
        >
          {/* Prose body or assessment quiz */}
          <div className="lib-item-stage-prose">
            {isAssessmentItem && assessment && moduleId ? (
              attemptResults ? (
                // Results panel — shown after submission
                <div className="quiz-results">
                  <div className={`quiz-results-banner ${attemptResults.passed ? "quiz-results-banner--pass" : "quiz-results-banner--fail"}`}>
                    {attemptNum ? (
                      <div className="quiz-results-attempt">{t("learning.quiz_attempt_number", { n: String(attemptNum) })}</div>
                    ) : null}
                    <div className="quiz-results-score">{attemptResults.score}%</div>
                    <div className="quiz-results-verdict">
                      {attemptResults.passed
                        ? viewerPerson
                          ? t("learning.quiz_passed_named", { name: viewerPerson.fullName })
                          : t("learning.quiz_passed")
                        : attemptResults.score < 50
                          ? t("learning.quiz_failed_low")
                          : attemptResults.score < 70
                            ? t("learning.quiz_failed_mid")
                            : t("learning.quiz_failed_near")}
                    </div>
                    {moduleRecord ? (
                      <div className="quiz-results-module">{t("learning.quiz_module_label")}: {moduleRecord.title}</div>
                    ) : null}
                    <div className="quiz-results-tally">
                      {t("learning.quiz_tally", { correct: String(attemptResults.correct), total: String(attemptResults.total) })}
                    </div>
                  </div>
                  {!attemptResults.passed ? (
                    <p className="quiz-results-retry-hint">{t("learning.quiz_retry_hint", { score: String(assessment.passingScore) })}</p>
                  ) : !attemptResults.gate1Satisfied ? (
                    <p className="quiz-results-retry-hint">{t("learning.quiz_gate1_pending")}</p>
                  ) : completed ? (
                    <div className="quiz-continue-row">
                      {cert ? (
                        <Link href={`/certificate/${cert}`} className="quiz-cert-btn">
                          {t("learning.quiz_cert_earned")}
                        </Link>
                      ) : null}
                      <Link href="/my-learning?completed=1" className="quiz-continue-btn">{t("learning.quiz_continue")}</Link>
                    </div>
                  ) : null}
                  <div className="quiz-review">
                    {attemptResults.responses.map((r, i) => (
                      <div key={r.questionId} className={`quiz-review-item ${r.isCorrect ? "quiz-review-item--correct" : "quiz-review-item--wrong"}`}>
                        <div className="quiz-review-q">{i + 1}. {r.questionText}</div>
                        <div className="quiz-review-your">
                          {t("learning.quiz_your_answer")}: <strong>{r.chosenOptionText}</strong>
                          {r.isCorrect ? " ✓" : " ✗"}
                        </div>
                        {!r.isCorrect ? (
                          <div className="quiz-review-correct">
                            {t("learning.quiz_correct_answer")}: <strong>{r.correctOptionText}</strong>
                          </div>
                        ) : null}
                      </div>
                    ))}
                  </div>
                  {!attemptResults.passed ? (
                    <form action={submitAssessmentAction} className="quiz-retry-form">
                      <input type="hidden" name="assessmentId" value={assessment.id} />
                      <input type="hidden" name="moduleId" value={moduleId} />
                      <input type="hidden" name="itemId" value={item.id} />
                      {assessment.questions.map((q) => (
                        <div key={q.id} className="quiz-question">
                          <div className="quiz-question-text">{q.questionText}</div>
                          <div className="quiz-options">
                            {q.options.map((o) => (
                              <label key={o.id} className="quiz-option">
                                <input type="radio" name={`response_${q.id}`} value={o.id} required />
                                <span>{o.optionText}</span>
                              </label>
                            ))}
                          </div>
                        </div>
                      ))}
                      <button type="submit" className="quiz-submit-btn">
                        {t("learning.quiz_submit")}
                      </button>
                    </form>
                  ) : null}
                </div>
              ) : assessmentLocked ? (
                // Locked — learner already passed and content has not changed
                <div className="quiz-locked">
                  <div className="quiz-locked-icon" aria-hidden="true">✓</div>
                  <p className="quiz-locked-title">{t("learning.quiz_already_passed")}</p>
                  <p className="quiz-locked-body">{t("learning.quiz_already_passed_hint")}</p>
                  <Link
                    href={`/library/${item.id}?moduleId=${moduleId}&attempt=${latestPassedAttempt!.id}`}
                    className="quiz-locked-results-link"
                  >
                    {t("learning.quiz_view_results")}
                  </Link>
                </div>
              ) : (
                // Fresh quiz form
                <form action={submitAssessmentAction} className="quiz-form">
                  {!gate1Met ? (
                    <div className="quiz-gate1-warning">{t("learning.quiz_gate1_warning")}</div>
                  ) : null}
                  {contentUpdatedSincePass ? (
                    <div className="quiz-updated-notice">{t("learning.quiz_content_updated")}</div>
                  ) : null}
                  {attemptNum !== null && attemptNum > 0 ? (
                    <p className="quiz-attempt-label">{t("learning.quiz_attempt_number", { n: String(attemptNum + 1) })}</p>
                  ) : null}
                  <p className="quiz-intro">{t("learning.quiz_intro", { passing: String(assessment.passingScore) })}</p>
                  <input type="hidden" name="assessmentId" value={assessment.id} />
                  <input type="hidden" name="moduleId" value={moduleId} />
                  <input type="hidden" name="itemId" value={item.id} />
                  {assessment.questions.map((q, i) => (
                    <div key={q.id} className="quiz-question">
                      <div className="quiz-question-text">{i + 1}. {q.questionText}</div>
                      <div className="quiz-options">
                        {q.options.map((o) => (
                          <label key={o.id} className="quiz-option">
                            <input type="radio" name={`response_${q.id}`} value={o.id} required />
                            <span>{o.optionText}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                  ))}
                  <button type="submit" className="quiz-submit-btn">
                    {t("learning.quiz_submit")}
                  </button>
                </form>
              )
            ) : (
              <>
                {item.videoUrl ? (() => {
                  const embedUrl = youtubeEmbedUrl(item.videoUrl);
                  return embedUrl ? (
                    <div className="lib-item-video-wrap">
                      <iframe
                        src={embedUrl}
                        title={item.title}
                        allowFullScreen
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      />
                    </div>
                  ) : (
                    <div className="lib-item-video-external">
                      <a href={item.videoUrl} target="_blank" rel="noopener noreferrer" className="btn btn-secondary">
                        {t("library.viewer.watch_video")}
                      </a>
                    </div>
                  );
                })() : null}
                {found.published ? (
                  <div className="prose">{found.published.body}</div>
                ) : (
                  <p className="sub">{t("library.not_published")}</p>
                )}
              </>
            )}
          </div>
        </ViewerStageClient>

        {/* Right: document details + files + related resources */}
        <div className="lib-item-info">
          <div className="lib-item-info-panel">
            <h2>{t("library.viewer.details_heading")}</h2>
            {type ? (
              <div className="lib-item-meta-row">
                <span className="lib-item-meta-label">{t("library.viewer.content_type_label")}</span>
                <span className="lib-item-meta-value">{type.label}</span>
              </div>
            ) : null}
            {area ? (
              <div className="lib-item-meta-row">
                <span className="lib-item-meta-label">{t("library.viewer.department_label")}</span>
                <span className="lib-item-meta-value">{areaName(area)}</span>
              </div>
            ) : null}
            {found.published ? (
              <div className="lib-item-meta-row">
                <span className="lib-item-meta-label">{t("library.viewer.version_label")}</span>
                <span className="lib-item-meta-value">{found.published.version}</span>
              </div>
            ) : null}
            {lastUpdated ? (
              <div className="lib-item-meta-row">
                <span className="lib-item-meta-label">{t("library.viewer.last_updated_label")}</span>
                <span className="lib-item-meta-value">{lastUpdated}</span>
              </div>
            ) : null}
            <div className="lib-item-meta-row">
              <span className="lib-item-meta-label">{t("library.viewer.status_label")}</span>
              <span className="lib-item-meta-value">
                {found.published ? (
                  <Badge tone="success">{t("library.statuses.published")}</Badge>
                ) : (
                  <Badge tone="neutral">{t("library.statuses.draft")}</Badge>
                )}
              </span>
            </div>
            {attachments.length > 0 ? (
              <div style={{ marginTop: 12 }}>
                <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.07em", textTransform: "uppercase", color: "var(--mantle-color-text_muted)", marginBottom: 6 }}>{t("library.viewer.files_heading", { count: attachments.length })}</div>
                {attachments.map((f) => (
                  <Link key={f.id} href={`?file=${f.id}`} className={`lib-item-file-row${selectedFile?.id === f.id ? " active" : ""}`}>
                    <div className="lib-item-file-icon">{fileTypeAbbr(f.contentType)}</div>
                    <div className="lib-item-file-info">
                      <div className="lib-item-file-name">{f.name}</div>
                      <div className="lib-item-file-size">{t("library.files.size", { kb: Math.max(1, Math.round(f.size / 1024)) })}</div>
                    </div>
                  </Link>
                ))}
              </div>
            ) : null}
          </div>

          {relatedItems.length > 0 ? (
            <div className="lib-item-info-panel">
              <h2>{t("library.viewer.related_heading")}</h2>
              {relatedItems.map((r) => (
                <Link key={r.id} href={`/library/${r.id}`} className="lib-item-related-row">
                  <div className={`lib-item-related-icon lib-item-related-icon--${r.typeLabel.toLowerCase().replace(/[^a-z]/g, "")}`}>{r.typeLabel.slice(0, 3).toUpperCase()}</div>
                  <div>
                    <div className="lib-item-related-title">{r.title}</div>
                    {area ? <div className="lib-item-related-meta">{areaName(area)} · {r.typeLabel}</div> : null}
                  </div>
                </Link>
              ))}
            </div>
          ) : null}
        </div>
      </div>

      {/* Module navigation — shown when arriving from My Learning */}
      {moduleId && moduleItems.length > 0 ? (
        <div className="lib-module-nav">
          <div className="lib-module-nav-inner">
            <div className="lib-module-nav-left">
              <Link href="/my-learning" className="lib-module-nav-back">
                ← {t("learning.back_to_learning")}
              </Link>
              {moduleIdx >= 0 ? (
                <span className="lib-module-nav-counter">
                  {t("learning.item_of_total", { n: String(moduleIdx + 1), total: String(moduleItems.length) })}
                </span>
              ) : null}
            </div>
            <div className="lib-module-nav-actions">
              {prevModuleItem ? (
                <Link
                  href={`/library/${prevModuleItem.id}?moduleId=${moduleId}`}
                  className="my-module-action-btn"
                >
                  ← {t("learning.action_prev")}
                </Link>
              ) : null}
              {nextModuleItem ? (
                <Link
                  href={`/library/${nextModuleItem.id}?moduleId=${moduleId}`}
                  className="my-module-action-btn primary"
                >
                  {nextModuleItem.assessmentOnly
                    ? t("learning.quiz_knowledge_check")
                    : `${t("learning.action_next")}: ${nextModuleItem.title}`} →
                </Link>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

      {/* Admin editor forms — below viewer */}
      {editor && current ? (
        <div className="stack" style={{ marginTop: 20 }}>
          <Card>
            <h2>{draft ? t("library.draft_heading", { version: draft.version }) : t("library.edit_heading")}</h2>
            <form action={saveItemDraft}>
              <input type="hidden" name="id" value={item.id} />
              <label className="field">
                {t("library.fields.title")}
                <input className="input" name="title" defaultValue={item.title} required />
              </label>
              <label className="field">
                {t("library.fields.body")}
                <textarea className="input" name="body" defaultValue={current.body} required rows={12} />
              </label>
              <label className="field">
                {t("library.fields.video_url")}
                <input className="input" name="videoUrl" type="url" defaultValue={item.videoUrl ?? ""} placeholder="https://www.youtube.com/watch?v=..." />
              </label>
              <label className="field">
                {t("library.fields.change_note")}
                <input className="input" name="changeNote" defaultValue={draft?.changeNote ?? ""} />
              </label>
              <label className="field">
                {t("library.fields.review_date")}
                <input className="input" name="reviewDate" type="date" defaultValue={item.reviewDate ?? ""} />
              </label>
              <Button type="submit" variant="secondary">{t("library.save_draft")}</Button>
            </form>
            {draft ? (
              <form action={publishItem} style={{ marginTop: 12 }}>
                <input type="hidden" name="id" value={item.id} />
                {found.published ? (
                  <>
                    <p style={{ marginBottom: 10, fontSize: 13, color: "var(--mantle-color-text_muted)" }}>
                      {t("library.publish_update_intro")}
                    </p>
                    <label className="field">
                      {t("library.publish_classification_label")}
                      <select className="input" name="changeClassification" required>
                        <option value="minor">{t("library.publish_classification_minor")}</option>
                        <option value="important">{t("library.publish_classification_important")}</option>
                        <option value="critical">{t("library.publish_classification_critical")}</option>
                      </select>
                    </label>
                    <label className="field">
                      {t("library.publish_description_label")}
                      <textarea className="input" name="changeDescription" rows={3} placeholder={t("library.publish_description_placeholder")} />
                    </label>
                  </>
                ) : null}
                <Button type="submit">{t("library.publish", { version: draft.version })}</Button>
              </form>
            ) : null}
          </Card>
          <Card>
            <h2>{t("library.areas.place_heading")}</h2>
            <form action={placeLibraryItem}>
              <input type="hidden" name="id" value={item.id} />
              <PlacementFields areas={areas} types={types} areaId={item.areaId} contentTypeId={item.contentTypeId} />
              <Button type="submit" variant="secondary">{t(item.needsAreaReview ? "library.areas.confirm" : "library.areas.move")}</Button>
            </form>
          </Card>
          <Card>
            <h2>Access Control</h2>
            <p className="sub" style={{ marginBottom: 12 }}>
              Set who can see this item within its area. The default is all staff with area access.
            </p>
            <form action={setItemAccess}>
              <input type="hidden" name="id" value={item.id} />
              <label className="field">
                Visibility
                <select className="input" name="visibility" defaultValue={item.visibility}>
                  <option value="area">All staff in this area</option>
                  <option value="role_level">Restricted by role level</option>
                  <option value="restricted">Specific people only</option>
                </select>
              </label>
              {item.visibility === "role_level" && roleLevelOptions.length > 0 ? (
                <div style={{ marginBottom: 12 }}>
                  <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 6 }}>Allowed role levels</div>
                  {roleLevelOptions.map((rl) => (
                    <label key={rl.id} style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                      <input
                        type="checkbox"
                        name="refId"
                        value={rl.id}
                        defaultChecked={accessRules.some((r) => r.kind === "role_level" && r.refId === rl.id)}
                      />
                      {rl.name}
                    </label>
                  ))}
                </div>
              ) : null}
              {item.visibility === "restricted" ? (
                <div style={{ marginBottom: 12 }}>
                  <label className="field">
                    Allowed person IDs (one UUID per line)
                    <textarea
                      className="input"
                      name="refIdBlock"
                      rows={4}
                      placeholder="Paste person UUIDs here, one per line"
                      defaultValue={accessRules.filter((r) => r.kind === "person").map((r) => r.refId).join("\n")}
                    />
                  </label>
                  <p className="sub" style={{ fontSize: 12 }}>Find person IDs on the People admin page.</p>
                </div>
              ) : null}
              <Button type="submit" variant="secondary">Save Access Rules</Button>
            </form>
          </Card>
          <Card>
            <h2>Read and Understand Attestation</h2>
            <p className="sub" style={{ marginBottom: 12 }}>
              When enabled, staff must formally confirm they have read and understood this document before progressing.
            </p>
            <form action={setAttestationRequired}>
              <input type="hidden" name="id" value={item.id} />
              <label style={{ display: "flex", alignItems: "center", gap: 10, cursor: "pointer" }}>
                <input
                  type="hidden"
                  name="requiresAttestation"
                  value={item.requiresAttestation ? "false" : "true"}
                />
                <Button type="submit" variant="secondary">
                  {item.requiresAttestation ? "Disable attestation requirement" : "Enable attestation requirement"}
                </Button>
              </label>
              {item.requiresAttestation ? (
                <p style={{ marginTop: 8, fontSize: 13, color: "var(--mantle-color-text_success)" }}>
                  Attestation is currently required. Staff will see a confirmation banner.
                </p>
              ) : null}
            </form>
            {item.requiresAttestation ? (
              <div style={{ marginTop: 12 }}>
                <Link href={`/admin/attestations?item=${item.id}`} className="btn-link">
                  View attestation report
                </Link>
              </div>
            ) : null}
          </Card>
          <Card>
            <h2>{t("library.files.heading")}</h2>
            {attachments.length > 0 ? (
              <div style={{ marginBottom: 16 }}>
                {attachments.map((f) => (
                  <div key={f.id} className="lib-item-file-row" style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <div className="lib-item-file-icon">{fileTypeAbbr(f.contentType)}</div>
                    <div className="lib-item-file-info" style={{ flex: 1 }}>
                      <div className="lib-item-file-name">{f.name}</div>
                      <div className="lib-item-file-size">{t("library.files.size", { kb: Math.max(1, Math.round(f.size / 1024)) })}</div>
                    </div>
                    <form action={deleteItemFile}>
                      <input type="hidden" name="id" value={item.id} />
                      <input type="hidden" name="fileId" value={f.id} />
                      <button type="submit" className="btn-link btn-link--danger" style={{ fontSize: 12 }}>
                        {t("library.files.remove")}
                      </button>
                    </form>
                  </div>
                ))}
              </div>
            ) : null}
            <form action={uploadItemFile}>
              <input type="hidden" name="id" value={item.id} />
              <label className="field">
                {t("library.files.add")}
                <input className="input" type="file" name="file" multiple required accept={ACCEPT_ATTR} />
              </label>
              <Button type="submit" variant="secondary">{t("library.files.upload")}</Button>
            </form>
          </Card>
          <Card>
            <h2>{t("library.history")}</h2>
            <ul className="list">
              {versions.map((v) => (
                <li key={v.id}>
                  <div className="grow">
                    {t(v.publishedAt ? "library.history_published" : "library.history_draft", { version: v.version, note: v.changeNote ?? "" })}
                  </div>
                  <Badge tone={v.publishedAt ? "success" : "neutral"}>{t(v.publishedAt ? "library.statuses.published" : "library.statuses.draft")}</Badge>
                </li>
              ))}
            </ul>
          </Card>
          {item.status !== "retired" ? (
            <Card>
              <h2>{t("library.retire.heading")}</h2>
              <p className="sub" style={{ marginBottom: 12 }}>{t("library.retire.warning")}</p>
              <form action={retireLibraryItem}>
                <input type="hidden" name="id" value={item.id} />
                <Button type="submit" variant="danger">{t("library.retire.button")}</Button>
              </form>
            </Card>
          ) : (
            <div className="alert alert-warning" role="status"><p>{t("library.retire.already_retired")}</p></div>
          )}
          {item.assessmentOnly ? (
            <Card>
              <h2>{t("library.assessment.heading")}</h2>
              {assessment ? (
                <div>
                  <div className="lib-item-meta-row">
                    <span className="lib-item-meta-label">{t("library.assessment.questions_label")}</span>
                    <span className="lib-item-meta-value">{assessment.questions.length}</span>
                  </div>
                  <div className="lib-item-meta-row">
                    <span className="lib-item-meta-label">{t("library.assessment.passing_label")}</span>
                    <span className="lib-item-meta-value">{assessment.passingScore}%</span>
                  </div>
                  <Link href={`/admin/library/${item.id}/assessment`} style={{ ...buttonStyle("secondary", "sm"), marginTop: 12 }}>Edit knowledge check</Link>
                </div>
              ) : (
                <div>
                  <p className="sub" style={{ marginBottom: 12 }}>{t("library.assessment.none")}</p>
                  <Link href={`/admin/library/${item.id}/assessment`} style={buttonStyle("primary", "sm")}>Create knowledge check</Link>
                </div>
              )}
            </Card>
          ) : null}
        </div>
      ) : null}
    </AppShell>
  );
}
