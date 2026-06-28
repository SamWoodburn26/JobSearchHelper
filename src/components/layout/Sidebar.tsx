import Link from "next/link";
import {
  LayoutDashboard,
  User,
  CheckCircle2,
  Settings,
  Briefcase,
} from "lucide-react";

const navItems = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/profile", label: "Profile", icon: User },
  { href: "/completed", label: "Tracker", icon: CheckCircle2 },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function Sidebar() {
  return (
    <aside className="flex w-64 flex-col border-r border-gray-200 bg-white">
      <div className="flex items-center gap-2 border-b border-gray-200 px-6 py-5">
        <Briefcase className="h-7 w-7 text-brand-600" />
        <div>
          <h1 className="text-lg font-bold text-gray-900">Job Assistant</h1>
          <p className="text-xs text-gray-500">Apply smarter, not harder</p>
        </div>
      </div>
      <nav className="flex-1 space-y-1 p-4">
        {navItems.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-gray-700 transition-colors hover:bg-brand-50 hover:text-brand-700"
          >
            <item.icon className="h-5 w-5" />
            {item.label}
          </Link>
        ))}
      </nav>
      <div className="border-t border-gray-200 p-4">
        <div className="rounded-lg bg-brand-50 p-3">
          <p className="text-xs font-medium text-brand-800">Manual apply only</p>
          <p className="mt-1 text-xs text-brand-600">
            Search · Prepare · Copy · You submit
          </p>
        </div>
      </div>
    </aside>
  );
}
