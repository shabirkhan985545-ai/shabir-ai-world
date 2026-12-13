export type StudioMode = 'chat' | 'research' | 'architect' | 'editorial';

export interface ResearchOutput {
  title: string;
  summary: string;
  audienceFit: string;
  keyInsights: string[];
  actionSteps: string[];
}

export interface ArchitectOutput {
  architectureTitle: string;
  overview: string;
  endpoints: string[];
  codeSnippet: string;
  edgeCases: string[];
}

export interface EditorialOutput {
  headline: string;
  subheadline: string;
  valueProposition: string;
  shortPost: string;
  callToAction: string;
}

export type StructuredStudioResult =
  | { tool: 'research'; data: ResearchOutput }
  | { tool: 'architect'; data: ArchitectOutput }
  | { tool: 'editorial'; data: EditorialOutput };

export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  createdAt: string;
}

export interface SavedNotebookItem {
  id: string;
  mode: StudioMode;
  prompt: string;
  title: string;
  content: string;
  savedAt: string;
}

export interface CaseStudyItem {
  id: string;
  title: string;
  domain: string;
  year: string;
  timeframe: string;
  image: string;
  imageAlt: string;
  metricHeadline: string;
  summary: string;
  challenge: string;
  solution: string;
  outcomes: string[];
}

export interface UserProfile {
  id: string;
  email: string;
  full_name: string | null;
  avatar_url: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface GenerationHistoryRecord {
  id: string;
  user_id: string;
  mode: StudioMode;
  option_label: string | null;
  prompt: string;
  title: string;
  output_content: string;
  output_json: Record<string, unknown> | null;
  created_at: string;
}
