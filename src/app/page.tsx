"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Plus,
  Settings,
  X,
  DollarSign,
  TrendingUp,
  Trash2,
  Calendar,
  Repeat,
  Moon,
  Sun,
} from "lucide-react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import { Auth } from "@supabase/auth-ui-react";
import { ThemeSupa } from "@supabase/auth-ui-shared";

const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL ?? "https://budget-app-blond-delta.vercel.app";

// ---- Types ----
type Frequency = "weekly" | "biweekly" | "monthly";

type Income = {
  id: number;
  description: string;
  amount: number;
  frequency: Frequency;
};

type FixedExpense = {
  id: number;
  description: string;
  amount: number;
  frequency: Frequency;
};

type DailyExpense = {
  id: number;
  description: string;
  amount: number;
  dateKey: string; // YYYY-MM-DD
  time: string; // HH:mm
};

// ---- Utilities ----
const frequencyToDays: Record<Frequency, number> = {
  weekly: 7,
  biweekly: 14,
  // Average month length to avoid under/over-estimating monthly cadence
  monthly: 30.4375,
};

function daysInMonth(d: Date) {
  const year = d.getFullYear();
  const month = d.getMonth();
  return new Date(year, month + 1, 0).getDate();
}

function fmtCurrency(
  n: number,
  locale?: string | string[],
  currency: string = "USD"
) {
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(n);
}

function todayKey(date = new Date()) {
  return date.toISOString().split("T")[0];
}

// ---- Local Storage Keys ----
const LS_KEYS = {
  incomes: "budget_v1_incomes",
  fixed: "budget_v1_fixed",
  daily: "budget_v1_daily",
  theme: "budget_v1_theme",
  currency: "budget_v1_currency",
} as const;

type ThemeMode = "light" | "dark";

