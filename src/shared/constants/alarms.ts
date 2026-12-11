export const ALARM_NAMES = {
  POMODORO: 'tamonest_pomodoro_alarm',
  WATER_REMINDER: 'tamonest_water_reminder',
  EYE_REST_REMINDER: 'tamonest_eye_rest_reminder',
} as const;

export const REMINDER_INTERVALS_MINUTES = {
  WATER: 60,
  EYE_REST: 20,
  FOCUS: 25,
  BREAK: 5,
} as const;

export const XP_REWARDS = {
  FOCUS_SESSION: 25,
  TASK_COMPLETE: 10,
  LEVEL_UP_THRESHOLD: 100,
} as const;