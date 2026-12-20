import React, { useEffect, useState } from "react";
import {
  Check,
  Cloud,
  Database,
  Lock,
  LogIn,
  LogOut,
  Moon,
  RotateCcw,
  ShieldCheck,
  Sun,
  User as UserIcon,
} from "lucide-react";
import {
  DistanceUnit,
  PlanTier,
  ThemeMode,
  UserProfile,
} from "../types/torque";

interface ProfileViewProps {
  isAuthenticated: boolean;
  isAuthLoading: boolean;
  userProfile: UserProfile | null;
  planTier: PlanTier;
  theme: ThemeMode;
  unlockedBuyerPacketsCount: number;
  vehicleCount: number;
  recordCount: number;
  totalSpend: number;
  isSeeding: boolean;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onSaveProfile: (updates: {
    displayName: string;
    garageName: string;
    preferredUnits: DistanceUnit;
    bio?: string;
    themePreference?: ThemeMode;
  }) => Promise<void>;
  onChangeTheme: (theme: ThemeMode) => Promise<void>;
  onUpgradeEnthusiast: () => void;
  onResetToFreeTier: () => Promise<void>;
  onSeedSampleGarage: () => Promise<void>;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  isAuthenticated,
  isAuthLoading,
  userProfile,
  planTier,
  theme,
  unlockedBuyerPacketsCount,
  vehicleCount,
  recordCount,
  totalSpend,
  isSeeding,
  onSignIn,
  onSignOut,
  onSaveProfile,
  onChangeTheme,
  onUpgradeEnthusiast,
  onResetToFreeTier,
  onSeedSampleGarage,
}) => {
  const [displayName, setDisplayName] = useState(
    userProfile?.displayName || ""
  );
  const [garageName, setGarageName] = useState(userProfile?.garageName || "");
  const [preferredUnits, setPreferredUnits] = useState<DistanceUnit>(
    userProfile?.preferredUnits || "miles"
  );
  const [bio, setBio] = useState(userProfile?.bio || "");
  const [isSaving, setIsSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    if (userProfile) {
      setDisplayName(userProfile.displayName);
      setGarageName(userProfile.garageName);
      setPreferredUnits(userProfile.preferredUnits);
      setBio(userProfile.bio || "");
    }
  }, [userProfile]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim() || !garageName.trim()) return;
    setIsSaving(true);
    try {
      await onSaveProfile({
        displayName: displayName.trim(),
        garageName: garageName.trim(),
        preferredUnits,
        bio: bio.trim(),
        themePreference: theme,
      });
      setSavedNotice(true);
      window.setTimeout(() => setSavedNotice(false), 2500);
    } finally {
      setIsSaving(false);
    }
  };

  if (isAuthLoading) {
    return (
      <div className="max-w-3xl mx-auto bg-white dark:bg-[#131519] border border-zinc-200 dark:border-zinc-800/90 rounded-2xl p-8 animate-pulse space-y-4">
        <div className="h-6 w-48 bg-zinc-200 dark:bg-zinc-800 rounded" />
        <div className="h-4 w-72 bg-zinc-200/80 dark:bg-zinc-800/70 rounded" />
        <div className="h-24 w-full bg-zinc-100 dark:bg-zinc-800/50 rounded-xl" />
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* PLAN & ENTITLEMENTS OVERVIEW CARD (VISIBLE BOTH SIGNED-OUT & SIGNED-IN) */}
      <section className="bg-white dark:bg-[#131519] border border-zinc-200 dark:border-zinc-800/90 rounded-2xl p-6 space-y-4 shadow-xs dark:shadow-none">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-medium text-amber-600 dark:text-amber-400">
              Active Membership &amp; Exports
            </div>
            <h1 className="text-2xl font-bold text-zinc-950 dark:text-white">
              {planTier === "enthusiast"
                ? "Enthusiast Garage ($9/month)"
                : "Free Tier"}
            </h1>
            <p className="text-xs text-zinc-600 dark:text-zinc-400">
              {planTier === "enthusiast"
                ? "Unlimited VIN decodes · Unlimited tracked vehicles · Gemini AI Receipt OCR"
                : "Unlimited VIN decodes · 1 tracked vehicle · Basic text logs"}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {planTier === "free" ? (
              <button
                type="button"
                onClick={onUpgradeEnthusiast}
                className="h-10 px-4 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-semibold text-xs rounded-xl inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Upgrade to Enthusiast · $9/mo</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void onResetToFreeTier()}
                className="h-9 px-3.5 bg-zinc-100 hover:bg-zinc-200 dark:bg-[#1B1E24] dark:hover:bg-[#23272F] text-zinc-700 dark:text-zinc-300 border border-zinc-300 dark:border-zinc-700/80 text-xs font-medium rounded-xl inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Switch to Free Tier (Test Paywalls)</span>
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-zinc-200 dark:border-zinc-800/80 text-xs">
          <div>
            <div className="text-zinc-500">Tracked Vehicles</div>
            <div className="text-base font-mono font-bold tabular-nums text-zinc-950 dark:text-white mt-0.5">
              {vehicleCount}
              {planTier === "free" ? " / 1 max" : " (unlimited)"}
            </div>
          </div>
          <div>
            <div className="text-zinc-500">AI Receipt OCR</div>
            <div className="text-base font-semibold text-zinc-950 dark:text-white mt-0.5">
              {planTier === "enthusiast" ? "Unlocked" : "Locked ($9/mo)"}
            </div>
          </div>
          <div>
            <div className="text-zinc-500">Unlocked Buyer Packets ($19)</div>
            <div className="text-base font-mono font-bold tabular-nums text-amber-600 dark:text-amber-400 mt-0.5">
              {unlockedBuyerPacketsCount}{" "}
              {unlockedBuyerPacketsCount === 1 ? "vehicle" : "vehicles"}
            </div>
          </div>
        </div>
      </section>

      {/* APPEARANCE / THEME PREFERENCE CARD (AVAILABLE SIGNED-OUT & SIGNED-IN) */}
      <section className="bg-white dark:bg-[#131519] border border-zinc-200 dark:border-zinc-800/90 rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4 shadow-xs dark:shadow-none">
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-zinc-950 dark:text-white">
            Appearance &amp; Theme
          </h2>
          <p className="text-xs text-zinc-600 dark:text-zinc-400">
            {isAuthenticated
              ? "Synced to your Firestore user profile across devices."
              : "Stored locally in this browser. Sign in to sync across devices."}
          </p>
        </div>

        <div
          role="group"
          aria-label="Theme preference"
          className="inline-flex items-center gap-1 p-1 bg-zinc-100 dark:bg-[#0B0C0E] border border-zinc-200 dark:border-zinc-800 rounded-xl"
        >
          <button
            type="button"
            onClick={() => void onChangeTheme("light")}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap ${
              theme === "light"
                ? "bg-amber-500 text-zinc-950 font-semibold"
                : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white"
            }`}
          >
            <Sun className="w-3.5 h-3.5" />
            <span>Light</span>
          </button>
          <button
            type="button"
            onClick={() => void onChangeTheme("dark")}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap ${
              theme === "dark"
                ? "bg-amber-500 text-zinc-950 font-semibold"
                : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white"
            }`}
          >
            <Moon className="w-3.5 h-3.5" />
            <span>Dark</span>
          </button>
        </div>
      </section>

      {!isAuthenticated || !userProfile ? (
        <section className="bg-white dark:bg-[#131519] border border-zinc-200 dark:border-zinc-800/90 rounded-2xl p-8 space-y-6 shadow-xs dark:shadow-none">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 text-xs text-amber-600 dark:text-amber-400 font-medium">
              <ShieldCheck className="w-4 h-4" />
              <span>Firebase Auth &amp; Cloud Firestore</span>
            </div>
            <h2 className="text-2xl font-bold text-zinc-950 dark:text-white">
              Sign in to sync your profile and garage
            </h2>
            <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed max-w-2xl">
              Create your persistent enthusiast profile to associate vehicles
              with your account, keep your theme preference, Enthusiast Garage
              subscription, and Buyer Packet exports synced across devices, and
              store every receipt in Cloud Firestore.
            </p>
          </div>

          <button
            type="button"
            onClick={() => void onSignIn()}
            className="w-full sm:w-auto h-11 px-6 bg-zinc-900 hover:bg-zinc-800 text-white dark:bg-white dark:hover:bg-zinc-200 dark:text-zinc-950 font-semibold text-sm rounded-xl transition-colors inline-flex items-center justify-center gap-2"
          >
            <LogIn className="w-4 h-4" />
            <span>Continue with Google</span>
          </button>
        </section>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800/80 pb-5">
            <div className="flex items-center gap-4">
              {userProfile.photoURL ? (
                <img
                  src={userProfile.photoURL}
                  alt={userProfile.displayName}
                  referrerPolicy="no-referrer"
                  className="w-14 h-14 rounded-2xl object-cover border border-zinc-300 dark:border-zinc-700"
                />
              ) : (
                <div className="w-14 h-14 rounded-2xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex items-center justify-center text-amber-600 dark:text-amber-400">
                  <UserIcon className="w-6 h-6" />
                </div>
              )}
              <div>
                <h2 className="text-xl font-bold text-zinc-950 dark:text-white">
                  {userProfile.displayName}
                </h2>
                <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5">
                  {userProfile.email} · {userProfile.garageName}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void onSignOut()}
              className="h-10 px-4 bg-white hover:bg-zinc-100 dark:bg-[#131519] dark:hover:bg-[#1B1E24] border border-zinc-300 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200 text-xs font-medium rounded-xl inline-flex items-center gap-2 transition-colors whitespace-nowrap"
            >
              <LogOut className="w-4 h-4 text-zinc-500 dark:text-zinc-400" />
              <span>Sign Out</span>
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <form
              onSubmit={handleSubmit}
              className="lg:col-span-7 bg-white dark:bg-[#131519] border border-zinc-200 dark:border-zinc-800/90 rounded-2xl p-6 space-y-4 shadow-xs dark:shadow-none"
            >
              <div>
                <h3 className="text-base font-semibold text-zinc-950 dark:text-white">
                  Profile &amp; Garage Settings
                </h3>
                <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5">
                  Saved privately to your Firestore account document.
                </p>
              </div>

              <div className="space-y-3.5">
                <div>
                  <label
                    htmlFor="profile-display-name"
                    className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5"
                  >
                    Display Name
                  </label>
                  <input
                    id="profile-display-name"
                    type="text"
                    required
                    maxLength={80}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="w-full h-10 bg-zinc-50 dark:bg-[#0B0C0E] border border-zinc-300 dark:border-zinc-800 rounded-xl px-3.5 text-sm text-zinc-950 dark:text-white focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div>
                  <label
                    htmlFor="profile-garage-name"
                    className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5"
                  >
                    Garage / Workshop Title
                  </label>
                  <input
                    id="profile-garage-name"
                    type="text"
                    required
                    maxLength={80}
                    value={garageName}
                    onChange={(e) => setGarageName(e.target.value)}
                    placeholder="e.g. Bay 4 Enthusiast Garage"
                    className="w-full h-10 bg-zinc-50 dark:bg-[#0B0C0E] border border-zinc-300 dark:border-zinc-800 rounded-xl px-3.5 text-sm text-zinc-950 dark:text-white placeholder-zinc-400 dark:placeholder-zinc-500 focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div>
                  <span className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                    Preferred Distance Unit
                  </span>
                  <div className="inline-flex items-center gap-1 p-1 bg-zinc-100 dark:bg-[#0B0C0E] border border-zinc-200 dark:border-zinc-800 rounded-xl">
                    <button
                      type="button"
                      onClick={() => setPreferredUnits("miles")}
                      className={`px-4 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                        preferredUnits === "miles"
                          ? "bg-amber-500 text-zinc-950 font-semibold"
                          : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white"
                      }`}
                    >
                      Miles (mi)
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreferredUnits("km")}
                      className={`px-4 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                        preferredUnits === "km"
                          ? "bg-amber-500 text-zinc-950 font-semibold"
                          : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white"
                      }`}
                    >
                      Kilometers (km)
                    </button>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="profile-bio"
                    className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5"
                  >
                    Workshop Notes / Bio (optional)
                  </label>
                  <textarea
                    id="profile-bio"
                    rows={3}
                    maxLength={240}
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    placeholder="Track-day prep, OEM+ maintenance, and DIY service history."
                    className="w-full bg-zinc-50 dark:bg-[#0B0C0E] border border-zinc-300 dark:border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm text-zinc-950 dark:text-white placeholder-zinc-400 dark:placeholder-zinc-500 focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>

              <div className="pt-2 flex items-center justify-between gap-3">
                {savedNotice ? (
                  <span className="inline-flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                    <Check className="w-4 h-4" />
                    Profile saved to Firestore
                  </span>
                ) : (
                  <span className="text-xs text-zinc-500">
                    Owner-only private profile
                  </span>
                )}

                <button
                  type="submit"
                  disabled={isSaving}
                  className="h-10 px-5 bg-amber-500 hover:bg-amber-400 disabled:bg-zinc-200 dark:disabled:bg-zinc-800 disabled:text-zinc-400 dark:disabled:text-zinc-500 text-zinc-950 font-semibold text-sm rounded-xl transition-colors whitespace-nowrap"
                >
                  {isSaving ? "Saving..." : "Save Profile"}
                </button>
              </div>
            </form>

            <div className="lg:col-span-5 space-y-4">
              <div className="bg-white dark:bg-[#131519] border border-zinc-200 dark:border-zinc-800/90 rounded-2xl p-6 space-y-4 shadow-xs dark:shadow-none">
                <div className="flex items-center gap-2 text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                  <Cloud className="w-4 h-4" />
                  <span>Cloud Firestore Connected</span>
                </div>

                <div className="divide-y divide-zinc-200 dark:divide-zinc-800/80 text-sm">
                  <div className="py-2.5 flex justify-between">
                    <span className="text-zinc-600 dark:text-zinc-400">
                      Stored Vehicles
                    </span>
                    <span className="font-mono font-semibold tabular-nums text-zinc-950 dark:text-white">
                      {vehicleCount}
                    </span>
                  </div>
                  <div className="py-2.5 flex justify-between">
                    <span className="text-zinc-600 dark:text-zinc-400">
                      Maintenance Records
                    </span>
                    <span className="font-mono font-semibold tabular-nums text-zinc-950 dark:text-white">
                      {recordCount}
                    </span>
                  </div>
                  <div className="py-2.5 flex justify-between">
                    <span className="text-zinc-600 dark:text-zinc-400">
                      Documented Outlay
                    </span>
                    <span className="font-mono font-semibold tabular-nums text-amber-600 dark:text-amber-400">
                      ${totalSpend.toFixed(2)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="bg-white dark:bg-[#131519] border border-zinc-200 dark:border-zinc-800/90 rounded-2xl p-6 space-y-3 shadow-xs dark:shadow-none">
                <h3 className="text-sm font-semibold text-zinc-950 dark:text-white">
                  Starter Fleet Helper
                </h3>
                <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                  Populate your Firestore account with sample vehicles and
                  maintenance history to explore analytics and Buyer Packets.
                </p>
                <button
                  type="button"
                  disabled={isSeeding}
                  onClick={() => void onSeedSampleGarage()}
                  className="w-full h-10 bg-zinc-100 hover:bg-zinc-200 dark:bg-[#1B1E24] dark:hover:bg-[#23272F] disabled:opacity-50 text-zinc-800 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-700/80 rounded-xl text-xs font-medium inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <Database className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  <span>
                    {isSeeding
                      ? "Saving sample fleet..."
                      : "Load Sample Garage to Account"}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
