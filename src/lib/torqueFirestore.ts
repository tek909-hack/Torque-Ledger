import { User } from "firebase/auth";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import { INITIAL_RECORDS, INITIAL_VEHICLES } from "../data/specsEngine";
import {
  DistanceUnit,
  MaintenanceCategory,
  MaintenanceRecord,
  PlanTier,
  RecordSource,
  ThemeMode,
  UserProfile,
  Vehicle,
  VerifiedFluidSpecs,
} from "../types/torque";
import { db, handleFirestoreError, OperationType } from "./firebase";

function parseVerifiedFluidSpecs(raw: unknown): VerifiedFluidSpecs | undefined {
  if (typeof raw !== "string" || !raw.trim()) return undefined;
  try {
    const parsed = JSON.parse(raw) as Partial<VerifiedFluidSpecs>;
    if (!Array.isArray(parsed.fluids) || parsed.fluids.length === 0) {
      return undefined;
    }
    return {
      vehicleKey: String(parsed.vehicleKey || ""),
      verifiedAt: String(parsed.verifiedAt || new Date().toISOString()),
      sourceSummary: String(parsed.sourceSummary || "Multi-source verified"),
      sourcesCheckedCount:
        typeof parsed.sourcesCheckedCount === "number"
          ? parsed.sourcesCheckedCount
          : 0,
      fluids: parsed.fluids.slice(0, 12),
      citations: Array.isArray(parsed.citations)
        ? parsed.citations.slice(0, 12)
        : [],
    };
  } catch {
    return undefined;
  }
}

function serializeVerifiedFluidSpecs(specs: VerifiedFluidSpecs): string {
  const trimmed: VerifiedFluidSpecs = {
    vehicleKey: specs.vehicleKey.slice(0, 160),
    verifiedAt: specs.verifiedAt.slice(0, 40),
    sourceSummary: specs.sourceSummary.slice(0, 260),
    sourcesCheckedCount: Math.max(0, Math.min(50, specs.sourcesCheckedCount)),
    fluids: specs.fluids.slice(0, 10).map((f) => ({
      name: String(f.name || "").slice(0, 80),
      capacity: String(f.capacity || "").slice(0, 100),
      viscosity: String(f.viscosity || "").slice(0, 140),
      torqueSpec: String(f.torqueSpec || "").slice(0, 100),
      interval: String(f.interval || "").slice(0, 80),
      notes: String(f.notes || "").slice(0, 360),
      confidence: f.confidence,
      sourceReadings: Array.isArray(f.sourceReadings)
        ? f.sourceReadings.slice(0, 5).map((sr) => ({
            sourceName: String(sr.sourceName || "").slice(0, 60),
            reportedCapacity: String(sr.reportedCapacity || "").slice(0, 80),
            reportedSpec: sr.reportedSpec
              ? String(sr.reportedSpec).slice(0, 100)
              : undefined,
          }))
        : undefined,
      discrepancyNote: f.discrepancyNote
        ? String(f.discrepancyNote).slice(0, 220)
        : undefined,
      isManualOverride: f.isManualOverride ? true : undefined,
    })),
    citations: (specs.citations || []).slice(0, 10).map((c) => ({
      title: String(c.title || "").slice(0, 120),
      url: String(c.url || "").slice(0, 300),
      domain: String(c.domain || "").slice(0, 80),
    })),
  };

  let serialized = JSON.stringify(trimmed);
  if (serialized.length > 23500) {
    trimmed.citations = trimmed.citations.slice(0, 5);
    trimmed.fluids = trimmed.fluids.map((f) => ({
      ...f,
      sourceReadings: f.sourceReadings?.slice(0, 3),
    }));
    serialized = JSON.stringify(trimmed);
  }
  return serialized.slice(0, 23900);
}

const VALID_CATEGORIES: MaintenanceCategory[] = [
  "Fluids",
  "Brakes",
  "Suspension",
  "Engine",
  "Tires",
];

