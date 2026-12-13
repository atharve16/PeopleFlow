export function correctionPickerValue(value: string, now: Date = new Date()): Date | null {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) return null;
  const [hours, minutes] = value.split(":").map(Number);
  const selected = new Date(now);
  selected.setHours(hours, minutes, 0, 0);
  return selected;
}
