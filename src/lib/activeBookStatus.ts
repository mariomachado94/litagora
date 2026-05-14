import { ActiveBookStatus } from '@/src/types/domain';

export const defaultActiveBookStatus: ActiveBookStatus = 'starting';

export const activeBookStatuses: {
  value: ActiveBookStatus;
  label: string;
  progress: number;
}[] = [
  { value: 'starting', label: 'Starting', progress: 0.1 },
  { value: 'underway', label: 'Underway', progress: 0.25 },
  { value: 'halfway', label: 'Halfway', progress: 0.5 },
  { value: 'final_stretch', label: 'Final stretch', progress: 0.75 },
  { value: 'finished', label: 'Finished', progress: 1 },
];

export function getActiveBookStatusMeta(status?: ActiveBookStatus | null) {
  return (
    activeBookStatuses.find((statusOption) => statusOption.value === status) ??
    activeBookStatuses[0]
  );
}
