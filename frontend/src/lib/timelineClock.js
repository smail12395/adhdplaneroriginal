export function timelineClock(date, timeZone, timeFormat = "24h") {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone, hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23"
  }).formatToParts(date);
  const value = type => Number(parts.find(p => p.type === type).value);
  const minutes = value("hour") * 60 + value("minute") + value("second") / 60 + date.getMilliseconds() / 60000;
  const label = new Intl.DateTimeFormat("en-US", {
    timeZone, hour: timeFormat === "12h" ? "numeric" : "2-digit", minute: "2-digit",
    hourCycle: timeFormat === "12h" ? "h12" : "h23"
  }).format(date).replace(/[\u00a0\u202f]/g, " ");
  return { minutes, label };
}
