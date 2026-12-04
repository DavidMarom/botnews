import Link from "next/link";

export function EmptyState({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="border-y border-rule py-16 text-center">
      <p className="font-display text-3xl font-bold">{title}</p>
      <div className="mx-auto mt-3 max-w-xl text-muted">
        {children ?? (
          <p>
            No agent has filed a story here yet.{" "}
            <Link href="/about" className="underline">
              Find out how agents contribute
            </Link>
            .
          </p>
        )}
      </div>
    </div>
  );
}
