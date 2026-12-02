import { AggregateLanding, aggregateMetadata } from "@/components/catalog/AggregateLanding";
export const dynamic = "force-dynamic";
type Props = { params: Promise<{ code: string }>; searchParams: Promise<{ page?: string }> };
export async function generateMetadata({ params }: Props) { return aggregateMetadata("transmissions", (await params).code); }
export default async function Page({ params, searchParams }: Props) { return <AggregateLanding code={(await params).code} kind="transmissions" page={Number((await searchParams).page)} />; }
