import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Loading } from "@/components/aviso";
import { PublicCollection } from "@/components/publica";
import { toDto, listCollectionContributions } from "@/lib/server/colectas";
import { getConfig } from "@/lib/server/config";
import { db } from "@/lib/server/db";
import { formatUsd } from "@/lib/montos";
import { getAppUrl } from "@/lib/url";

const findBySlug = async (slug: string) => {
  await connection();
  return db().collection.findUnique({
    where: { slug },
    include: { creator: true },
  });
};

export async function generateMetadata({
  params,
}: PageProps<"/c/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const colecta = await findBySlug(slug);
  if (!colecta) return { title: "Collection not found" };

  const titulo = colecta.title;
  const descripcion =
    colecta.description ||
    `Goal: ${formatUsd(Number(colecta.goalUsd))}. Contribute on TRUEK PAY.`;
  const url = `${getAppUrl()}/c/${slug}`;
  const imagen = colecta.imageUrl ?? `${getAppUrl()}/api/og/${slug}`;
  return {
    title: titulo,
    description: descripcion,
    alternates: { canonical: url },
    openGraph: {
      title: titulo,
      description: descripcion,
      url,
      siteName: "TRUEK PAY",
      locale: "en_US",
      type: "website",
      images: [
        {
          url: imagen,
          alt: titulo,
          ...(colecta.imageUrl ? {} : { width: 1200, height: 630 }),
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: titulo,
      description: descripcion,
      images: [imagen],
    },
  };
}

export default function Page({ params }: PageProps<"/c/[slug]">) {
  return (
    <Suspense fallback={<Loading />}>
      {params.then(({ slug }) => (
        <Content key={slug} slug={slug} />
      ))}
    </Suspense>
  );
}

async function Content({ slug }: { slug: string }) {
  const colecta = await findBySlug(slug);
  if (!colecta) notFound();
  const [dto, aportes] = await Promise.all([
    toDto(colecta, null),
    listCollectionContributions(colecta.id),
  ]);
  return (
    <PublicCollection
      url={`${getAppUrl()}/c/${slug}`}
      inicial={{ network: getConfig().red, collection: dto, contributions: aportes }}
    />
  );
}
