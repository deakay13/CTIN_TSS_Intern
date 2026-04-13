export interface ICategory {
  id: number;
  title: string;
  description: string;
  group: string;
  isStart?: boolean;
  isFinish?: boolean;
  created?: string;
  modified?: string;
}
