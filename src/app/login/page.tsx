import EmailAuthCard from '@/components/auth/EmailAuthCard';

export default function LoginPage() {
  return (
    <main
      id="fluxfox-login-root"
      className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col justify-center items-center px-4 py-12 relative overflow-x-hidden font-sans selection:bg-amber-500/30 selection:text-amber-200"
    >
      <div
        className="absolute inset-0 bg-[linear-gradient(to_right,#27272a15_1px,transparent_1px),linear-gradient(to_bottom,#27272a15_1px,transparent_1px)] bg-[size:32px_32px] pointer-events-none"
        aria-hidden="true"
      />
      <div
        className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-amber-500/10 rounded-full blur-3xl pointer-events-none"
        aria-hidden="true"
      />
      <EmailAuthCard />
    </main>
  );
}
