export const gatheringStatuses = {
  scheduled: "Scheduled",
  held: "Held",
  skipped: "No gathering",
  cancelled: "Cancelled",
  disrupted: "Disrupted",
};

export const gatheringKinds = { event: "Event", special: "Special gathering" };

export const isException = (event) =>
  ["skipped", "cancelled", "disrupted"].includes(event.gathering_status);
