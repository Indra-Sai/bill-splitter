import { Suspense } from "react";
import SplitApp from "@/components/SplitApp";

async function Inner({ params }: { params: Promise<{ id: string }> }) {
  return <SplitApp id={(await params).id} />;
}

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<main className="p-6">Loading…</main>}>
      <Inner params={params} />
    </Suspense>
  );
}
