/** Calendar-local monthly reminder; cron runs once daily at 16:00 UTC. */
export function directoryReminderPeriod(now: Date): string | null {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Denver', year: 'numeric', month: '2-digit',
    day: 'numeric', weekday: 'short',
  }).formatToParts(now);
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find(p => p.type === type)?.value;
  return get('weekday') === 'Sun' && Number(get('day')) <= 7
    ? `${get('year')}-${get('month')}` : null;
}
