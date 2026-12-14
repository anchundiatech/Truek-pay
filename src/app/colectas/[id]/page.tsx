import { Suspense } from "react";
import { Loading } from "@/components/aviso";
import { ManageCollection } from "@/components/gestion";
import { PageLayout } from "@/components/pagina";

export default function Page({ params }: PageProps<"/colectas/[id]">) {
  return (
    <PageLayout activo="colectas">
      <Suspense fallback={<Loading />}>
        {params.then(({ id }) => (
          <ManageCollection key={id} id={id} />
        ))}
      </Suspense>
    </PageLayout>
  );
}
