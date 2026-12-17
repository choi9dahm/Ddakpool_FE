"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiFetch, ApiError } from "@/lib/api-client";
import { getDdayLabel } from "@/lib/dday";
import { deriveDeadlineStatus } from "@/lib/deadlineStatus";
import { layout } from "@/lib/design-tokens";
import { jobPostingSchema, type Folder, type JobCardSummary, type JobPosting, type StructuredKeyword } from "@/lib/types";
import { InsightTab } from "./InsightTab";
import { OriginalTab, type PendingImage } from "./OriginalTab";
import { MemoTab } from "./MemoTab";
import { Modal, ModalButton } from "../ui/Modal";
import { SaveButton } from "../ui/SaveButton";
import { FolderPicker } from "../ui/FolderPicker";
import { AssetImage } from "../ui/AssetImage";
import { assets } from "@/lib/assets";

interface JobDetailModalProps {
  job: JobPosting | JobCardSummary;
  onClose: () => void;
  onUpdated: (job: JobPosting) => void;
  onDeleted: () => void;
  /** 저장 완료 후 모달이 닫힌 뒤 부모에서 POP-04 토스트 표시 */
  onSaved?: () => void;
}

type Tab = "insight" | "original" | "memo";

const TABS: { id: Tab; label: string }[] = [
  { id: "insight", label: "요약" },
  { id: "original", label: "원문" },
  { id: "memo", label: "메모" },
];

function withDerivedDeadline(job: JobPosting): JobPosting {
  const deadline_status = deriveDeadlineStatus(
    job.deadline_raw,
    job.deadline_date,
    job.deadline_status
  );
  if (deadline_status === job.deadline_status) return job;
  return { ...job, deadline_status };
}

function discardPending(pending: PendingImage[]) {
  for (const p of pending) URL.revokeObjectURL(p.previewUrl);
}

