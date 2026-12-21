import { apiClient, ApiResponse, unwrapResponse } from './client';

export type Area = 'PROJECTS' | 'PEOPLE';
export type Staff = { overdue:number; id:number; name:string; units:number; capacity:number; open:number; assigned:number; completed:number; onTime:number; delayed:number };
export type Scope = {
  key:string; name:string; status?:string|null; startDate?:string|null; endDate?:string|null;
  totals?: {total:number; completed:number; beforeStart:number} | null;
};
export type Range = {scope:string; start:string; end:string; calendarMonth?:boolean};
export type Period = {
  start:string; end:string; created:number; assigned:number; completed:number; onTime:number;
  delayed:number; unknown:number; review:number; openLate:number; everLate?:number|null; demoCompletions?:number; lateDays:number;
};
export type Load = {
  people:number; capacity:number; units:number; overloaded:number; excess:number; open:number;
  late:number; review:number; unassigned:number; inactiveUnits:number;
};
export type Group = {scope:Scope; period:Period; load:Load|null};
export type Report = Group & {
  previous:Period; priorLoad:Load|null; groups:Group[]; measured:string;
  breakdown?: {id:number|null; title:string|null; project:string|null; assignee:string|null; deadline:string|null; completed:string|null; status:string|null; metrics:string[]}[];
  staff?:Staff[];
  alerts:{id:number; title:string; deadline:string; status:string; projectName?:string; assigneeName?:string|null}[];
};
export type Insight = {summary:string; trends:string[]; risks:string[]; actions:string[]};
export type Saved = {id:number; generated:string; report:Report; insight:Insight};
export type HistoryItem = {id:number; generated:string; start:string; end:string; summary:string};

async function get<T>(path:string, params?:object) {
  return unwrapResponse((await apiClient.get<ApiResponse<T>>('/performance'+path,{params})).data);
}

export const performanceApi = {
  scopes: (area:Area) => get<Scope[]>('/scopes',{area}),
  report: (params:Range) => get<Report>('',params),
  history: (scope:string) => get<HistoryItem[]>('/history',{scope}),
  saved: (id:number) => get<Saved>('/history/'+id),
  analyze: async (params:Range) => unwrapResponse((await apiClient.post<ApiResponse<Saved>>(
    '/performance/analysis',null,{params,timeout:110000})).data),
};
