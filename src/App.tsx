import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  User,
} from "firebase/auth";
import {
  BarChart3,
  Car,
  Moon,
  Plus,
  QrCode,
  Sun,
  User as UserIcon,
  Wrench,
} from "lucide-react";
import { AnalyticsView } from "./components/AnalyticsView";
import { GarageView } from "./components/GarageView";
import { ImportHistoryModal } from "./components/ImportHistoryModal";
import { LogMaintenanceModal } from "./components/LogMaintenanceModal";
import { PaywallCheckoutModal } from "./components/PaywallCheckoutModal";
import { ProfileView } from "./components/ProfileView";
import { PublicLedgerView } from "./components/PublicLedgerView";
import { ReceiptLightboxModal } from "./components/ReceiptLightboxModal";
import { VehicleDashboard } from "./components/VehicleDashboard";
import { INITIAL_RECORDS, INITIAL_VEHICLES } from "./data/specsEngine";
import { auth, googleProvider } from "./lib/firebase";
import {
  batchCreateRecordsInFirestore,
  createRecordInFirestore,
  createVehicleInFirestore,
  deleteRecordInFirestore,
  deleteVehicleWithRecordsInFirestore,
  ensureUserProfile,
  fetchPublicLedgerBySlug,
  sanitizeSlug,
  sanitizeYear,
  seedSampleGarageForUser,
  subscribeToUserProfile,
  subscribeToUserVehicles,
  subscribeToVehicleRecords,
  toggleVehiclePublicLedgerInFirestore,
  updateUserEntitlements,
  updateUserProfile,
  updateUserThemePreference,
  updateVehicleMileageInFirestore,
  updateVehicleVerifiedSpecsInFirestore,
} from "./lib/torqueFirestore";
import {
  ActiveTab,
  DecodedVinPreview,
  DistanceUnit,
  MaintenanceRecord,
  PaywallTrigger,
  PlanTier,
  ThemeMode,
  UserProfile,
  Vehicle,
  VerifiedFluidSpecs,
} from "./types/torque";

const LOCAL_VEHICLES_KEY = "torqueledger_demo_vehicles_v2";
const LOCAL_RECORDS_KEY = "torqueledger_demo_records_v2";
const LOCAL_ENTITLEMENTS_KEY = "torqueledger_demo_entitlements_v1";
const LOCAL_THEME_KEY = "torqueledger_theme_v1";

interface LocalEntitlements {
  planTier: PlanTier;
  unlockedBuyerPackets: string[];
}

