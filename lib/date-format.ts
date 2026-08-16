export function updatedLabel(value: Date | null | undefined, now = new Date()) {
  if (!value) return "Not updated yet";
  const minutes = Math.max(0, Math.floor((now.getTime() - value.getTime()) / 60_000));
  if (minutes < 1) return "Updated just now";
  if (minutes < 60) return `Updated ${minutes} ${minutes === 1 ? "minute" : "minutes"} ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `Updated ${hours} ${hours === 1 ? "hour" : "hours"} ago`;
  if (hours < 48) return "Updated yesterday";
  return `Updated ${value.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: value.getFullYear() === now.getFullYear() ? undefined : "numeric", timeZone: "Asia/Kolkata" })}`;
}
