export interface IRawProjectSync {
  code: string;
  name: string;
  description: string;
  startDate: string | null;
  customer: string;
  bu: string;
  am: string;
  technologies: string;
  stage: string;
  result: string;
  currentProgress: string;
  creatorEmpCode?: string;
  creatorRole?: string;
}

export interface IRawWorklogSync {
  empCode: string;
  role: string;
  projCode: string;
  projName: string;
  activityType: 'PROJECT' | 'LEARNING' | 'SEMINAR' | 'OTHER';
  week: number;
  year: number;
  effort: number;
  scope: string;
  description: string;
  stage?: string;
  result?: string;
  currentProgress?: string;
  nextPlan?: string;
  risk?: string;
  recommendation?: string;
}

export interface IExcelParseResult {
  fileName: string;
  projects: IRawProjectSync[];
  worklogs: IRawWorklogSync[];
  errors: string[];
}