export default function ModernBudgetApp() {
  // Core state
  const [incomes, setIncomes] = useState<Income[]>([]);
  const [fixedExpenses, setFixedExpenses] = useState<FixedExpense[]>([]);
  const [dailyExpenses, setDailyExpenses] = useState<DailyExpense[]>([]);

  // UI state
  const [showAddModal, setShowAddModal] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showAuth, setShowAuth] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [bottomView, setBottomView] = useState<"unexpected" | "recurring">(
    "unexpected"
  );
  const [theme, setTheme] = useState<ThemeMode>("light");

  // Add/Edit form state
  const [amount, setAmount] = useState<string>("");
  const [description, setDescription] = useState<string>("");
  const [entryType, setEntryType] = useState<"income" | "expense">("expense");
  const [isRecurring, setIsRecurring] = useState<boolean>(false);
  const [frequency, setFrequency] = useState<Frequency>("monthly");

  // Settings
  const [currency, setCurrency] = useState<string>("USD");

  // Auth lifecycle
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_evt, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  // ---- Persistence ----
  useEffect(() => {
    try {
      const i = localStorage.getItem(LS_KEYS.incomes);
      const f = localStorage.getItem(LS_KEYS.fixed);
      const d = localStorage.getItem(LS_KEYS.daily);
      const t = localStorage.getItem(LS_KEYS.theme);
      const c = localStorage.getItem(LS_KEYS.currency);
      if (i) setIncomes(JSON.parse(i));
      if (f) setFixedExpenses(JSON.parse(f));
      if (d) setDailyExpenses(JSON.parse(d));
      if (t === "dark" || t === "light") setTheme(t);
      if (c) setCurrency(c);
    } catch (err) {
      console.warn("Failed to load saved data:", err);
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(LS_KEYS.incomes, JSON.stringify(incomes));
      localStorage.setItem(LS_KEYS.fixed, JSON.stringify(fixedExpenses));
      localStorage.setItem(LS_KEYS.daily, JSON.stringify(dailyExpenses));
    } catch {}
  }, [incomes, fixedExpenses, dailyExpenses]);

  useEffect(() => {
    try {
      localStorage.setItem(LS_KEYS.theme, theme);
    } catch {}
    if (typeof document !== "undefined") {
      document.documentElement.classList.toggle("dark", theme === "dark");
    }
  }, [theme]);

  useEffect(() => {
    try {
      localStorage.setItem(LS_KEYS.currency, currency);
    } catch {}
  }, [currency]);

  // ---- Derived numbers ----
  const calcDailyAmount = (amt: number, freq: Frequency) =>
    amt / frequencyToDays[freq];

  const totalDailyIncome = useMemo(
    () =>
      incomes.reduce(
        (sum, i) => sum + calcDailyAmount(i.amount, i.frequency),
        0
      ),
    [incomes]
  );

  const totalDailyFixed = useMemo(
    () =>
      fixedExpenses.reduce(
        (sum, e) => sum + calcDailyAmount(e.amount, e.frequency),
        0
      ),
    [fixedExpenses]
  );

  const dailyBudget = useMemo(
    () => totalDailyIncome - totalDailyFixed,
    [totalDailyIncome, totalDailyFixed]
  );

  const today = new Date();
  const todayKeyStr = todayKey(today);

  const todaySpent = useMemo(
    () =>
      dailyExpenses
        .filter((e) => e.dateKey === todayKeyStr)
        .reduce((s, e) => s + e.amount, 0),
    [dailyExpenses, todayKeyStr]
  );

  const todayRemaining = dailyBudget - todaySpent;
  const isPositive = todayRemaining >= 0;
  const hasSetup = incomes.length > 0 || fixedExpenses.length > 0;

  // Monthly roll-up
  const monthDays = daysInMonth(today);
  const monthStart = new Date(today.getFullYear(), today.getMonth(), 1)
    .toISOString()
    .slice(0, 10);
  const monthEnd = new Date(today.getFullYear(), today.getMonth(), monthDays)
    .toISOString()
    .slice(0, 10);

  const monthlyBudget = dailyBudget * monthDays;
  const monthlySpent = useMemo(() => {
    return dailyExpenses
      .filter((e) => e.dateKey >= monthStart && e.dateKey <= monthEnd)
      .reduce((s, e) => s + e.amount, 0);
  }, [dailyExpenses, monthStart, monthEnd]);

  const monthlyRemaining = monthlyBudget - monthlySpent;
  const monthProgress = Math.min(
    100,
    Math.max(0, (monthlySpent / (monthlyBudget || 1)) * 100)
  );

  // Cumulative savings to date (by distinct day)
  const cumulativeSavings = useMemo(() => {
    const expensesByDate: Record<string, number> = {};
    for (const e of dailyExpenses) {
      expensesByDate[e.dateKey] = (expensesByDate[e.dateKey] || 0) + e.amount;
    }
    const uniqueDates = Object.keys(expensesByDate).sort();
    let cumulative = 0;
    for (const dk of uniqueDates) {
      const savingsForDay = dailyBudget - expensesByDate[dk];
      cumulative += savingsForDay;
    }
    return cumulative;
  }, [dailyExpenses, dailyBudget]);

  // Today list
  const todayExpensesList = useMemo(
    () => dailyExpenses.filter((e) => e.dateKey === todayKeyStr),
    [dailyExpenses, todayKeyStr]
  );

  // ---- Actions ----
  const resetModal = () => {
    setShowAddModal(false);
    setAmount("");
    setDescription("");
    setEntryType("expense");
    setIsRecurring(false);
    setFrequency("monthly");
  };

  const addEntry = () => {
    const amt = parseFloat(amount);
    if (!amt || amt <= 0 || !description.trim()) return;

    if (entryType === "income" && isRecurring) {
      setIncomes((prev) => [
        ...prev,
        {
          id: Date.now(),
          description: description.trim(),
          amount: amt,
          frequency,
        },
      ]);
    } else if (entryType === "expense" && isRecurring) {
      setFixedExpenses((prev) => [
        ...prev,
        {
          id: Date.now(),
          description: description.trim(),
          amount: amt,
          frequency,
        },
      ]);
    } else if (entryType === "expense" && !isRecurring) {
      const now = new Date();
      setDailyExpenses((prev) => [
        ...prev,
        {
          id: Date.now(),
          description: description.trim(),
          amount: amt,
          dateKey: todayKey(),
          time: now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        },
      ]);
    }

    resetModal();
  };

  const deleteItem = (
    id: number,
    type: "income" | "fixedExpense" | "dailyExpense"
  ) => {
    if (type === "income") setIncomes((s) => s.filter((i) => i.id !== id));
    if (type === "fixedExpense")
      setFixedExpenses((s) => s.filter((e) => e.id !== id));
    if (type === "dailyExpense")
      setDailyExpenses((s) => s.filter((e) => e.id !== id));
  };

  const exportJSON = () => {
    const blob = new Blob(
      [
        JSON.stringify(
          { incomes, fixedExpenses, dailyExpenses, currency, theme },
          null,
          2
        ),
      ],
      { type: "application/json" }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `budget-data-${todayKey()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const importJSON = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || "{}"));
        if (Array.isArray(parsed.incomes)) setIncomes(parsed.incomes);
        if (Array.isArray(parsed.fixedExpenses))
          setFixedExpenses(parsed.fixedExpenses);
        if (Array.isArray(parsed.dailyExpenses))
          setDailyExpenses(parsed.dailyExpenses);
        if (typeof parsed.currency === "string") setCurrency(parsed.currency);
        if (parsed.theme === "dark" || parsed.theme === "light")
          setTheme(parsed.theme);
      } catch (_err) {
        alert("Could not read file.");
      }
    };
    reader.readAsText(file);
  };

  // ---- UI ----
  return (
    <div
      className={
        "min-h-screen relative overflow-hidden transition-colors duration-500 " +
        (isPositive
          ? "bg-gradient-to-br from-emerald-400 via-green-400 to-teal-400"
          : "bg-gradient-to-br from-red-400 via-pink-400 to-rose-400")
      }
    >
      {/* floating blobs */}
      <div className="absolute top-0 left-0 w-96 h-96 bg-white opacity-10 rounded-full blur-3xl animate-pulse" />
      <div
        className="absolute bottom-0 right-0 w-96 h-96 bg-blue-500 opacity-10 rounded-full blur-3xl animate-pulse"
        style={{ animationDelay: "1s" }}
      />

      {/* Top bar */}
      <div className="relative z-10 p-4 sm:p-6 flex items-center justify-between">
        <div className="px-3 py-1.5 rounded-xl bg-black/40 backdrop-blur-md ring-1 ring-white/15 shadow-[0_4px_12px_rgba(0,0,0,0.25)] text-white/95 font-semibold text-base sm:text-lg select-none"
             style={{ textShadow: '0 1px 3px rgba(0,0,0,.6)' }}>
          {new Date().toLocaleDateString(undefined, {
            weekday: "short",
            month: "short",
            day: "2-digit",
          })}
        </div>
        <div className="flex items-center gap-2">
          <span className="px-2 py-1 rounded-full text-xs bg-black/40 text-white/95 backdrop-blur-md ring-1 ring-white/15 shadow-[0_4px_12px_rgba(0,0,0,0.25)]"
                style={{ textShadow: '0 1px 2px rgba(0,0,0,.5)' }}>
            {session ? "Cloud: On" : "Cloud: Off"}
          </span>
          
          <button
            onClick={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
            className="w-12 h-12 rounded-full bg-black/40 backdrop-blur-md ring-1 ring-white/15 shadow-[0_4px_12px_rgba(0,0,0,0.25)] flex items-center justify-center hover:bg-black/50 transition active:scale-95"
            title="Toggle theme"
          >
            {theme === "dark" ? (
              <Sun className="w-5 h-5 text-white" style={{ textShadow: '0 1px 3px rgba(0,0,0,.6)' }} />
            ) : (
              <Moon className="w-5 h-5 text-white" style={{ textShadow: '0 1px 3px rgba(0,0,0,.6)' }} />
            )}
          </button>
          
          {!session ? (
            <button
              onClick={() => setShowAuth(true)}
              className="px-4 py-2 rounded-xl bg-black/40 backdrop-blur-md ring-1 ring-white/15 shadow-[0_4px_12px_rgba(0,0,0,0.25)] text-white/95 hover:bg-black/50 active:scale-95 font-medium text-sm"
              title="Sign in"
              style={{ textShadow: '0 1px 2px rgba(0,0,0,.5)' }}
            >
              Sign in
            </button>
          ) : (
            <button
              onClick={() => supabase.auth.signOut()}
              className="px-4 py-2 rounded-xl bg-black/40 backdrop-blur-md ring-1 ring-white/15 shadow-[0_4px_12px_rgba(0,0,0,0.25)] text-white/95 hover:bg-black/50 active:scale-95 font-medium text-sm"
              title="Sign out"
              style={{ textShadow: '0 1px 2px rgba(0,0,0,.5)' }}
            >
              Sign out
            </button>
          )}
          
          <button
            onClick={() => setShowSettings(true)}
            className="w-12 h-12 rounded-full bg-black/40 backdrop-blur-md ring-1 ring-white/15 shadow-[0_4px_12px_rgba(0,0,0,0.25)] flex items-center justify-center hover:bg-black/50 transition active:scale-95"
            title="See transaction details"
          >
            <Settings className="w-5 h-5 text-white" style={{ textShadow: '0 1px 3px rgba(0,0,0,.6)' }} />
          </button>
        </div>
      </div>

      {/* Hero / Summary */}
      <div className={`relative z-10 px-4 sm:px-6 pt-2 sm:pt-4 ${hasSetup ? 'pb-32 sm:pb-6' : 'pb-6'}`}>
        {/* Contrast scrim to improve readability on gradients */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-40 sm:h-48 bg-gradient-to-b from-black/30 via-black/10 to-transparent rounded-b-[2rem]" />

        <div className="relative text-center mb-4 sm:mb-6">
          <p className="text-white/95 text-base sm:text-lg mb-2 font-light" style={{textShadow:'0 1px 3px rgba(0,0,0,.45)'}}>
            {hasSetup ? (isPositive ? "You Can Spend Today" : "Over Budget Today") : "SpendWise"}
          </p>

          {/* Pill behind the big number for maximum contrast */}
          <div className="inline-flex items-baseline px-4 sm:px-6 py-1.5 sm:py-2 rounded-2xl bg-black/15 backdrop-blur-md shadow-lg">
            <h1
              className="text-white text-5xl sm:text-7xl font-extrabold tracking-tight"
              style={{ textShadow: '0 2px 14px rgba(0,0,0,.55)' }}
            >
              {fmtCurrency(Math.abs(todayRemaining), undefined, currency)}
            </h1>
          </div>

          {/* Monthly meter directly under the number (updates as you spend) */}
          <div className="mt-3 h-1.5 w-full max-w-xs mx-auto bg-white/30 rounded-full overflow-hidden">
            <div className="h-full bg-white/90 rounded-full" style={{ width: `${monthProgress}%` }} />
          </div>
          <p className="mt-1 text-[11px] sm:text-xs text-white/90 text-center" style={{textShadow:'0 1px 2px rgba(0,0,0,.4)'}}>
            {fmtCurrency(monthlySpent, undefined, currency)} spent of {fmtCurrency(monthlyBudget, undefined, currency)}
          </p>

          {/* Budget/Spent chips – higher contrast than plain text */}
          <div className="mt-3 inline-flex items-center gap-2 px-3 py-1 rounded-full bg-black/25 text-white/95 backdrop-blur-md text-xs sm:text-sm">
            <DollarSign className="w-4 h-4 opacity-90" />
            <span>Budget: {fmtCurrency(dailyBudget, undefined, currency)} • Spent: {fmtCurrency(todaySpent, undefined, currency)}</span>
          </div>
        </div>

        {/* Monthly strip - only show when there are entries */}
        {hasSetup && (
          <div className="max-w-3xl mx-auto rounded-2xl p-4 sm:p-5
                          bg-black/40 backdrop-blur-md ring-1 ring-white/15
                          shadow-[0_8px_30px_rgba(0,0,0,0.35)]">
            <div className="flex items-center justify-between mb-2 text-white"
                 style={{ textShadow: '0 1px 2px rgba(0,0,0,.55)' }}>
              <div className="flex items-center gap-2">
                <TrendingUp className="w-5 h-5 opacity-90" />
                <span className="font-semibold text-sm sm:text-base">This Month</span>
              </div>
              <div className="text-right text-sm sm:text-base">
                <span className="font-bold">{fmtCurrency(monthlyRemaining, undefined, currency)}</span>
                <span className="opacity-90"> left of </span>
                <span className="font-bold">{fmtCurrency(monthlyBudget, undefined, currency)}</span>
              </div>
            </div>

            <div className="h-2 w-full bg-white/25 rounded-full overflow-hidden">
              <div
                className="h-full bg-white rounded-full transition-[width] duration-500"
                style={{ width: `${monthProgress}%` }}
              />
            </div>

            {cumulativeSavings !== 0 && (
              <p className="mt-2 text-[11px] sm:text-xs text-white/95 text-right"
                 style={{ textShadow: '0 1px 2px rgba(0,0,0,.5)' }}>
                Cumulative savings: {cumulativeSavings >= 0 ? '+' : ''}
                {fmtCurrency(cumulativeSavings, undefined, currency)}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Bottom Sheet */}
      {hasSetup && (
        <div className="fixed bottom-0 left-0 right-0 bg-white dark:bg-zinc-900 rounded-t-2xl shadow-2xl border-t border-zinc-200 dark:border-zinc-800">
          {/* Compact toolbar on mobile */}
          <div className="px-3 pt-2 sm:hidden">
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => { setEntryType("expense"); setIsRecurring(false); setShowAddModal(true); }}
                className="h-10 rounded-xl bg-gradient-to-br from-red-500 to-pink-500 text-white flex items-center justify-center gap-1 text-xs font-semibold active:scale-95"
                title="One-time Expense"
              >
                <Plus className="w-4 h-4" /><span>Expense</span>
              </button>
              <button
                onClick={() => { setEntryType("expense"); setIsRecurring(true); setShowAddModal(true); }}
                className="h-10 rounded-xl bg-gradient-to-br from-orange-500 to-amber-500 text-white flex items-center justify-center gap-1 text-xs font-semibold active:scale-95"
                title="Recurring Expense"
              >
                <Repeat className="w-4 h-4" /><span>Recurring</span>
              </button>
              <button
                onClick={() => { setEntryType("income"); setIsRecurring(false); setShowAddModal(true); }}
                className="h-10 rounded-xl bg-gradient-to-br from-green-500 to-emerald-500 text-white flex items-center justify-center gap-1 text-xs font-semibold active:scale-95"
                title="One-time Income"
              >
                <DollarSign className="w-4 h-4" /><span>Income</span>
              </button>
              <button
                onClick={() => { setEntryType("income"); setIsRecurring(true); setShowAddModal(true); }}
                className="h-10 rounded-xl bg-gradient-to-br from-emerald-600 to-teal-600 text-white flex items-center justify-center gap-1 text-xs font-semibold active:scale-95"
                title="Recurring Income"
              >
                <Repeat className="w-4 h-4" /><span>Recurring</span>
              </button>
            </div>
          </div>

          {/* Full buttons on larger screens */}
          <div className="hidden sm:block p-4 sm:p-6">
            <div className="grid grid-cols-2 gap-3">
              <button
                onClick={() => { setEntryType("expense"); setIsRecurring(false); setShowAddModal(true); }}
                className="w-full bg-gradient-to-br from-red-500 to-pink-500 text-white py-3 rounded-2xl font-semibold flex items-center justify-center gap-2 shadow-lg hover:shadow-xl transition active:scale-95 text-base"
              >
                <Plus className="w-5 h-5" /> One-time Expense
              </button>
              <button
                onClick={() => { setEntryType("expense"); setIsRecurring(true); setShowAddModal(true); }}
                className="w-full bg-gradient-to-br from-orange-500 to-amber-500 text-white py-3 rounded-2xl font-semibold flex items-center justify-center gap-2 shadow-lg hover:shadow-xl transition active:scale-95 text-base"
              >
                <Repeat className="w-5 h-5" /> Recurring Expense
              </button>
              <button
                onClick={() => { setEntryType("income"); setIsRecurring(false); setShowAddModal(true); }}
                className="w-full bg-gradient-to-br from-green-500 to-emerald-500 text-white py-3 rounded-2xl font-semibold flex items-center justify-center gap-2 shadow-lg hover:shadow-xl transition active:scale-95 text-base"
              >
                <DollarSign className="w-5 h-5" /> One-time Income
              </button>
              <button
                onClick={() => { setEntryType("income"); setIsRecurring(true); setShowAddModal(true); }}
                className="w-full bg-gradient-to-br from-emerald-600 to-teal-600 text-white py-3 rounded-2xl font-semibold flex items-center justify-center gap-2 shadow-lg hover:shadow-xl transition active:scale-95 text-base"
              >
                <Repeat className="w-5 h-5" /> Recurring Income
              </button>
            </div>
          </div>

          {/* Tabs */}
          <div className="px-4 sm:px-6">
            <div className="flex gap-2 border-b border-gray-200 dark:border-zinc-800 mb-4">
              <button
                onClick={() => setBottomView("unexpected")}
                className={`flex-1 py-3 text-sm sm:text-base font-semibold transition border-b-2 ${
                  bottomView === "unexpected"
                    ? "text-indigo-600 dark:text-indigo-400 border-indigo-600 dark:border-indigo-400"
                    : "text-gray-500 dark:text-zinc-400 border-transparent"
                }`}
              >
                <div className="flex items-center justify-center gap-2">
                  <Calendar className="w-4 h-4" />
                  <span>Today ({todayExpensesList.length})</span>
                </div>
              </button>
              <button
                onClick={() => setBottomView("recurring")}
                className={`flex-1 py-3 text-sm sm:text-base font-semibold transition border-b-2 ${
                  bottomView === "recurring"
                    ? "text-indigo-600 dark:text-indigo-400 border-indigo-600 dark:border-indigo-400"
                    : "text-gray-500 dark:text-zinc-400 border-transparent"
                }`}
              >
                <div className="flex items-center justify-center gap-2">
                  <Repeat className="w-4 h-4" />
                  <span>Recurring ({fixedExpenses.length})</span>
                </div>
              </button>
            </div>
          </div>

          {/* Content */}
          <div className="px-4 sm:px-6 pb-4 max-h-56 sm:max-h-64 overflow-y-auto">
            {bottomView === "unexpected" ? (
              todayExpensesList.length ? (
                <div className="space-y-2">
                  {todayExpensesList.map((expense) => (
                    <div
                      key={expense.id}
                      className="flex items-center justify-between p-3 sm:p-4 bg-red-50 dark:bg-red-950/40 rounded-xl"
                    >
                      <div className="flex-1 min-w-0 mr-3">
                        <p className="font-medium text-gray-800 dark:text-zinc-100 truncate text-sm sm:text-base">
                          {expense.description}
                        </p>
                        <p className="text-xs text-gray-500 dark:text-zinc-400">
                          {expense.time}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 sm:gap-3 flex-shrink-0">
                        <p className="font-bold text-base sm:text-lg text-red-600 dark:text-red-400">
                          -{fmtCurrency(expense.amount, undefined, currency)}
                        </p>
                        <button
                          onClick={() => deleteItem(expense.id, "dailyExpense")}
                          className="text-gray-400 hover:text-red-500 active:scale-95 p-1"
                          title="Delete"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-8 text-gray-500 dark:text-zinc-400">
                  <Calendar className="w-12 h-12 mx-auto mb-2 opacity-50" />
                  <p className="text-sm">No expenses recorded today</p>
                </div>
              )
            ) : fixedExpenses.length ? (
              <div className="space-y-2">
                {fixedExpenses.map((expense) => (
                  <div
                    key={expense.id}
                    className="flex items-center justify-between p-3 sm:p-4 bg-orange-50 dark:bg-amber-950/30 rounded-xl"
                  >
                    <div className="flex-1 min-w-0 mr-3">
                      <p className="font-medium text-gray-800 dark:text-zinc-100 truncate text-sm sm:text-base">
                        {expense.description}
                      </p>
                      <p className="text-xs text-gray-500 dark:text-zinc-400">
                        {fmtCurrency(expense.amount, undefined, currency)}/
                        {expense.frequency}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 sm:gap-3 flex-shrink-0">
                      <div className="text-right">
                        <p className="font-bold text-sm sm:text-base text-orange-600 dark:text-amber-400">
                          {fmtCurrency(
                            calcDailyAmount(expense.amount, expense.frequency),
                            undefined,
                            currency
                          )}
                        </p>
                        <p className="text-xs text-gray-500 dark:text-zinc-400">
                          per day
                        </p>
                      </div>
                      <button
                        onClick={() => deleteItem(expense.id, "fixedExpense")}
                        className="text-gray-400 hover:text-red-500 active:scale-95 p-1"
                        title="Delete"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-8 text-gray-500 dark:text-zinc-400">
                <Repeat className="w-12 h-12 mx-auto mb-2 opacity-50" />
                <p className="text-sm">No recurring expenses yet</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Empty-state CTA when nothing set up */}
      {!hasSetup && (
        <div className="relative z-10 px-4 sm:px-6 pt-20 pb-8 text-center">
          <div className="bg-white rounded-3xl p-6 sm:p-8 mb-6 shadow-xl">
            <DollarSign className={`w-16 h-16 mx-auto mb-4 ${isPositive ? 'text-green-700' : 'text-red-700'}`} />
            <h2 className={`text-xl sm:text-2xl font-bold mb-2 ${isPositive ? 'text-green-800' : 'text-red-800'}`}>
              Welcome to SpendWise
            </h2>
            <p className={`mb-6 text-sm sm:text-base ${isPositive ? 'text-green-700' : 'text-red-700'}`}>
              Add your first income source to get started
            </p>
            <button
              onClick={() => {
                setEntryType("income");
                setIsRecurring(true);
                setShowAddModal(true);
              }}
              className={`px-8 py-3 rounded-full font-semibold shadow-lg hover:shadow-xl transition active:scale-95 ${
                isPositive 
                  ? 'bg-green-600 text-white hover:bg-green-700' 
                  : 'bg-red-600 text-white hover:bg-red-700'
              }`}
            >
              Add Income
            </button>
          </div>
        </div>
      )}

      {/* Add Entry Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-end justify-center">
          <div className="bg-white dark:bg-zinc-900 w-full rounded-t-3xl p-4 sm:p-6 max-h-[90vh] overflow-y-auto border-t border-zinc-200 dark:border-zinc-800">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xl sm:text-2xl font-bold text-gray-800 dark:text-zinc-100">
                Add Entry
              </h2>
              <button
                onClick={resetModal}
                className="w-10 h-10 rounded-full bg-gray-100 dark:bg-zinc-800 flex items-center justify-center active:scale-95"
                title="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-zinc-200 mb-2">
                  Type
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    onClick={() => setEntryType("income")}
                    className={`py-3 sm:py-4 rounded-xl font-semibold transition active:scale-95 text-sm sm:text-base ${
                      entryType === "income"
                        ? "bg-green-600 text-white"
                        : "bg-gray-100 dark:bg-zinc-800 text-gray-700 dark:text-zinc-200"
                    }`}
                  >
                    Income
                  </button>
                  <button
                    onClick={() => setEntryType("expense")}
                    className={`py-3 sm:py-4 rounded-xl font-semibold transition active:scale-95 text-sm sm:text-base ${
                      entryType === "expense"
                        ? "bg-red-600 text-white"
                        : "bg-gray-100 dark:bg-zinc-800 text-gray-700 dark:text-zinc-200"
                    }`}
                  >
                    Expense
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-zinc-200 mb-2">
                  Is this recurring?
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    onClick={() => setIsRecurring(true)}
                    className={`py-3 sm:py-4 rounded-xl font-semibold transition active:scale-95 text-sm sm:text-base ${
                      isRecurring
                        ? "bg-indigo-600 text-white"
                        : "bg-gray-100 dark:bg-zinc-800 text-gray-700 dark:text-zinc-200"
                    }`}
                  >
                    Yes
                  </button>
                  <button
                    onClick={() => setIsRecurring(false)}
                    className={`py-3 sm:py-4 rounded-xl font-semibold transition active:scale-95 text-sm sm:text-base ${
                      !isRecurring
                        ? "bg-indigo-600 text-white"
                        : "bg-gray-100 dark:bg-zinc-800 text-gray-700 dark:text-zinc-200"
                    }`}
                  >
                    No
                  </button>
                </div>
                {!isRecurring && entryType === "expense" && (
                  <p className="text-xs text-gray-500 dark:text-zinc-400 mt-2">
                    This will be recorded as today’s expense
                  </p>
                )}
              </div>

              {isRecurring && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-zinc-200 mb-2">
                    Frequency
                  </label>
                  <select
                    value={frequency}
                    onChange={(e) => setFrequency(e.target.value as Frequency)}
                    className="w-full px-4 py-3 text-base border-2 border-gray-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 rounded-2xl focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                  >
                    <option value="weekly">Weekly</option>
                    <option value="biweekly">Bi-weekly</option>
                    <option value="monthly">Monthly</option>
                  </select>
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-zinc-200 mb-2">
                  Amount
                </label>
                <div className="relative">
                  <span className="absolute left-4 top-1/2 -translate-y-1/2 text-xl sm:text-2xl font-bold text-gray-400">
                    $
                  </span>
                  <input
                    type="number"
                    step="0.01"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="0.00"
                    className="w-full pl-10 pr-4 py-4 text-xl sm:text-2xl font-bold border-2 border-gray-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 rounded-2xl focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-zinc-200 mb-2">
                  Description
                </label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="e.g., Salary, Rent, Coffee"
                  className="w-full px-4 py-3 text-base border-2 border-gray-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 rounded-2xl focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                />
              </div>

              <button
                onClick={addEntry}
                className={`w-full py-4 rounded-2xl text-white font-bold text-base sm:text-lg shadow-lg transition hover:shadow-xl active:scale-95 ${
                  entryType === "income"
                    ? "bg-gradient-to-r from-green-600 to-emerald-600"
                    : "bg-gradient-to-r from-red-600 to-pink-600"
                }`}
              >
                Add {entryType === "income" ? "Income" : "Expense"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Settings Modal */}
      {showSettings && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-end justify-center">
          <div className="bg-white dark:bg-zinc-900 w-full max-h-[90vh] overflow-y-auto rounded-t-3xl p-4 sm:p-6 border-t border-zinc-200 dark:border-zinc-800">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xl sm:text-2xl font-bold text-gray-800 dark:text-zinc-100">
                SpendWise Overview
              </h2>
              <button
                onClick={() => setShowSettings(false)}
                className="w-10 h-10 rounded-full bg-gray-100 dark:bg-zinc-800 flex items-center justify-center active:scale-95"
                title="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Currency & data controls */}
            <div className="grid sm:grid-cols-2 gap-4 mb-6">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-zinc-200 mb-2">
                  Currency
                </label>
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  className="w-full px-4 py-3 text-base border-2 border-gray-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 rounded-2xl focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                >
                  <option value="USD">USD</option>
                  <option value="EUR">EUR</option>
                  <option value="GBP">GBP</option>
                  <option value="MXN">MXN</option>
                  <option value="CAD">CAD</option>
                </select>
              </div>
              <div className="flex items-end gap-3">
                <button
                  onClick={exportJSON}
                  className="flex-1 bg-indigo-600 text-white py-3 rounded-2xl font-semibold shadow hover:shadow-md active:scale-95"
                >
                  Export JSON
                </button>
                <label className="flex-1">
                  <input
                    type="file"
                    accept="application/json"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) importJSON(file);
                    }}
                  />
                  <span className="inline-flex w-full justify-center bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 py-3 rounded-2xl font-semibold cursor-pointer hover:shadow-md active:scale-95">
                    Import JSON
                  </span>
                </label>
              </div>
            </div>

            {/* Recurring Income */}
            <div className="mb-6">
              <h3 className="text-base sm:text-lg font-semibold text-gray-800 dark:text-zinc-100 mb-3">
                Recurring Income
              </h3>
              {incomes.length === 0 ? (
                <p className="text-gray-500 dark:text-zinc-400 text-sm">
                  No income sources
                </p>
              ) : (
                <div className="space-y-2">
                  {incomes.map((income) => (
                    <div
                      key={income.id}
                      className="flex items-center justify-between p-3 sm:p-4 bg-green-50 dark:bg-emerald-950/30 rounded-xl"
                    >
                      <div className="flex-1 min-w-0 mr-3">
                        <p className="font-medium text-gray-800 dark:text-zinc-100 truncate text-sm sm:text-base">
                          {income.description}
                        </p>
                        <p className="text-xs text-gray-500 dark:text-zinc-400">
                          {fmtCurrency(income.amount, undefined, currency)}/
                          {income.frequency}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 sm:gap-3 flex-shrink-0">
                        <p className="font-bold text-green-700 dark:text-emerald-400 text-sm sm:text-base">
                          {fmtCurrency(
                            calcDailyAmount(income.amount, income.frequency),
                            undefined,
                            currency
                          )}
                          /day
                        </p>
                        <button
                          onClick={() => deleteItem(income.id, "income")}
                          className="text-gray-400 hover:text-red-500 active:scale-95 p-1"
                          title="Delete"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Recurring Expenses */}
            <div className="mb-6">
              <h3 className="text-base sm:text-lg font-semibold text-gray-800 dark:text-zinc-100 mb-3">
                Recurring Expenses
              </h3>
              {fixedExpenses.length === 0 ? (
                <p className="text-gray-500 dark:text-zinc-400 text-sm">
                  No recurring expenses
                </p>
              ) : (
                <div className="space-y-2">
                  {fixedExpenses.map((expense) => (
                    <div
                      key={expense.id}
                      className="flex items-center justify-between p-3 sm:p-4 bg-red-50 dark:bg-rose-950/30 rounded-xl"
                    >
                      <div className="flex-1 min-w-0 mr-3">
                        <p className="font-medium text-gray-800 dark:text-zinc-100 truncate text-sm sm:text-base">
                          {expense.description}
                        </p>
                        <p className="text-xs text-gray-500 dark:text-zinc-400">
                          {fmtCurrency(expense.amount, undefined, currency)}/
                          {expense.frequency}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 sm:gap-3 flex-shrink-0">
                        <p className="font-bold text-red-700 dark:text-rose-400 text-sm sm:text-base">
                          {fmtCurrency(
                            calcDailyAmount(expense.amount, expense.frequency),
                            undefined,
                            currency
                          )}
                          /day
                        </p>
                        <button
                          onClick={() => deleteItem(expense.id, "fixedExpense")}
                          className="text-gray-400 hover:text-red-500 active:scale-95 p-1"
                          title="Delete"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Totals */}
            <div className="bg-gradient-to-r from-indigo-50 to-purple-50 dark:from-indigo-950/30 dark:to-purple-950/30 p-4 rounded-xl">
              <div className="flex items-center justify-between mb-2 text-sm sm:text-base">
                <span className="text-gray-700 dark:text-zinc-200 font-medium">
                  Daily Income:
                </span>
                <span className="text-green-700 dark:text-emerald-400 font-bold">
                  {fmtCurrency(totalDailyIncome, undefined, currency)}
                </span>
              </div>
              <div className="flex items-center justify-between mb-2 text-sm sm:text-base">
                <span className="text-gray-700 dark:text-zinc-200 font-medium">
                  Daily Fixed Expenses:
                </span>
                <span className="text-red-700 dark:text-rose-400 font-bold">
                  -{fmtCurrency(totalDailyFixed, undefined, currency)}
                </span>
              </div>
              <div className="border-t-2 border-gray-300 dark:border-zinc-700 pt-2 mt-2">
                <div className="flex items-center justify-between">
                  <span className="text-gray-900 dark:text-zinc-100 font-bold text-sm sm:text-base">
                    Daily Budget:
                  </span>
                  <span className="text-xl sm:text-2xl font-bold text-indigo-700 dark:text-indigo-300">
                    {fmtCurrency(dailyBudget, undefined, currency)}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Auth Modal */}
      {showAuth && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-zinc-900 rounded-2xl p-6 w-full max-w-md border border-zinc-200 dark:border-zinc-800">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-semibold text-gray-800 dark:text-zinc-100">Sign in to SpendWise</h3>
              <button 
                onClick={() => setShowAuth(false)} 
                className="p-2 rounded-lg bg-gray-100 dark:bg-zinc-800 hover:bg-gray-200 dark:hover:bg-zinc-700 active:scale-95"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <Auth
              supabaseClient={supabase}
              appearance={{ theme: ThemeSupa }}
              providers={[]}
              magicLink
              redirectTo={SITE_URL}
            />
          </div>
        </div>
      )}
    </div>
  );
}
