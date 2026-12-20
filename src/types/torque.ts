export type MaintenanceCategory =
  | "Fluids"
  | "Brakes"
  | "Suspension"
  | "Engine"
  | "Tires";

export type ActiveTab =
  | "garage"
  | "vehicle"
  | "analytics"
  | "public_ledger"
  | "profile";

export type DistanceUnit = "miles" | "km";

export type ThemeMode = "dark" | "light";

export type PlanTier = "free" | "enthusiast" | "lifetime";

export type PaywallTrigger =
  | {
      kind: "buyer_packet";
      vehicleId: string;
      vehicleLabel: string;
      recordCount: number;
      verifiedReceiptCount: number;
    }
  | {
      kind: "enthusiast_garage";
      reason: "second_vehicle" | "ai_receipt_ocr";
      pendingVehicleLabel?: string;
    };

export interface DecodedVinPreview {
  vin: string;
  year: string;
  make: string;
  model: string;
  trim: string;
  engine: string;
  displacement: string;
  driveType: string;
  fuelType?: string;
  bodyClass?: string;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL?: string;
  garageName: string;
  preferredUnits: DistanceUnit;
  bio?: string;
  planTier: PlanTier;
  unlockedBuyerPackets: string[];
  themePreference?: ThemeMode;
}

export interface Vehicle {
  id: string;
  ownerId?: string;
  vin: string;
  year: string;
  make: string;
  model: string;
  trim: string;
  engine: string;
  displacement: string;
  driveType: string;
  fuelType?: string;
  bodyClass?: string;
  mileage: number;
  publicSlug: string;
  isPublicLedger: boolean;
  heroImage?: string;
  verifiedFluidSpecs?: VerifiedFluidSpecs;
}

export type SpecConfidence = "high" | "medium" | "conflict";

export interface FluidSourceReading {
  sourceName: string;
  reportedCapacity: string;
  reportedSpec?: string;
}

export interface SpecCitation {
  title: string;
  url: string;
  domain: string;
}

export interface FluidSpec {
  name: string;
  capacity: string;
  viscosity: string;
  torqueSpec: string;
  interval: string;
  notes: string;
  confidence?: SpecConfidence;
  sourceReadings?: FluidSourceReading[];
  discrepancyNote?: string;
  isManualOverride?: boolean;
}

export interface VerifiedFluidSpecs {
  vehicleKey: string;
  verifiedAt: string;
  sourceSummary: string;
  sourcesCheckedCount: number;
  fluids: FluidSpec[];
  citations: SpecCitation[];
}

export interface PartCrossReference {
  category: string;
  oemNumber: string;
  aftermarketBrand: string;
  aftermarketNumber: string;
  buyUrl: string;
}

export type RecordSource = "diy" | "carfax_import" | "shop_invoice";

export interface MaintenanceRecord {
  id: string;
  ownerId?: string;
  vehicleId: string;
  title: string;
  date: string;
  mileage: number;
  category: MaintenanceCategory;
  cost: number;
  notes: string;
  receiptImage?: string;
  partsUsed: string[];
  verified: boolean;
  isPublicLedger?: boolean;
  source?: RecordSource;
  shopName?: string;
}

export interface ImportedHistoryCandidate {
  tempId: string;
  date: string;
  mileage: number;
  title: string;
  category: MaintenanceCategory;
  cost: number;
  shopName: string;
  partsUsed: string[];
  notes: string;
}

export interface ParsedHistoryReport {
  reportSource: string;
  detectedVin: string | null;
  detectedVehicleSummary: string;
  summaryNote: string;
  records: ImportedHistoryCandidate[];
}

export interface NhtsaRecallItem {
  campaignNumber: string;
  reportReceivedDate: string;
  component: string;
  summary: string;
  consequence: string;
  remedy: string;
  manufacturer: string;
  parkIt: boolean;
  parkOutside: boolean;
}

export interface NhtsaComplaintComponent {
  component: string;
  count: number;
}

export interface NhtsaSafetyReport {
  make: string;
  model: string;
  year: string;
  fetchedAt: string;
  recallCount: number;
  recalls: NhtsaRecallItem[];
  complaintCount: number;
  crashComplaints: number;
  fireComplaints: number;
  topComplaintComponents: NhtsaComplaintComponent[];
}

export interface SampleVin {
  label: string;
  vin: string;
  summary: string;
}
