import { formatDistanceToNow, format } from "date-fns";

export function formatRelative(iso: string | null | undefined): string {
  if (!iso) return "—";
  return `${formatDistanceToNow(new Date(iso))} ago`;
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  return format(new Date(iso), "d MMM yyyy");
}

export function greeting(date = new Date()): string {
  const h = date.getHours();
  if (h < 12) return "Good morning";
  if (h < 18) return "Good afternoon";
  return "Good evening";
}
