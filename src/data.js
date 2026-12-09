// Sample business data for the demo business "Valley Garden & Tree Care" (fictional).
// In a real deployment these three things come from the owner's price list,
// calendar and CRM; the agent only ever sees them through the tools in tools.js.
export const BUSINESS = {
  name: "Valley Garden & Tree Care",
  signoff: "Thanks,\nSam\nValley Garden & Tree Care",
  area: ["CF", "SA", "NP"], // postcode areas covered
  contact: "hello@valleygarden.example",
};

export const SERVICES = {
  hedge_trimming: { label: "Hedge trimming", unit: "hour", rate: 38, min: 2, minCharge: 76, slot: "half" },
  tree_pruning: { label: "Tree pruning", unit: "tree", rate: 140, min: 1, minCharge: 140, slot: "half" },
  stump_grinding: { label: "Stump grinding", unit: "stump", rate: 60, min: 1, minCharge: 90, slot: "half" },
  garden_clearance: { label: "Garden clearance", unit: "day", rate: 180, min: 1, minCharge: 180, slot: "full" },
  lawn_mowing: { label: "Lawn mowing", unit: "visit", rate: 28, min: 1, minCharge: 28, slot: "half" },
};

export const SERVICE_KEYS = Object.keys(SERVICES);