const VALID_SOURCES: RecordSource[] = ["diy", "carfax_import", "shop_invoice"];

function sanitizeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, "");
}

export function sanitizeSlug(input: string): string {
  const clean = input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 110);
  return clean.length >= 4 ? clean : `veh-${Date.now().toString(36)}`;
}

export function sanitizeYear(input: string): string {
  const digits = input.replace(/[^0-9]/g, "").slice(0, 4);
  return digits.length === 4 ? digits : String(new Date().getFullYear());
}

export function compressReceiptImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read receipt file."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Invalid image file."));
      img.onload = () => {
        const maxWidth = 640;
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(String(reader.result || "").slice(0, 145000));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        let quality = 0.68;
        let dataUrl = canvas.toDataURL("image/jpeg", quality);
        while (dataUrl.length > 140000 && quality > 0.25) {
          quality -= 0.12;
          dataUrl = canvas.toDataURL("image/jpeg", quality);
        }
        resolve(dataUrl.slice(0, 145000));
      };
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  });
}

// --- USER PROFILES ---

export async function ensureUserProfile(
  user: User,
  initialTheme: ThemeMode = "dark"
): Promise<UserProfile> {
  const path = `users/${user.uid}`;
  const ref = doc(db, "users", user.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data();
      const storedTheme: ThemeMode | undefined =
        data.themePreference === "light" || data.themePreference === "dark"
          ? (data.themePreference as ThemeMode)
          : undefined;
      return {
        uid: user.uid,
        displayName: String(data.displayName || user.displayName || "Driver"),
        email: String(data.email || user.email || ""),
        photoURL: data.photoURL ? String(data.photoURL) : undefined,
        garageName: String(data.garageName || "My Garage"),
        preferredUnits:
          data.preferredUnits === "km" ? "km" : ("miles" as DistanceUnit),
        bio: data.bio ? String(data.bio) : undefined,
        planTier:
          data.planTier === "enthusiast" ? ("enthusiast" as PlanTier) : "free",
        unlockedBuyerPackets: Array.isArray(data.unlockedBuyerPackets)
          ? data.unlockedBuyerPackets.map(String).slice(0, 50)
          : [],
        themePreference: storedTheme,
      };
    }

    const displayName = (
      user.displayName ||
      user.email?.split("@")[0] ||
      "Enthusiast"
    )
      .trim()
      .slice(0, 80);
    const garageName = `${displayName.split(" ")[0]}'s Garage`.slice(0, 80);
    const cleanTheme: ThemeMode = initialTheme === "light" ? "light" : "dark";
    const payload: Record<string, unknown> = {
      uid: user.uid,
      displayName,
      email: (user.email || "user@example.com").slice(0, 160),
      garageName,
      preferredUnits: "miles",
      planTier: "free",
      unlockedBuyerPackets: [],
      themePreference: cleanTheme,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (user.photoURL && user.photoURL.length <= 500) {
      payload.photoURL = user.photoURL;
    }

    await setDoc(ref, payload);
    return {
      uid: user.uid,
      displayName,
      email: String(payload.email),
      photoURL: user.photoURL || undefined,
      garageName,
      preferredUnits: "miles",
      planTier: "free",
      unlockedBuyerPackets: [],
      themePreference: cleanTheme,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserProfile(
  uid: string,
  updates: {
    displayName: string;
    garageName: string;
    preferredUnits: DistanceUnit;
    bio?: string;
    themePreference?: ThemeMode;
  }
): Promise<void> {
  const path = `users/${uid}`;
  const ref = doc(db, "users", uid);
  try {
    const payload: Record<string, unknown> = {
      displayName: updates.displayName.trim().slice(0, 80) || "Driver",
      garageName: updates.garageName.trim().slice(0, 80) || "My Garage",
      preferredUnits: updates.preferredUnits === "km" ? "km" : "miles",
      bio: (updates.bio || "").trim().slice(0, 240),
      updatedAt: serverTimestamp(),
    };
    if (
      updates.themePreference === "light" ||
      updates.themePreference === "dark"
    ) {
      payload.themePreference = updates.themePreference;
    }
    await updateDoc(ref, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateUserThemePreference(
  uid: string,
  themePreference: ThemeMode
): Promise<void> {
  const path = `users/${uid}`;
  const ref = doc(db, "users", uid);
  try {
    await updateDoc(ref, {
      themePreference: themePreference === "light" ? "light" : "dark",
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateUserEntitlements(
  uid: string,
  updates: {
    planTier: PlanTier;
    unlockedBuyerPackets: string[];
  }
): Promise<void> {
  const path = `users/${uid}`;
  const ref = doc(db, "users", uid);
  try {
    const cleanPackets = Array.from(
      new Set(
        updates.unlockedBuyerPackets
          .map((id) => id.trim().slice(0, 128))
          .filter(Boolean)
      )
    ).slice(0, 50);
    await updateDoc(ref, {
      planTier: updates.planTier === "enthusiast" ? "enthusiast" : "free",
      unlockedBuyerPackets: cleanPackets,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeToUserProfile(
  uid: string,
  onData: (profile: UserProfile | null) => void,
  onError?: (err: Error) => void
) {
  const path = `users/${uid}`;
  return onSnapshot(
    doc(db, "users", uid),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const d = snap.data();
      const storedTheme: ThemeMode | undefined =
        d.themePreference === "light" || d.themePreference === "dark"
          ? (d.themePreference as ThemeMode)
          : undefined;
      onData({
        uid,
        displayName: String(d.displayName || "Driver"),
        email: String(d.email || ""),
        photoURL: d.photoURL ? String(d.photoURL) : undefined,
        garageName: String(d.garageName || "My Garage"),
        preferredUnits: d.preferredUnits === "km" ? "km" : "miles",
        bio: d.bio ? String(d.bio) : undefined,
        planTier: d.planTier === "enthusiast" ? "enthusiast" : "free",
        unlockedBuyerPackets: Array.isArray(d.unlockedBuyerPackets)
          ? d.unlockedBuyerPackets.map(String).slice(0, 50)
          : [],
        themePreference: storedTheme,
      });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) onError(wrapped);
      }
    }
  );
}

// --- VEHICLES ---

export function subscribeToUserVehicles(
  uid: string,
  onData: (vehicles: Vehicle[]) => void,
  onError?: (err: Error) => void
) {
  const path = "vehicles";
  const q = query(collection(db, "vehicles"), where("ownerId", "==", uid));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: Vehicle[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          ownerId: String(d.ownerId || uid),
          vin: String(d.vin || ""),
          year: String(d.year || ""),
          make: String(d.make || ""),
          model: String(d.model || ""),
          trim: String(d.trim || "Base"),
          engine: String(d.engine || ""),
          displacement: String(d.displacement || "2.5"),
          driveType: String(d.driveType || "FWD"),
          fuelType: d.fuelType ? String(d.fuelType) : undefined,
          bodyClass: d.bodyClass ? String(d.bodyClass) : undefined,
          mileage: typeof d.mileage === "number" ? d.mileage : 0,
          publicSlug: String(d.publicSlug || docSnap.id),
          isPublicLedger: Boolean(d.isPublicLedger),
          heroImage: d.heroImage ? String(d.heroImage) : undefined,
          verifiedFluidSpecs: parseVerifiedFluidSpecs(d.verifiedFluidSpecsJson),
        };
      });
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) onError(wrapped);
      }
    }
  );
}

export async function createVehicleInFirestore(
  uid: string,
  input: Omit<Vehicle, "id" | "ownerId">
): Promise<Vehicle> {
  const id = sanitizeId("veh");
  const path = `vehicles/${id}`;
  const cleanVin = input.vin.trim().toUpperCase();
  const cleanYear = sanitizeYear(input.year);
  const cleanSlug = sanitizeSlug(input.publicSlug);

  const payload: Record<string, unknown> = {
    ownerId: uid,
    vin: cleanVin,
    year: cleanYear,
    make: input.make.trim().slice(0, 60) || "Unknown",
    model: input.model.trim().slice(0, 80) || "Model",
    trim: (input.trim || "Base").trim().slice(0, 80),
    engine: (input.engine || "Standard").trim().slice(0, 100),
    displacement: (input.displacement || "2.5").trim().slice(0, 16),
    driveType: (input.driveType || "FWD").trim().slice(0, 40),
    mileage: Math.min(2000000, Math.max(0, Math.round(input.mileage || 0))),
    publicSlug: cleanSlug,
    isPublicLedger: Boolean(input.isPublicLedger),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (input.fuelType) {
    payload.fuelType = input.fuelType.trim().slice(0, 40);
  }
  if (input.bodyClass) {
    payload.bodyClass = input.bodyClass.trim().slice(0, 60);
  }
  if (input.heroImage && input.heroImage.length <= 500) {
    payload.heroImage = input.heroImage;
  }
  if (input.verifiedFluidSpecs) {
    payload.verifiedFluidSpecsJson = serializeVerifiedFluidSpecs(
      input.verifiedFluidSpecs
    );
  }

  try {
    await setDoc(doc(db, "vehicles", id), payload);
    return {
      ...input,
      id,
      ownerId: uid,
      vin: cleanVin,
      year: cleanYear,
      publicSlug: cleanSlug,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateVehicleMileageInFirestore(
  vehicleId: string,
  mileage: number
): Promise<void> {
  const path = `vehicles/${vehicleId}`;
  const clamped = Math.min(2000000, Math.max(0, Math.round(mileage)));
  try {
    await updateDoc(doc(db, "vehicles", vehicleId), {
      mileage: clamped,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateVehicleVerifiedSpecsInFirestore(
  vehicleId: string,
  verifiedFluidSpecs: VerifiedFluidSpecs
): Promise<void> {
  const path = `vehicles/${vehicleId}`;
  try {
    await updateDoc(doc(db, "vehicles", vehicleId), {
      verifiedFluidSpecsJson: serializeVerifiedFluidSpecs(verifiedFluidSpecs),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function toggleVehiclePublicLedgerInFirestore(
  vehicleId: string,
  isPublicLedger: boolean,
  recordIds: string[]
): Promise<void> {
  const path = `vehicles/${vehicleId}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, "vehicles", vehicleId), {
      isPublicLedger,
      updatedAt: serverTimestamp(),
    });
    for (const recId of recordIds) {
      batch.update(doc(db, "vehicles", vehicleId, "records", recId), {
        isPublicLedger,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteVehicleWithRecordsInFirestore(
  vehicleId: string,
  recordIds: string[]
): Promise<void> {
  const path = `vehicles/${vehicleId}`;
  try {
    const batch = writeBatch(db);
    for (const recId of recordIds) {
      batch.delete(doc(db, "vehicles", vehicleId, "records", recId));
    }
    batch.delete(doc(db, "vehicles", vehicleId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- MAINTENANCE RECORDS ---

export function subscribeToVehicleRecords(
  uid: string,
  vehicleId: string,
  onData: (records: MaintenanceRecord[]) => void,
  onError?: (err: Error) => void
) {
  const path = `vehicles/${vehicleId}/records`;
  const q = query(
    collection(db, "vehicles", vehicleId, "records"),
    where("ownerId", "==", uid)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list: MaintenanceRecord[] = snapshot.docs
        .map((docSnap) => {
          const d = docSnap.data();
          return {
            id: docSnap.id,
            ownerId: String(d.ownerId || uid),
            vehicleId,
            title: String(d.title || ""),
            date: String(d.date || ""),
            mileage: typeof d.mileage === "number" ? d.mileage : 0,
            category: VALID_CATEGORIES.includes(d.category)
              ? (d.category as MaintenanceCategory)
              : "Fluids",
            cost: typeof d.cost === "number" ? d.cost : 0,
            notes: String(d.notes || ""),
            partsUsed: Array.isArray(d.partsUsed)
              ? d.partsUsed.map(String)
              : [],
            verified: Boolean(d.verified),
            isPublicLedger: Boolean(d.isPublicLedger),
            receiptImage: d.receiptImage ? String(d.receiptImage) : undefined,
            source: VALID_SOURCES.includes(d.source)
              ? (d.source as RecordSource)
              : undefined,
            shopName: d.shopName ? String(d.shopName) : undefined,
          };
        })
        .sort((a, b) => b.date.localeCompare(a.date));
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) onError(wrapped);
      }
    }
  );
}

export async function createRecordInFirestore(
  uid: string,
  vehicle: Vehicle,
  input: Omit<MaintenanceRecord, "id" | "ownerId" | "vehicleId" | "isPublicLedger">
): Promise<MaintenanceRecord> {
  const id = sanitizeId("rec");
  const path = `vehicles/${vehicle.id}/records/${id}`;
  const safeParts = (input.partsUsed || [])
    .map((p) => p.trim().slice(0, 100))
    .filter(Boolean)
    .slice(0, 15);
  const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(input.date)
    ? input.date
    : new Date().toISOString().split("T")[0];
  const safeMileage = Math.min(
    2000000,
    Math.max(0, Math.round(input.mileage || vehicle.mileage))
  );
  const safeCost = Math.min(
    500000,
    Math.max(0, Number(input.cost.toFixed(2)) || 0)
  );

  const payload: Record<string, unknown> = {
    ownerId: uid,
    vehicleId: vehicle.id,
    title: input.title.trim().slice(0, 140),
    date: safeDate,
    mileage: safeMileage,
    category: VALID_CATEGORIES.includes(input.category)
      ? input.category
      : "Fluids",
    cost: safeCost,
    notes: (input.notes || "").trim().slice(0, 1000),
    partsUsed: safeParts,
    verified: Boolean(input.receiptImage),
    isPublicLedger: Boolean(vehicle.isPublicLedger),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (input.receiptImage && input.receiptImage.length <= 150000) {
    payload.receiptImage = input.receiptImage;
  }
  if (input.source && VALID_SOURCES.includes(input.source)) {
    payload.source = input.source;
  }
  if (input.shopName && input.shopName.trim().length > 0) {
    payload.shopName = input.shopName.trim().slice(0, 120);
  }

  try {
    await setDoc(doc(db, "vehicles", vehicle.id, "records", id), payload);
    if (safeMileage > vehicle.mileage) {
      await updateVehicleMileageInFirestore(vehicle.id, safeMileage);
    }
    return {
      id,
      ownerId: uid,
      vehicleId: vehicle.id,
      title: String(payload.title),
      date: safeDate,
      mileage: safeMileage,
      category: payload.category as MaintenanceCategory,
      cost: safeCost,
      notes: String(payload.notes),
      partsUsed: safeParts,
      verified: Boolean(payload.verified),
      isPublicLedger: Boolean(vehicle.isPublicLedger),
      receiptImage: payload.receiptImage
        ? String(payload.receiptImage)
        : undefined,
      source: payload.source as RecordSource | undefined,
      shopName: payload.shopName ? String(payload.shopName) : undefined,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function batchCreateRecordsInFirestore(
  uid: string,
  vehicle: Vehicle,
  entries: Array<
    Omit<MaintenanceRecord, "id" | "ownerId" | "vehicleId" | "isPublicLedger">
  >
): Promise<MaintenanceRecord[]> {
  if (entries.length === 0) return [];
  const path = `vehicles/${vehicle.id}/records`;
  const created: MaintenanceRecord[] = [];
  let maxMileage = vehicle.mileage;

  try {
    const batch = writeBatch(db);

    for (const input of entries.slice(0, 50)) {
      const id = sanitizeId("rec");
      const safeParts = (input.partsUsed || [])
        .map((p) => p.trim().slice(0, 100))
        .filter(Boolean)
        .slice(0, 15);
      const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(input.date)
        ? input.date
        : new Date().toISOString().split("T")[0];
      const safeMileage = Math.min(
        2000000,
        Math.max(0, Math.round(input.mileage || 0))
      );
      const safeCost = Math.min(
        500000,
        Math.max(0, Number((input.cost || 0).toFixed(2)) || 0)
      );
      const safeTitle = input.title.trim().slice(0, 140) || "Service Record";
      const safeCat: MaintenanceCategory = VALID_CATEGORIES.includes(
        input.category
      )
        ? input.category
        : "Fluids";
      const safeNotes = (input.notes || "").trim().slice(0, 1000);
      const safeSource: RecordSource | undefined =
        input.source && VALID_SOURCES.includes(input.source)
          ? input.source
          : undefined;
      const safeShop =
        input.shopName && input.shopName.trim().length > 0
          ? input.shopName.trim().slice(0, 120)
          : undefined;

      const payload: Record<string, unknown> = {
        ownerId: uid,
        vehicleId: vehicle.id,
        title: safeTitle.length >= 2 ? safeTitle : "Service Record",
        date: safeDate,
        mileage: safeMileage,
        category: safeCat,
        cost: safeCost,
        notes: safeNotes,
        partsUsed: safeParts,
        verified: Boolean(input.receiptImage),
        isPublicLedger: Boolean(vehicle.isPublicLedger),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      if (input.receiptImage && input.receiptImage.length <= 150000) {
        payload.receiptImage = input.receiptImage;
      }
      if (safeSource) {
        payload.source = safeSource;
      }
      if (safeShop) {
        payload.shopName = safeShop;
      }

      batch.set(doc(db, "vehicles", vehicle.id, "records", id), payload);

      if (safeMileage > maxMileage) {
        maxMileage = safeMileage;
      }

      created.push({
        id,
        ownerId: uid,
        vehicleId: vehicle.id,
        title: String(payload.title),
        date: safeDate,
        mileage: safeMileage,
        category: safeCat,
        cost: safeCost,
        notes: safeNotes,
        partsUsed: safeParts,
        verified: Boolean(payload.verified),
        isPublicLedger: Boolean(vehicle.isPublicLedger),
        receiptImage: payload.receiptImage
          ? String(payload.receiptImage)
          : undefined,
        source: safeSource,
        shopName: safeShop,
      });
    }

    if (maxMileage > vehicle.mileage) {
      batch.update(doc(db, "vehicles", vehicle.id), {
        mileage: maxMileage,
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
    return created;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteRecordInFirestore(
  vehicleId: string,
  recordId: string
): Promise<void> {
  const path = `vehicles/${vehicleId}/records/${recordId}`;
  try {
    await deleteDoc(doc(db, "vehicles", vehicleId, "records", recordId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- PUBLIC LEDGER LOOKUP (FOR QR BUYER LINKS) ---

export async function fetchPublicLedgerBySlug(slug: string): Promise<{
  vehicle: Vehicle;
  records: MaintenanceRecord[];
} | null> {
  const path = "vehicles";
  try {
    const q = query(
      collection(db, "vehicles"),
      where("publicSlug", "==", slug),
      where("isPublicLedger", "==", true)
    );
    const snap = await getDocs(q);
    if (snap.empty) return null;
    const vDoc = snap.docs[0];
    const vd = vDoc.data();
    const vehicle: Vehicle = {
      id: vDoc.id,
      ownerId: String(vd.ownerId || ""),
      vin: String(vd.vin || ""),
      year: String(vd.year || ""),
      make: String(vd.make || ""),
      model: String(vd.model || ""),
      trim: String(vd.trim || "Base"),
      engine: String(vd.engine || ""),
      displacement: String(vd.displacement || "2.5"),
      driveType: String(vd.driveType || "FWD"),
      fuelType: vd.fuelType ? String(vd.fuelType) : undefined,
      bodyClass: vd.bodyClass ? String(vd.bodyClass) : undefined,
      mileage: typeof vd.mileage === "number" ? vd.mileage : 0,
      publicSlug: String(vd.publicSlug || slug),
      isPublicLedger: true,
      heroImage: vd.heroImage ? String(vd.heroImage) : undefined,
      verifiedFluidSpecs: parseVerifiedFluidSpecs(vd.verifiedFluidSpecsJson),
    };

    const rq = query(
      collection(db, "vehicles", vDoc.id, "records"),
      where("isPublicLedger", "==", true)
    );
    const rSnap = await getDocs(rq);
    const records: MaintenanceRecord[] = rSnap.docs
      .map((rd) => {
        const d = rd.data();
        return {
          id: rd.id,
          ownerId: String(d.ownerId || ""),
          vehicleId: vDoc.id,
          title: String(d.title || ""),
          date: String(d.date || ""),
          mileage: typeof d.mileage === "number" ? d.mileage : 0,
          category: VALID_CATEGORIES.includes(d.category)
            ? (d.category as MaintenanceCategory)
            : "Fluids",
          cost: typeof d.cost === "number" ? d.cost : 0,
          notes: String(d.notes || ""),
          partsUsed: Array.isArray(d.partsUsed) ? d.partsUsed.map(String) : [],
          verified: Boolean(d.verified),
          isPublicLedger: true,
          receiptImage: d.receiptImage ? String(d.receiptImage) : undefined,
          source: VALID_SOURCES.includes(d.source)
            ? (d.source as RecordSource)
            : undefined,
          shopName: d.shopName ? String(d.shopName) : undefined,
        };
      })
      .sort((a, b) => b.date.localeCompare(a.date));

    return { vehicle, records };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

// --- SEED SAMPLE GARAGE INTO SIGNED-IN USER'S FIRESTORE ACCOUNT ---

export async function seedSampleGarageForUser(uid: string): Promise<void> {
  try {
    const idMap = new Map<string, string>();
    for (const v of INITIAL_VEHICLES) {
      const created = await createVehicleInFirestore(uid, {
        vin: v.vin,
        year: v.year,
        make: v.make,
        model: v.model,
        trim: v.trim,
        engine: v.engine,
        displacement: v.displacement,
        driveType: v.driveType,
        fuelType: v.fuelType,
        bodyClass: v.bodyClass,
        mileage: v.mileage,
        publicSlug: `${v.publicSlug}-${Math.random().toString(36).slice(2, 6)}`,
        isPublicLedger: true,
        heroImage: v.heroImage,
      });
      idMap.set(v.id, created.id);
    }

    for (const r of INITIAL_RECORDS) {
      const targetVehId = idMap.get(r.vehicleId);
      const sourceVeh = INITIAL_VEHICLES.find((v) => v.id === r.vehicleId);
      if (!targetVehId || !sourceVeh) continue;
      await createRecordInFirestore(
        uid,
        {
          ...sourceVeh,
          id: targetVehId,
          ownerId: uid,
          isPublicLedger: true,
        },
        {
          title: r.title,
          date: r.date,
          mileage: r.mileage,
          category: r.category,
          cost: r.cost,
          notes: r.notes,
          partsUsed: r.partsUsed,
          verified: r.verified,
          receiptImage: r.receiptImage,
        }
      );
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, "vehicles");
  }
}
