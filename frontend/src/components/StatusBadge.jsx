import React from "react";
import {
  AlertTriangle,
  CheckCircle2,
  CheckSquare,
  HelpCircle,
  Info,
  PencilLine,
  RefreshCw,
  ShieldAlert,
  Sparkles,
} from "lucide-react";

const STYLES = {
  confirmed: {
    cls: "bg-emerald-50 text-emerald-900 border-emerald-300",
    icon: CheckCircle2,
  },
  client_choice: {
    cls: "bg-teal-50 text-teal-950 border-teal-400",
    icon: CheckSquare,
  },
  scope_change: {
    cls: "bg-sky-50 text-sky-950 border-sky-300",
    icon: RefreshCw,
  },
  unclear: {
    cls: "bg-amber-50 text-amber-900 border-amber-300",
    icon: AlertTriangle,
  },
  missing: {
    cls: "bg-indigo-50 text-indigo-900 border-indigo-200",
    icon: HelpCircle,
  },
  rejected: {
    cls: "bg-rose-50 text-rose-900 border-rose-300",
    icon: ShieldAlert,
  },
  user: {
    cls: "bg-teal-50 text-teal-900 border-teal-300",
    icon: PencilLine,
  },
  open: {
    cls: "bg-stone-100 text-stone-700 border-stone-300",
    icon: Info,
  },
  sample: {
    cls: "bg-sky-50 text-sky-900 border-sky-300",
    icon: Info,
  },
  suggestion: {
    cls: "bg-violet-50 text-violet-900 border-violet-200",
    icon: Sparkles,
  },
};

export default function StatusBadge({ variant = "open", children, className = "" }) {
  const conf = STYLES[variant] || STYLES.open;
  const Icon = conf.icon;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium leading-tight ${conf.cls} ${className}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{children}</span>
    </span>
  );
}
