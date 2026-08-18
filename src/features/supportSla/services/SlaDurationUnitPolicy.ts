export const SLA_WORKING_DAY_MINUTES = 8 * 60;

export const hoursToMinutes = (hours?: number): number | undefined =>
  hours === undefined ? undefined : hours * 60;

export const minutesToHours = (minutes?: number): number | undefined =>
  minutes === undefined ? undefined : minutes / 60;

export const daysToMinutes = (days?: number): number | undefined =>
  days === undefined ? undefined : days * SLA_WORKING_DAY_MINUTES;

export const minutesToDays = (minutes?: number): number | undefined =>
  minutes === undefined ? undefined : minutes / SLA_WORKING_DAY_MINUTES;