function loadLocal<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>("garage");

  // Global Theme state (synced to <html>, localStorage, and Firestore UserProfile)
  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      return localStorage.getItem(LOCAL_THEME_KEY) === "light"
        ? "light"
        : "dark";
    } catch {
      return "dark";
    }
  });
  const themeRef = useRef<ThemeMode>(theme);
  themeRef.current = theme;

  // Firebase Auth & Profile state
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);

  // Local Free Tier demo starts with 1 tracked vehicle (2018 Toyota Camry SE) so 2nd vehicle & Buyer Packet paywalls are immediately testable
  const [localVehicles, setLocalVehicles] = useState<Vehicle[]>(() =>
    loadLocal(LOCAL_VEHICLES_KEY, INITIAL_VEHICLES.slice(0, 1))
  );
  const [localRecords, setLocalRecords] = useState<MaintenanceRecord[]>(() =>
    loadLocal(
      LOCAL_RECORDS_KEY,
      INITIAL_RECORDS.filter((r) => r.vehicleId === "veh_1")
    )
  );
  const [localEntitlements, setLocalEntitlements] = useState<LocalEntitlements>(
    () =>
      loadLocal<LocalEntitlements>(LOCAL_ENTITLEMENTS_KEY, {
        planTier: "free",
        unlockedBuyerPackets: [],
      })
  );

  const [cloudVehicles, setCloudVehicles] = useState<Vehicle[]>([]);
  const [cloudRecordsByVehicle, setCloudRecordsByVehicle] = useState<
    Record<string, MaintenanceRecord[]>
  >({});

  // Unlimited Free Tier VIN decode preview & pending add after Enthusiast upgrade
  const [decodedPreview, setDecodedPreview] =
    useState<DecodedVinPreview | null>(null);
  const [pendingDecodedToAdd, setPendingDecodedToAdd] =
    useState<DecodedVinPreview | null>(null);

  // Paywall checkout modal state
  const [paywallTrigger, setPaywallTrigger] = useState<PaywallTrigger | null>(
    null
  );

  // Optional external public QR slug lookup (when opening ?view=ledger&slug=...)
  const [guestLedgerData, setGuestLedgerData] = useState<{
    vehicle: Vehicle;
    records: MaintenanceRecord[];
  } | null>(null);

  const [selectedVehicleId, setSelectedVehicleId] = useState<string>("veh_1");
  const [showLogModal, setShowLogModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [inspectingReceipt, setInspectingReceipt] =
    useState<MaintenanceRecord | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isSeeding, setIsSeeding] = useState(false);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
    }, 3400);
  };

  // Persist local demo state when unauthenticated
  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_VEHICLES_KEY, JSON.stringify(localVehicles));
    } catch {
      // Ignore storage quota errors
    }
  }, [localVehicles]);

  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_RECORDS_KEY, JSON.stringify(localRecords));
    } catch {
      // Ignore storage quota errors
    }
  }, [localRecords]);

  useEffect(() => {
    try {
      localStorage.setItem(
        LOCAL_ENTITLEMENTS_KEY,
        JSON.stringify(localEntitlements)
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [localEntitlements]);

  // Sync theme to document root class & localStorage
  useEffect(() => {
    const isDark = theme === "dark";
    document.documentElement.classList.toggle("dark", isDark);
    document.documentElement.style.colorScheme = theme;
    try {
      localStorage.setItem(LOCAL_THEME_KEY, theme);
    } catch {
      // Ignore storage quota errors
    }
  }, [theme]);

  // Listen to Firebase Auth state
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setAuthUser(user);
      if (user) {
        try {
          const profile = await ensureUserProfile(user, themeRef.current);
          setUserProfile(profile);
          if (profile.themePreference) {
            setTheme(profile.themePreference);
          }
        } catch (err) {
          console.error("Failed to initialize user profile:", err);
        }
      } else {
        setUserProfile(null);
        setCloudVehicles([]);
        setCloudRecordsByVehicle({});
      }
      setIsAuthLoading(false);
    });
    return () => unsubscribe();
  }, []);

  // Subscribe to user profile & vehicles ONLY when authenticated
  useEffect(() => {
    if (!authUser) return;
    const unsubProfile = subscribeToUserProfile(authUser.uid, (profile) => {
      if (profile) {
        setUserProfile(profile);
        if (profile.themePreference) {
          setTheme(profile.themePreference);
        }
      }
    });
    const unsubVehicles = subscribeToUserVehicles(
      authUser.uid,
      (vehicleList) => {
        setCloudVehicles(vehicleList);
      }
    );
    return () => {
      unsubProfile();
      unsubVehicles();
    };
  }, [authUser]);

  // Subscribe to maintenance records subcollections for each cloud vehicle
  const cloudVehicleIdsKey = useMemo(
    () => cloudVehicles.map((v) => v.id).sort().join(","),
    [cloudVehicles]
  );

  useEffect(() => {
    if (!authUser || cloudVehicles.length === 0) {
      setCloudRecordsByVehicle({});
      return;
    }

    const unsubscribers = cloudVehicles.map((v) =>
      subscribeToVehicleRecords(authUser.uid, v.id, (recs) => {
        setCloudRecordsByVehicle((prev) => ({
          ...prev,
          [v.id]: recs,
        }));
      })
    );

    return () => {
      unsubscribers.forEach((unsub) => unsub());
    };
  }, [authUser, cloudVehicleIdsKey]);

  // Deep-link support for ?view=ledger&slug=...
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const viewParam = params.get("view");
    const slugParam = params.get("slug");
    if (viewParam === "ledger" && slugParam) {
      const localMatch = localVehicles.find((v) => v.publicSlug === slugParam);
      if (localMatch) {
        setSelectedVehicleId(localMatch.id);
        setActiveTab("public_ledger");
      } else {
        fetchPublicLedgerBySlug(slugParam)
          .then((result) => {
            if (result) {
              setGuestLedgerData(result);
              setActiveTab("public_ledger");
            }
          })
          .catch(() => {
            // Slug not found or private
          });
      }
    }
  }, []);

  // Active data source (Firestore when signed in, local demo when signed out)
  const isAuthenticated = Boolean(authUser);
  const vehicles = isAuthenticated ? cloudVehicles : localVehicles;
  const records = useMemo(() => {
    if (!isAuthenticated) {
      return [...localRecords].sort((a, b) => b.date.localeCompare(a.date));
    }
    return Object.values(cloudRecordsByVehicle)
      .flat()
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [isAuthenticated, localRecords, cloudRecordsByVehicle]);

  const planTier: PlanTier = isAuthenticated
    ? userProfile?.planTier || "free"
    : localEntitlements.planTier;

  const unlockedBuyerPackets: string[] = isAuthenticated
    ? userProfile?.unlockedBuyerPackets || []
    : localEntitlements.unlockedBuyerPackets;

  const currentVehicle =
    vehicles.find((v) => v.id === selectedVehicleId) || vehicles[0] || null;

  useEffect(() => {
    if (
      vehicles.length > 0 &&
      !vehicles.some((v) => v.id === selectedVehicleId)
    ) {
      setSelectedVehicleId(vehicles[0].id);
    }
  }, [vehicles, selectedVehicleId]);

  const currentVehicleRecords = useMemo(() => {
    if (!currentVehicle) return [];
    return records.filter((r) => r.vehicleId === currentVehicle.id);
  }, [records, currentVehicle]);

  const unit: DistanceUnit = userProfile?.preferredUnits || "miles";

  const isCurrentVehiclePacketUnlocked = Boolean(
    currentVehicle && unlockedBuyerPackets.includes(currentVehicle.id)
  );

  // --- ENTITLEMENTS / PAYWALL HELPERS ---
  const persistEntitlements = async (
    nextPlanTier: PlanTier,
    nextUnlockedPackets: string[]
  ) => {
    if (authUser) {
      await updateUserEntitlements(authUser.uid, {
        planTier: nextPlanTier,
        unlockedBuyerPackets: nextUnlockedPackets,
      });
    } else {
      setLocalEntitlements({
        planTier: nextPlanTier,
        unlockedBuyerPackets: nextUnlockedPackets,
      });
    }
  };

  const openBuyerPacketPaywallForVehicle = (vehicle: Vehicle) => {
    const vRecs = records.filter((r) => r.vehicleId === vehicle.id);
    const verifiedCount = vRecs.filter((r) => r.verified).length;
    setSelectedVehicleId(vehicle.id);

    if (unlockedBuyerPackets.includes(vehicle.id)) {
      setActiveTab("public_ledger");
      return;
    }

    setPaywallTrigger({
      kind: "buyer_packet",
      vehicleId: vehicle.id,
      vehicleLabel: `${vehicle.year} ${vehicle.make} ${vehicle.model} ${vehicle.trim}`,
      recordCount: vRecs.length,
      verifiedReceiptCount: verifiedCount,
    });
  };

  const openEnthusiastPaywall = (
    reason: "second_vehicle" | "ai_receipt_ocr",
    pendingVehicleLabel?: string
  ) => {
    setPaywallTrigger({
      kind: "enthusiast_garage",
      reason,
      pendingVehicleLabel,
    });
  };

  const savePreviewToGarageUnchecked = async (preview: DecodedVinPreview) => {
    const slugBase = sanitizeSlug(
      `${preview.year}-${preview.make}-${preview.model}-${Math.random()
        .toString(36)
        .slice(2, 6)}`
    );

    const vehicleInput: Omit<Vehicle, "id" | "ownerId"> = {
      vin: preview.vin,
      year: preview.year,
      make: preview.make,
      model: preview.model,
      trim: preview.trim,
      engine: preview.engine,
      displacement: preview.displacement,
      driveType: preview.driveType,
      fuelType: preview.fuelType,
      bodyClass: preview.bodyClass,
      mileage: 0,
      publicSlug: slugBase,
      isPublicLedger: true,
    };

    if (authUser) {
      const created = await createVehicleInFirestore(authUser.uid, vehicleInput);
      setSelectedVehicleId(created.id);
      setDecodedPreview(null);
      setPendingDecodedToAdd(null);
      setActiveTab("vehicle");
      showToast(
        `Saved ${preview.year} ${preview.make} ${preview.model} to your garage.`
      );
    } else {
      const localVeh: Vehicle = {
        ...vehicleInput,
        id: `veh_${Date.now()}`,
      };
      setLocalVehicles((prev) => [localVeh, ...prev]);
      setSelectedVehicleId(localVeh.id);
      setDecodedPreview(null);
      setPendingDecodedToAdd(null);
      setActiveTab("vehicle");
      showToast(
        `Added ${preview.year} ${preview.make} ${preview.model} to your garage.`
      );
    }
  };

  const handleCompleteCheckout = async (trigger: PaywallTrigger) => {
    if (trigger.kind === "buyer_packet") {
      const nextPackets = Array.from(
        new Set([...unlockedBuyerPackets, trigger.vehicleId])
      );
      await persistEntitlements(planTier, nextPackets);
      setSelectedVehicleId(trigger.vehicleId);
      setActiveTab("public_ledger");
      showToast(
        `Buyer Packet unlocked for ${trigger.vehicleLabel}. Ready to export PDF or share link.`
      );
      return;
    }

    // Paywall Trigger 2: $9/month Enthusiast Garage
    await persistEntitlements("enthusiast", unlockedBuyerPackets);
    if (trigger.reason === "second_vehicle" && pendingDecodedToAdd) {
      await savePreviewToGarageUnchecked(pendingDecodedToAdd);
      showToast(
        "Enthusiast Garage activated. Your 2nd vehicle has been added!"
      );
    } else if (trigger.reason === "ai_receipt_ocr") {
      showToast(
        "Enthusiast Garage activated. Gemini AI Receipt OCR is now unlocked!"
      );
    } else {
      showToast(
        "Enthusiast Garage activated. Unlimited vehicles and AI Receipt OCR unlocked."
      );
    }
  };

  const handleResetToFreeTier = async () => {
    await persistEntitlements("free", []);
    showToast("Switched back to Free Tier so you can test both paywalls.");
  };

  // --- AUTH ACTIONS ---
  const handleSignIn = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      showToast("Signed in with Google. Syncing your garage...");
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Sign-in popup was dismissed.";
      if (!msg.includes("popup-closed-by-user")) {
        showToast("Could not complete Google Sign-In.");
      }
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setActiveTab("garage");
    showToast("Signed out. Returned to local preview.");
  };

  const handleSetTheme = async (nextTheme: ThemeMode) => {
    setTheme(nextTheme);
    const label = nextTheme === "light" ? "Light" : "Dark";
    if (authUser) {
      try {
        await updateUserThemePreference(authUser.uid, nextTheme);
        showToast(`Switched to ${label} Mode (saved to profile).`);
      } catch (err) {
        console.error("Failed to save theme preference:", err);
        showToast(`Switched to ${label} Mode.`);
      }
    } else {
      showToast(`Switched to ${label} Mode.`);
    }
  };

  const handleToggleTheme = () => {
    void handleSetTheme(theme === "dark" ? "light" : "dark");
  };

  const handleSaveProfile = async (updates: {
    displayName: string;
    garageName: string;
    preferredUnits: DistanceUnit;
    bio?: string;
    themePreference?: ThemeMode;
  }) => {
    if (!authUser) return;
    if (updates.themePreference) {
      setTheme(updates.themePreference);
    }
    await updateUserProfile(authUser.uid, updates);
    showToast("Profile updated.");
  };

  const handleSeedSampleGarage = async () => {
    if (!authUser) return;
    setIsSeeding(true);
    try {
      await seedSampleGarageForUser(authUser.uid);
      showToast("Loaded sample garage vehicles and maintenance logs.");
    } finally {
      setIsSeeding(false);
    }
  };

  // --- VEHICLE & UNLIMITED FREE VIN DECODER ACTIONS ---
  const handleDecodeVin = async (cleanVin: string) => {
    const existingVeh = vehicles.find((v) => v.vin === cleanVin);
    if (existingVeh) {
      setSelectedVehicleId(existingVeh.id);
      setActiveTab("vehicle");
      showToast("Vehicle is already tracked in your garage.");
      return;
    }

    const res = await fetch(
      `https://vpic.nhtsa.dot.gov/api/vehicles/decodevinvalues/${cleanVin}?format=json`
    );
    if (!res.ok) {
      throw new Error("Federal NHTSA vPIC service did not respond.");
    }
    const data = await res.json();
    const result = data.Results?.[0];
    if (!result || !result.Make) {
      throw new Error(
        "NHTSA could not decode a vehicle from that VIN. Double-check all 17 characters."
      );
    }

    const year = sanitizeYear(String(result.ModelYear || ""));
    const make = String(result.Make).trim();
    const model = String(result.Model || "Standard").trim();
    const trim = String(result.Trim || result.Series || "Base").trim();
    const displacement = String(result.DisplacementL || "2.5").trim();
    const cylinders = result.EngineCylinders
      ? `${result.EngineCylinders}-Cyl`
      : "";
    const engine = [
      displacement ? `${displacement}L` : "",
      result.EngineConfiguration || "",
      cylinders,
    ]
      .filter(Boolean)
      .join(" ")
      .trim();

    const preview: DecodedVinPreview = {
      vin: cleanVin,
      year,
      make,
      model,
      trim,
      engine: engine || "Standard Engine",
      displacement,
      driveType: String(result.DriveType || "FWD").trim(),
      fuelType: result.FuelTypePrimary
        ? String(result.FuelTypePrimary).trim()
        : undefined,
      bodyClass: result.BodyClass ? String(result.BodyClass).trim() : undefined,
    };

    // Free Tier: Decode unlimited VINs!
    // If user already tracks 1 vehicle on Free Tier, show full decoded VIN specs immediately in preview card,
    // and gate saving it as a 2nd tracked vehicle behind Enthusiast Garage ($9/mo).
    if (planTier === "free" && vehicles.length >= 1) {
      setDecodedPreview(preview);
      showToast(
        `Decoded ${year} ${make} ${model} (Free lookup). Upgrade to track a 2nd vehicle.`
      );
      return;
    }

    await savePreviewToGarageUnchecked(preview);
  };

  const handleSaveDecodedPreviewToGarage = async (
    preview: DecodedVinPreview
  ) => {
    if (planTier === "free" && vehicles.length >= 1) {
      setPendingDecodedToAdd(preview);
      openEnthusiastPaywall(
        "second_vehicle",
        `${preview.year} ${preview.make} ${preview.model}`
      );
      return;
    }
    await savePreviewToGarageUnchecked(preview);
  };

  const handleUpdateMileage = async (vehicleId: string, mileage: number) => {
    if (authUser) {
      await updateVehicleMileageInFirestore(vehicleId, mileage);
    } else {
      setLocalVehicles((prev) =>
        prev.map((v) => (v.id === vehicleId ? { ...v, mileage } : v))
      );
    }
    showToast("Odometer updated.");
  };

  const handleSaveVerifiedSpecs = async (
    vehicleId: string,
    specs: VerifiedFluidSpecs
  ) => {
    if (authUser) {
      await updateVehicleVerifiedSpecsInFirestore(vehicleId, specs);
      showToast("Verified fluid capacities saved to Firestore.");
    } else {
      setLocalVehicles((prev) =>
        prev.map((v) =>
          v.id === vehicleId ? { ...v, verifiedFluidSpecs: specs } : v
        )
      );
      showToast("Verified fluid capacities saved.");
    }
  };

  const handleDeleteVehicle = async (vehicleId: string) => {
    const recIds = records
      .filter((r) => r.vehicleId === vehicleId)
      .map((r) => r.id);

    if (authUser) {
      await deleteVehicleWithRecordsInFirestore(vehicleId, recIds);
    } else {
      setLocalVehicles((prev) => prev.filter((v) => v.id !== vehicleId));
      setLocalRecords((prev) => prev.filter((r) => r.vehicleId !== vehicleId));
    }
    setActiveTab("garage");
    showToast("Vehicle removed from garage.");
  };

  const handleTogglePublicLedger = async (nextPublic: boolean) => {
    if (!currentVehicle) return;
    const recIds = currentVehicleRecords.map((r) => r.id);
    if (authUser) {
      await toggleVehiclePublicLedgerInFirestore(
        currentVehicle.id,
        nextPublic,
        recIds
      );
    } else {
      setLocalVehicles((prev) =>
        prev.map((v) =>
          v.id === currentVehicle.id ? { ...v, isPublicLedger: nextPublic } : v
        )
      );
    }
    showToast(
      nextPublic
        ? "Public Verified Ledger link enabled."
        : "Public ledger set to private."
    );
  };

  // --- MAINTENANCE LOG ACTIONS ---
  const handleSaveRecord = async (
    entry: Omit<
      MaintenanceRecord,
      "id" | "ownerId" | "vehicleId" | "isPublicLedger"
    >
  ) => {
    if (!currentVehicle) return;
    if (authUser) {
      await createRecordInFirestore(authUser.uid, currentVehicle, entry);
      showToast("Service entry saved to Firestore.");
    } else {
      const newRec: MaintenanceRecord = {
        ...entry,
        id: `rec_${Date.now()}`,
        vehicleId: currentVehicle.id,
        isPublicLedger: currentVehicle.isPublicLedger,
      };
      setLocalRecords((prev) => [newRec, ...prev]);
      if (entry.mileage > currentVehicle.mileage) {
        setLocalVehicles((prev) =>
          prev.map((v) =>
            v.id === currentVehicle.id ? { ...v, mileage: entry.mileage } : v
          )
        );
      }
      showToast("Service entry logged.");
    }
  };

  const handleBulkImportRecords = async (
    entries: Array<
      Omit<MaintenanceRecord, "id" | "ownerId" | "vehicleId" | "isPublicLedger">
    >
  ) => {
    if (!currentVehicle || entries.length === 0) return;

    if (authUser) {
      await batchCreateRecordsInFirestore(authUser.uid, currentVehicle, entries);
      showToast(
        `Imported ${entries.length} historical service record${
          entries.length === 1 ? "" : "s"
        } to Firestore.`
      );
    } else {
      const now = Date.now();
      const newRecords: MaintenanceRecord[] = entries.map((entry, idx) => ({
        ...entry,
        id: `rec_${now}_${idx}`,
        vehicleId: currentVehicle.id,
        isPublicLedger: currentVehicle.isPublicLedger,
      }));
      setLocalRecords((prev) => [...newRecords, ...prev]);

      const highestImportedMileage = entries.reduce(
        (max, r) => (r.mileage > max ? r.mileage : max),
        currentVehicle.mileage
      );
      if (highestImportedMileage > currentVehicle.mileage) {
        setLocalVehicles((prev) =>
          prev.map((v) =>
            v.id === currentVehicle.id
              ? { ...v, mileage: highestImportedMileage }
              : v
          )
        );
      }
      showToast(
        `Imported ${entries.length} Carfax / service record${
          entries.length === 1 ? "" : "s"
        } into your ledger.`
      );
    }
  };

  const handleDeleteRecord = async (vehicleId: string, recordId: string) => {
    if (authUser) {
      await deleteRecordInFirestore(vehicleId, recordId);
    } else {
      setLocalRecords((prev) => prev.filter((r) => r.id !== recordId));
    }
    showToast("Maintenance record deleted.");
  };

  const totalSpendAll = records.reduce((sum, r) => sum + r.cost, 0);

  const navItems: Array<{ id: ActiveTab; label: string }> = [
    { id: "garage", label: "Garage" },
    { id: "vehicle", label: "Specs & Logs" },
    { id: "analytics", label: "Analytics" },
    { id: "public_ledger", label: "Buyer Packet" },
    { id: "profile", label: isAuthenticated ? "Profile" : "Plan & Sign In" },
  ];

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900 dark:bg-[#0B0C0E] dark:text-[#F4F5F7] pb-20 md:pb-10 transition-colors duration-150">
      {/* TOP BAR CONTRACT: 3 ZONES (Brand | 5 Nav Links | Theme Toggle + Primary CTA) */}
      <header className="no-print sticky top-0 z-40 h-14 bg-white/90 dark:bg-[#0B0C0E]/92 backdrop-blur-md border-b border-zinc-200 dark:border-zinc-800/80 transition-colors">
        <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line wordmark */}
          <button
            type="button"
            onClick={() => {
              setGuestLedgerData(null);
              setActiveTab("garage");
            }}
            className="font-display text-lg font-bold tracking-tight text-zinc-950 dark:text-white hover:text-amber-600 dark:hover:text-amber-400 transition-colors whitespace-nowrap shrink-0"
          >
            TorqueLedger
          </button>

          {/* Zone 2: Clean single-line text navigation links */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-6 text-sm font-medium"
          >
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setGuestLedgerData(null);
                    setActiveTab(item.id);
                  }}
                  className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                    isActive
                      ? "text-zinc-950 dark:text-white border-amber-500"
                      : "text-zinc-600 dark:text-zinc-400 border-transparent hover:text-zinc-950 dark:hover:text-zinc-100"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Global Theme Toggle + 1 Primary Action */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleToggleTheme}
              aria-label={
                theme === "dark"
                  ? "Switch to light mode"
                  : "Switch to dark mode"
              }
              title={
                theme === "dark"
                  ? "Switch to light mode"
                  : "Switch to dark mode"
              }
              className="h-9 w-9 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-100 hover:bg-zinc-200/80 dark:bg-[#131519] dark:hover:bg-[#1B1E24] text-zinc-700 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-amber-400 flex items-center justify-center transition-colors shrink-0"
            >
              {theme === "dark" ? (
                <Sun className="w-4 h-4" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                if (currentVehicle) {
                  setShowLogModal(true);
                } else {
                  setActiveTab("garage");
                  showToast("Decode a VIN to track your vehicle first.");
                }
              }}
              className="h-9 px-3.5 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-semibold text-xs rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
              <span>Log Service</span>
            </button>
          </div>
        </div>
      </header>

      {/* MAIN CONTENT VIEWPORT */}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {activeTab === "garage" && (
          <GarageView
            vehicles={vehicles}
            records={records}
            userProfile={userProfile}
            planTier={planTier}
            unlockedBuyerPackets={unlockedBuyerPackets}
            isAuthenticated={isAuthenticated}
            isAuthLoading={isAuthLoading}
            isSeeding={isSeeding}
            unit={unit}
            decodedPreview={decodedPreview}
            onClearDecodedPreview={() => setDecodedPreview(null)}
            onDecodeVin={handleDecodeVin}
            onSaveDecodedPreviewToGarage={handleSaveDecodedPreviewToGarage}
            onSelectVehicle={(id, dest = "vehicle") => {
              setSelectedVehicleId(id);
              setGuestLedgerData(null);
              setActiveTab(dest);
            }}
            onSignIn={handleSignIn}
            onOpenProfile={() => setActiveTab("profile")}
            onOpenUpgradeEnthusiast={(reason) => openEnthusiastPaywall(reason)}
            onOpenBuyerPacketForVehicle={openBuyerPacketPaywallForVehicle}
            onSeedSampleGarage={handleSeedSampleGarage}
          />
        )}

        {activeTab === "vehicle" &&
          (currentVehicle ? (
            <VehicleDashboard
              vehicle={currentVehicle}
              records={currentVehicleRecords}
              unit={unit}
              isBuyerPacketUnlocked={isCurrentVehiclePacketUnlocked}
              onBackToGarage={() => setActiveTab("garage")}
              onOpenLogModal={() => setShowLogModal(true)}
              onOpenImportHistory={() => setShowImportModal(true)}
              onOpenAnalytics={() => setActiveTab("analytics")}
              onGenerateBuyerPacket={() =>
                openBuyerPacketPaywallForVehicle(currentVehicle)
              }
              onUpdateMileage={handleUpdateMileage}
              onSaveVerifiedSpecs={handleSaveVerifiedSpecs}
              onDeleteRecord={handleDeleteRecord}
              onDeleteVehicle={handleDeleteVehicle}
              onInspectReceipt={setInspectingReceipt}
            />
          ) : (
            <div className="bg-white dark:bg-[#131519] border border-zinc-200 dark:border-zinc-800/90 rounded-2xl p-10 text-center space-y-3">
              <h2 className="text-lg font-semibold text-zinc-950 dark:text-white">
                No vehicle selected
              </h2>
              <p className="text-sm text-zinc-600 dark:text-zinc-400">
                Decode a VIN in your Garage to inspect fluid specs and log
                maintenance.
              </p>
              <button
                type="button"
                onClick={() => setActiveTab("garage")}
                className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-semibold text-sm rounded-xl"
              >
                Go to Garage
              </button>
            </div>
          ))}

        {activeTab === "analytics" &&
          (currentVehicle ? (
            <AnalyticsView
              vehicles={vehicles}
              selectedVehicle={currentVehicle}
              records={records}
              unit={unit}
              theme={theme}
              onSelectVehicleId={setSelectedVehicleId}
              onBackToVehicle={() => setActiveTab("vehicle")}
              onOpenLogModal={() => setShowLogModal(true)}
            />
          ) : (
            <div className="bg-white dark:bg-[#131519] border border-zinc-200 dark:border-zinc-800/90 rounded-2xl p-10 text-center space-y-3">
              <h2 className="text-lg font-semibold text-zinc-950 dark:text-white">
                No vehicle data for analytics
              </h2>
              <p className="text-sm text-zinc-600 dark:text-zinc-400">
                Track a vehicle in your Garage to view spending by category and
                average cost per mile.
              </p>
              <button
                type="button"
                onClick={() => setActiveTab("garage")}
                className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-semibold text-sm rounded-xl"
              >
                Go to Garage
              </button>
            </div>
          ))}

        {activeTab === "public_ledger" &&
          (guestLedgerData ? (
            <PublicLedgerView
              vehicle={guestLedgerData.vehicle}
              records={guestLedgerData.records}
              unit={unit}
              isOwner={false}
              isBuyerPacketUnlocked
              isReadOnlyGuestLink
              onBackToDashboard={() => {
                setGuestLedgerData(null);
                window.history.replaceState({}, "", window.location.pathname);
                setActiveTab("garage");
              }}
              onRequestBuyerPacketCheckout={() => {}}
              onInspectReceipt={setInspectingReceipt}
            />
          ) : currentVehicle ? (
            <PublicLedgerView
              vehicle={currentVehicle}
              records={currentVehicleRecords}
              unit={unit}
              isOwner
              isBuyerPacketUnlocked={isCurrentVehiclePacketUnlocked}
              onBackToDashboard={() => setActiveTab("vehicle")}
              onRequestBuyerPacketCheckout={() =>
                openBuyerPacketPaywallForVehicle(currentVehicle)
              }
              onTogglePublicLedger={handleTogglePublicLedger}
              onInspectReceipt={setInspectingReceipt}
            />
          ) : (
            <div className="bg-white dark:bg-[#131519] border border-zinc-200 dark:border-zinc-800/90 rounded-2xl p-10 text-center space-y-3">
              <h2 className="text-lg font-semibold text-zinc-950 dark:text-white">
                No vehicle selected for Buyer Packet
              </h2>
              <button
                type="button"
                onClick={() => setActiveTab("garage")}
                className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-semibold text-sm rounded-xl"
              >
                Go to Garage
              </button>
            </div>
          ))}

        {activeTab === "profile" && (
          <ProfileView
            isAuthenticated={isAuthenticated}
            isAuthLoading={isAuthLoading}
            userProfile={userProfile}
            planTier={planTier}
            theme={theme}
            unlockedBuyerPacketsCount={unlockedBuyerPackets.length}
            vehicleCount={vehicles.length}
            recordCount={records.length}
            totalSpend={totalSpendAll}
            isSeeding={isSeeding}
            onSignIn={handleSignIn}
            onSignOut={handleSignOut}
            onSaveProfile={handleSaveProfile}
            onChangeTheme={handleSetTheme}
            onUpgradeEnthusiast={() => openEnthusiastPaywall("second_vehicle")}
            onResetToFreeTier={handleResetToFreeTier}
            onSeedSampleGarage={handleSeedSampleGarage}
          />
        )}
      </main>

      {/* MODALS */}
      {showLogModal && currentVehicle && (
        <LogMaintenanceModal
          vehicle={currentVehicle}
          unit={unit}
          planTier={planTier}
          onClose={() => setShowLogModal(false)}
          onRequireEnthusiastOcr={() =>
            openEnthusiastPaywall("ai_receipt_ocr")
          }
          onSave={handleSaveRecord}
        />
      )}

      {showImportModal && currentVehicle && (
        <ImportHistoryModal
          vehicle={currentVehicle}
          existingRecords={currentVehicleRecords}
          unit={unit}
          onClose={() => setShowImportModal(false)}
          onImportRecords={handleBulkImportRecords}
        />
      )}

      {paywallTrigger && (
        <PaywallCheckoutModal
          trigger={paywallTrigger}
          userEmail={userProfile?.email}
          onClose={() => setPaywallTrigger(null)}
          onCompleteCheckout={handleCompleteCheckout}
        />
      )}

      {inspectingReceipt && (
        <ReceiptLightboxModal
          record={inspectingReceipt}
          unit={unit}
          onClose={() => setInspectingReceipt(null)}
        />
      )}

      {/* NON-BLOCKING TOAST NOTIFICATION */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="no-print fixed bottom-20 md:bottom-6 right-4 sm:right-6 z-50 bg-zinc-900 dark:bg-[#1B1E24] border border-zinc-700 text-white dark:text-zinc-100 text-xs font-medium px-4 py-2.5 rounded-xl shadow-xl"
        >
          {toastMessage}
        </div>
      )}

      {/* COMPACT MOBILE BOTTOM TAB BAR */}
      <nav
        aria-label="Mobile navigation"
        className="no-print md:hidden fixed bottom-0 inset-x-0 z-40 h-14 bg-white/95 dark:bg-[#0B0C0E]/95 backdrop-blur-md border-t border-zinc-200 dark:border-zinc-800 grid grid-cols-5 items-center"
      >
        <button
          type="button"
          onClick={() => {
            setGuestLedgerData(null);
            setActiveTab("garage");
          }}
          className={`h-full flex flex-col items-center justify-center gap-0.5 text-[10px] ${
            activeTab === "garage"
              ? "text-amber-600 dark:text-amber-400 font-semibold"
              : "text-zinc-500 dark:text-zinc-400"
          }`}
        >
          <Car className="w-4 h-4" />
          <span>Garage</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setGuestLedgerData(null);
            setActiveTab("vehicle");
          }}
          className={`h-full flex flex-col items-center justify-center gap-0.5 text-[10px] ${
            activeTab === "vehicle"
              ? "text-amber-600 dark:text-amber-400 font-semibold"
              : "text-zinc-500 dark:text-zinc-400"
          }`}
        >
          <Wrench className="w-4 h-4" />
          <span>Specs</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setGuestLedgerData(null);
            setActiveTab("analytics");
          }}
          className={`h-full flex flex-col items-center justify-center gap-0.5 text-[10px] ${
            activeTab === "analytics"
              ? "text-amber-600 dark:text-amber-400 font-semibold"
              : "text-zinc-500 dark:text-zinc-400"
          }`}
        >
          <BarChart3 className="w-4 h-4" />
          <span>Analytics</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setGuestLedgerData(null);
            setActiveTab("public_ledger");
          }}
          className={`h-full flex flex-col items-center justify-center gap-0.5 text-[10px] ${
            activeTab === "public_ledger"
              ? "text-amber-600 dark:text-amber-400 font-semibold"
              : "text-zinc-500 dark:text-zinc-400"
          }`}
        >
          <QrCode className="w-4 h-4" />
          <span>Packet</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setGuestLedgerData(null);
            setActiveTab("profile");
          }}
          className={`h-full flex flex-col items-center justify-center gap-0.5 text-[10px] ${
            activeTab === "profile"
              ? "text-amber-600 dark:text-amber-400 font-semibold"
              : "text-zinc-500 dark:text-zinc-400"
          }`}
        >
          <UserIcon className="w-4 h-4" />
          <span>{isAuthenticated ? "Profile" : "Plan"}</span>
        </button>
      </nav>
    </div>
  );
}