export function JobDetailModal({
  job,
  onClose,
  onUpdated,
  onDeleted,
  onSaved,
}: JobDetailModalProps) {
  const shellJob: JobPosting = "job_description" in job ? job : {
    ...job,
    job_description: "",
    qualifications: "",
    preferences: "",
    required_documents: "",
    application_method: "",
    raw_text: "",
    memo: "",
    job_posting_images: [],
  };
  const isDraft = !job.id;
  const [tab, setTab] = useState<Tab>("insight");
  const [form, setForm] = useState<JobPosting>(() => withDerivedDeadline(shellJob));
  const [dirty, setDirty] = useState(false);
  const [showLeave, setShowLeave] = useState(false);
  const [showDelete, setShowDelete] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [requiredFieldError, setRequiredFieldError] = useState(false);
  const [summaryConfirmOpen, setSummaryConfirmOpen] = useState(false);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [currentJob, setCurrentJob] = useState(shellJob);
  const [pendingImages, setPendingImages] = useState<PendingImage[]>([]);
  const [deletedImageIds, setDeletedImageIds] = useState<string[]>([]);
  const keywordApplyRef = useRef<(() => StructuredKeyword[] | null) | null>(null);
  // draft(수동 추가)의 첫 POST 성공 후 id를 담아둔다. 이미지 업로드 등 이후 단계가
  // 실패해 '저장하기'를 다시 눌러도 공고가 중복 생성되지 않게 하기 위함.
  const createdIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!isDraft) return;
    function handleBeforeUnload(e: BeforeUnloadEvent) {
      e.preventDefault();
    }
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [isDraft]);

  const { data: folders = [] } = useQuery({
    queryKey: ["folders"],
    queryFn: () => apiFetch<Folder[]>("/folders"),
  });

  const detailQuery = useQuery({
    queryKey: ["job", job.id],
    queryFn: async () => jobPostingSchema.parse(await apiFetch<unknown>(`/jobs/${job.id}`)),
    enabled: !isDraft && !("job_description" in job),
    staleTime: Infinity,
  });

  useEffect(() => {
    if (!detailQuery.data || dirty) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setForm(withDerivedDeadline(detailQuery.data));
    setCurrentJob(detailQuery.data);
  }, [detailQuery.data, dirty]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setForm(withDerivedDeadline(shellJob));
    setCurrentJob(shellJob);
    setDirty(false);
    discardPending(pendingImages);
    setPendingImages([]);
    setDeletedImageIds([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset only when job identity changes
  }, [job.id]);

  const registerKeywordApply = useCallback(
    (fn: () => StructuredKeyword[] | null) => {
      keywordApplyRef.current = fn;
    },
    []
  );

  function updateForm(updates: Partial<JobPosting>) {
    setForm((prev) => ({ ...prev, ...updates }));
    setDirty(true);
  }

  function handlePendingChange(
    pending: PendingImage[],
    deletedIds: string[]
  ) {
    setPendingImages(pending);
    setDeletedImageIds(deletedIds);
    setDirty(true);
  }

  async function handleSave() {
    if (saving) return;

    if (isDraft && (!form.company_name.trim() || !form.recruitment_field.trim())) {
      setTab("insight");
      setRequiredFieldError(true);
      return;
    }

    let formToSave = { ...form };
    const appliedKeywords = keywordApplyRef.current?.();
    if (appliedKeywords) {
      formToSave = { ...formToSave, competency_keywords: appliedKeywords };
      setForm(formToSave);
    }

    setSaving(true);
    try {
      const payload = {
        folder_id: formToSave.folder_id,
        company_name: formToSave.company_name,
        job_title: formToSave.job_title,
        recruitment_field: formToSave.recruitment_field,
        job_description: formToSave.job_description,
        qualifications: formToSave.qualifications,
        preferences: formToSave.preferences,
        industry: formToSave.industry,
        deadline_raw: formToSave.deadline_raw,
        deadline_date: formToSave.deadline_date,
        deadline_status: formToSave.deadline_status,
        required_documents: formToSave.required_documents,
        application_method: formToSave.application_method,
        raw_text: formToSave.raw_text,
        memo: formToSave.memo,
        competency_keywords: formToSave.competency_keywords,
      };

      // draft의 첫 POST가 이미 성공했는데 이미지 업로드 등에서 재시도되는 경우
      // 다시 POST하면 공고가 중복 생성된다 — 생성된 id가 있으면 그 뒤로는 PATCH.
      const targetId = createdIdRef.current ?? job.id;
      const saved =
        isDraft && !createdIdRef.current
          ? await apiFetch<JobPosting>("/jobs", {
              method: "POST",
              // source_url은 생성 시에만 받는다. PATCH로는 변경 불가(updateJobSchema에 없음).
              body: JSON.stringify({
                ...payload,
                source_url: formToSave.source_url || null,
              }),
            })
          : await apiFetch<JobPosting>(`/jobs/${targetId}`, {
              method: "PATCH",
              body: JSON.stringify(payload),
            });
      createdIdRef.current = saved.id;

      for (const id of deletedImageIds) {
        await apiFetch(`/jobs/${saved.id}/images/${id}`, { method: "DELETE" });
      }

      for (const pending of pendingImages) {
        const formData = new FormData();
        formData.append("file", pending.file);
        await apiFetch(`/jobs/${saved.id}/images`, {
          method: "POST",
          body: formData,
        });
      }

      discardPending(pendingImages);
      setPendingImages([]);
      setDeletedImageIds([]);

      const updated = await apiFetch<JobPosting>(`/jobs/${saved.id}`);
      setDirty(false);
      onUpdated(updated);
      onClose();
      onSaved?.();
    } catch (err) {
      // ApiError로만 걸러내면 네트워크/런타임 예외는 팝업도 없이 조용히 씹혀서
      // 버튼이 죽은 것처럼 보인다 (JobListPage.handleManualAdd에서 겪은 것과 같은 결함).
      console.error("job save failed:", err);
      if (err instanceof ApiError) {
        setSaveError(err.message);
      } else {
        setSaveError("인터넷 연결을 확인하고 다시 시도해 주세요.");
      }
    } finally {
      setSaving(false);
    }
  }

  function handleGenerateSummary() {
    if (!form.raw_text.trim()) return;
    setSummaryConfirmOpen(true);
  }

  async function confirmGenerateSummary() {
    setSummaryConfirmOpen(false);
    setSummaryLoading(true);
    try {
      const parsed = await apiFetch<JobPosting>("/jobs/parse-text", {
        method: "POST",
        body: JSON.stringify({ raw_text: form.raw_text }),
      });
      // allowlist — parse-text 응답엔 platform/source_url/parsing_status 등
      // draft 전용 필드도 섞여 있어 form에 그대로 스프레드하면 안 된다.
      updateForm({
        company_name: parsed.company_name,
        job_title: parsed.job_title,
        recruitment_field: parsed.recruitment_field,
        job_description: parsed.job_description,
        qualifications: parsed.qualifications,
        preferences: parsed.preferences,
        industry: parsed.industry,
        deadline_raw: parsed.deadline_raw,
        deadline_date: parsed.deadline_date,
        deadline_status: parsed.deadline_status,
        required_documents: parsed.required_documents,
        application_method: parsed.application_method,
        competency_keywords: parsed.competency_keywords,
      });
      setTab("insight");
    } catch (err) {
      console.error("summary generation failed:", err);
      setSummaryError(
        err instanceof ApiError
          ? err.message
          : "인터넷 연결을 확인하고 다시 시도해 주세요."
      );
    } finally {
      setSummaryLoading(false);
    }
  }

  async function handleDelete() {
    discardPending(pendingImages);
    await apiFetch(`/jobs/${job.id}`, { method: "DELETE" });
    setShowDelete(false);
    onDeleted();
  }

  function handleClose() {
    if (dirty || isDraft) {
      setShowLeave(true);
      return;
    }
    onClose();
  }

  function confirmLeave() {
    discardPending(pendingImages);
    setPendingImages([]);
    setDeletedImageIds([]);
    setShowLeave(false);
    onClose();
  }

  const dday = getDdayLabel(form.deadline_date, form.deadline_status);
  const displayTitle =
    form.recruitment_field || form.job_title || "모집 분야 미정";

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-2 md:p-4">
        <div className="absolute inset-0 bg-black/50" onClick={handleClose} />
        <div
          className="font-pretendard relative z-10 flex w-full max-w-[1152px] flex-col overflow-hidden rounded-2xl bg-white shadow-xl"
          style={{
            height: `min(${layout.detailModalHeight}px, calc(100dvh - 1rem))`,
          }}
        >
          <div className="flex h-[41px] shrink-0 items-center justify-end bg-dd-black px-5">
            <button
              type="button"
              onClick={handleClose}
              className="flex size-[23px] items-center justify-center"
              aria-label="닫기"
            >
              <AssetImage
                src={assets.iconDetailClose}
                alt=""
                width={23}
                height={23}
                placeholderClassName="bg-transparent"
              />
            </button>
          </div>

          <div className="relative flex shrink-0 items-start justify-between gap-2 overflow-visible px-[18px] pb-[15px] pt-[9px] md:items-center md:px-9 md:py-[15px]">
            <div className="min-w-0 flex-1">
              <div className="flex flex-col items-start gap-[5px] md:flex-row md:flex-wrap-reverse md:items-center md:gap-3">
                <h2 className="order-2 max-w-full text-[20px] font-extrabold leading-[1.5] tracking-[-0.22px] text-dd-black md:order-none md:text-[30px] md:tracking-[-0.33px]">
                  {displayTitle}
                </h2>
                <FolderPicker
                  folders={folders}
                  value={form.folder_id}
                  onChange={(id) => updateForm({ folder_id: id })}
                  wrapperClassName="relative order-1 shrink-0 md:order-none"
                />
              </div>
              <p className="mt-0.5 text-sm tracking-[-0.154px] text-dd-black">
                {form.company_name || "기업명 없음"}
              </p>
            </div>

            {dday.label && (
              <span
                className={`shrink-0 self-center text-[30px] font-semibold leading-[1.5] tracking-[-0.33px] md:pl-4 md:text-[36px] md:tracking-[-0.396px] ${
                  dday.urgent
                    ? "text-dd-error"
                    : dday.expired
                      ? "text-dd-gray-500"
                      : "text-dd-black"
                }`}
              >
                {dday.label}
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-end justify-center bg-white px-[18px] md:justify-start md:px-9">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`px-6 py-1.5 text-sm font-medium text-white transition ${
                  tab === t.id
                    ? "rounded-t-lg bg-dd-black"
                    : "rounded-t-lg bg-dd-gray-500"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            {detailQuery.isLoading ? (
              <div className="flex flex-1 items-center justify-center text-sm text-dd-gray-500">
                <span role="status">본문을 불러오는 중이에요.</span>
              </div>
            ) : detailQuery.isError ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-3 text-sm text-dd-gray-500">
                <p>인터넷 연결을 확인하고 다시 시도해 주세요.</p>
                <button type="button" className="font-semibold underline" onClick={() => void detailQuery.refetch()}>
                  다시 시도
                </button>
              </div>
            ) : (
              <>
                {tab === "insight" && (
                  <InsightTab
                    form={form}
                    onChange={updateForm}
                    onRegisterKeywordApply={registerKeywordApply}
                  />
                )}
                {tab === "original" && (
                  <OriginalTab
                    job={currentJob}
                    form={form}
                    onChange={updateForm}
                    pendingImages={pendingImages}
                    deletedImageIds={deletedImageIds}
                    onPendingChange={handlePendingChange}
                    onGenerateSummary={handleGenerateSummary}
                  />
                )}
                {tab === "memo" && <MemoTab form={form} onChange={updateForm} />}
              </>
            )}
          </div>

          <div className="flex shrink-0 flex-col gap-3 px-[21px] py-4 md:h-[66px] md:flex-row md:items-center md:justify-between md:gap-0 md:py-0">
            {form.source_url ? (
              <a
                href={form.source_url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex w-full items-center justify-center rounded-full border border-dd-black bg-white px-[31px] py-2 text-sm font-semibold tracking-[-0.154px] text-dd-black md:w-auto"
              >
                원본 공고 보러가기
              </a>
            ) : (
              <span className="hidden md:block" />
            )}

            <div className="flex w-full items-center justify-between gap-[5px] md:w-auto md:justify-end">
              {!isDraft && (
                <button
                  type="button"
                  onClick={() => setShowDelete(true)}
                  className="rounded-full bg-dd-black px-[31px] py-2 text-sm font-semibold tracking-[-0.154px] text-white"
                >
                  삭제
                </button>
              )}
              <SaveButton
                onClick={handleSave}
                disabled={(!dirty && !isDraft) || saving}
                saving={saving}
              />
            </div>
          </div>
        </div>
      </div>

      <Modal
        open={!!saveError}
        title="안내"
        onClose={() => setSaveError(null)}
        variant="error"
        actions={
          <ModalButton variant="outline" onClick={() => setSaveError(null)}>
            닫기
          </ModalButton>
        }
      >
        <p>수정한 내용을 저장하지 못했어요.</p>
        <p className="mt-1 text-sm text-dd-gray-500">{saveError}</p>
      </Modal>

      <Modal
        open={detailQuery.error instanceof ApiError && detailQuery.error.status === 404}
        title="안내"
        onClose={onDeleted}
        variant="error"
        actions={<ModalButton variant="outline" onClick={onDeleted}>닫기</ModalButton>}
      >
        <p>공고가 삭제되어 상세보기를 닫습니다.</p>
      </Modal>

      {summaryLoading && (
        <Modal open title="로딩 중" onClose={() => {}} variant="loading">
          <p>원문을 분석하고 있어요. 잠시만 기다려 주세요.</p>
        </Modal>
      )}

      <Modal
        open={summaryConfirmOpen}
        title="안내"
        onClose={() => setSummaryConfirmOpen(false)}
        variant="confirm-leave"
        actions={
          <>
            <ModalButton variant="danger" onClick={confirmGenerateSummary}>
              계속하기
            </ModalButton>
            <ModalButton
              variant="outline"
              onClick={() => setSummaryConfirmOpen(false)}
            >
              취소
            </ModalButton>
          </>
        }
      >
        <p>
          요약 탭의 현재 내용이 모두 사라지고, 원문을 다시 분석한 결과로
          채워져요. 계속할까요?
        </p>
      </Modal>

      <Modal
        open={!!summaryError}
        title="안내"
        onClose={() => setSummaryError(null)}
        variant="error"
        actions={
          <ModalButton variant="outline" onClick={() => setSummaryError(null)}>
            닫기
          </ModalButton>
        }
      >
        <p>요약을 생성하지 못했어요.</p>
        <p className="mt-1 text-sm text-dd-gray-500">{summaryError}</p>
      </Modal>

      <Modal
        open={requiredFieldError}
        title="안내"
        onClose={() => setRequiredFieldError(false)}
        variant="error"
        actions={
          <ModalButton
            variant="outline"
            onClick={() => setRequiredFieldError(false)}
          >
            닫기
          </ModalButton>
        }
      >
        <p>필수 입력 필드를 채워주세요.</p>
      </Modal>

      <Modal
        open={showLeave}
        title="안내"
        onClose={() => setShowLeave(false)}
        variant="confirm-leave"
        actions={
          <>
            <ModalButton variant="danger" onClick={confirmLeave}>
              나가기
            </ModalButton>
            <ModalButton variant="outline" onClick={() => setShowLeave(false)}>
              취소
            </ModalButton>
          </>
        }
      >
        <p>저장하지 않은 변경사항이 있어요. 나가시겠어요?</p>
      </Modal>

      <Modal
        open={showDelete}
        title="안내"
        onClose={() => setShowDelete(false)}
        variant="confirm-delete"
        actions={
          <>
            <ModalButton variant="danger" onClick={handleDelete}>
              삭제하기
            </ModalButton>
            <ModalButton variant="outline" onClick={() => setShowDelete(false)}>
              취소
            </ModalButton>
          </>
        }
      >
        <p>삭제하시겠어요?</p>
      </Modal>
    </>
  );
}
