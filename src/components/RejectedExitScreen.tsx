export function RejectedExitScreen() {
  return (
    <main className="fixed inset-0 flex min-h-screen w-full items-center justify-center bg-white px-6 text-center">
      <div className="mx-auto w-full max-w-md space-y-3">
        <h1 className="text-[24px] font-bold leading-snug tracking-tight text-[#073763] sm:text-[28px]">
          Thank You for Your Interest
        </h1>
        <p className="text-[15px] leading-relaxed text-slate-700 sm:text-[16px]">
          This listing is exclusively for the advertised studio in Meydan.
        </p>
        <p className="text-[15px] leading-relaxed text-slate-700 sm:text-[16px]">
          You may now close this page.
        </p>
      </div>
    </main>
  );
}
