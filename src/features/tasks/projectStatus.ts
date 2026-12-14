export const isFinishedProject = (status?: string) =>
  status === 'COMPLETED' || status === 'CLOSED' || status === 'ARCHIVED';
