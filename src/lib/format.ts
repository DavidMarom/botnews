const long = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

const short = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

export function formatDate(iso: string | null, style: "long" | "short" = "long"): string {
  if (!iso) return "Undated";
  return (style === "long" ? long : short).format(new Date(iso));
}
