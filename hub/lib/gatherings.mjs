export const gatheringStatuses = {
  scheduled: "Unreported",
  held: "Held",
  not_held: "Not held",
  skipped: "No gathering",
  cancelled: "Cancelled",
  disrupted: "Disrupted",
};

export const gatheringKinds = {
  event: "Gathering",
  special: "Special gathering",
};

export const needsGatheringReason = (event) =>
  ["skipped", "cancelled", "disrupted"].includes(event.gathering_status);

export const isException = (event) =>
  event.gathering_status === "not_held" || needsGatheringReason(event);
