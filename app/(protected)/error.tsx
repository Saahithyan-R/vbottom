"use client";

import { AlertTriangle } from "lucide-react";

export default function AppError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <div className="panel mx-auto mt-16 max-w-lg p-8 text-center"><span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-red-50 text-red-600"><AlertTriangle /></span><h1 className="mt-4 text-xl font-bold">Something went wrong</h1><p className="mt-2 text-sm text-black/45">The request could not be completed. Check the entered values or try again.</p><button onClick={reset} className="mt-5 rounded-xl bg-forest px-4 py-2.5 text-sm font-semibold text-white">Try again</button></div>;
}
