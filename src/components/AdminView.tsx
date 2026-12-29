import { useEffect, useState } from "react";
import { apiRequest } from "../lib/api";
import { useStudio } from "../lib/store";
import type { CreditCosts, PlanConfig } from "../types/studio";

interface ProviderRow {
  id: string;
  category: string;
  provider: string;
  model: string;
  status: string;
  endpoint: string;
  tier: string;
}

export function AdminView() {
  const {
    plans,
    updatePlan,
    costs,
    updateCosts,
    adminUsers,
    updateAdminUserRole,
    transactions,
    assets,
    scripts,
    t,
    unlimitedAccess,
  } = useStudio();

  const [providers, setProviders] = useState<ProviderRow[]>([]);
  const [costDraft, setCostDraft] = useState<CreditCosts>(costs);

  useEffect(() => {
    apiRequest<{ providers: ProviderRow[] }>("/api/providers")
      .then((res) => setProviders(res.providers))
      .catch(() => setProviders([]));
  }, []);

  const totalSpent = transactions
    .filter((t) => t.amount < 0)
    .reduce((sum, t) => sum + Math.abs(t.amount), 0);

  // Category consumption breakdown for clean SVG chart
  const byCategory = transactions
    .filter((t) => t.amount < 0)
    .reduce<Record<string, number>>((acc, t) => {
      acc[t.category] = (acc[t.category] || 0) + Math.abs(t.amount);
      return acc;
    }, {});
  const chartEntries = Object.entries(byCategory);
  const maxVal = Math.max(10, ...chartEntries.map(([, v]) => v));

  return (
    <div className="space-y-10 pb-12">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
            {t.adminTitle}
          </h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
            {t.adminSub}
          </p>
        </div>
        {unlimitedAccess && (
          <span className="text-xs font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
            {t.freeAccessActive} · {t.unlimited}
          </span>
        )}
      </div>

      {/* Overview Stats */}
      <section className="grid grid-cols-2 lg:grid-cols-4 border-y border-zinc-200 dark:border-zinc-800 divide-y lg:divide-y-0 lg:divide-x divide-zinc-200 dark:divide-zinc-800">
        <div className="py-4 px-4 first:pl-0">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">Utilisateurs gérés</p>
          <p className="mt-1 text-2xl font-semibold font-mono tabular-nums text-zinc-900 dark:text-zinc-100">
            {adminUsers.length}
          </p>
        </div>
        <div className="py-4 px-4">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">Crédits consommés</p>
          <p className="mt-1 text-2xl font-semibold font-mono tabular-nums text-zinc-900 dark:text-zinc-100">
            {totalSpent}
          </p>
        </div>
        <div className="py-4 px-4">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">Médias stockés</p>
          <p className="mt-1 text-2xl font-semibold font-mono tabular-nums text-zinc-900 dark:text-zinc-100">
            {assets.length}
          </p>
        </div>
        <div className="py-4 px-4">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">Scripts produits</p>
          <p className="mt-1 text-2xl font-semibold font-mono tabular-nums text-zinc-900 dark:text-zinc-100">
            {scripts.length}
          </p>
        </div>
      </section>

      {/* Modular AI Providers */}
      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
            Architecture modulaire des fournisseurs IA
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            Les clés d'accès restent exclusivement côté serveur. Chaque capacité est routée vers un adaptateur indépendant.
          </p>
        </div>
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13151b] overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-zinc-200 dark:border-zinc-800 text-xs text-zinc-500">
                <th className="py-3 px-4 font-medium">Service</th>
                <th className="py-3 px-4 font-medium">Fournisseur & modèle</th>
                <th className="py-3 px-4 font-medium">Route API</th>
                <th className="py-3 px-4 font-medium text-right">État</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {providers.map((p) => (
                <tr key={p.id}>
                  <td className="py-3 px-4 text-zinc-900 dark:text-zinc-100 font-medium">{p.category}</td>
                  <td className="py-3 px-4 text-xs text-zinc-600 dark:text-zinc-400">
                    {p.provider} · <span className="font-mono">{p.model}</span>
                  </td>
                  <td className="py-3 px-4 font-mono text-xs text-zinc-500">{p.endpoint}</td>
                  <td className="py-3 px-4 text-right text-xs font-medium">
                    {p.status === "ready"
                      ? "Prêt"
                      : p.status === "requires_billing"
                      ? "Clé facturée requise"
                      : "Non configuré"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Credit Costs & Consumption Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13151b] p-5 space-y-4">
          <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
            Barème des crédits par opération
          </h2>
          <div className="grid grid-cols-2 gap-3 text-xs">
            {(
              [
                { key: "script", label: "Script YouTube" },
                { key: "rewrite", label: "Réécriture / Montage IA" },
                { key: "tts", label: "Voix off TTS" },
                { key: "voiceAnalyze", label: "Analyse vocale" },
                { key: "imageStandard", label: "Image Standard" },
                { key: "imagePro", label: "Image Pro (4K)" },
                { key: "videoAi", label: "Vidéo Gemini Omni" },
                { key: "transcribe", label: "Sous-titres auto" },
              ] as Array<{ key: keyof CreditCosts; label: string }>
            ).map((item) => (
              <div key={item.key}>
                <label className="block text-zinc-500 mb-1">{item.label}</label>
                <input
                  type="number"
                  min={0}
                  value={costDraft[item.key]}
                  onChange={(e) => setCostDraft({ ...costDraft, [item.key]: Math.max(0, Number(e.target.value)) })}
                  className="w-full rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2.5 py-1.5 font-mono tabular-nums"
                />
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={() => updateCosts(costDraft)}
            className="rounded-lg bg-blue-600 hover:bg-blue-700 px-4 py-2 text-xs font-medium text-white"
          >
            Enregistrer le barème
          </button>
        </section>

        <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13151b] p-5 space-y-4">
          <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
            Répartition de la consommation
          </h2>
          {chartEntries.length === 0 ? (
            <p className="text-sm text-zinc-500 dark:text-zinc-400 py-8">
              Aucune consommation enregistrée pour l'instant.
            </p>
          ) : (
            <div className="space-y-3 pt-2">
              {chartEntries.map(([cat, val]) => (
                <div key={cat} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-zinc-700 dark:text-zinc-300">{cat}</span>
                    <span className="font-mono tabular-nums text-zinc-500">{val} crédits</span>
                  </div>
                  <div className="h-2.5 rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                    <div
                      className="h-full bg-blue-600"
                      style={{ width: `${Math.round((val / maxVal) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Pricing Configuration */}
      <section className="space-y-4">
        <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
          Configuration des offres tarifaires
        </h2>
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13151b] overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-zinc-200 dark:border-zinc-800 text-xs text-zinc-500">
                <th className="py-3 px-4 font-medium">Offre</th>
                <th className="py-3 px-4 font-medium">Prix (€)</th>
                <th className="py-3 px-4 font-medium">Crédits mensuels</th>
                <th className="py-3 px-4 font-medium">Stockage (Mo)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {plans.map((p: PlanConfig) => (
                <tr key={p.id}>
                  <td className="py-2.5 px-4 font-medium text-zinc-900 dark:text-zinc-100">{p.name}</td>
                  <td className="py-2.5 px-4">
                    <input
                      type="number"
                      min={0}
                      value={p.priceEur}
                      onChange={(e) => updatePlan({ ...p, priceEur: Math.max(0, Number(e.target.value)) })}
                      className="w-24 rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2 py-1 font-mono tabular-nums text-xs"
                    />
                  </td>
                  <td className="py-2.5 px-4">
                    <input
                      type="number"
                      min={0}
                      value={p.monthlyCredits}
                      onChange={(e) => updatePlan({ ...p, monthlyCredits: Math.max(0, Number(e.target.value)) })}
                      className="w-28 rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2 py-1 font-mono tabular-nums text-xs"
                    />
                  </td>
                  <td className="py-2.5 px-4">
                    <input
                      type="number"
                      min={100}
                      value={p.storageLimitMb}
                      onChange={(e) => updatePlan({ ...p, storageLimitMb: Math.max(100, Number(e.target.value)) })}
                      className="w-28 rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2 py-1 font-mono tabular-nums text-xs"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Users & Roles */}
      <section className="space-y-4">
        <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
          Utilisateurs et rôles
        </h2>
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13151b] overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-zinc-200 dark:border-zinc-800 text-xs text-zinc-500">
                <th className="py-3 px-4 font-medium">Nom</th>
                <th className="py-3 px-4 font-medium">E-mail</th>
                <th className="py-3 px-4 font-medium text-right">Crédits utilisés</th>
                <th className="py-3 px-4 font-medium">Dernière activité</th>
                <th className="py-3 px-4 font-medium text-right">Rôle</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {adminUsers.map((u) => (
                <tr key={u.id}>
                  <td className="py-2.5 px-4 font-medium text-zinc-900 dark:text-zinc-100">{u.name}</td>
                  <td className="py-2.5 px-4 text-xs text-zinc-500">{u.email}</td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-xs">{u.creditsUsed}</td>
                  <td className="py-2.5 px-4 text-xs text-zinc-500">{u.lastActive}</td>
                  <td className="py-2.5 px-4 text-right">
                    <select
                      value={u.role}
                      onChange={(e) => updateAdminUserRole(u.id, e.target.value as "admin" | "creator")}
                      className="rounded border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 px-2 py-1 text-xs"
                    >
                      <option value="creator">Créateur</option>
                      <option value="admin">Administrateur</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
