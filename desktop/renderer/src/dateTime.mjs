export function toWallTime(value, zone = 'UTC') {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: zone, year:'numeric', month:'2-digit', day:'2-digit',
    hour:'2-digit', minute:'2-digit', hourCycle:'h23'
  }).formatToParts(date).map(p => [p.type,p.value]));
  return parts.year+'-'+parts.month+'-'+parts.day+'T'+parts.hour+':'+parts.minute;
}
export function fromWallTime(value, zone = 'UTC') {
  if (!value) return null;
  const target = Date.parse(value+'Z');
  if (!Number.isFinite(target)) throw new Error('Invalid date or time.');
  let guess = target;
  for (let i=0;i<4;i++) {
    const wall = Date.parse(toWallTime(guess,zone)+'Z');
    const delta = target-wall;
    if (!delta) return new Date(guess).toISOString();
    guess += delta;
  }
  throw new Error('This local time does not exist in the selected time zone.');
}
