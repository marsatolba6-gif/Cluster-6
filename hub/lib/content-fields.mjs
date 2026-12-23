export const contentFields = {
  events: [
    ["title", "Title", "text", true, 160],
    ["date", "Date", "date", true],
    ["start_time", "Start time (Manila)", "time", true],
    ["ends_at", "End date and time (optional, Manila)", "datetime-local"],
    ["location", "Place", "text", true, 240],
    ["description", "Description", "textarea", false, 8000],
  ],
  lessons: [
    ["title", "Title", "text", true, 160],
    ["lesson_date", "Lesson date", "date", true],
    ["leader_name", "Leader name", "text", true, 160],
    ["summary", "Summary", "textarea", false, 8000],
    ["link_url", "HTTPS link", "url", false, 2048],
  ],
  materials: [
    ["title", "Title", "text", true, 160],
    ["description", "Description", "textarea", false, 8000],
    ["category", "Category", "text", true, 100],
  ],
  photos: [
    ["event_title", "Gathering title", "text", true, 160],
    ["caption", "Caption", "textarea", false, 1200],
    ["alt_text", "Image description for accessibility", "text", false, 240],
    ["taken_on", "Date taken", "date"],
  ],
};
export const maxUpload = 3 * 1024 * 1024;
export const materialTypes = ["PDF", "Video", "Link", "Other"];

export function manilaDateTime(value) {
  if (!value) return "";
  return new Date(new Date(value).getTime() + 8 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 16);
}
