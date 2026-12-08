import Link from "next/link";
import { notFound } from "next/navigation";
import { getPublishedProductBySlug } from "../../../lib/products";
import SiteHeader from "../../../site-header";
import WaitlistForm from "./waitlist-form";

export const dynamic = "force-dynamic";

export default async function WaitlistPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const product = await getPublishedProductBySlug(slug);
  if (!product || product.data.waitlistEnabled !== true) notFound();

  return (
    <main className="min-h-svh bg-[#f5f2f1] text-[#211d1e]">
      <div className="bg-[#510f1d]"><SiteHeader /></div>
      <section className="mx-auto max-w-xl px-6 pb-20 pt-32">
        <Link className="text-sm font-semibold text-[#762838] hover:underline" href={`/produtos/${slug}`}>← Voltar ao produto</Link>
        <h1 className="mt-6 text-3xl font-bold">Lista de espera</h1>
        <p className="mt-3 text-[#625c5c]">Deixe os seus dados para que a equipa da Kitadi entre em contacto sobre {product.data.title}.</p>
        <WaitlistForm productSlug={slug} />
      </section>
    </main>
  );
}
