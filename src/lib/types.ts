import { z } from "zod";

export type KeywordSourceSection = "자격요건" | "우대사항" | "기타";
export type KeywordSource = "llm" | "user";
export type DeadlineStatus = "always_open" | "closed" | null;

export interface StructuredKeyword {
  text: string;
  source_section: KeywordSourceSection;
  order: number;
  source: KeywordSource;
}

export interface Folder {
  id: string;
  user_id: string;
  name: string;
  slot: number;
  created_at: string;
  updated_at: string;
}

export interface JobPosting {
  id: string;
  user_id: string;
  source_url: string | null;
  platform: string;
  parsing_status: "success" | "partial" | "fail";
  parse_failure_reason: string | null;
  folder_id: string | null;
  company_name: string;
  job_title: string;
  recruitment_field: string;
  job_description: string;
  qualifications: string;
  preferences: string;
  industry: string;
  deadline_raw: string;
  deadline_date: string | null;
  deadline_status: DeadlineStatus;
  required_documents: string;
  application_method: string;
  raw_text: string;
  memo: string;
  competency_keywords: StructuredKeyword[];
  is_image_based?: boolean;
  saved_at: string;
  updated_at: string;
  job_posting_images?: JobImage[];
}

export type JobCardSummary = Omit<
  JobPosting,
  | "job_description"
  | "qualifications"
  | "preferences"
  | "required_documents"
  | "application_method"
  | "raw_text"
  | "memo"
  | "job_posting_images"
>;

const jobCardSummarySchema = z.object({
  id: z.string(),
  user_id: z.string(),
  source_url: z.string().nullable(),
  platform: z.string(),
  parsing_status: z.enum(["success", "partial", "fail"]),
  parse_failure_reason: z.string().nullable(),
  folder_id: z.string().nullable(),
  company_name: z.string(),
  job_title: z.string(),
  recruitment_field: z.string(),
  industry: z.string(),
  deadline_raw: z.string(),
  deadline_date: z.string().nullable(),
  deadline_status: z.enum(["always_open", "closed"]).nullable(),
  competency_keywords: z.array(z.object({
    text: z.string(),
    source_section: z.enum(["자격요건", "우대사항", "기타"]),
    order: z.number(),
    source: z.enum(["llm", "user"]),
  })),
  is_image_based: z.boolean().optional(),
  saved_at: z.string(),
  updated_at: z.string(),
});

export const jobPostingSchema = jobCardSummarySchema.extend({
  job_description: z.string(),
  qualifications: z.string(),
  preferences: z.string(),
  required_documents: z.string(),
  application_method: z.string(),
  raw_text: z.string(),
  memo: z.string(),
  job_posting_images: z.array(z.object({
    id: z.string(),
    storage_path: z.string(),
    sort_order: z.number(),
  })).optional(),
});

export const jobListResponseSchema = z.object({
  items: z.array(jobCardSummarySchema),
  nextCursor: z.string().nullable(),
});

export type JobListResponse = {
  items: JobCardSummary[];
  nextCursor: string | null;
};

export interface JobImage {
  id: string;
  storage_path: string;
  sort_order: number;
}

export interface Profile {
  id: string;
  email: string;
  nickname: string;
  avatar_url: string | null;
  onboarding_completed_at: string | null;
  created_at: string;
}
