import {
  FluidSpec,
  MaintenanceRecord,
  PartCrossReference,
  SampleVin,
  Vehicle,
} from "../types/torque";

export const SAMPLE_VINS: SampleVin[] = [
  {
    label: "Honda Civic",
    vin: "19XFC2F59GE201482",
    summary: "2.0L I4 · FWD",
  },
  {
    label: "Subaru WRX",
    vin: "JF1VA1A69M9801425",
    summary: "2.0L Turbo · AWD",
  },
  {
    label: "Ford F-150",
    vin: "1FTEW1EP4KKD14820",
    summary: "2.7L EcoBoost · 4WD",
  },
];

export const INITIAL_VEHICLES: Vehicle[] = [
  {
    id: "veh_1",
    vin: "4T1B11HK5JU123456",
    year: "2018",
    make: "Toyota",
    model: "Camry",
    trim: "SE",
    engine: "2.5L I4 DOHC 16V",
    displacement: "2.5",
    driveType: "FWD",
    fuelType: "Gasoline",
    bodyClass: "Sedan/Saloon",
    mileage: 82450,
    publicSlug: "2018-toyota-camry-se-82k",
    isPublicLedger: true,
  },
  {
    id: "veh_2",
    vin: "WBSJF0C50KB284912",
    year: "2019",
    make: "BMW",
    model: "M5",
    trim: "Competition",
    engine: "4.4L V8 Twin-Turbo",
    displacement: "4.4",
    driveType: "AWD",
    fuelType: "Gasoline",
    bodyClass: "Sedan/Saloon",
    mileage: 41280,
    publicSlug: "2019-bmw-m5-competition-41k",
    isPublicLedger: true,
    heroImage: "/src/assets/images/garage_bay_sedan_1795095634157.jpg",
  },
];

export const INITIAL_RECORDS: MaintenanceRecord[] = [
  {
    id: "rec_1",
    vehicleId: "veh_1",
    title: "82k Synthetic Oil, Filter & Cabin Air",
    date: "2026-09-14",
    mileage: 82100,
    category: "Fluids",
    cost: 84.5,
    notes:
      "Mobil 1 0W-20 Advanced Fuel Economy + Wix XP filter cartridge. Bosch HEPA cabin filter replaced. Drain plug torqued to 27 lb-ft with new crush washer.",
    partsUsed: [
      "Mobil 1 0W-20 (5 Qts)",
      "Wix XP 57060XP Filter",
      "Bosch 6032C Cabin Filter",
    ],
    verified: true,
    receiptImage: "/src/assets/images/receipt_oil_service_1795095634962.jpg",
  },
  {
    id: "rec_2",
    vehicleId: "veh_1",
    title: "Michelin Pilot Sport All Season 4 Set & Alignment",
    date: "2026-06-08",
    mileage: 79850,
    category: "Tires",
    cost: 688.0,
    notes:
      "Mounted and road-force balanced four 235/45R18 tires. Four-wheel alignment set within factory camber/toe specs. Lugs torqued to 76 lb-ft.",
    partsUsed: ["Michelin Pilot Sport AS4 x4", "TPMS Rebuild Kit"],
    verified: true,
  },
  {
    id: "rec_3",
    vehicleId: "veh_1",
    title: "Front Brake Pads, Rotors & DOT 4 Flush",
    date: "2026-02-20",
    mileage: 77400,
    category: "Brakes",
    cost: 248.0,
    notes:
      "Akebono ProACT Ceramic pads and coated rotors installed. Caliper slide pins cleaned and lubricated with Sil-Glyde. Full DOT 4 brake fluid flush performed.",
    partsUsed: [
      "Akebono ACT1210 Pads",
      "Brembo UV Coated Rotors x2",
      "ATE DOT 4 Fluid",
    ],
    verified: true,
    receiptImage: "/src/assets/images/receipt_brake_service_1795095634421.jpg",
  },
  {
    id: "rec_4",
    vehicleId: "veh_1",
    title: "Full 75k Service: Fluids, Transmission Drain & Plugs",
    date: "2025-12-10",
    mileage: 75200,
    category: "Engine",
    cost: 196.4,
    notes:
      "Installed four NGK Laser Iridium spark plugs torqued to 18 lb-ft. Performed Toyota ATF WS drain & fill checked at 45°C fluid temp.",
    partsUsed: ["NGK IX Plugs x4", "Toyota ATF WS (4 Qts)", "Engine Air Filter"],
    verified: true,
    receiptImage: "/src/assets/images/receipt_oil_service_1795095634962.jpg",
  },
  {
    id: "rec_5",
    vehicleId: "veh_1",
    title: "Front Sway Bar End Links & Strut Mounts",
    date: "2025-05-18",
    mileage: 70600,
    category: "Suspension",
    cost: 164.25,
    notes:
      "Replaced worn front sway bar end links and inspected lower control arm bushings. Eliminated low-speed clunk over expansion joints.",
    partsUsed: ["Moog Problem Solver Links x2", "KYB Strut Mount Kit"],
    verified: false,
  },
  {
    id: "rec_6",
    vehicleId: "veh_1",
    title: "65k Engine Oil, Coolant Flush & Tire Rotation",
    date: "2024-10-05",
    mileage: 65100,
    category: "Fluids",
    cost: 128.9,
    notes:
      "Toyota Super Long Life Pink 50/50 coolant flush + 0W-20 oil change. Vacuum bled cooling system with cabin heat on max.",
    partsUsed: ["Toyota SLL Coolant (2 Gal)", "Mobil 1 0W-20", "OEM 04152-YZZA1"],
    verified: true,
  },
  {
    id: "rec_7",
    vehicleId: "veh_2",
    title: "40k Engine Oil, Filter & Cabin Microfilter",
    date: "2026-08-19",
    mileage: 40950,
    category: "Fluids",
    cost: 218.75,
    notes:
      "BMW LL-01 5W-30 full synthetic service with Mann-Filter cartridge and fresh drain plug seal. Verified oil level warm via iDrive.",
    partsUsed: ["Liqui Moly 5W-30 (9L)", "Mann-Filter HU 816 x", "Bosch HEPA"],
    verified: true,
    receiptImage: "/src/assets/images/receipt_oil_service_1795095634962.jpg",
  },
  {
    id: "rec_8",
    vehicleId: "veh_2",
    title: "Front & Rear Ceramic Brake Pad Service",
    date: "2026-03-11",
    mileage: 38200,
    category: "Brakes",
    cost: 540.0,
    notes:
      "Textar low-dust ceramic pads + fresh wear sensors front and rear. Flushed brake circuit with DOT 4 LV fluid.",
    partsUsed: ["Textar Pad Set F/R", "BMW Wear Sensors x2", "ATE SL.6 DOT 4 LV"],
    verified: true,
    receiptImage: "/src/assets/images/receipt_brake_service_1795095634421.jpg",
  },
  {
    id: "rec_9",
    vehicleId: "veh_2",
    title: "Spark Plugs & Ignition Coils (35k Interval)",
    date: "2025-07-22",
    mileage: 34800,
    category: "Engine",
    cost: 412.6,
    notes:
      "Replaced all 8 NGK Laser Iridium plugs gapped to factory spec and inspected charge pipes. Smooth cold idle confirmed.",
    partsUsed: ["NGK ILZKBR7B8DG x8", "Dielectric Grease"],
    verified: true,
  },
];

