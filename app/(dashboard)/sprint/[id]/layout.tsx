import { SprintCasca } from "@/components/sprint/casca";

export default async function SprintLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  // key: ao trocar de sprint, a casca recomeça do zero.
  return (
    <SprintCasca key={id} id={id}>
      {children}
    </SprintCasca>
  );
}
