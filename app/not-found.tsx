import Link from "next/link";
import { APP_CONFIG } from "@/lib/config";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-screen max-w-[540px] flex-col items-center justify-center px-6 text-center">
      <div
        className="mb-5 flex h-14 w-14 items-center justify-center rounded-[14px_14px_22px_22px] bg-[#24367f]"
        aria-hidden="true"
      >
        <span className="stitch-line block w-9" />
      </div>
      <h1 className="font-display mb-2 text-[32px] font-bold text-[#121738]">
        Page not found
      </h1>
      <p className="mb-6 text-[15px]" style={{ color: "var(--text-muted)" }}>
        The link you opened does not exist in {APP_CONFIG.name}. Head back to
        your {APP_CONFIG.networkLabel} wallet.
      </p>
      <Link href="/" className="btn-glass btn-glass-primary">
        Back to {APP_CONFIG.name}
      </Link>
    </main>
  );
}