export function generateSpecs(
  make: string,
  engine: string,
  displacement: string
): { fluids: FluidSpec[]; parts: PartCrossReference[] } {
  const disp = parseFloat(displacement) || 2.5;
  const normalizedMake = make.toLowerCase();
  const normalizedEngine = engine.toLowerCase();

  const isToyota =
    normalizedMake.includes("toyota") || normalizedMake.includes("lexus");
  const isBMW =
    normalizedMake.includes("bmw") || normalizedMake.includes("mini");
  const isHonda =
    normalizedMake.includes("honda") || normalizedMake.includes("acura");
  const isSubaru = normalizedMake.includes("subaru");
  const isFord = normalizedMake.includes("ford");
  const isVAG =
    normalizedMake.includes("volkswagen") ||
    normalizedMake.includes("audi") ||
    normalizedMake.includes("porsche");

  const isTurbo =
    normalizedEngine.includes("turbo") ||
    normalizedEngine.includes("ecoboost") ||
    disp >= 4.0;

  const oilCapacity = isBMW && disp >= 4.0
    ? "9.5 Quarts"
    : `${(disp * 1.8 + 0.8).toFixed(1)} Quarts`;

  const oilVisc = isToyota
    ? "0W-20 Full Synthetic (ILSAC GF-6A)"
    : isBMW
      ? "5W-30 / 5W-40 BMW LL-01"
      : isHonda
        ? "0W-20 Full Synthetic"
        : isSubaru
          ? isTurbo
            ? "5W-30 Full Synthetic (API SP)"
            : "0W-20 Full Synthetic"
          : isVAG
            ? "5W-40 VW 502 00 / 504 00"
            : "5W-30 Full Synthetic";

  const drainPlugTorque = isToyota
    ? "27 lb-ft"
    : isBMW
      ? "18 lb-ft (25 Nm)"
      : isHonda
        ? "29 lb-ft"
        : isSubaru
          ? "30 lb-ft"
          : "25 lb-ft";

  const fluids: FluidSpec[] = [
    {
      name: "Engine Oil",
      capacity: oilCapacity,
      viscosity: oilVisc,
      torqueSpec: `Drain plug ${drainPlugTorque}`,
      interval: isTurbo ? "5,000 mi / 6 mo" : "5,000–7,500 mi",
      notes:
        "Lubricate filter O-ring with fresh oil, torque drain plug to spec, and replace crush washer every change.",
    },
    {
      name: "Transmission Fluid",
      capacity: isToyota
        ? "3.5 Qts (Drain & Fill)"
        : isHonda
          ? "3.2 Qts (Drain & Fill)"
          : "4.5 – 6.0 Qts (Service)",
      viscosity: isToyota
        ? "Toyota ATF WS"
        : isBMW
          ? "ZF Lifeguard 8"
          : isHonda
            ? "Honda HCF-2 / ATF DW-1"
            : isSubaru
              ? "Subaru CVTF-II / 75W-90 GL-5"
              : isFord
                ? "Motorcraft Mercon ULV / LV"
                : "Dexron VI / Mercon LV",
      torqueSpec: "Fill plug 24–29 lb-ft",
      interval: "45,000–60,000 mi",
      notes:
        "Verify fluid level at factory operating temperature (40°C – 50°C) on a level surface.",
    },
    {
      name: "Coolant / Antifreeze",
      capacity: `${(disp * 2.2).toFixed(1)} Quarts`,
      viscosity: isToyota
        ? "Super Long Life Pink (50/50)"
        : isBMW
          ? "HT-12 / G48 Blue (50/50 Distilled)"
          : isHonda
            ? "Type 2 Blue Premix"
            : isVAG
              ? "G12evo / G13 Violet"
              : "OAT 50/50 Premix",
      torqueSpec: "Bleeder screw 6 lb-ft",
      interval: "50,000 mi / 5 yr",
      notes:
        "Vacuum fill or cycle engine with cabin heater set to maximum to purge trapped air pockets.",
    },
    {
      name: "Brake Fluid",
      capacity: "1.0 – 1.5 Liters",
      viscosity: isBMW || isVAG ? "DOT 4 Low Viscosity (LV)" : "DOT 4 High Temp",
      torqueSpec: "Bleeder nipple 7–9 lb-ft",
      interval: "24 months",
      notes:
        "Pressure bleed starting from furthest caliper from master cylinder (RR, LR, RF, LF).",
    },
  ];

  const parts: PartCrossReference[] = [
    {
      category: "Engine Oil Filter",
      oemNumber: isBMW
        ? "11427566327"
        : isToyota
          ? "04152-YZZA1"
          : isHonda
            ? "15400-PLM-A02"
            : isSubaru
              ? "15208AA170"
              : "OEM-FILTER-01",
      aftermarketBrand: isBMW || isVAG ? "Mann-Filter" : "Wix XP",
      aftermarketNumber: isBMW
        ? "HU 816 x"
        : isHonda
          ? "57356XP"
          : isSubaru
            ? "57055XP"
            : "57060XP",
      buyUrl: `https://www.google.com/search?q=${encodeURIComponent(
        `${make} ${isBMW ? "Mann-Filter HU 816 x" : "Wix XP oil filter"}`
      )}`,
    },
    {
      category: "Spark Plugs (Set)",
      oemNumber: isToyota
        ? "90919-01253"
        : isBMW
          ? "12120037582"
          : isHonda
            ? "12290-5A2-A01"
            : "OEM-PLUG-IRID",
      aftermarketBrand: "NGK Laser Iridium",
      aftermarketNumber: isBMW
        ? "ILZKBR7B8DG"
        : isHonda
          ? "DILKAR7G11GS"
          : "BKR6EIX-11",
      buyUrl: `https://www.google.com/search?q=${encodeURIComponent(
        `${make} NGK iridium spark plugs`
      )}`,
    },
    {
      category: "Cabin & Engine Air Filter",
      oemNumber: isToyota
        ? "87139-0E040"
        : isBMW
          ? "64119366401"
          : "OEM-AIR-CABIN",
      aftermarketBrand: "Bosch HEPA",
      aftermarketNumber: isBMW ? "6080C" : "6032C",
      buyUrl: `https://www.google.com/search?q=${encodeURIComponent(
        `${make} Bosch HEPA cabin air filter`
      )}`,
    },
    {
      category: "Front Ceramic Brake Pads",
      oemNumber: isToyota
        ? "04465-06150"
        : isBMW
          ? "34112284869"
          : "OEM-PAD-FRONT",
      aftermarketBrand: isBMW ? "Textar / ATE" : "Akebono ProACT",
      aftermarketNumber: isBMW ? "2446801" : "ACT1210",
      buyUrl: `https://www.google.com/search?q=${encodeURIComponent(
        `${make} ${isBMW ? "Textar brake pads" : "Akebono ProACT ceramic brake pads"}`
      )}`,
    },
  ];

  return { fluids, parts };
}
