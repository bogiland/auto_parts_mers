import { AggregateLanding, aggregateMetadata } from "@/components/catalog/AggregateLanding";
export const dynamic = "force-dynamic";
export const generateMetadata = () => aggregateMetadata();
export default async function Page({ searchParams }: { searchParams: Promise<{ page?: string }> }) { return <AggregateLanding page={Number((await searchParams).page)} />; }
