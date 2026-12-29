import { useState } from "react";
import { AlertTriangle, Check, CheckCircle2, KeyRound, Loader2 } from "lucide-react";
import { useStudio } from "../lib/store";

export function BillingView() {
  const {
    user,
    plans,
    transactions,
    changePlan,
    grantCredits,
    t,
    locale,
    unlimitedAccess,
    redeemAccessCode,
  } = useStudio();
  const activePlan = plans.find((p) => p.id === user.planId) || plans[0];

  const [codeInput, setCodeInput] = useState("");
  const [redeeming, setRedeeming] = useState(false);
  const [redeemFeedback, setRedeemFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const handleRedeem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!codeInput.trim()) return;
    setRedeeming(true);
    setRedeemFeedback(null);
    const res = await redeemAccessCode(codeInput);
    setRedeemFeedback({ ok: res.ok, text: res.message });
    if (res.ok) setCodeInput("");
    setRedeeming(false);
  };

  return (
    <div className="space-y-10 pb-12">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
            {t.billingTitle}
          </h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
            {t.billingSub}
          </p>
        </div>
        <div className="text-right">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">{t.balanceLabel}</p>
          <p
            className={`text-2xl font-semibold font-mono tabular-nums ${
              unlimitedAccess
                ? "text-emerald-600 dark:text-emerald-400"
                : "text-zinc-900 dark:text-zinc-100"
            }`}
          >
            {unlimitedAccess
              ? t.unlimited
              : `${user.credits.toLocaleString(locale)} ${t.credits.toLowerCase()}`}
          </p>
        </div>
      </div>

      {/* Promo Access Code Card */}
      <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13151b] p-5 md:p-6">
        {unlimitedAccess ? (
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                  {t.freeAccessActive}
                </h2>
                <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1 max-w-2xl leading-relaxed">
                  {t.promoActiveDesc}
                </p>
              </div>
            </div>
            <span className="text-xs font-mono tabular-nums text-emerald-700 dark:text-emerald-300 whitespace-nowrap shrink-0">
              0 € · {t.unlimited}
            </span>
          </div>
        ) : (
          <form onSubmit={handleRedeem} className="space-y-4">
            <div className="flex items-start gap-3">
              <KeyRound className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
              <div>
                <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                  {t.promoLabel}
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  {t.promoActiveDesc}
                </p>
              </div>
            </div>
            <div className="flex flex-col sm:flex-row gap-3 max-w-lg">
              <input
                type="text"
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value)}
                placeholder={t.promoPlaceholder}
                autoComplete="off"
                className="flex-1 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3.5 py-2 text-sm font-mono uppercase tracking-wide text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-blue-600/40"
              />
              <button
                type="submit"
                disabled={redeeming || !codeInput.trim()}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 px-5 py-2 text-sm font-medium text-white transition-colors whitespace-nowrap shrink-0"
              >
                {redeeming && <Loader2 className="w-4 h-4 animate-spin" />}
                {t.promoButton}
              </button>
            </div>
            {redeemFeedback && (
              <p
                className={`text-xs font-medium ${
                  redeemFeedback.ok
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-red-600 dark:text-red-400"
                }`}
              >
                {redeemFeedback.text}
              </p>
            )}
          </form>
        )}
      </section>

      {!unlimitedAccess && user.credits < 80 && (
        <div className="rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/35 px-4 py-3 flex items-center gap-3 text-sm text-amber-800 dark:text-amber-200">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>Votre solde de crédits est bas ({user.credits} restants). Pensez à recharger ou passer à une offre supérieure.</span>
        </div>
      )}

      {/* Plans grid */}
      <section>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
          {plans.map((p) => {
            const isActive = p.id === activePlan.id;
            return (
              <div
                key={p.id}
                className={`rounded-xl border p-5 flex flex-col justify-between bg-white dark:bg-[#13151b] ${
                  isActive
                    ? "border-blue-600"
                    : "border-zinc-200 dark:border-zinc-800"
                }`}
              >
                <div>
                  <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">{p.name}</h2>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">{p.audience}</p>
                  <div className="mt-4 flex items-baseline gap-2">
                    <span className="text-3xl font-semibold font-mono tabular-nums text-zinc-900 dark:text-zinc-100">
                      {unlimitedAccess ? "0 €" : `${p.priceEur} €`}
                    </span>
                    <span className="text-xs text-zinc-500 dark:text-zinc-400">
                      {unlimitedAccess
                        ? t.planFreeUnlocked
                        : p.billingCycle === "gratuit"
                        ? ""
                        : `/ ${p.billingCycle}`}
                    </span>
                  </div>
                  <p className="mt-2 text-xs font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                    {unlimitedAccess
                      ? `${t.unlimited} · ${p.storageLimitMb} Mo · ${p.maxResolution}`
                      : `${p.monthlyCredits.toLocaleString(locale)} ${t.credits.toLowerCase()} · ${p.storageLimitMb} Mo · ${p.maxResolution}`}
                  </p>
                  <ul className="mt-5 space-y-2 text-xs text-zinc-700 dark:text-zinc-300">
                    {p.features.map((feat, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <Check className="w-3.5 h-3.5 text-blue-600 mt-0.5 shrink-0" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  disabled={isActive}
                  onClick={() => changePlan(p.id)}
                  className={`mt-6 w-full rounded-lg py-2 text-sm font-medium transition-colors ${
                    isActive
                      ? "bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400 cursor-default"
                      : "bg-blue-600 hover:bg-blue-700 text-white"
                  }`}
                >
                  {isActive ? t.planCurrent : t.planSelect}
                </button>
              </div>
            );
          })}
        </div>
        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-3">
          {unlimitedAccess
            ? t.promoActiveDesc
            : "Note : aucun prestataire de paiement externe n'est branché dans cet environnement. Les changements d'offre et recharges s'appliquent instantanément sur votre espace local."}
        </p>
      </section>

      {/* Credit Packs */}
      <section className="space-y-4">
        <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">{t.topupHeading}</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {[
            { amount: 250, price: 9, label: "Pack Essentiel" },
            { amount: 1000, price: 29, label: "Pack Production" },
            { amount: 3000, price: 69, label: "Pack Studio" },
          ].map((pack) => (
            <div
              key={pack.label}
              className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13151b] p-4 flex items-center justify-between gap-4"
            >
              <div>
                <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">{pack.label}</p>
                <p className="text-xs font-mono tabular-nums text-zinc-500 dark:text-zinc-400 mt-0.5">
                  {unlimitedAccess
                    ? `0 € · ${t.unlimited}`
                    : `+${pack.amount.toLocaleString(locale)} ${t.credits.toLowerCase()} · ${pack.price} €`}
                </p>
              </div>
              <button
                type="button"
                disabled={unlimitedAccess}
                onClick={() => grantCredits(pack.amount, `Recharge ${pack.label}`)}
                className="rounded-lg border border-zinc-200 dark:border-zinc-700 px-3 py-1.5 text-xs font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-50 whitespace-nowrap"
              >
                {unlimitedAccess ? t.planFreeUnlocked : "+"}
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Consumption Ledger */}
      <section className="space-y-4">
        <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
          {t.historyHeading}
        </h2>
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13151b] overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-zinc-200 dark:border-zinc-800 text-xs text-zinc-500 dark:text-zinc-400">
                <th className="py-3 px-4 font-medium">Opération</th>
                <th className="py-3 px-4 font-medium">Module</th>
                <th className="py-3 px-4 font-medium">Date</th>
                <th className="py-3 px-4 font-medium text-right">Variation</th>
                <th className="py-3 px-4 font-medium text-right">Solde après</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {transactions.slice(0, 20).map((tx) => (
                <tr key={tx.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-900/50">
                  <td className="py-2.5 px-4 text-zinc-900 dark:text-zinc-100">{tx.label}</td>
                  <td className="py-2.5 px-4 text-xs text-zinc-500 dark:text-zinc-400">{tx.category}</td>
                  <td className="py-2.5 px-4 text-xs font-mono tabular-nums text-zinc-500">
                    {new Date(tx.createdAt).toLocaleString(locale, {
                      day: "2-digit",
                      month: "2-digit",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </td>
                  <td
                    className={`py-2.5 px-4 text-right font-mono tabular-nums text-xs font-medium ${
                      tx.amount >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-zinc-700 dark:text-zinc-300"
                    }`}
                  >
                    {tx.amount >= 0 ? `+${tx.amount}` : tx.amount}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-xs text-zinc-900 dark:text-zinc-100">
                    {unlimitedAccess ? t.unlimited : tx.balanceAfter.toLocaleString(locale)}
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
