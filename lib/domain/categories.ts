/**
 * Entity categories from the MCC Manual of Standards for Surveillance Devices v2.0 (2023),
 * "Groupings and Video Storage Duration in Days" (p. 5).
 */
export type Category = { id: string; label: string; group: "A" | "B" | "C"; days: number };

export const CATEGORIES: Category[] = [
  { id: "financial", label: "Monetary & financial institutions (bonds, cheques)", group: "A", days: 30 },
  { id: "hazmat-stores", label: "Stores/warehouses of precious, hazardous & medical materials", group: "A", days: 30 },
  { id: "commercial-shops", label: "Commercial shops specified by the concerned authorities", group: "A", days: 30 },
  { id: "government", label: "Government authorities", group: "A", days: 30 },
  { id: "wedding-halls", label: "Wedding and events halls", group: "A", days: 30 },
  { id: "cinemas", label: "Cinemas complex", group: "A", days: 30 },
  { id: "money-exchangers", label: "Money exchangers", group: "A", days: 90 },
  { id: "education", label: "Kindergartens, nurseries, schools, universities & institutions", group: "A", days: 90 },
  { id: "gold-jewelry", label: "Gold and jewelry shops", group: "A", days: 90 },
  { id: "public-parks", label: "Public parks", group: "A", days: 30 },
  { id: "entertainment", label: "Entertainment venues and private sport clubs", group: "B", days: 30 },
  { id: "stadiums", label: "Sport clubs and stadiums", group: "B", days: 30 },
  { id: "healthcare", label: "Hospitals, health centers, clinics, pharmacies & blood banks", group: "B", days: 30 },
  { id: "parking-buildings", label: "Buildings designated for parking", group: "B", days: 30 },
  { id: "residential", label: "Residential compounds, buildings & commercial buildings", group: "B", days: 90 },
  { id: "fuel-stations", label: "Fuel stations", group: "B", days: 90 },
  { id: "museums", label: "Museums and exhibition halls", group: "B", days: 90 },
  { id: "labor-camps", label: "Labor camps", group: "B", days: 90 },
  { id: "worship", label: "Places of worship & religious educational centers", group: "B", days: 30 },
  { id: "holiday-homes", label: "Holiday homes", group: "B", days: 30 },
  { id: "public-transport", label: "Places of public transport (ports, stations, airports)", group: "C", days: 90 },
  { id: "hotels", label: "Hotels, hotel apartments & limited residential", group: "C", days: 180 },
  { id: "malls", label: "Shopping malls", group: "C", days: 180 },
  { id: "banks", label: "Banks", group: "C", days: 180 },
  { id: "data-centers", label: "Digital data storage & video recording centers", group: "C", days: 180 },
];

export const categoryById = (id: string) =>
  CATEGORIES.find((c) => c.id === id) ?? CATEGORIES[12];

export const EMIRATES = [
  "Abu Dhabi",
  "Dubai",
  "Sharjah",
  "Ajman",
  "Umm Al Quwain",
  "Ras Al Khaimah",
  "Fujairah",
];

export const DECLARATIONS = [
  {
    id: "signage",
    clause: "GS-7",
    label:
      "Visible surveillance signage in Arabic, English and Urdu will be installed and maintained",
  },
  {
    id: "dwg",
    clause: "GS-23",
    label: "As-built drawings are maintained in DWG format and available on request",
  },
  {
    id: "recording",
    clause: "TS-21/36/37",
    label:
      "An approved recording system is configured for the required retention, FIFO overwrite and ≤ 80% storage utilisation",
  },
  {
    id: "control-room",
    clause: "GS-33…49",
    label:
      "The surveillance control room complies with MCC access, power-backup and operational requirements",
  },
];
