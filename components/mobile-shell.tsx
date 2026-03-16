import type { ReactNode } from "react";

export function MobileShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen px-3 py-4 sm:px-6">
      <div className="mx-auto flex min-h-[calc(100vh-2rem)] w-full max-w-[430px] flex-col rounded-[32px] border border-white/45 bg-white/20 p-3 shadow-[0_25px_60px_rgba(116,150,107,0.14)] backdrop-blur-xl">
        {children}
      </div>
    </div>
  );
}
